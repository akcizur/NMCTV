import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";

try {
  process.loadEnvFile(".env.local");
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not configured. Set it in the environment or web/.env.local.");
}

const migrationsDirectory = join(dirname(fileURLToPath(import.meta.url)), "..", "database", "migrations");
const migrationFiles = (await readdir(migrationsDirectory))
  .filter((name) => name.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b));

const pool = new Pool({
  connectionString,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
  max: 1,
  connectionTimeoutMillis: 5000,
});

const client = await pool.connect();
const lockKey = 76429018;
let lockAcquired = false;

try {
  await client.query("SELECT pg_advisory_lock($1)", [lockKey]);
  lockAcquired = true;
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (" +
    "filename TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())",
  );

  for (const filename of migrationFiles) {
    const filePath = join(migrationsDirectory, filename);
    const sql = await readFile(filePath, "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const existing = await client.query(
      "SELECT checksum FROM schema_migrations WHERE filename = $1",
      [filename],
    );

    if (existing.rows.length > 0) {
      if (existing.rows[0].checksum !== checksum) {
        throw new Error("Applied migration was changed: " + filename + ". Add a new migration instead.");
      }
      continue;
    }

    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)",
        [filename, checksum],
      );
      await client.query("COMMIT");
      process.stdout.write("Applied " + filename + "\n");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  process.stdout.write("Database migrations are up to date.\n");
} finally {
  if (lockAcquired) await client.query("SELECT pg_advisory_unlock($1)", [lockKey]);
  client.release();
  await pool.end();
}

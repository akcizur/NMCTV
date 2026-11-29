import { Pool } from "pg";

type DatabaseGlobal = typeof globalThis & { nmctvPgPool?: Pool };
const globalForDatabase = globalThis as DatabaseGlobal;

export function getDatabasePool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not configured.");

  if (!globalForDatabase.nmctvPgPool) {
    globalForDatabase.nmctvPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_000,
      ssl: process.env.DATABASE_SSL === "true"
        ? { rejectUnauthorized: true }
        : undefined,
    });
  }

  return globalForDatabase.nmctvPgPool;
}

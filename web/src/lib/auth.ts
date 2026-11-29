import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { PoolClient } from "pg";
import { getDatabasePool } from "@/src/lib/db";

const SESSION_COOKIE = "nmctv_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const SCRYPT_COST = 16_384;
const SCRYPT_KEY_LENGTH = 64;
const DUMMY_HASH = "$scrypt$16384$8$1$bm1jdHYtZHVtbXktc2FsdCE$" + Buffer.alloc(64).toString("base64url");

type CurrentUser = {
  id: string;
  email: string;
  displayName: string | null;
};

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      SCRYPT_KEY_LENGTH,
      { N: SCRYPT_COST, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
      (error, key) => {
        if (error) reject(error);
        else resolve(key as Buffer);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derivePasswordKey(password, salt);
  return "$scrypt$16384$8$1$" + salt.toString("base64url") + "$" + key.toString("base64url");
}

export async function verifyPassword(password: string, encodedHash: string | null): Promise<boolean> {
  const candidate = encodedHash ?? DUMMY_HASH;
  const match = /^\$scrypt\$16384\$8\$1\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/.exec(candidate);
  if (!match) {
    await derivePasswordKey(password, Buffer.from("nmctv-invalid-hash"));
    return false;
  }
  const salt = Buffer.from(match[1], "base64url");
  const expected = Buffer.from(match[2], "base64url");
  if (salt.length < 8 || expected.length !== SCRYPT_KEY_LENGTH) {
    await derivePasswordKey(password, Buffer.from("nmctv-invalid-hash"));
    return false;
  }
  const actual = await derivePasswordKey(password, salt);
  return timingSafeEqual(actual, expected);
}

export async function createSession(client: PoolClient, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await client.query(
    "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [userId, sha256(token), expiresAt],
  );
  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 128) return null;

  const result = await getDatabasePool().query<{
    id: string;
    email: string;
    display_name: string | null;
  }>(
    "SELECT u.id, u.email, u.display_name " +
    "FROM sessions s JOIN users u ON u.id = s.user_id " +
    "WHERE s.token_hash = $1 AND s.expires_at > now() LIMIT 1",
    [sha256(token)],
  );
  const user = result.rows[0];
  return user
    ? { id: user.id, email: user.email, displayName: user.display_name }
    : null;
}

export async function clearSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  cookieStore.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: new Date(0),
    path: "/",
  });
  if (token) {
    await getDatabasePool().query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
  }
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function consumeAuthRateLimits(
  request: Request,
  email: string,
  action: "login" | "register",
): Promise<{ allowed: boolean; keys: string[] }> {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ip = forwardedFor?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || "unknown";
  const ipHash = sha256(ip);
  const emailHash = sha256(email);
  const buckets = action === "login"
    ? [
        ...(ip !== "unknown" ? [{ key: sha256(action + ":ip:" + ipHash), limit: 30 }] : []),
        { key: sha256(action + ":email:" + emailHash), limit: 8 },
      ]
    : [
        ...(ip !== "unknown" ? [{ key: sha256(action + ":ip:" + ipHash), limit: 8 }] : []),
        { key: sha256(action + ":email:" + emailHash), limit: 3 },
      ];

  const pool = getDatabasePool();
  const outcomes = await Promise.all(
    buckets.map((bucket) => pool.query<{ attempt_count: number }>(
      "INSERT INTO auth_rate_limits (bucket_key, window_started_at, attempt_count) " +
      "VALUES ($1, now(), 1) " +
      "ON CONFLICT (bucket_key) DO UPDATE SET " +
      "attempt_count = CASE WHEN auth_rate_limits.window_started_at <= now() - interval '15 minutes' " +
      "THEN 1 ELSE auth_rate_limits.attempt_count + 1 END, " +
      "window_started_at = CASE WHEN auth_rate_limits.window_started_at <= now() - interval '15 minutes' " +
      "THEN now() ELSE auth_rate_limits.window_started_at END " +
      "RETURNING attempt_count",
      [bucket.key],
    )),
  );
  const allowed = outcomes.every((outcome, index) =>
    Number(outcome.rows[0]?.attempt_count ?? buckets[index].limit + 1) <= buckets[index].limit,
  );
  return { allowed, keys: buckets.map((bucket) => bucket.key) };
}

export async function clearAuthRateLimits(keys: string[]) {
  if (keys.length === 0) return;
  await getDatabasePool().query(
    "DELETE FROM auth_rate_limits WHERE bucket_key = ANY($1::text[])",
    [keys],
  );
}

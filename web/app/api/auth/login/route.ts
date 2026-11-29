import { NextResponse } from "next/server";
import { getDatabasePool } from "@/src/lib/db";
import {
  clearAuthRateLimits,
  consumeAuthRateLimits,
  createSession,
  isSameOriginRequest,
  setSessionCookie,
  verifyPassword,
} from "@/src/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Expected a JSON request." }, { status: 415 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length === 0 || password.length > 128) {
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }

  try {
    const rate = await consumeAuthRateLimits(request, email, "login");
    if (!rate.allowed) {
      return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
    }

    const result = await getDatabasePool().query<{
      id: string;
      email: string;
      display_name: string | null;
      password_hash: string | null;
    }>(
      "SELECT id, email, display_name, password_hash FROM users " +
      "WHERE lower(email) = $1 LIMIT 1",
      [email],
    );
    const user = result.rows[0];
    const validPassword = await verifyPassword(password, user?.password_hash ?? null);
    if (!user || !validPassword) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }

    await clearAuthRateLimits(rate.keys);
    const client = await getDatabasePool().connect();
    let session;
    try {
      session = await createSession(client, user.id);
    } finally {
      client.release();
    }
    await setSessionCookie(session.token, session.expiresAt);

    return NextResponse.json({
      user: { id: user.id, email: user.email, displayName: user.display_name },
    });
  } catch (error) {
    console.error("NMCTV sign-in failed", error);
    return NextResponse.json({ error: "Sign-in is temporarily unavailable." }, { status: 503 });
  }
}

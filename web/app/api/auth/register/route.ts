import { NextResponse } from "next/server";
import { getDatabasePool } from "@/src/lib/db";
import {
  consumeAuthRateLimits,
  createSession,
  hashPassword,
  isSameOriginRequest,
  setSessionCookie,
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
  const displayName = typeof body.displayName === "string"
    ? body.displayName.trim().slice(0, 60)
    : "";

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 12 || password.length > 128) {
    return NextResponse.json({ error: "Use a password between 12 and 128 characters." }, { status: 400 });
  }

  const pool = getDatabasePool();
  const client = await pool.connect();
  try {
    const rate = await consumeAuthRateLimits(request, email, "register");
    if (!rate.allowed) {
      return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
    }

    const passwordHash = await hashPassword(password);
    await client.query("BEGIN");
    const inserted = await client.query<{
      id: string;
      email: string;
      display_name: string | null;
    }>(
      "INSERT INTO users (email, display_name, password_hash) " +
      "VALUES ($1, $2, $3) ON CONFLICT DO NOTHING " +
      "RETURNING id, email, display_name",
      [email, displayName || null, passwordHash],
    );

    const user = inserted.rows[0];
    if (!user) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
    }

    const workspaceSlug = "nmctv-" + user.id.replaceAll("-", "").slice(0, 16);
    const workspaceName = displayName ? displayName + "'s space" : "Personal space";
    const workspace = await client.query<{ id: string }>(
      "INSERT INTO workspaces (owner_user_id, slug, name) " +
      "VALUES ($1, $2, $3) RETURNING id",
      [user.id, workspaceSlug, workspaceName],
    );
    await client.query(
      "INSERT INTO workspace_memberships (workspace_id, user_id, role) VALUES ($1, $2, 'owner')",
      [workspace.rows[0].id, user.id],
    );
    const session = await createSession(client, user.id);
    await client.query("COMMIT");
    await setSessionCookie(session.token, session.expiresAt);

    return NextResponse.json({
      user: { id: user.id, email: user.email, displayName: user.display_name },
    }, { status: 201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("NMCTV registration failed", error);
    return NextResponse.json({ error: "Registration is temporarily unavailable." }, { status: 503 });
  } finally {
    client.release();
  }
}

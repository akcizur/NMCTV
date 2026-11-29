import { NextResponse } from "next/server";
import { clearSession, isSameOriginRequest } from "@/src/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  await clearSession();
  return NextResponse.json({ ok: true });
}

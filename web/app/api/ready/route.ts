import { NextResponse } from "next/server";
import { getDatabasePool } from "@/src/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getDatabasePool().query("SELECT 1");
    return NextResponse.json({ status: "ready", database: "connected" });
  } catch {
    return NextResponse.json(
      {
        status: "not_ready",
        database: process.env.DATABASE_URL ? "unavailable" : "not_configured",
      },
      { status: 503 },
    );
  }
}

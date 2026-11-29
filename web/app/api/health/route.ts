import { NextResponse } from "next/server";
import { appConfig } from "@/src/lib/config";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    status: "ok",
    service: "nmctv-web",
    application: appConfig.name,
    version: appConfig.version,
    timestamp: new Date().toISOString(),
  });
}

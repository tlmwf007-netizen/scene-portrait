import { NextRequest, NextResponse } from "next/server";
import { validateKey } from "@/lib/beta-keys";

export async function GET(req: NextRequest) {
  const key = req.headers.get("x-beta-key") || "";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || req.headers.get("x-real-ip") || "unknown";
  const ua = req.headers.get("user-agent") || "";

  const result = validateKey(key, ip, ua);
  return NextResponse.json({ valid: result.valid, reason: result.reason });
}

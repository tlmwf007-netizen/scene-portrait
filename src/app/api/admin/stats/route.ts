import { NextRequest, NextResponse } from "next/server";
import { getUsageStats } from "@/lib/usage-logger";

export async function GET(req: NextRequest) {
  const password = req.headers.get("x-admin-password") || "";
  const adminPassword = process.env.ADMIN_PASSWORD || "admin123";

  if (password !== adminPassword) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const stats = getUsageStats();
  return NextResponse.json(stats);
}

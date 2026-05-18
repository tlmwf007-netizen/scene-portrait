import { NextRequest, NextResponse } from "next/server";
import { generateKey, listKeys, revokeKey } from "@/lib/beta-keys";

function checkAdmin(req: NextRequest): NextResponse | null {
  const pw = req.headers.get("x-admin-password") || "";
  const adminPw = process.env.ADMIN_PASSWORD || "admin123";
  if (pw !== adminPw) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  return null;
}

export async function GET(req: NextRequest) {
  const auth = checkAdmin(req);
  if (auth) return auth;
  return NextResponse.json({ keys: listKeys() });
}

export async function POST(req: NextRequest) {
  const auth = checkAdmin(req);
  if (auth) return auth;

  const key = generateKey();
  return NextResponse.json({ key });
}

export async function DELETE(req: NextRequest) {
  const auth = checkAdmin(req);
  if (auth) return auth;

  const { key } = await req.json();
  const ok = revokeKey(key);
  return NextResponse.json({ ok });
}

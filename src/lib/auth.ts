import { NextRequest, NextResponse } from "next/server";
import { validateKey } from "@/lib/beta-keys";

/**
 * Validate the API auth token from the request.
 * Returns null if valid, or a 401 Response if invalid/missing.
 */
export function validateAuth(req: NextRequest): NextResponse | null {
  const token = process.env.API_AUTH_TOKEN;
  if (!token) {
    // No auth token configured — allow all requests (dev mode)
    return null;
  }

  const authHeader = req.headers.get("authorization");
  const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!bearer || bearer !== token) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "无效或缺失的 API 密钥" },
      { status: 401 }
    );
  }

  return null;
}

/**
 * Validate beta key with device binding. Returns null if valid, or a 403 Response if invalid.
 */
export function validateBetaKey(req: NextRequest): NextResponse | null {
  const key = req.headers.get("x-beta-key") || "";
  if (!key) {
    return NextResponse.json(
      { error: "INVALID_BETA_KEY", message: "缺少 Beta 密钥" },
      { status: 403 }
    );
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || req.headers.get("x-real-ip") || "unknown";
  const ua = req.headers.get("user-agent") || "";

  const result = validateKey(key, ip, ua);

  if (!result.valid) {
    return NextResponse.json(
      { error: "INVALID_BETA_KEY", message: result.reason || "Beta 密钥无效" },
      { status: 403 }
    );
  }

  return null;
}

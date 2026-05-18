import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname === "/beta" ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/presets") ||
    pathname.startsWith("/results")
  ) {
    return NextResponse.next();
  }

  // Allow localhost without beta key
  // Use Host header (preserved by ngrok) instead of nextUrl.hostname
  const host = req.headers.get('host') || '';
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1') || host.endsWith('.local')) {
    return NextResponse.next();
  }

  // Check cookie existence — actual validation happens in API layer
  const betaKey = req.cookies.get("everypic_beta_key")?.value;
  if (!betaKey) {
    const url = req.nextUrl.clone();
    url.pathname = "/beta";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};

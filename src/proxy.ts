import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy } from "./lib/security/policy";

export function proxy(request: NextRequest) {
  let path: string;
  try {
    path = decodeURIComponent(request.nextUrl.pathname);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (path.split("/").some(segment => segment.startsWith("."))) {
    return new NextResponse(null, { status: 404 });
  }
  if (path.startsWith("/api/")) return NextResponse.next();

  const csp = contentSecurityPolicy(btoa(crypto.randomUUID()));
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = { matcher: ["/((?!_next/static/|_next/image/|ffmpeg/|icons/|sw.js).*)"] };

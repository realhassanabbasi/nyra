import { NextResponse } from "next/server";
export function middleware(req) {
  if (!req.cookies.get("nyra")?.value)
    return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}
export const config = { matcher: ["/dashboard", "/metrics", "/admin"] };

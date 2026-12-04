import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "development-secret",
);
function unauthorized(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "Authentification requise." },
      { status: 401 },
    );
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export async function middleware(request: NextRequest) {
  const token = request.cookies.get("library-session")?.value;
  if (!token) return unauthorized(request);
  try {
    await jwtVerify(token, secret);
    return NextResponse.next();
  } catch {
    return unauthorized(request);
  }
}
export const config = {
  matcher: [
    "/dashboard/:path*",
    "/admin/:path*",
    "/api/books/:path*",
    "/api/loans/:path*",
    "/api/reservations/:path*",
    "/api/admin/:path*",
  ],
};

import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Só checa a presença do cookie; a proteção real fica em requireUser().
export function proxy(req: NextRequest) {
  return getSessionCookie(req) ? NextResponse.next() : NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!api|login|trocar-senha|_next/static|_next/image|favicon.ico).*)"],
};

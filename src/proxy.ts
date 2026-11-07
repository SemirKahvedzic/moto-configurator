import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, authorizeSession, unauthorizedResponse } from "@/lib/basic-auth";

/**
 * Site-wide HTTP Basic Auth. Active only when `SITE_PASSWORD` is set; see
 * `src/lib/basic-auth.ts` and `.env.example`.
 *
 * Everything is protected, including `/api`, `/public` assets and the render
 * images, so nothing from the deployment is reachable without the password.
 * Only Next's hashed build output (`/_next/static`) is excluded: it contains
 * no vehicle data and the browser needs it to paint the page it was already
 * authorised to see.
 *
 * The credentials are asked for once: the first authorised response sets a
 * session cookie (30 days) that later requests are accepted on, so browsers
 * that drop Basic Auth between visits do not prompt again.
 */
export async function proxy(request: NextRequest) {
  const { verdict, setCookie } = await authorizeSession({
    authorization: request.headers.get("authorization"),
    sessionCookie: request.cookies.get(SESSION_COOKIE)?.value,
  });
  if (verdict === "challenge") return unauthorizedResponse();

  const response = NextResponse.next();
  if (verdict === "allow") {
    // A password-protected deployment must never be indexed.
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    if (setCookie) {
      response.cookies.set(SESSION_COOKIE, setCookie, {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/",
        maxAge: SESSION_MAX_AGE,
      });
    }
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static).*)"],
};

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";

/** Routes a signed-out visitor is allowed to reach. */
const PUBLIC_PATHS = ["/login", "/signup", "/auth"];

/**
 * Refreshes the Supabase auth session on every request and enforces route
 * protection. Returns the response that must be passed back from middleware so
 * refreshed auth cookies are written to the browser.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True once real Supabase credentials (not the placeholders) are present. */
function isConfigured(): boolean {
  return Boolean(url && anonKey && !url.includes("placeholder"));
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  let user = null;

  // Until real credentials are set, behave as "signed out" instead of throwing
  // a network error on every request (which would 500 the whole app).
  if (isConfigured()) {
    const supabase = createServerClient<Database>(url!, anonKey!, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    });

    try {
      // IMPORTANT: getUser() revalidates the token with Supabase Auth. Do not
      // run any code between createServerClient and this call.
      const result = await supabase.auth.getUser();
      user = result.data.user;
    } catch {
      // Network/credential error -> treat as signed out rather than crash.
      user = null;
    }
  }

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  // Build a redirect that carries over any auth cookies the session refresh
  // just set on supabaseResponse — otherwise a redirect drops the refreshed
  // token and the user gets randomly logged out.
  const redirectTo = (path: string, withRedirectParam = false) => {
    const target = request.nextUrl.clone();
    target.pathname = path;
    target.search = "";
    if (withRedirectParam) target.searchParams.set("redirect", pathname);
    const response = NextResponse.redirect(target);
    supabaseResponse.cookies.getAll().forEach((c) => response.cookies.set(c));
    return response;
  };

  // Signed-out user trying to reach a protected page -> send to /login.
  if (!user && !isPublic) {
    return redirectTo("/login", true);
  }

  // Signed-in user on an auth page -> send to the dashboard.
  if (user && (pathname === "/login" || pathname === "/signup")) {
    return redirectTo("/dashboard");
  }

  return supabaseResponse;
}

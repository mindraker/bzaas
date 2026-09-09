import { NextResponse } from "next/server";
import { googleEnabled } from "@/lib/auth/mode";
import { authorizeUrl, googleConfig, newPkce } from "@/lib/auth/google";
import { startOAuthTx, secureCookies, TX_COOKIE } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Begins the authorization-code flow. The PKCE verifier never leaves the server. */
export async function GET(req: Request) {
  if (!googleEnabled()) {
    return NextResponse.redirect(new URL("/?auth_error=google_disabled", req.url));
  }
  const cfg = googleConfig();
  if (!cfg) {
    return NextResponse.redirect(new URL("/?auth_error=not_configured", req.url));
  }

  const pkce = newPkce();
  const txId = startOAuthTx(pkce.state, pkce.verifier, pkce.nonce);

  // ?switch=1 asks Google for the account chooser. Used by the "use another
  // account" link and straight after a sign-out, so that signing back in as
  // someone else is possible at all.
  const selectAccount = new URL(req.url).searchParams.get("switch") === "1";

  const res = NextResponse.redirect(authorizeUrl(cfg, req, pkce, { selectAccount }));
  // Binds the callback to the browser that started the flow, which is what stops a
  // third party from feeding this app their own authorization code (login CSRF).
  res.cookies.set(TX_COOKIE, txId, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(req),
    path: "/",
    maxAge: 600,
  });
  return res;
}

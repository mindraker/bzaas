import { NextResponse } from "next/server";
import { googleEnabled } from "@/lib/auth/mode";
import { baseUrl, exchangeCode, googleConfig } from "@/lib/auth/google";
import {
  completeSignIn,
  secureCookies,
  SESSION_COOKIE,
  takeOAuthTx,
  TX_COOKIE,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

function fail(req: Request, reason: string) {
  const res = NextResponse.redirect(new URL(`/?auth_error=${reason}`, baseUrl(req)));
  res.cookies.delete(TX_COOKIE);
  return res;
}

export async function GET(req: Request) {
  if (!googleEnabled()) {
    return NextResponse.redirect(new URL("/?auth_error=google_disabled", req.url));
  }
  const cfg = googleConfig();
  if (!cfg) return fail(req, "not_configured");

  const url = new URL(req.url);
  // Google reports a user who pressed "cancel" here rather than by not returning.
  if (url.searchParams.get("error")) return fail(req, "declined");

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const txId = req.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim().split("="))
    .find(([k]) => k === TX_COOKIE)?.[1];

  if (!code || !state || !txId) return fail(req, "bad_request");

  // Single use: the transaction is consumed here whether or not it matches, so a
  // captured callback URL cannot be replayed.
  const tx = takeOAuthTx(txId);
  if (!tx || tx.state !== state) return fail(req, "state_mismatch");

  let identity;
  try {
    identity = await exchangeCode(cfg, req, code, { verifier: tx.verifier, nonce: tx.nonce });
  } catch {
    // Never surface the exchange error to the browser: it can echo request detail.
    return fail(req, "exchange_failed");
  }

  const { token, expiresAt } = completeSignIn(identity);
  const res = NextResponse.redirect(new URL("/", baseUrl(req)));
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(req),
    path: "/",
    expires: new Date(expiresAt),
  });
  res.cookies.delete(TX_COOKIE);
  return res;
}

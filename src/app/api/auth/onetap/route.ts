import { NextResponse } from "next/server";
import { googleConfig } from "@/lib/auth/google";
import { googleEnabled } from "@/lib/auth/mode";
import { verifyGoogleIdToken } from "@/lib/auth/idtoken";
import {
  completeSignIn,
  consumeOneTapNonce,
  issueOneTapNonce,
  secureCookies,
  SESSION_COOKIE,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * What the page needs to start One Tap: the client id, which is public, and a
 * one-shot nonce. No secret is involved - One Tap never uses the client secret,
 * which is exactly why the credential it returns has to be signature-verified.
 */
export async function GET() {
  if (!googleEnabled()) return NextResponse.json({ enabled: false });
  const cfg = googleConfig();
  if (!cfg) return NextResponse.json({ enabled: false });
  return NextResponse.json({
    enabled: true,
    client_id: cfg.clientId,
    nonce: issueOneTapNonce(),
  });
}

export async function POST(req: Request) {
  if (!googleEnabled()) {
    return NextResponse.json({ error: "google sign-in is disabled" }, { status: 503 });
  }
  const cfg = googleConfig();
  if (!cfg) return NextResponse.json({ error: "not configured" }, { status: 503 });

  const body = (await req.json().catch(() => ({}))) as { credential?: string; nonce?: string };
  if (!body.credential || !body.nonce) {
    return NextResponse.json({ error: "credential and nonce required" }, { status: 400 });
  }

  // Consumed before the token is looked at, so a replay is dead even if the
  // verification below is slow or throws.
  if (!consumeOneTapNonce(body.nonce)) {
    return NextResponse.json({ error: "expired, please try again" }, { status: 400 });
  }

  let identity;
  try {
    identity = await verifyGoogleIdToken(body.credential, {
      clientId: cfg.clientId,
      nonce: body.nonce,
    });
  } catch {
    // Deliberately opaque: the reason a credential failed is not the caller's
    // business, and echoing it back is a probing oracle.
    return NextResponse.json({ error: "could not verify credential" }, { status: 401 });
  }

  const { token, expiresAt } = completeSignIn(identity);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(req),
    path: "/",
    expires: new Date(expiresAt),
  });
  return res;
}

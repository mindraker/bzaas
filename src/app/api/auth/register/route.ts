import { NextResponse } from "next/server";
import { registerLocalUser } from "@/lib/auth/local";
import { passwordEnabled } from "@/lib/auth/mode";
import { establishLocalSession, secureCookies, SESSION_COOKIE } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Register, then sign straight in - a separate login step after this is friction. */
export async function POST(req: Request) {
  if (!passwordEnabled()) {
    return NextResponse.json({ error: "password sign-in is disabled" }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    username?: string;
    password?: string;
    display_name?: string;
  };

  const result = await registerLocalUser({
    username: body.username ?? "",
    password: body.password ?? "",
    displayName: body.display_name,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

  const { token, expiresAt } = establishLocalSession(result.user, result.firstEver);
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

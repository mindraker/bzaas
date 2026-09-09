import { NextResponse } from "next/server";
import { loginLocalUser } from "@/lib/auth/local";
import { passwordEnabled } from "@/lib/auth/mode";
import { establishLocalSession, secureCookies, SESSION_COOKIE } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!passwordEnabled()) {
    return NextResponse.json({ error: "password sign-in is disabled" }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as { username?: string; password?: string };
  if (!body.username || !body.password) {
    return NextResponse.json({ error: "กรอกชื่อผู้ใช้และรหัสผ่าน" }, { status: 400 });
  }

  const result = await loginLocalUser({ username: body.username, password: body.password });
  if (!result.ok) {
    // 429 when throttled so the client can say something useful, 401 otherwise. The
    // message never distinguishes a missing account from a wrong password.
    const status = result.retryAfterMs ? 429 : 401;
    return NextResponse.json({ error: result.error }, { status });
  }

  // An existing account can never be the first one, so adoption is not re-run.
  const { token, expiresAt } = establishLocalSession(result.user, false);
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

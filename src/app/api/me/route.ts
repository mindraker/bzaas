import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth/session";
import { googleConfig } from "@/lib/auth/google";
import { authMode, googleEnabled, passwordEnabled } from "@/lib/auth/mode";
import { profileFor } from "@/lib/db/repo";

export const dynamic = "force-dynamic";

/**
 * Who is signed in, plus whether signing in is even possible on this deployment.
 * Returns 200 with `user: null` rather than 401, because the sign-in screen itself
 * needs this and an unauthenticated answer is the expected case there.
 */
export async function GET() {
  const user = await currentUser();
  const methods = {
    auth_mode: authMode(),
    password_enabled: passwordEnabled(),
    google_enabled: googleEnabled() && googleConfig() !== null,
  };
  if (!user) return NextResponse.json({ user: null, ...methods });
  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      picture: user.picture,
      created_at: user.created_at,
      username: user.username ?? null,
      // Which method this account signs in with, so the profile card can say.
      kind: user.google_sub ? "google" : "password",
    },
    profile: profileFor(user.id),
    ...methods,
  });
}

import { NextResponse } from "next/server";
import { currentUser, type User } from "./session";

/**
 * Every data route runs through this. It returns either the user or the 401 to
 * return, so a route that forgets to check cannot typecheck its way to the data:
 * the union forces the caller to handle both branches.
 */
export async function requireUser(): Promise<{ user: User } | { response: NextResponse }> {
  const user = await currentUser();
  if (!user) {
    return {
      response: NextResponse.json({ error: "not signed in" }, { status: 401 }),
    };
  }
  return { user };
}

export function isDenied(r: { user: User } | { response: NextResponse }): r is { response: NextResponse } {
  return "response" in r;
}

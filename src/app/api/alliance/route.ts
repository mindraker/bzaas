import { NextResponse } from "next/server";
import { getParty } from "@/lib/db/repo";
import { isDenied, requireUser } from "@/lib/auth/guard";
import { alliancePayload } from "@/lib/alliance-payload";

export const dynamic = "force-dynamic";

/**
 * Deterministic guild-war board for two of the caller's own saved parties.
 * Every pair, same-side or cross-side, rides the existing chart-hash cache, so
 * this never costs more than a party's own analysis already would.
 */
export async function GET(req: Request) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const url = new URL(req.url);
  const a = url.searchParams.get("a");
  const b = url.searchParams.get("b");
  if (!a || !b) return NextResponse.json({ error: "a and b required" }, { status: 400 });
  if (a === b) return NextResponse.json({ error: "pick two different parties" }, { status: 400 });
  if (!getParty(a, auth.user.id) || !getParty(b, auth.user.id)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  return NextResponse.json(alliancePayload(a, b));
}

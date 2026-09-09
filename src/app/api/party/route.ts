import { NextResponse } from "next/server";
import { analyzeCurrentParty, getPairCompat, reorder, type Zone } from "@/lib/db/repo";
import type { PairCompat } from "@/lib/bazi/relations";

export const dynamic = "force-dynamic";

/** Deterministic party analysis. Cheap, cached per pair, safe to call on every drop. */
export async function GET() {
  return NextResponse.json(payload());
}

/**
 * Pair detail ships with the party in one response. A party caps out at six members,
 * so that is at most fifteen already-memoised lookups, and it saves the client a
 * round trip per pair it wants to inspect.
 */
function payload() {
  const { members, analysis, partyHash } = analyzeCurrentParty();
  const byId = new Map(members.map((m) => [m.id, m]));
  const pair_detail: Record<string, PairCompat> = {};
  for (const p of analysis.pairs) {
    pair_detail[`${p.a}:${p.b}`] = getPairCompat(byId.get(p.a)!, byId.get(p.b)!);
  }
  return {
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      stem: m.chart.day_master.zh,
      element: m.chart.day_master.element,
    })),
    analysis,
    pair_detail,
    party_hash: partyHash,
  };
}

/** One transaction per drag so the board never renders a half-applied move. */
export async function PATCH(req: Request) {
  const body = (await req.json()) as { moves?: { id: string; zone: Zone; position: number }[] };
  const moves = body.moves ?? [];
  if (!Array.isArray(moves) || moves.length === 0) {
    return NextResponse.json({ error: "moves required" }, { status: 400 });
  }
  const valid: Zone[] = ["vault", "roster", "party"];
  if (moves.some((m) => !valid.includes(m.zone))) {
    return NextResponse.json({ error: "invalid zone" }, { status: 400 });
  }
  reorder(moves);
  return NextResponse.json(payload());
}

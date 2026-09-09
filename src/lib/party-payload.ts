import { analyzePartyById, getPairCompat } from "./db/repo";
import type { PairCompat } from "./bazi/relations";

/**
 * The analysis for one party, with every pair detail inlined. A party caps at six,
 * so that is at most fifteen already-memoised lookups and it saves the client a
 * round trip per pair it might want to open.
 */
export function partyPayload(partyId: string) {
  const { members, analysis, partyHash } = analyzePartyById(partyId);
  const byId = new Map(members.map((m) => [m.id, m]));
  const pair_detail: Record<string, PairCompat> = {};
  for (const p of analysis.pairs) {
    pair_detail[`${p.a}:${p.b}`] = getPairCompat(byId.get(p.a)!, byId.get(p.b)!);
  }
  return {
    party_id: partyId,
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

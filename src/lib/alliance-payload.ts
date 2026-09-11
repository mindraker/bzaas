import { analyzeParty } from "./bazi/relations";
import { analyzeAlliance } from "./bazi/alliance";
import { allianceHashOf, getPairCompat, partyHashOf, partyMembers, type PersonRow } from "./db/repo";
import type { PairCompat } from "./bazi/relations";

function byId(members: PersonRow[], id: string): PersonRow {
  const m = members.find((x) => x.id === id);
  if (!m) throw new Error(`member not found: ${id}`);
  return m;
}

function memberView(m: PersonRow) {
  return { id: m.id, name: m.name, stem: m.chart.day_master.zh, element: m.chart.day_master.element };
}

/**
 * The full guild-war board for two saved parties: each side's own untouched
 * internal analysis, plus the cross-party synergy between them. Every pair
 * involved, same-side or cross-side, resolves through `getPairCompat`'s
 * chart-hash cache, so recomputing the same matchup never re-derives anything.
 */
export function alliancePayload(partyIdA: string, partyIdB: string) {
  const membersA = partyMembers(partyIdA);
  const membersB = partyMembers(partyIdB);
  const chartsA = membersA.map((m) => ({ id: m.id, name: m.name, chart: m.chart }));
  const chartsB = membersB.map((m) => ({ id: m.id, name: m.name, chart: m.chart }));

  const analysisA = analyzeParty(chartsA, (a, b) => getPairCompat(byId(membersA, a.id), byId(membersA, b.id)));
  const analysisB = analyzeParty(chartsB, (a, b) => getPairCompat(byId(membersB, a.id), byId(membersB, b.id)));
  const cross = analyzeAlliance(chartsA, chartsB, (a, b) =>
    getPairCompat(byId(membersA, a.id), byId(membersB, b.id)),
  );

  const cross_pair_detail: Record<string, PairCompat> = {};
  for (const p of cross.pairs) {
    cross_pair_detail[`${p.a}:${p.b}`] = getPairCompat(byId(membersA, p.a), byId(membersB, p.b));
  }

  const hashA = partyHashOf(membersA);
  const hashB = partyHashOf(membersB);

  return {
    left: { party_id: partyIdA, members: membersA.map(memberView), analysis: analysisA, party_hash: hashA },
    right: { party_id: partyIdB, members: membersB.map(memberView), analysis: analysisB, party_hash: hashB },
    cross,
    cross_pair_detail,
    alliance_hash: allianceHashOf(hashA, hashB),
  };
}

export type AlliancePayload = ReturnType<typeof alliancePayload>;

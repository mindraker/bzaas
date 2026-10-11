import type { PairCompat, PairRelation } from "./relations";

export interface MatchCandidate {
  person_id: string;
  relation: PairRelation;
  /** Same 0-100 score `computePairCompat` returns - the general-purpose rating. */
  overall_score: number;
  /** Weighted toward the Day Master relation and element coverage: who can
   *  hand work off to whom, and who fills the other's gaps. */
  work_score: number;
  /** Weighted toward branch harmony/clash and polarity: the classic hehun
   *  (合婚) chemistry reading, not a work dynamic. */
  relationship_score: number;
  headline: string;
  work_reason: string;
  relationship_reason: string;
}

export interface MatchAnalysis {
  ranked: MatchCandidate[];
  best_overall: MatchCandidate | null;
  best_work: MatchCandidate | null;
  best_relationship: MatchCandidate | null;
}

interface MemberChart {
  id: string;
  name: string;
  chart: import("./types").Chart;
}

function workReason(compat: PairCompat, aName: string, bName: string): string {
  const { relation, a_covers_b, b_covers_a } = compat;
  const coverNote =
    a_covers_b >= 60 || b_covers_a >= 60
      ? a_covers_b >= b_covers_a
        ? `${aName} มีของที่ ${bName} ขาดพอดี`
        : `${bName} มีของที่ ${aName} ขาดพอดี`
      : "ของที่แต่ละคนมีไม่ค่อยไปเติมเต็มกันเท่าไหร่";

  switch (relation) {
    case "a_produces_b":
      return `${aName} ส่งพลังให้ ${bName} เป็นสายส่งไม้ต่อ งานที่ต้องผลัดกันทำจะลื่น · ${coverNote}`;
    case "b_produces_a":
      return `${bName} ส่งพลังให้ ${aName} เป็นสายหนุนหลังที่ดี · ${coverNote}`;
    case "a_controls_b":
    case "b_controls_a":
      return `มีคนคุมกรอบชัดเจนอยู่ฝั่งหนึ่ง เหมาะกับงานที่ต้องมีคนตัดสินใจ · ${coverNote}`;
    default:
      return `ธาตุเดียวกัน ถนัดงานคล้ายกัน ระวังแย่งซีนหรือทับบทบาทกัน · ${coverNote}`;
  }
}

function relationshipReason(compat: PairCompat): string {
  const harmony = compat.interactions.filter((i) => i.kind !== "clash").length;
  const clash = compat.interactions.filter((i) => i.kind === "clash").length;
  const chemistry =
    harmony > clash
      ? `มีจุดประสานกัน ${harmony} จุด คุยกันลื่น เข้ากันแบบเป็นธรรมชาติ`
      : clash > harmony
        ? `มีจุดปะทะกัน ${clash} จุด ต้องคุยกันเยอะหน่อยถึงจะเข้าขา`
        : "ยังไม่มีจุดประสานหรือปะทะชัดเจน ความสัมพันธ์แบบกลาง ๆ";
  const polarityNote =
    compat.components.polarity >= 70
      ? "ขั้วหยินหยางตรงข้ามกัน ดึงดูดกันแบบเติมเต็ม"
      : "ขั้วเดียวกัน เข้าใจกันง่ายแต่บางทีซ้ำแบบเดิม";
  return `${chemistry} · ${polarityNote}`;
}

/**
 * Ranks every other roster member against one person on two axes that
 * `computePairCompat` already measures but never separates: how well they'd
 * work together (Day Master relation + element coverage) and how their
 * chemistry reads (branch harmony/clash + polarity). `overall_score` stays the
 * same blended number the rest of the app shows; the two sub-scores are new
 * views on the same underlying `PairCompat`, not a new model.
 */
export function analyzeMatches(
  person: MemberChart,
  others: MemberChart[],
  pairCompat: (a: MemberChart, b: MemberChart) => PairCompat,
): MatchAnalysis {
  const ranked: MatchCandidate[] = others.map((o) => {
    const compat = pairCompat(person, o);
    const work_score = Math.round(
      compat.components.day_master * 0.5 + compat.components.complement * 0.5,
    );
    const relationship_score = Math.round(
      compat.components.branches * 0.6 + compat.components.polarity * 0.4,
    );
    return {
      person_id: o.id,
      relation: compat.relation,
      overall_score: compat.score,
      work_score,
      relationship_score,
      headline: compat.headline,
      work_reason: workReason(compat, person.name, o.name),
      relationship_reason: relationshipReason(compat),
    };
  });

  ranked.sort((a, b) => b.overall_score - a.overall_score);

  const best_overall = ranked[0] ?? null;
  const best_work = ranked.length
    ? [...ranked].sort((a, b) => b.work_score - a.work_score)[0]
    : null;
  const best_relationship = ranked.length
    ? [...ranked].sort((a, b) => b.relationship_score - a.relationship_score)[0]
    : null;

  return { ranked, best_overall, best_work, best_relationship };
}

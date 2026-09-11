import { WUXING } from "./tables";
import type { Chart, Element } from "./types";
import type { PairCompat, PairRelation } from "./relations";

export interface AlliancePair {
  a: string;
  b: string;
  relation: PairRelation;
  score: number;
}

export interface AllianceAnalysis {
  /** Every left-member x right-member combination. Full mesh, not just a sample. */
  pairs: AlliancePair[];
  average_pair_score: number;
  /** 0-100 overall alliance rating. Independent of each party's own internal rating. */
  rating: number;
  best_pair: AlliancePair | null;
  worst_pair: AlliancePair | null;
  harmony_count: number;
  clash_count: number;
  combined_element_coverage: Record<Element, number>;
  combined_missing_elements: Element[];
  synergies: { key: string; title: string; detail: string }[];
  frictions: { key: string; title: string; detail: string }[];
}

interface MemberChart {
  id: string;
  name: string;
  chart: Chart;
}

/**
 * Cross-party synergy: unlike `analyzeParty`, this never scores two members on the
 * same side against each other. Each side's own internal analysis is left untouched
 * and computed separately; this only judges how the two rosters would work as one
 * strike team.
 */
export function analyzeAlliance(
  left: MemberChart[],
  right: MemberChart[],
  pairCompat: (a: MemberChart, b: MemberChart) => PairCompat,
): AllianceAnalysis {
  const pairs: AlliancePair[] = [];
  let harmony_count = 0;
  let clash_count = 0;

  for (const a of left) {
    for (const b of right) {
      const compat = pairCompat(a, b);
      pairs.push({ a: a.id, b: b.id, relation: compat.relation, score: compat.score });
      for (const i of compat.interactions) {
        if (i.kind === "clash") clash_count++;
        else harmony_count++;
      }
    }
  }

  const average_pair_score = pairs.length
    ? Math.round(pairs.reduce((s, p) => s + p.score, 0) / pairs.length)
    : 0;

  const bySorted = [...pairs].sort((x, y) => y.score - x.score);
  const best_pair = bySorted[0] ?? null;
  const worst_pair = bySorted[bySorted.length - 1] ?? null;

  const combined_element_coverage = { Wood: 0, Fire: 0, Earth: 0, Metal: 0, Water: 0 } as Record<
    Element,
    number
  >;
  for (const m of [...left, ...right]) {
    for (const e of WUXING) combined_element_coverage[e] += m.chart.element_count[e];
  }
  const combined_missing_elements = WUXING.filter((e) => combined_element_coverage[e] === 0);

  const leftHas = new Set(WUXING.filter((e) => left.some((m) => m.chart.element_count[e] > 0)));
  const rightHas = new Set(WUXING.filter((e) => right.some((m) => m.chart.element_count[e] > 0)));
  const filledGaps = WUXING.filter(
    (e) => leftHas.has(e) !== rightHas.has(e), // exactly one side already has it
  );

  const coverageBonus = Math.round(((5 - combined_missing_elements.length) / 5) * 100);
  const totalInteractions = harmony_count + clash_count;
  const clashRatio = totalInteractions ? clash_count / totalInteractions : 0;
  const harmonyScore = Math.round((1 - clashRatio) * 100);
  const rating = pairs.length
    ? Math.max(
        0,
        Math.min(100, Math.round(average_pair_score * 0.55 + coverageBonus * 0.25 + harmonyScore * 0.2)),
      )
    : 0;

  const byId = new Map([...left, ...right].map((m) => [m.id, m.name]));
  const synergies: AllianceAnalysis["synergies"] = [];
  const frictions: AllianceAnalysis["frictions"] = [];

  if (best_pair && best_pair.score >= 78) {
    synergies.push({
      key: "best_cross_pair",
      title: "คู่หูข้ามกิลด์ที่ล็อกกันสนิท",
      detail: `${byId.get(best_pair.a)} + ${byId.get(best_pair.b)} เข้าขากันสุด (${best_pair.score}/100) จับคู่นี้ลงงานหลักได้เลย`,
    });
  }
  if (filledGaps.length > 0) {
    synergies.push({
      key: "cross_coverage",
      title: "เติมธาตุให้กันข้ามกิลด์",
      detail: `ธาตุ ${filledGaps.join(", ")} ฝั่งหนึ่งมีอีกฝั่งไม่มี รวมทีมแล้วช่องว่างเดิมถูกปิด`,
    });
  }
  if (combined_missing_elements.length === 0) {
    synergies.push({
      key: "full_spectrum_alliance",
      title: "รวมกันครบห้าธาตุ",
      detail: "สองปาร์ตี้รวมกันแล้วมีครบทุกธาตุ ไม่มีมุมไหนเปิดโล่ง",
    });
  }
  if (harmony_count > clash_count && harmony_count > 0) {
    synergies.push({
      key: "net_harmony",
      title: "ประสานกันมากกว่าปะทะ",
      detail: `พบจุดประสาน ${harmony_count} จุด เทียบกับจุดปะทะ ${clash_count} จุด ภาพรวมไปด้วยกันได้`,
    });
  }

  if (worst_pair && worst_pair.score < 45) {
    frictions.push({
      key: "worst_cross_pair",
      title: "คู่ที่แรงชนกันที่สุดข้ามกิลด์",
      detail: `${byId.get(worst_pair.a)} + ${byId.get(worst_pair.b)} คะแนนแค่ ${worst_pair.score}/100 อย่าจับคู่นี้ทำงานด้วยกันตามลำพัง`,
    });
  }
  if (clash_count >= harmony_count && clash_count > 0) {
    frictions.push({
      key: "net_clash",
      title: "ปะทะกันมากกว่าประสาน",
      detail: `จุดปะทะ ${clash_count} จุด มากกว่าหรือเท่าจุดประสาน ${harmony_count} จุด ต้องวางกติกาก่อนรวมทีม`,
    });
  }
  if (average_pair_score < 50) {
    frictions.push({
      key: "low_average",
      title: "ภาพรวมยังไม่ค่อยเข้าขากัน",
      detail: `คะแนนคู่เฉลี่ยข้ามกิลด์อยู่ที่ ${average_pair_score}/100 ต้องวางแผนบทบาทให้ชัดก่อนรวมพลัง`,
    });
  }
  if (combined_missing_elements.length >= 2) {
    frictions.push({
      key: "shared_gap",
      title: "ธาตุที่ขาดร่วมกัน",
      detail: `ทั้งสองฝั่งไม่มีธาตุ ${combined_missing_elements.join(", ")} เลย รวมทีมแล้วก็ยังเป็นจุดบอดร่วม`,
    });
  }

  return {
    pairs,
    average_pair_score,
    rating,
    best_pair,
    worst_pair,
    harmony_count,
    clash_count,
    combined_element_coverage,
    combined_missing_elements,
    synergies,
    frictions,
  };
}

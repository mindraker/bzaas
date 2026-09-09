import { ELEMENT_INDEX, WUXING, relationOf } from "./tables";
import type { Chart, Element } from "./types";

export type PairRelation =
  | "peer"
  | "a_produces_b"
  | "b_produces_a"
  | "a_controls_b"
  | "b_controls_a";

/** 六合 - the six branch harmonies, as index pairs. */
const SIX_HARMONY: [number, number][] = [
  [0, 1],
  [2, 11],
  [3, 10],
  [4, 9],
  [5, 8],
  [6, 7],
];
/** 六冲 - the six branch clashes. */
const SIX_CLASH: [number, number][] = [
  [0, 6],
  [1, 7],
  [2, 8],
  [3, 9],
  [4, 10],
  [5, 11],
];
/** 三合 - the four trine groups, each pooling into one element. */
const TRINE: { branches: number[]; element: Element }[] = [
  { branches: [8, 0, 4], element: "Water" },
  { branches: [11, 3, 7], element: "Wood" },
  { branches: [2, 6, 10], element: "Fire" },
  { branches: [5, 9, 1], element: "Metal" },
];

function inPairs(pairs: [number, number][], a: number, b: number): boolean {
  return pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

function branchesOf(chart: Chart): number[] {
  return [
    chart.pillars.year.branch.index,
    chart.pillars.month.branch.index,
    chart.pillars.day.branch.index,
    chart.pillars.hour.branch.index,
  ];
}

export function classifyPair(a: Chart, b: Chart): PairRelation {
  const rel = relationOf(a.day_master.element, b.day_master.element);
  if (rel === "same") return "peer";
  if (rel === "produces") return "a_produces_b";
  if (rel === "produced_by") return "b_produces_a";
  if (rel === "controls") return "a_controls_b";
  return "b_controls_a";
}

export interface BranchInteraction {
  kind: "harmony" | "clash" | "trine";
  a_branch: string;
  b_branch: string;
  element?: Element;
}

export interface PairCompat {
  relation: PairRelation;
  /** 0-100. Deterministic; see the four components below. */
  score: number;
  components: {
    day_master: number;
    complement: number;
    branches: number;
    polarity: number;
  };
  interactions: BranchInteraction[];
  /** How much each side covers the other's element gaps, 0-100. */
  a_covers_b: number;
  b_covers_a: number;
  headline: string;
}

const RELATION_BASE: Record<PairRelation, number> = {
  peer: 62,
  a_produces_b: 78,
  b_produces_a: 78,
  a_controls_b: 52,
  b_controls_a: 52,
};

export const RELATION_TH: Record<PairRelation, string> = {
  peer: "ธาตุเดียวกัน แข่งกันเองก็ได้ ช่วยกันก็ดี",
  a_produces_b: "ฝ่ายแรกส่งพลังให้ฝ่ายหลัง",
  b_produces_a: "ฝ่ายหลังส่งพลังให้ฝ่ายแรก",
  a_controls_b: "ฝ่ายแรกคุมกรอบให้ฝ่ายหลัง",
  b_controls_a: "ฝ่ายหลังคุมกรอบให้ฝ่ายแรก",
};

/** How well a's surplus fills b's holes, expressed 0-100. */
function coverage(giver: Chart, taker: Chart): number {
  let need = 0;
  let met = 0;
  for (const e of WUXING) {
    const gap = Math.max(0, 2 - taker.element_count[e]);
    if (gap === 0) continue;
    need += gap;
    met += Math.min(gap, Math.max(0, giver.element_count[e] - 1));
  }
  if (need === 0) return 100;
  return Math.round((met / need) * 100);
}

export function computePairCompat(a: Chart, b: Chart): PairCompat {
  const relation = classifyPair(a, b);
  const dayMasterScore = RELATION_BASE[relation];

  const aCovers = coverage(a, b);
  const bCovers = coverage(b, a);
  const complement = Math.round((aCovers + bCovers) / 2);

  const ab = branchesOf(a);
  const bb = branchesOf(b);
  const interactions: BranchInteraction[] = [];
  let branchPoints = 0;
  const DIZHI_ZH = "子丑寅卯辰巳午未申酉戌亥";
  for (const x of ab) {
    for (const y of bb) {
      if (inPairs(SIX_HARMONY, x, y)) {
        branchPoints += 12;
        interactions.push({ kind: "harmony", a_branch: DIZHI_ZH[x], b_branch: DIZHI_ZH[y] });
      } else if (inPairs(SIX_CLASH, x, y)) {
        branchPoints -= 10;
        interactions.push({ kind: "clash", a_branch: DIZHI_ZH[x], b_branch: DIZHI_ZH[y] });
      } else {
        const trine = TRINE.find((t) => t.branches.includes(x) && t.branches.includes(y) && x !== y);
        if (trine) {
          branchPoints += 8;
          interactions.push({
            kind: "trine",
            a_branch: DIZHI_ZH[x],
            b_branch: DIZHI_ZH[y],
            element: trine.element,
          });
        }
      }
    }
  }
  const branches = Math.max(0, Math.min(100, 50 + branchPoints));

  // Opposite polarity day masters mesh; identical polarity duplicates the same move.
  const polarity = a.day_master.polarity === b.day_master.polarity ? 40 : 75;

  const score = Math.round(
    dayMasterScore * 0.34 + complement * 0.3 + branches * 0.24 + polarity * 0.12,
  );

  return {
    relation,
    score,
    components: { day_master: dayMasterScore, complement, branches, polarity },
    interactions,
    a_covers_b: aCovers,
    b_covers_a: bCovers,
    headline: headlineFor(relation, score),
  };
}

function headlineFor(relation: PairRelation, score: number): string {
  if (score >= 80) return "ล็อกกันแน่น ทีมนี้วิ่งได้เร็ว";
  if (score >= 68) return "เข้ากันดี เสริมกันมากกว่าชนกัน";
  if (score >= 55) return relation === "peer" ? "คล้ายกันเกินไปนิด แต่คุยกันรู้เรื่อง" : "ใช้ได้ ต้องแบ่งบทบาทให้ชัด";
  if (score >= 42) return "มีแรงเสียดทาน ต้องตกลงกติกากันก่อน";
  return "ชนกันเยอะ อย่าให้ทั้งคู่ถือพวงมาลัยพร้อมกัน";
}

export interface GraphSummary {
  nourish_chains: string[][];
  control_edges: { controller: string; controlled: string[] }[];
  peer_clusters: string[][];
}

export interface PartyAnalysis {
  pairs: { a: string; b: string; relation: PairRelation; score: number }[];
  graph_summary: GraphSummary;
  /** 0-100 overall party rating. */
  rating: number;
  element_coverage: Record<Element, number>;
  missing_elements: Element[];
  synergies: { key: string; title: string; detail: string }[];
  frictions: { key: string; title: string; detail: string }[];
  average_pair_score: number;
}

interface MemberChart {
  id: string;
  name: string;
  chart: Chart;
}

export function analyzeParty(
  members: MemberChart[],
  pairCompat: (a: MemberChart, b: MemberChart) => PairCompat,
): PartyAnalysis {
  const pairs: PartyAnalysis["pairs"] = [];
  const produces = new Map<string, string[]>();
  const controls = new Map<string, string[]>();
  const peers = new Map<string, Set<string>>();

  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const a = members[i];
      const b = members[j];
      const compat = pairCompat(a, b);
      pairs.push({ a: a.id, b: b.id, relation: compat.relation, score: compat.score });

      if (compat.relation === "a_produces_b") push(produces, a.id, b.id);
      if (compat.relation === "b_produces_a") push(produces, b.id, a.id);
      if (compat.relation === "a_controls_b") push(controls, a.id, b.id);
      if (compat.relation === "b_controls_a") push(controls, b.id, a.id);
      if (compat.relation === "peer") {
        if (!peers.has(a.id)) peers.set(a.id, new Set());
        if (!peers.has(b.id)) peers.set(b.id, new Set());
        peers.get(a.id)!.add(b.id);
        peers.get(b.id)!.add(a.id);
      }
    }
  }

  const element_coverage = { Wood: 0, Fire: 0, Earth: 0, Metal: 0, Water: 0 } as Record<
    Element,
    number
  >;
  for (const m of members) {
    for (const e of WUXING) element_coverage[e] += m.chart.element_count[e];
  }
  const missing_elements = WUXING.filter((e) => element_coverage[e] === 0);

  const average_pair_score = pairs.length
    ? Math.round(pairs.reduce((s, p) => s + p.score, 0) / pairs.length)
    : 0;

  const dmElements = new Set(members.map((m) => m.chart.day_master.element));
  const coverageBonus = Math.round(((5 - missing_elements.length) / 5) * 100);
  const varietyBonus = members.length > 1 ? Math.round((dmElements.size / members.length) * 100) : 100;

  const rating = members.length
    ? Math.round(average_pair_score * 0.55 + coverageBonus * 0.28 + varietyBonus * 0.17)
    : 0;

  const synergies: PartyAnalysis["synergies"] = [];
  const frictions: PartyAnalysis["frictions"] = [];

  const chains = longestChains(produces);
  if (chains.length && chains[0].length >= 3) {
    synergies.push({
      key: "nourish_chain",
      title: "สายส่งพลังต่อเนื่อง",
      detail: `พลังไหลต่อกัน ${chains[0].length} ทอด งานที่ต้องส่งไม้ต่อจะลื่นเป็นพิเศษ`,
    });
  }
  if (missing_elements.length === 0) {
    synergies.push({
      key: "full_spectrum",
      title: "ครบห้าธาตุ",
      detail: "ปาร์ตี้นี้มีครบทุกธาตุ ไม่มีมุมไหนที่ไม่มีคนคุม",
    });
  }
  if (dmElements.size === members.length && members.length >= 3) {
    synergies.push({
      key: "no_overlap",
      title: "ไม่มีใครทับบทกัน",
      detail: "ธาตุประจำวันไม่ซ้ำกันเลย แบ่งงานได้แทบไม่ต้องเถียง",
    });
  }
  for (const [controller, list] of controls) {
    if (list.length >= 2) {
      frictions.push({
        key: `control_${controller}`,
        title: "มีคนคุมหลายคนพร้อมกัน",
        detail: `มีสมาชิกหนึ่งคนที่กดธาตุของอีก ${list.length} คน ถ้าไม่ระวังจะกลายเป็นคอขวด`,
      });
    }
  }
  if (missing_elements.length >= 2) {
    frictions.push({
      key: "missing_elements",
      title: "ธาตุขาดหลายตัว",
      detail: `ปาร์ตี้ยังไม่มีธาตุ ${missing_elements.join(", ")} เลย หาสมาชิกมาเติมช่องนี้`,
    });
  }
  const worst = pairs.filter((p) => p.score < 45);
  if (worst.length) {
    frictions.push({
      key: "low_pairs",
      title: "มีคู่ที่แรงชนกัน",
      detail: `${worst.length} คู่ทำคะแนนต่ำกว่า 45 ควรแยกสายงานกัน`,
    });
  }

  return {
    pairs,
    graph_summary: {
      nourish_chains: chains,
      control_edges: [...controls].map(([controller, controlled]) => ({ controller, controlled })),
      peer_clusters: clusterPeers(peers),
    },
    rating,
    element_coverage,
    missing_elements,
    synergies,
    frictions,
    average_pair_score,
  };
}

function push(map: Map<string, string[]>, k: string, v: string) {
  if (!map.has(k)) map.set(k, []);
  map.get(k)!.push(v);
}

/** Longest simple paths through the "produces" edges, longest first. */
function longestChains(produces: Map<string, string[]>): string[][] {
  const chains: string[][] = [];
  const walk = (node: string, path: string[]) => {
    const next = (produces.get(node) ?? []).filter((n) => !path.includes(n));
    if (next.length === 0) {
      if (path.length >= 2) chains.push(path);
      return;
    }
    for (const n of next) walk(n, [...path, n]);
  };
  for (const start of produces.keys()) walk(start, [start]);
  chains.sort((a, b) => b.length - a.length);
  return chains.slice(0, 3);
}

function clusterPeers(peers: Map<string, Set<string>>): string[][] {
  const seen = new Set<string>();
  const clusters: string[][] = [];
  for (const start of peers.keys()) {
    if (seen.has(start)) continue;
    const stack = [start];
    const cluster: string[] = [];
    seen.add(start);
    while (stack.length) {
      const n = stack.pop()!;
      cluster.push(n);
      for (const m of peers.get(n) ?? []) {
        if (!seen.has(m)) {
          seen.add(m);
          stack.push(m);
        }
      }
    }
    if (cluster.length > 1) clusters.push(cluster);
  }
  return clusters;
}

export function elementDistance(a: Element, b: Element): number {
  return (ELEMENT_INDEX[b] - ELEMENT_INDEX[a] + 5) % 5;
}

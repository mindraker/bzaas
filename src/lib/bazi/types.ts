export type Element = "Wood" | "Fire" | "Earth" | "Metal" | "Water";
export type Polarity = "Yang" | "Yin";
export type PillarKey = "year" | "month" | "day" | "hour";

export interface Stem {
  index: number;
  zh: string;
  pinyin: string;
  element: Element;
  polarity: Polarity;
}

export interface Branch {
  index: number;
  zh: string;
  pinyin: string;
  animal: string;
  element: Element;
  polarity: Polarity;
}

export type Qi = "main" | "middle" | "residual";

export interface HiddenStem {
  zh: string;
  pinyin: string;
  element: Element;
  polarity: Polarity;
  /** Ten God of this hidden stem relative to the Day Master. */
  ten_god: string;
  qi: Qi;
}

export interface Pillar {
  ganzhi_zh: string;
  ganzhi_pinyin: string;
  stem: Stem;
  branch: Branch;
  hidden_stems: HiddenStem[];
  /** Null on the Day pillar: that stem is the Day Master itself. */
  stem_ten_god: string | null;
  /** Read off the branch's main qi. */
  branch_ten_god: string;
}

export interface LuckTheme {
  key: string;
  title: string;
  detail: string;
}

/** A branch interaction between a luck pillar and one of the four natal branches. */
export interface BranchHit {
  kind: "clash" | "harmony" | "trine" | "harm";
  luck_branch: string;
  natal_branch: string;
  natal_pillar: PillarKey;
  note: string;
}

export interface DaYunPillar {
  /** 0 is the pre-luck run on the Month pillar, from birth to the first decade. */
  index: number;
  start_age: number;
  end_age: number;
  start_year: number;
  start_month: number;
  end_year: number;
  ganzhi_zh: string;
  stem: Stem;
  branch: Branch;
  stem_element: Element;
  branch_element: Element;
  stem_ten_god: string;
  branch_ten_god: string;
  hidden_stems: HiddenStem[];
  current: boolean;
  theme: LuckTheme;
  hits: BranchHit[];
}

/** 流年 - the standing chart for one calendar year. */
export interface LiuNian {
  year: number;
  ganzhi_zh: string;
  stem: Stem;
  branch: Branch;
  stem_ten_god: string;
  branch_ten_god: string;
  hits: BranchHit[];
  headline: string;
  detail: string;
}

export interface ElementCount {
  Wood: number;
  Fire: number;
  Earth: number;
  Metal: number;
  Water: number;
}

/** Six game-facing stats, each 0-100. Derived, never authored. */
export interface Stats {
  vitality: number;
  wealth: number;
  authority: number;
  insight: number;
  expression: number;
  balance: number;
}

export interface Chart {
  input: { year: number; month: number; day: number; hour: number; minute: number };
  pillars: Record<PillarKey, Pillar>;
  day_master: Stem;
  element_count: ElementCount;
  ten_gods: Record<PillarKey, string | null>;
  warnings: string[];
  da_yun: DaYunPillar[];
  /** Derived presentation layer, still fully deterministic. */
  stats: Stats;
  liu_nian: LiuNian;
  life: LifeReport;
  strongest: Element;
  weakest: Element;
  missing: Element[];
  wealth_element: Element;
  authority_element: Element;
}

export interface PersonInput {
  id: string;
  name: string;
  birth_date: string;
  birth_time: string;
  gender: "male" | "female";
}

/** 十神 grouped into the five functional roles a reading actually talks about. */
export type GodRole = "self" | "output" | "wealth" | "authority" | "resource";

export interface LifeAspect {
  id: string;
  icon: string;
  label: string;
  verdict: string;
  detail: string;
  /** Chart facts this aspect was read from, shown so the claim is checkable. */
  evidence: string[];
  caveat?: string;
}

export interface LifeReport {
  partner: LifeAspect;
  children: LifeAspect;
  family: LifeAspect;
  character: LifeAspect;
  study: LifeAspect;
  health: LifeAspect;
  timing: LifeAspect;
  travel: LifeAspect;
}

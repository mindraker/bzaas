import type { Branch, Element, HiddenStem, Polarity, Stem } from "./types";

/** Wu Xing order used everywhere: index+1 = produces, index+2 = controls (mod 5). */
export const WUXING: Element[] = ["Wood", "Fire", "Earth", "Metal", "Water"];

export const ELEMENT_INDEX: Record<Element, number> = {
  Wood: 0,
  Fire: 1,
  Earth: 2,
  Metal: 3,
  Water: 4,
};

/** 天干 - 10 heavenly stems. Element repeats every two, polarity alternates. */
export const TIANGAN: Stem[] = [
  { index: 0, zh: "甲", pinyin: "Jia", element: "Wood", polarity: "Yang" },
  { index: 1, zh: "乙", pinyin: "Yi", element: "Wood", polarity: "Yin" },
  { index: 2, zh: "丙", pinyin: "Bing", element: "Fire", polarity: "Yang" },
  { index: 3, zh: "丁", pinyin: "Ding", element: "Fire", polarity: "Yin" },
  { index: 4, zh: "戊", pinyin: "Wu", element: "Earth", polarity: "Yang" },
  { index: 5, zh: "己", pinyin: "Ji", element: "Earth", polarity: "Yin" },
  { index: 6, zh: "庚", pinyin: "Geng", element: "Metal", polarity: "Yang" },
  { index: 7, zh: "辛", pinyin: "Xin", element: "Metal", polarity: "Yin" },
  { index: 8, zh: "壬", pinyin: "Ren", element: "Water", polarity: "Yang" },
  { index: 9, zh: "癸", pinyin: "Gui", element: "Water", polarity: "Yin" },
];

/** 地支 - 12 earthly branches. */
export const DIZHI: Branch[] = [
  { index: 0, zh: "子", pinyin: "Zi", animal: "Rat", element: "Water", polarity: "Yang" },
  { index: 1, zh: "丑", pinyin: "Chou", animal: "Ox", element: "Earth", polarity: "Yin" },
  { index: 2, zh: "寅", pinyin: "Yin", animal: "Tiger", element: "Wood", polarity: "Yang" },
  { index: 3, zh: "卯", pinyin: "Mao", animal: "Rabbit", element: "Wood", polarity: "Yin" },
  { index: 4, zh: "辰", pinyin: "Chen", animal: "Dragon", element: "Earth", polarity: "Yang" },
  { index: 5, zh: "巳", pinyin: "Si", animal: "Snake", element: "Fire", polarity: "Yin" },
  { index: 6, zh: "午", pinyin: "Wu", animal: "Horse", element: "Fire", polarity: "Yang" },
  { index: 7, zh: "未", pinyin: "Wei", animal: "Goat", element: "Earth", polarity: "Yin" },
  { index: 8, zh: "申", pinyin: "Shen", animal: "Monkey", element: "Metal", polarity: "Yang" },
  { index: 9, zh: "酉", pinyin: "You", animal: "Rooster", element: "Metal", polarity: "Yin" },
  { index: 10, zh: "戌", pinyin: "Xu", animal: "Dog", element: "Earth", polarity: "Yang" },
  { index: 11, zh: "亥", pinyin: "Hai", animal: "Pig", element: "Water", polarity: "Yin" },
];

/** 地支藏干 - branch index to stem indices, main qi first then residual qi. */
export const HIDDEN_STEMS: number[][] = [
  [9], // 子 Gui
  [5, 9, 7], // 丑 Ji, Gui, Xin
  [0, 2, 4], // 寅 Jia, Bing, Wu
  [1], // 卯 Yi
  [4, 1, 9], // 辰 Wu, Yi, Gui
  [2, 4, 6], // 巳 Bing, Wu, Geng
  [3, 5], // 午 Ding, Ji
  [5, 3, 1], // 未 Ji, Ding, Yi
  [6, 8, 4], // 申 Geng, Ren, Wu
  [7], // 酉 Xin
  [4, 7, 3], // 戌 Wu, Xin, Ding
  [8, 0], // 亥 Ren, Jia
];

export type Relation = "same" | "produces" | "produced_by" | "controls" | "controlled_by";

/** 十神 keyed by relation of the target stem to the Day Master, then polarity match. */
export const TEN_GODS: Record<Relation, { same: string; diff: string }> = {
  same: { same: "比肩", diff: "劫财" },
  produces: { same: "食神", diff: "伤官" },
  controls: { same: "偏财", diff: "正财" },
  controlled_by: { same: "七杀", diff: "正官" },
  produced_by: { same: "偏印", diff: "正印" },
};

export const TEN_GOD_TH: Record<string, string> = {
  比肩: "เพื่อนร่วมทาง",
  劫财: "คู่แข่งชิงทรัพย์",
  食神: "ดาวสร้างสรรค์",
  伤官: "ดาวแหกกฎ",
  偏财: "ทรัพย์ลอย",
  正财: "ทรัพย์มั่นคง",
  七杀: "ดาวกดดัน",
  正官: "ดาวตำแหน่ง",
  偏印: "ดาวปัญญาแฝง",
  正印: "ดาวอุปถัมภ์",
};

/** Relation of element b as seen from element a. */
export function relationOf(a: Element, b: Element): Relation {
  const ia = ELEMENT_INDEX[a];
  const ib = ELEMENT_INDEX[b];
  const d = (ib - ia + 5) % 5;
  if (d === 0) return "same";
  if (d === 1) return "produces"; // a produces b
  if (d === 2) return "controls"; // a controls b
  if (d === 3) return "controlled_by"; // b controls a
  return "produced_by"; // b produces a
}

export function tenGodFor(dayMaster: Stem, target: Stem): string {
  const rel = relationOf(dayMaster.element, target.element);
  const key = dayMaster.polarity === target.polarity ? "same" : "diff";
  return TEN_GODS[rel][key];
}

const QI_ORDER: ("main" | "middle" | "residual")[] = ["main", "middle", "residual"];

/** Hidden stems of a branch, main qi first, each scored against a Day Master. */
export function hiddenStemsOf(branchIndex: number, dayMaster: Stem): HiddenStem[] {
  return HIDDEN_STEMS[branchIndex].map((i, order) => ({
    zh: TIANGAN[i].zh,
    pinyin: TIANGAN[i].pinyin,
    element: TIANGAN[i].element,
    polarity: TIANGAN[i].polarity,
    ten_god: tenGodFor(dayMaster, TIANGAN[i]),
    qi: QI_ORDER[Math.min(order, 2)],
  }));
}

/** Wealth (財) is what the Day Master controls. Authority (官殺) is what controls it. */
export function wealthElement(dm: Element): Element {
  return WUXING[(ELEMENT_INDEX[dm] + 2) % 5];
}
export function authorityElement(dm: Element): Element {
  return WUXING[(ELEMENT_INDEX[dm] + 3) % 5];
}
export function resourceElement(dm: Element): Element {
  return WUXING[(ELEMENT_INDEX[dm] + 4) % 5];
}
export function outputElement(dm: Element): Element {
  return WUXING[(ELEMENT_INDEX[dm] + 1) % 5];
}

export function stemByZh(zh: string): Stem {
  const s = TIANGAN.find((t) => t.zh === zh);
  if (!s) throw new Error(`unknown stem: ${zh}`);
  return s;
}
export function branchByZh(zh: string): Branch {
  const b = DIZHI.find((d) => d.zh === zh);
  if (!b) throw new Error(`unknown branch: ${zh}`);
  return b;
}

export const POLARITY_TH: Record<Polarity, string> = { Yang: "หยาง", Yin: "หยิน" };
export const ELEMENT_TH: Record<Element, string> = {
  Wood: "ไม้",
  Fire: "ไฟ",
  Earth: "ดิน",
  Metal: "ทอง",
  Water: "น้ำ",
};

/** Which of the five functional roles a Ten God belongs to. */
export const GOD_ROLE: Record<string, "self" | "output" | "wealth" | "authority" | "resource"> = {
  比肩: "self",
  劫财: "self",
  食神: "output",
  伤官: "output",
  偏财: "wealth",
  正财: "wealth",
  七杀: "authority",
  正官: "authority",
  偏印: "resource",
  正印: "resource",
};

export const ROLE_TH: Record<string, string> = {
  self: "ตัวตน/พวกพ้อง",
  output: "การแสดงออก/ผลงาน",
  wealth: "ทรัพย์",
  authority: "อำนาจ/ตำแหน่ง",
  resource: "แรงหนุน/การเรียนรู้",
};

/** 六合 - branch harmonies. */
export const SIX_HARMONY: [number, number][] = [
  [0, 1],
  [2, 11],
  [3, 10],
  [4, 9],
  [5, 8],
  [6, 7],
];
/** 六冲 - branch clashes, the opposite pair on the twelve-branch wheel. */
export const SIX_CLASH: [number, number][] = [
  [0, 6],
  [1, 7],
  [2, 8],
  [3, 9],
  [4, 10],
  [5, 11],
];
/** 六害 - branch harms. */
export const SIX_HARM: [number, number][] = [
  [0, 7],
  [1, 6],
  [2, 5],
  [3, 4],
  [8, 11],
  [9, 10],
];
/** 三合 - the four trine groups, each pooling into one element. */
export const TRINE_GROUPS: { branches: number[]; element: Element }[] = [
  { branches: [8, 0, 4], element: "Water" },
  { branches: [11, 3, 7], element: "Wood" },
  { branches: [2, 6, 10], element: "Fire" },
  { branches: [5, 9, 1], element: "Metal" },
];

/**
 * 驛馬 Traveling Horse. Keyed by the trine group a branch belongs to; the horse is
 * the branch that opens the *next* season, which is why moves and journeys cluster
 * on it.
 */
export const TRAVELING_HORSE: Record<number, number> = {
  // 寅午戌 -> 申
  2: 8, 6: 8, 10: 8,
  // 申子辰 -> 寅
  8: 2, 0: 2, 4: 2,
  // 巳酉丑 -> 亥
  5: 11, 9: 11, 1: 11,
  // 亥卯未 -> 巳
  11: 5, 3: 5, 7: 5,
};

/**
 * Organ correspondences used by the classical health reading. These are traditional
 * associations, not a medical mapping, and the UI says so wherever they appear.
 */
export const ORGAN_TH: Record<Element, { excess: string; lack: string }> = {
  Wood: { excess: "ตับ เอ็น และดวงตา", lack: "ตับและความยืดหยุ่นของเอ็น" },
  Fire: { excess: "หัวใจ ลำไส้เล็ก และการนอน", lack: "หัวใจและระบบไหลเวียน" },
  Earth: { excess: "ม้าม กระเพาะ และระบบย่อย", lack: "ม้ามและการดูดซึม" },
  Metal: { excess: "ปอด ลำไส้ใหญ่ และผิวหนัง", lack: "ปอดและทางเดินหายใจ" },
  Water: { excess: "ไต กระเพาะปัสสาวะ และกระดูก", lack: "ไตและพลังสำรอง" },
};

export const ANIMAL_TH: Record<string, string> = {
  Rat: "ชวด",
  Ox: "ฉลู",
  Tiger: "ขาล",
  Rabbit: "เถาะ",
  Dragon: "มะโรง",
  Snake: "มะเส็ง",
  Horse: "มะเมีย",
  Goat: "มะแม",
  Monkey: "วอก",
  Rooster: "ระกา",
  Dog: "จอ",
  Pig: "กุน",
};

export function inPairList(pairs: [number, number][], a: number, b: number): boolean {
  return pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export function trineOf(a: number, b: number) {
  if (a === b) return undefined;
  return TRINE_GROUPS.find((t) => t.branches.includes(a) && t.branches.includes(b));
}

import type { Element } from "./types";

/** Day-master stem to the sprite sliced out of bazi-characters.png. */
export const SPRITE_BY_STEM: Record<string, string> = {
  甲: "jia",
  乙: "yi",
  丙: "bing",
  丁: "ding",
  戊: "wu",
  己: "ji",
  庚: "geng",
  辛: "xin",
  壬: "ren",
  癸: "gui",
};

export const TRAITS_BY_STEM: Record<string, string[]> = {
  甲: ["Growth", "Leadership", "Vision"],
  乙: ["Adaptability", "Kindness", "Connection"],
  丙: ["Passion", "Drive", "Influence"],
  丁: ["Warmth", "Empathy", "Inspiration"],
  戊: ["Stability", "Responsibility", "Support"],
  己: ["Nurture", "Service", "Practicality"],
  庚: ["Discipline", "Clarity", "Decisiveness"],
  辛: ["Refinement", "Precision", "Beauty"],
  壬: ["Intelligence", "Flexibility", "Possibility"],
  癸: ["Insight", "Intuition", "Compassion"],
};

/** Job-class flavour so the roster reads like a party screen, not a spreadsheet. */
export const CLASS_BY_STEM: Record<string, string> = {
  甲: "WARDEN",
  乙: "DRUID",
  丙: "CRUSADER",
  丁: "WHITE MAGE",
  戊: "GUARDIAN",
  己: "GEOMANCER",
  庚: "TEMPLAR",
  辛: "BLADEDANCER",
  壬: "ARCHMAGE",
  癸: "ORACLE",
};

/** The ten classes in stem order, for a filter control that never reshuffles. */
export const ALL_CLASSES: string[] = Object.values(CLASS_BY_STEM);

export function spriteUrl(stemZh: string): string {
  return `/sprites/${SPRITE_BY_STEM[stemZh] ?? "jia"}.png`;
}

export const ELEMENT_COLOR: Record<Element, string> = {
  Wood: "var(--el-wood)",
  Fire: "var(--el-fire)",
  Earth: "var(--el-earth)",
  Metal: "var(--el-metal)",
  Water: "var(--el-water)",
};

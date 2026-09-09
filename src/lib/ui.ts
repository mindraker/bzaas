import type { Chart, Element } from "./bazi/types";

/** The chart minus `input`, which carries the birth date and time. */
export type PublicChart = Omit<Chart, "input">;

/** The two places a card can be dropped. A person always lives in the roster;
 *  party membership is a separate, many-to-many relation. */
export type Zone = "roster" | "party";

export interface PersonView {
  id: string;
  name: string;
  gender: "male" | "female";
  position: number;
  chart_hash: string;
  chart: PublicChart;
  created_at: number;
  /** Who added this character to the shared roster. */
  created_by: string | null;
  created_by_name: string | null;
}

/** The five-element glyph. Every colored element mark carries it, so identity is
 *  never color alone. */
export const ELEMENT_GLYPH: Record<Element, string> = {
  Wood: "木",
  Fire: "火",
  Earth: "土",
  Metal: "金",
  Water: "水",
};

export const ELEMENT_LABEL: Record<Element, string> = {
  Wood: "WOOD",
  Fire: "FIRE",
  Earth: "EARTH",
  Metal: "METAL",
  Water: "WATER",
};

export const ELEMENT_HEX: Record<Element, string> = {
  Wood: "#35c47a",
  Fire: "#f04a35",
  Earth: "#f2b83f",
  Metal: "#aeb6f5",
  Water: "#2a74e6",
};

export const STAT_AXES = [
  { key: "vitality", short: "VIT", label: "พลังตัวตน" },
  { key: "wealth", short: "WEA", label: "สายทรัพย์" },
  { key: "authority", short: "AUT", label: "สายอำนาจ" },
  { key: "insight", short: "INS", label: "สายปัญญา" },
  { key: "expression", short: "EXP", label: "สายแสดงออก" },
  { key: "balance", short: "BAL", label: "ความสมดุล" },
] as const;

export const ZONE_TITLE: Record<Zone, string> = {
  roster: "ROSTER",
  party: "PARTY",
};

export interface PartyView {
  id: string;
  name: string;
  position: number;
  created_at: number;
  updated_at: number;
  member_ids: string[];
}

export const PARTY_LIMIT = 6;

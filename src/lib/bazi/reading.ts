import { ELEMENT_TH, POLARITY_TH, TEN_GOD_TH } from "./tables";
import type { Chart, Element } from "./types";

/**
 * Section 4 of the spec: phrasing only. This module takes chart facts and words them.
 * It never recomputes, overrides, or invents a chart fact.
 */

export interface ReadingSection {
  id: string;
  label: string;
  hook: string;
  fact: string;
  meaning: string;
  caveat?: string;
}

export interface Reading {
  archetype: string;
  tagline: string;
  sections: ReadingSection[];
  disclaimer: string;
  source: "template" | "llm";
}

/** Swappable tone config. Change wording here without touching the engine. */
export const TONE = {
  disclaimer:
    "อ่านจากสำนักปาจื่อสายเสาวัน เป็นหนึ่งเทคนิคในหลายสำนัก ใช้เป็นมุมมอง ไม่ใช่คำพิพากษา",
  archetypes: {
    甲: "ต้นไม้ใหญ่ ยืนตรงไม่ยอมโค้ง",
    乙: "เถาวัลย์ ยืดหยุ่นแต่ไม่ยอมขาด",
    丙: "ดวงอาทิตย์ สว่างจนคนอื่นเห็น",
    丁: "เปลวเทียน อุ่นแต่ไม่แสบตา",
    戊: "ภูเขา ใครมาพิงก็ไม่ล้ม",
    己: "ผืนดิน ปลูกอะไรก็ขึ้น",
    庚: "เหล็กดิบ ตรงจนบางทีบาด",
    辛: "อัญมณี เนี้ยบและเลือกมาก",
    壬: "มหาสมุทร ไหลไปได้ทุกทาง",
    癸: "หยดน้ำค้าง เงียบแต่ซึมลึก",
  } as Record<string, string>,
} as const;

const STRENGTHEN: Record<Element, { nudge: string; color: string; direction: string }> = {
  Water: { nudge: "พักให้พอ อ่านเยอะ ๆ หาที่ปรึกษาที่นิ่งกว่าเรา", color: "ดำ น้ำเงินเข้ม", direction: "เหนือ" },
  Wood: { nudge: "หาอะไรใหม่ทำ เรียนสกิลเพิ่ม อย่ายึดแผนเดิมแน่นไป", color: "เขียว", direction: "ตะวันออก" },
  Fire: { nudge: "ปล่อยของออกมาบ้าง โชว์งาน พูดให้คนเห็น", color: "แดง ส้ม", direction: "ใต้" },
  Earth: { nudge: "สร้างกิจวัตร เก็บเงินให้เป็นระบบ อย่าเปลี่ยนแผนรายวัน", color: "น้ำตาล เหลือง", direction: "กลาง" },
  Metal: { nudge: "วางกติกา ทำตามระบบ ตัดสิ่งที่ไม่จำเป็นทิ้ง", color: "ขาว ทอง", direction: "ตะวันตก" },
};

const ELEMENT_JOB: Record<Element, string> = {
  Wood: "งานที่ต้องบุกเบิกและโตต่อ",
  Fire: "งานที่ต้องออกหน้าและสื่อสาร",
  Earth: "งานที่ต้องดูแลระบบและคน",
  Metal: "งานที่ต้องแม่นและมีมาตรฐาน",
  Water: "งานที่ต้องคิดล่วงหน้าและอ่านเกม",
};

export function buildReading(chart: Chart, name: string): Reading {
  const dm = chart.day_master;
  const archetype = TONE.archetypes[dm.zh] ?? "ธาตุประจำวัน";
  const who = name || "คนนี้";

  const sections: ReadingSection[] = [];

  sections.push({
    id: "core",
    label: "แกนของคุณ",
    hook: `${who} เป็น${archetype} 🌱`,
    fact: `ธาตุประจำวันคือ ${dm.zh} (${dm.pinyin}) ธาตุ${ELEMENT_TH[dm.element]} ขั้ว${POLARITY_TH[dm.polarity]} ในดวงมีธาตุ${ELEMENT_TH[chart.strongest]}เยอะที่สุด`,
    meaning: `เวลาต้องตัดสินใจเร็ว ๆ ${who} จะกลับไปใช้โหมด${ELEMENT_TH[dm.element]}เสมอ รู้ตัวไว้จะได้เลือกงานที่ไม่ต้องฝืน`,
  });

  const partner = chart.life.partner;
  const family = chart.life.family;
  sections.push({
    id: "relationships",
    label: "เคมีนอกเรื่องงาน",
    hook: `นอกจากเรื่องงาน ${who} มีจังหวะความสัมพันธ์แบบนี้ 💞`,
    fact: `${partner.label}: ${partner.verdict} · ${family.label}: ${family.verdict}`,
    meaning: `${partner.detail} ${family.detail}`,
  });

  const wealthCount = chart.element_count[chart.wealth_element];
  sections.push({
    id: "money",
    label: "เรื่องเงิน",
    hook: wealthCount >= 3 ? "เงินมาหาง่ายกว่าที่คิด 💰" : wealthCount === 0 ? "เงินไม่ได้ลอยมาเอง โห ต้องไปหยิบเอง 💰" : "เงินมาแบบต้องออกแรง 💰",
    fact: `ธาตุทรัพย์ของ${who}คือ${ELEMENT_TH[chart.wealth_element]} ในดวงมีอยู่ ${wealthCount} ตัวจาก 8`,
    meaning:
      wealthCount >= 3
        ? "ช่องทางรายได้เปิดหลายทาง ปัญหาคือเลือกไม่ถูกมากกว่า ตัดให้เหลือสองทางแล้วลงแรงจริง"
        : wealthCount === 0
          ? `ต้องสร้างช่องทางเอง อย่ารอโอกาสเดินมา เริ่มจาก${ELEMENT_JOB[chart.wealth_element]}`
          : "รายได้มาแน่แต่มาเป็นก้อน ๆ ควรกันสำรองไว้ช่วงที่ยังไม่เข้า",
  });

  const authCount = chart.element_count[chart.authority_element];
  const dayGod = chart.ten_gods.month;
  sections.push({
    id: "career",
    label: "งานและตำแหน่ง",
    hook: authCount >= 2 ? "มีที่ทางในระบบชัดเจน 💼" : "ไม่ค่อยชอบให้ใครมาคุม 💼",
    fact: `ธาตุอำนาจคือ${ELEMENT_TH[chart.authority_element]} มี ${authCount} ตัว เสาเดือนออกดาว${dayGod ?? "-"}${dayGod ? ` (${TEN_GOD_TH[dayGod] ?? ""})` : ""}`,
    meaning:
      authCount >= 2
        ? "ทำงานในองค์กรที่มีลำดับขั้นแล้วไปได้ดี เพราะกติกาชัดทำให้ไม่ต้องเดา"
        : `เหมาะกับงานที่วัดผลจากผลงานมากกว่าจากตำแหน่ง ${ELEMENT_JOB[chart.day_master.element]}คือทางที่ไม่ต้องฝืน`,
    caveat: authCount === 0 ? "ธาตุอำนาจไม่มีเลย ไม่ได้แปลว่าไม่รุ่ง แปลว่าต้องสร้างกรอบให้ตัวเอง" : undefined,
  });

  const target = chart.missing[0] ?? chart.weakest;
  const s = STRENGTHEN[target];
  sections.push({
    id: "strengthen",
    label: "สิ่งที่ควรเติม",
    hook: `ช่องที่ยังโหว่คือธาตุ${ELEMENT_TH[target]} 🔥`,
    fact: `ในดวงมีธาตุ${ELEMENT_TH[target]}อยู่ ${chart.element_count[target]} ตัว น้อยที่สุดในห้าธาตุ`,
    meaning: `${s.nudge} สีที่ช่วยหนุนคือ ${s.color} ทิศ${s.direction}`,
  });

  const current = chart.da_yun.find((d) => d.current);
  if (current) {
    sections.push({
      id: "luck",
      label: "รอบโชคตอนนี้",
      hook: "ทศวรรษนี้ลมพัดมาทางไหน 🌊",
      fact: `อยู่ต้าอวิ้น ${current.ganzhi_zh} เริ่มอายุ ${current.start_age} ปี (ค.ศ. ${current.start_year}) ธาตุบน${ELEMENT_TH[current.stem_element]} ธาตุล่าง${ELEMENT_TH[current.branch_element]}`,
      meaning: `สิบปีนี้เรื่อง${ELEMENT_JOB[current.stem_element]}จะเด่นกว่าปกติ วางแผนยาวได้เลย`,
    });
  }

  return {
    archetype,
    tagline: `${dm.zh}${dm.pinyin} · ${ELEMENT_TH[dm.element]}${POLARITY_TH[dm.polarity]}`,
    sections,
    disclaimer: TONE.disclaimer,
    source: "template",
  };
}

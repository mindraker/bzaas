import { z } from "zod";
import type { Chart } from "../bazi/types";
import type { PartyAnalysis } from "../bazi/relations";
import { ELEMENT_TH } from "../bazi/tables";

/**
 * Every prompt below receives already-computed facts and is told, in the system
 * prompt, that it may not change them. The chart numbers never come from the model.
 */

export const READING_SYSTEM = `คุณคือนักเขียนคำอ่านดวงปาจื่อสำหรับแอป BZAAS

กติกาที่ห้ามฝ่าฝืน:
- ตัวเลขและข้อมูลดวงทั้งหมดคำนวณมาแล้ว ห้ามคำนวณใหม่ ห้ามแก้ ห้ามเพิ่มเสาหรือธาตุที่ไม่ได้ให้มา
- หน้าที่ของคุณคือ "เรียบเรียงถ้อยคำ" เท่านั้น
- โทน Gen Z ไทย ประโยคสั้น กระชับ ใช้คำลงท้ายแบบพูดจริง (มา โห จริง เลย) อีโมจิใช้เน้นไม่ใช่ประดับ
- แต่ละหัวข้อเรียงแบบ: ประโยคเปิดสะดุด แล้วข้อเท็จจริงแบบตรงไปตรงมา แล้วมันแปลว่าอะไรกับชีวิตประจำวัน
- ห้ามพูดว่าแม่นยำ 100% ให้ทิ้งท้ายว่าเป็นเทคนิคของสำนักหนึ่ง (แค่ครั้งเดียวต่อหนึ่งคำอ่าน ไม่ใช่ทุกหัวข้อ)
- ห้ามใช้เครื่องหมาย em dash`;

export const ReadingSchema = z.object({
  archetype: z.string().describe("ฉายาสั้น ๆ ของธาตุประจำวันคนนี้ ไม่เกิน 8 คำ"),
  tagline: z.string().describe("หนึ่งบรรทัดสรุปคาแรกเตอร์ ไม่เกิน 12 คำ"),
  sections: z
    .array(
      z.object({
        id: z.enum(["core", "money", "career", "strengthen", "luck"]),
        label: z.string(),
        hook: z.string(),
        fact: z.string(),
        meaning: z.string(),
        caveat: z.string(),
      }),
    )
    .describe("ห้าหัวข้อตามลำดับ core, money, career, strengthen, luck"),
  disclaimer: z.string(),
});

export function readingPrompt(chart: Chart, name: string): string {
  return [
    `ชื่อ: ${name || "ไม่ระบุ"}`,
    `ธาตุประจำวัน (Day Master): ${chart.day_master.zh} ${chart.day_master.pinyin} ธาตุ${ELEMENT_TH[chart.day_master.element]} ขั้ว${chart.day_master.polarity}`,
    `สี่เสา: ปี ${chart.pillars.year.ganzhi_zh} / เดือน ${chart.pillars.month.ganzhi_zh} / วัน ${chart.pillars.day.ganzhi_zh} / ชั่วโมง ${chart.pillars.hour.ganzhi_zh}`,
    `นับธาตุ (8 ตัวอักษร): ${JSON.stringify(chart.element_count)}`,
    `สิบเทพ: ${JSON.stringify(chart.ten_gods)}`,
    `ธาตุทรัพย์: ${chart.wealth_element} · ธาตุอำนาจ: ${chart.authority_element}`,
    `ธาตุเด่น: ${chart.strongest} · ธาตุอ่อน: ${chart.weakest} · ธาตุที่ขาด: ${chart.missing.join(", ") || "ไม่มี"}`,
    `ค่าพลัง: ${JSON.stringify(chart.stats)}`,
    `ต้าอวิ้นรอบปัจจุบัน: ${(() => {
      const c = chart.da_yun.find((d) => d.current);
      return c
        ? `${c.ganzhi_zh} อายุ ${c.start_age}-${c.end_age} (ปี ${c.start_year}-${c.end_year}) ลำต้นดาว ${c.stem_ten_god} กิ่งดาว ${c.branch_ten_god} ธีม ${c.theme.title}`
        : "ยังไม่เข้ารอบแรก";
    })()}`,
    `ปีนี้ (流年): ${chart.liu_nian.ganzhi_zh} ${chart.liu_nian.year} ลำต้นดาว ${chart.liu_nian.stem_ten_god} กิ่งดาว ${chart.liu_nian.branch_ten_god} · ${chart.liu_nian.headline}`,
    `สรุปด้านอื่นที่คำนวณไว้แล้ว (ห้ามขัดแย้ง): ${(
      ["partner", "children", "family", "study", "health", "travel"] as const
    )
      .map((k) => `${chart.life[k].label}: ${chart.life[k].verdict}`)
      .join(" | ")}`,
    chart.warnings.length ? `ข้อควรระวัง: ${chart.warnings.join(" / ")}` : "",
    "",
    "เขียนคำอ่านห้าหัวข้อจากข้อมูลข้างบน ถ้าหัวข้อไหนไม่มีคำเตือนให้ใส่ caveat เป็นสตริงว่าง",
  ]
    .filter(Boolean)
    .join("\n");
}

export const PARTY_SYSTEM = `คุณคือนักวางทีมที่อ่านดวงปาจื่อเป็น กำลังบรีฟปาร์ตี้ให้แอป BZAAS

กติกาที่ห้ามฝ่าฝืน:
- คะแนน ความสัมพันธ์ระหว่างคู่ และการนับธาตุ คำนวณมาแล้วทั้งหมด ห้ามเปลี่ยนตัวเลข
- หน้าที่คุณคือตีความว่าโครงสร้างทีมแบบนี้ทำงานร่วมกันยังไง ใครควรทำอะไร และจุดไหนจะพัง
- อ้างถึงคนด้วยชื่อที่ให้มาเสมอ ห้ามสมมติชื่อใหม่
- โทน Gen Z ไทย ตรงไปตรงมา เหมือนโค้ชที่พูดจริง ไม่ใช่โฆษณา
- ห้ามใช้เครื่องหมาย em dash`;

export const PartyBriefSchema = z.object({
  title: z.string().describe("ชื่อปาร์ตี้แบบเกม RPG ไม่เกิน 6 คำ"),
  verdict: z.string().describe("สองถึงสามประโยคว่าทีมนี้เป็นทีมแบบไหน"),
  roles: z
    .array(
      z.object({
        person: z.string().describe("ชื่อสมาชิกตามที่ให้มา"),
        role: z.string().describe("บทบาทในทีมแบบสั้น เช่น หัวหอก, กองหลัง, คนคุมจังหวะ"),
        why: z.string().describe("หนึ่งประโยคว่าทำไมถึงเหมาะบทนี้ อ้างธาตุหรือคะแนน"),
      }),
    )
    .describe("หนึ่งรายการต่อสมาชิกหนึ่งคน"),
  synergy_notes: z.array(z.string()).describe("จุดแข็งของทีม 2-3 ข้อ"),
  watch_outs: z.array(z.string()).describe("จุดที่ต้องระวัง 1-3 ข้อ"),
  next_pick: z.string().describe("ควรเติมคนแบบไหนเข้าทีมต่อ หนึ่งประโยค"),
});

export function partyPrompt(
  members: { name: string; chart: Chart }[],
  analysis: PartyAnalysis,
  pairLines: string[],
): string {
  return [
    `สมาชิก ${members.length} คน`,
    ...members.map(
      (m, i) =>
        `${i + 1}. ${m.name} - ธาตุประจำวัน ${m.chart.day_master.zh} (${ELEMENT_TH[m.chart.day_master.element]}${m.chart.day_master.polarity}) นับธาตุ ${JSON.stringify(m.chart.element_count)} ค่าพลัง ${JSON.stringify(m.chart.stats)}`,
    ),
    "",
    "ผลวิเคราะห์รายคู่ (คำนวณแล้ว):",
    ...pairLines,
    "",
    `คะแนนรวมปาร์ตี้: ${analysis.rating}/100 · คะแนนคู่เฉลี่ย: ${analysis.average_pair_score}`,
    `ธาตุรวมทั้งทีม: ${JSON.stringify(analysis.element_coverage)}`,
    `ธาตุที่ทีมยังขาด: ${analysis.missing_elements.join(", ") || "ไม่ขาดเลย"}`,
    `จุดแข็งที่ระบบจับได้: ${analysis.synergies.map((s) => s.title).join(", ") || "ไม่มี"}`,
    `จุดเสี่ยงที่ระบบจับได้: ${analysis.frictions.map((f) => f.title).join(", ") || "ไม่มี"}`,
    "",
    "เขียนบรีฟปาร์ตี้จากข้อมูลข้างบน",
  ].join("\n");
}

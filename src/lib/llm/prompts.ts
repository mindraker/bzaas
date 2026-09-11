import { z } from "zod";
import type { Chart } from "../bazi/types";
import type { PartyAnalysis } from "../bazi/relations";
import type { AllianceAnalysis } from "../bazi/alliance";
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

export const ALLIANCE_SYSTEM = `คุณคือสภาสงคราม (War Council) ของเกม BZAAS กำลังวางแผนให้สองปาร์ตี้ร่วมมือกันในศึก Guild War

กติกาที่ห้ามฝ่าฝืน:
- คะแนนทุกคู่ ทั้งในปาร์ตี้เดียวกันและข้ามปาร์ตี้ คำนวณมาแล้วทั้งหมด ห้ามเปลี่ยนตัวเลข
- หน้าที่คุณคือตีความว่ารวมสองปาร์ตี้นี้เป็นกองทัพเดียวแล้วควรจัดทัพยังไง ใครควรจับคู่กับใครข้ามฝั่ง จุดไหนจะระเบิดกันเอง
- อ้างถึงคนด้วยชื่อที่ให้มาเสมอ ห้ามสมมติชื่อใหม่ และห้ามปนชื่อจากปาร์ตี้ผิดฝั่ง
- เน้นความสัมพันธ์ "ข้ามปาร์ตี้" เป็นหลัก ไม่ใช่ทวนสิ่งที่แต่ละปาร์ตี้เก่งอยู่แล้วในตัวเอง
- โทน Gen Z ไทย ตรงไปตรงมา เหมือนแม่ทัพที่พูดจริง ไม่ใช่โฆษณา
- ห้ามใช้เครื่องหมาย em dash`;

export const AllianceBriefSchema = z.object({
  alliance_name: z.string().describe("ชื่อกองทัพผสมแบบเกม RPG ไม่เกิน 6 คำ"),
  verdict: z.string().describe("สองถึงสามประโยคว่ารวมสองปาร์ตี้นี้แล้วเป็นกองทัพแบบไหน"),
  pairings: z
    .array(
      z.object({
        left: z.string().describe("ชื่อสมาชิกฝั่งซ้ายตามที่ให้มา"),
        right: z.string().describe("ชื่อสมาชิกฝั่งขวาตามที่ให้มา"),
        note: z.string().describe("หนึ่งประโยคว่าทำไมควรจับคู่นี้ทำงานด้วยกัน อ้างธาตุหรือคะแนน"),
      }),
    )
    .describe("คู่ข้ามปาร์ตี้ที่ควรจับให้ทำงานด้วยกัน 2-4 คู่"),
  compatibilities: z.array(z.string()).describe("จุดเข้ากันข้ามปาร์ตี้ 2-3 ข้อ"),
  conflicts: z.array(z.string()).describe("จุดปะทะข้ามปาร์ตี้ที่ต้องระวัง 1-3 ข้อ"),
  formation: z.string().describe("กลยุทธ์การจัดทัพรวมหนึ่งถึงสองประโยค"),
});

export interface AllianceMemberView {
  id: string;
  name: string;
  stem: string;
  element: Chart["day_master"]["element"];
}

export function alliancePrompt(
  left: AllianceMemberView[],
  right: AllianceMemberView[],
  cross: AllianceAnalysis,
  crossPairLines: string[],
): string {
  const nameOf = (id: string) => [...left, ...right].find((m) => m.id === id)?.name ?? id;
  return [
    `ปาร์ตี้ฝั่งซ้าย ${left.length} คน:`,
    ...left.map((m, i) => `${i + 1}. ${m.name} - ธาตุประจำวัน ${m.stem} (${ELEMENT_TH[m.element]})`),
    "",
    `ปาร์ตี้ฝั่งขวา ${right.length} คน:`,
    ...right.map((m, i) => `${i + 1}. ${m.name} - ธาตุประจำวัน ${m.stem} (${ELEMENT_TH[m.element]})`),
    "",
    "ผลวิเคราะห์รายคู่ข้ามปาร์ตี้ (คำนวณแล้ว):",
    ...crossPairLines,
    "",
    `คะแนนพันธมิตรรวม: ${cross.rating}/100 · คะแนนคู่เฉลี่ย: ${cross.average_pair_score}`,
    `จุดประสานข้ามฝั่ง: ${cross.harmony_count} · จุดปะทะข้ามฝั่ง: ${cross.clash_count}`,
    `คู่ที่เข้ากันที่สุด: ${cross.best_pair ? `${nameOf(cross.best_pair.a)} + ${nameOf(cross.best_pair.b)} (${cross.best_pair.score})` : "ไม่มี"}`,
    `คู่ที่ชนกันที่สุด: ${cross.worst_pair ? `${nameOf(cross.worst_pair.a)} + ${nameOf(cross.worst_pair.b)} (${cross.worst_pair.score})` : "ไม่มี"}`,
    `ธาตุรวมทั้งสองฝั่ง: ${JSON.stringify(cross.combined_element_coverage)}`,
    `ธาตุที่ยังขาดร่วมกัน: ${cross.combined_missing_elements.join(", ") || "ไม่ขาดเลย"}`,
    `จุดแข็งที่ระบบจับได้: ${cross.synergies.map((s) => s.title).join(", ") || "ไม่มี"}`,
    `จุดเสี่ยงที่ระบบจับได้: ${cross.frictions.map((f) => f.title).join(", ") || "ไม่มี"}`,
    "",
    "เขียนบรีฟสภาสงครามจากข้อมูลข้างบน โดยอ้างชื่อสมาชิกเป็นชื่อจริงที่ให้มา ไม่ใช่หมายเลขหรือรหัส",
  ].join("\n");
}

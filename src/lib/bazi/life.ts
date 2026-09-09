import {
  ELEMENT_TH,
  GOD_ROLE,
  ORGAN_TH,
  TEN_GOD_TH,
  TRAVELING_HORSE,
  WUXING,
  authorityElement,
  outputElement,
  resourceElement,
  wealthElement,
  DIZHI,
} from "./tables";
import type {
  Chart,
  DaYunPillar,
  Element,
  LifeAspect,
  LifeReport,
  PillarKey,
} from "./types";

/**
 * Section 5 of the add-on brief. Every aspect below is a pure read of chart facts
 * that are already computed, and every one carries the evidence it was read from,
 * so a claim on screen can be traced back to a pillar or a count.
 */

type ChartCore = Omit<Chart, "life">;

const PILLAR_TH: Record<PillarKey, string> = {
  year: "เสาปี",
  month: "เสาเดือน",
  day: "เสาวัน",
  hour: "เสายาม",
};

/** Counts every appearance of a functional role across stems and hidden stems. */
function roleCount(chart: ChartCore, role: string): number {
  let n = 0;
  for (const key of ["year", "month", "day", "hour"] as PillarKey[]) {
    const p = chart.pillars[key];
    if (p.stem_ten_god && GOD_ROLE[p.stem_ten_god] === role) n += 1;
    for (const h of p.hidden_stems) {
      if (GOD_ROLE[h.ten_god] === role) n += h.qi === "main" ? 1 : 0.5;
    }
  }
  return Math.round(n * 2) / 2;
}

function gods(chart: ChartCore, role: string): string[] {
  const found = new Set<string>();
  for (const key of ["year", "month", "day", "hour"] as PillarKey[]) {
    const p = chart.pillars[key];
    if (p.stem_ten_god && GOD_ROLE[p.stem_ten_god] === role) found.add(p.stem_ten_god);
    for (const h of p.hidden_stems) if (GOD_ROLE[h.ten_god] === role) found.add(h.ten_god);
  }
  return [...found];
}

function whereRole(chart: ChartCore, role: string): PillarKey[] {
  const out: PillarKey[] = [];
  for (const key of ["year", "month", "day", "hour"] as PillarKey[]) {
    const p = chart.pillars[key];
    const onStem = p.stem_ten_god && GOD_ROLE[p.stem_ten_god] === role;
    const onBranch = p.hidden_stems.some((h) => h.qi === "main" && GOD_ROLE[h.ten_god] === role);
    if (onStem || onBranch) out.push(key);
  }
  return out;
}

function strengthWord(n: number): string {
  if (n >= 3) return "แรงมาก";
  if (n >= 2) return "แรง";
  if (n >= 1) return "พอมี";
  if (n > 0) return "มีแค่แฝง";
  return "ไม่มีเลยในผัง";
}

/** The decades where a given role shows up on the luck pillar's stem or main qi. */
function decadesFor(daYun: DaYunPillar[], role: string): DaYunPillar[] {
  return daYun.filter(
    (d) => GOD_ROLE[d.stem_ten_god] === role || GOD_ROLE[d.branch_ten_god] === role,
  );
}

function decadeLabel(d: DaYunPillar): string {
  return `${d.start_age}-${d.end_age} ปี (${d.ganzhi_zh}, ${d.start_year})`;
}

function partnerAspect(chart: ChartCore, gender: "male" | "female"): LifeAspect {
  // Classical rule: a man reads his partner through 財, a woman through 官殺.
  const role = gender === "male" ? "wealth" : "authority";
  const element = gender === "male" ? chart.wealth_element : chart.authority_element;
  const label = gender === "male" ? "ดาวคู่ครองคือธาตุทรัพย์ (財)" : "ดาวคู่ครองคือธาตุอำนาจ (官殺)";
  const n = roleCount(chart, role);
  const spots = whereRole(chart, role);
  const decades = decadesFor(chart.da_yun, role);

  // The Day branch is the spouse palace; a clash there is the classic warning.
  const dayBranch = chart.pillars.day.branch;
  const clashDecades = chart.da_yun.filter((d) =>
    d.hits.some((h) => h.kind === "clash" && h.natal_pillar === "day"),
  );

  const verdict =
    n === 0
      ? "ดาวคู่ไม่ขึ้นบนผัง ความสัมพันธ์มักมาตอนที่ไม่ได้ตั้งใจหา"
      : n >= 3
        ? "ดาวคู่แรงมาก คนเข้าหาง่าย แต่ต้องเลือกให้เป็น"
        : "ดาวคู่มีกำลังพอตัว ความสัมพันธ์มาแบบค่อยเป็นค่อยไป";

  const detail = [
    n === 0
      ? `ในผังไม่มีธาตุ${ELEMENT_TH[element]}บนลำต้นเลย แปลว่าเรื่องคู่ไม่ใช่ธีมที่ผังผลักดันเอง ต้องเป็นฝ่ายเปิดโอกาสเอง`
      : `ธาตุ${ELEMENT_TH[element]}ปรากฏที่${spots.map((s) => PILLAR_TH[s]).join(" ")} ${strengthWord(n)}`,
    decades.length
      ? `ทศวรรษที่ดาวคู่เด่นที่สุดคือ ${decades.slice(0, 3).map(decadeLabel).join(" · ")}`
      : "ไม่มีทศวรรษไหนที่ดาวคู่ขึ้นเด่นเป็นพิเศษ",
    clashDecades.length
      ? `ช่วงที่เรือนคู่ (${dayBranch.zh}) โดนชน: ${clashDecades.map((d) => `${d.start_age}-${d.end_age} ปี`).join(", ")} ช่วงนี้ความสัมพันธ์สะดุดง่ายกว่าปกติ`
      : `เรือนคู่ (${dayBranch.zh}) ไม่โดนชนในไทม์ไลน์นี้ ถือว่านิ่ง`,
  ].join(" ");

  return {
    id: "partner",
    icon: "💑",
    label: "คู่ครอง / การแต่งงาน",
    verdict,
    detail,
    evidence: [
      label,
      `ธาตุคู่ = ${ELEMENT_TH[element]} · นับได้ ${n}`,
      `เรือนคู่ = กิ่งเสาวัน ${dayBranch.zh} (${dayBranch.animal})`,
      ...gods(chart, role).map((g) => `${g} ${TEN_GOD_TH[g] ?? ""}`),
    ],
  };
}

function childrenAspect(chart: ChartCore): LifeAspect {
  const element = outputElement(chart.day_master.element);
  const n = roleCount(chart, "output");
  const spots = whereRole(chart, "output");
  // The Hour pillar is the children's palace.
  const hourGods = [
    chart.pillars.hour.stem_ten_god,
    ...chart.pillars.hour.hidden_stems.map((h) => h.ten_god),
  ].filter(Boolean) as string[];
  const outputInHour = hourGods.some((g) => GOD_ROLE[g] === "output");
  const decades = decadesFor(chart.da_yun, "output");

  const verdict =
    n === 0
      ? "ดาวลูกไม่ขึ้นบนผัง เรื่องลูกมักมาช้าหรือมาแบบไม่ได้วางแผน"
      : outputInHour
        ? "ดาวลูกอยู่ในเรือนลูกพอดี ความสัมพันธ์กับลูกใกล้ชิด"
        : "ดาวลูกมีอยู่ แต่ไม่ได้อยู่ในเรือนลูก ความผูกพันมาแบบไม่ต้องอยู่ติดกัน";

  const detail = [
    `ดาวลูกคือ 食傷 ธาตุ${ELEMENT_TH[element]} ${strengthWord(n)}${spots.length ? ` ปรากฏที่${spots.map((s) => PILLAR_TH[s]).join(" ")}` : ""}`,
    outputInHour
      ? `เสายาม (${chart.pillars.hour.ganzhi_zh}) มีดาวลูกอยู่ด้วย เป็นสัญญาณว่าเรื่องลูกเป็นธีมที่ผังให้น้ำหนัก`
      : `เสายามคือ ${chart.pillars.hour.ganzhi_zh} ออกดาว${chart.pillars.hour.stem_ten_god} ไม่ใช่ดาวลูกโดยตรง`,
    decades.length
      ? `ช่วงที่ดาวลูกเด่น: ${decades.slice(0, 3).map(decadeLabel).join(" · ")}`
      : "ไม่มีทศวรรษที่ดาวลูกขึ้นเด่นชัด",
  ].join(" ");

  return {
    id: "children",
    icon: "👨‍👩‍👧",
    label: "ลูก",
    verdict,
    detail,
    evidence: [
      `ธาตุ 食傷 = ${ELEMENT_TH[element]} · นับได้ ${n}`,
      `เรือนลูก = เสายาม ${chart.pillars.hour.ganzhi_zh}`,
      ...gods(chart, "output").map((g) => `${g} ${TEN_GOD_TH[g] ?? ""}`),
    ],
  };
}

function familyAspect(chart: ChartCore): LifeAspect {
  const yearGod = chart.pillars.year.stem_ten_god ?? "";
  const monthGod = chart.pillars.month.stem_ten_god ?? "";
  const siblingCount = roleCount(chart, "self");
  const siblingGods = gods(chart, "self");
  const hasRob = siblingGods.includes("劫财");

  const verdict = hasRob
    ? "มี 劫财 ในผัง พี่น้องหรือเพื่อนสนิทมีผลกับกระเป๋าเงินเรา"
    : siblingCount >= 2
      ? "ดาวพี่น้องแรง มีวงคนใกล้ตัวที่พึ่งพากันได้"
      : "ดาวพี่น้องเบา เดินคนเดียวได้สบายกว่าเดินเป็นกลุ่ม";

  const detail = [
    `พ่อแม่อ่านจากเสาปีและเสาเดือน: ปี ${chart.pillars.year.ganzhi_zh} ออกดาว${yearGod} (${TEN_GOD_TH[yearGod] ?? ""}) เดือน ${chart.pillars.month.ganzhi_zh} ออกดาว${monthGod} (${TEN_GOD_TH[monthGod] ?? ""})`,
    GOD_ROLE[monthGod] === "resource"
      ? "เสาเดือนออกดาวแรงหนุน แปลว่าได้พื้นฐานจากทางบ้านมาเยอะ"
      : GOD_ROLE[monthGod] === "authority"
        ? "เสาเดือนออกดาวอำนาจ โตมาในบ้านที่มีกรอบและความคาดหวัง"
        : "เสาเดือนไม่ใช่ดาวหนุนโดยตรง ต้องสร้างฐานด้วยตัวเองมากกว่าพึ่งทางบ้าน",
    `พี่น้องอ่านจาก 比肩/劫财 ${strengthWord(siblingCount)}${siblingGods.length ? ` (${siblingGods.join(" ")})` : ""}`,
  ].join(" ");

  return {
    id: "family",
    icon: "👨‍👩‍👦",
    label: "พ่อแม่ / พี่น้อง",
    verdict,
    detail,
    evidence: [
      `เสาปี ${chart.pillars.year.ganzhi_zh} → ${yearGod}`,
      `เสาเดือน ${chart.pillars.month.ganzhi_zh} → ${monthGod}`,
      `比肩/劫财 นับได้ ${siblingCount}`,
    ],
  };
}

const TEMPERAMENT: Record<Element, { core: string; shadow: string }> = {
  Wood: { core: "มองไปข้างหน้าเสมอ ชอบเริ่มของใหม่ และไม่ชอบถูกจำกัดกรอบ", shadow: "ใจร้อนกับสิ่งที่โตช้า" },
  Fire: { core: "พลังเยอะ สื่อสารเก่ง อยู่ตรงกลางวงได้สบาย", shadow: "อารมณ์ขึ้นลงเร็วกว่าที่คิด" },
  Earth: { core: "หนักแน่น รับผิดชอบ คนอื่นพิงได้", shadow: "เปลี่ยนแผนยาก และแบกของคนอื่นเยอะไป" },
  Metal: { core: "ตรงไปตรงมา มีมาตรฐานสูง ตัดสินใจเด็ดขาด", shadow: "แข็งเกินไปกับคนที่ต้องการความอ่อนโยน" },
  Water: { core: "คิดล่วงหน้า อ่านเกมขาด ปรับตัวไว", shadow: "คิดมากจนไม่ได้เริ่มสักที" },
};

function characterAspect(chart: ChartCore): LifeAspect {
  const dm = chart.day_master;
  const t = TEMPERAMENT[dm.element];
  const total = WUXING.reduce((s, e) => s + chart.element_count[e], 0) || 1;
  const dominant = chart.strongest;
  const share = Math.round((chart.element_count[dominant] / total) * 100);

  return {
    id: "character",
    icon: "🧠",
    label: "นิสัยจริง / วิธีคิด",
    verdict: `${dm.zh}${dm.pinyin} ธาตุ${ELEMENT_TH[dm.element]}ขั้ว${dm.polarity === "Yang" ? "หยาง" : "หยิน"} - ${t.core}`,
    detail: [
      `ธาตุ${ELEMENT_TH[dominant]}กินสัดส่วน ${share}% ของผัง เป็นโหมดที่จะกลับไปใช้เวลาถูกกดดัน`,
      chart.stats.balance >= 60
        ? "ธาตุกระจายค่อนข้างสมดุล ปรับตัวเข้ากับหลายสถานการณ์ได้"
        : "ธาตุเทไปทางเดียวชัด จุดแข็งคมแต่จุดอ่อนก็ชัดตามไปด้วย",
      `จุดที่ต้องระวังคือ${t.shadow}`,
    ].join(" · "),
    evidence: [
      `Day Master ${dm.zh} (${dm.pinyin})`,
      `ธาตุเด่น ${ELEMENT_TH[dominant]} ${chart.element_count[dominant]}/${total}`,
      `ค่าสมดุล ${chart.stats.balance}/100`,
    ],
    caveat: "อ่านจากสัดส่วนธาตุ ไม่ใช่แบบทดสอบบุคลิกภาพ ใช้เทียบกับตัวเองแล้วเลือกเก็บเฉพาะที่ตรง",
  };
}

function studyAspect(chart: ChartCore): LifeAspect {
  const element = resourceElement(chart.day_master.element);
  const n = roleCount(chart, "resource");
  const resourceGods = gods(chart, "resource");
  const direct = resourceGods.includes("正印");
  const indirect = resourceGods.includes("偏印");
  const output = roleCount(chart, "output");

  const verdict =
    n === 0
      ? "ดาวการเรียนไม่ขึ้น เรียนจากการลงมือทำได้ผลกว่าเรียนจากตำรา"
      : direct && !indirect
        ? "印ตรงเด่น เรียนแบบเป็นระบบ จำได้ดี และได้ครูดี"
        : indirect
          ? "偏印เด่น เรียนแบบขุดลึกในสิ่งที่สนใจ ไม่ถูกกับการท่องจำตามหลักสูตร"
          : "ดาวการเรียนพอมี เรียนได้แต่ต้องมีเป้าหมายชัดถึงจะไปสุด";

  return {
    id: "study",
    icon: "📚",
    label: "การเรียน / ความถนัด",
    verdict,
    detail: [
      `ดาวแรงหนุน (印) คือธาตุ${ELEMENT_TH[element]} ${strengthWord(n)}`,
      output > n
        ? "ดาวแสดงออกแรงกว่าดาวเรียน เก่งขึ้นเร็วที่สุดตอนได้ผลิตของจริงออกมา ไม่ใช่ตอนนั่งอ่าน"
        : "ดาวเรียนแรงกว่าดาวแสดงออก รับข้อมูลได้เยอะ แต่ต้องบังคับตัวเองให้ผลิตออกมาบ้าง",
    ].join(" · "),
    evidence: [
      `ธาตุ 印 = ${ELEMENT_TH[element]} · นับได้ ${n}`,
      `ธาตุ 食傷 นับได้ ${output}`,
      ...resourceGods.map((g) => `${g} ${TEN_GOD_TH[g] ?? ""}`),
    ],
  };
}

function healthAspect(chart: ChartCore): LifeAspect {
  const total = WUXING.reduce((s, e) => s + chart.element_count[e], 0) || 1;
  const excess = WUXING.filter((e) => chart.element_count[e] >= Math.max(3, total * 0.4));
  const lacking = WUXING.filter((e) => chart.element_count[e] === 0);
  const weakest = chart.weakest;

  const lines: string[] = [];
  for (const e of excess) {
    lines.push(`ธาตุ${ELEMENT_TH[e]}ล้น (${chart.element_count[e]}/${total}) มักโยงกับ${ORGAN_TH[e].excess}`);
  }
  for (const e of lacking) {
    lines.push(`ธาตุ${ELEMENT_TH[e]}ขาด มักโยงกับ${ORGAN_TH[e].lack}`);
  }
  if (lines.length === 0) {
    lines.push(`ธาตุค่อนข้างสมดุล ไม่มีตัวไหนล้นหรือขาดชัด จุดที่บางที่สุดคือ${ORGAN_TH[weakest].lack}`);
  }

  return {
    id: "health",
    icon: "🏥",
    label: "สุขภาพ",
    verdict:
      excess.length || lacking.length
        ? "มีธาตุที่เอียงชัด ควรดูแลระบบที่ตรงกันไว้ล่วงหน้า"
        : "ธาตุสมดุลดี ไม่มีจุดที่ต้องเฝ้าเป็นพิเศษ",
    detail: lines.join(" · "),
    evidence: WUXING.map((e) => `${ELEMENT_TH[e]} ${chart.element_count[e]}`),
    caveat:
      "เป็นแนวทางกว้าง ๆ ตามคติห้าธาตุ ไม่ใช่การวินิจฉัยทางการแพทย์ ถ้าไม่สบายจริงให้ไปหาหมอ",
  };
}

function timingAspect(chart: ChartCore): LifeAspect {
  const current = chart.da_yun.find((d) => d.current);
  const ln = chart.liu_nian;
  const next = current ? chart.da_yun[chart.da_yun.indexOf(current) + 1] : undefined;

  const detail = [
    current
      ? `ตอนนี้อยู่ต้าอวิ้น ${current.ganzhi_zh} (${current.start_age}-${current.end_age} ปี) ธีมคือ${current.theme.title.replace("รอบ", "")}`
      : "ยังไม่เข้าต้าอวิ้นรอบแรก",
    ln.detail,
    next ? `รอบถัดไปคือ ${next.ganzhi_zh} เริ่มปี ${next.start_year} ธีมจะเปลี่ยนไปทาง${next.theme.title.replace("รอบ", "")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    id: "timing",
    icon: "📅",
    label: "จังหวะชีวิต (大運 + 流年)",
    verdict: ln.headline,
    detail,
    evidence: [
      current ? `大運 ${current.ganzhi_zh} (${current.start_year}-${current.end_year})` : "大運 ยังไม่เริ่ม",
      `流年 ${ln.year} ${ln.ganzhi_zh} → ${ln.stem_ten_god}/${ln.branch_ten_god}`,
      ...ln.hits.map((h) => `${h.luck_branch}${h.natal_branch} ${h.kind}`),
    ],
  };
}

function travelAspect(chart: ChartCore): LifeAspect {
  // 驛馬 is keyed off the year branch in the standard method, with the day branch
  // as the personal secondary reading.
  const horseYear = TRAVELING_HORSE[chart.pillars.year.branch.index];
  const horseDay = TRAVELING_HORSE[chart.pillars.day.branch.index];
  const horses = [...new Set([horseYear, horseDay])];
  const horseZh = horses.map((h) => DIZHI[h].zh);

  const natalHorse = (["year", "month", "day", "hour"] as PillarKey[]).filter((k) =>
    horses.includes(chart.pillars[k].branch.index),
  );
  const horseDecades = chart.da_yun.filter((d) => horses.includes(d.branch.index));
  const horseThisYear = horses.includes(chart.liu_nian.branch.index);

  const verdict = natalHorse.length
    ? "ม้าเดินทางอยู่ในผังตั้งแต่เกิด ชีวิตมีการย้ายที่เป็นปกติ"
    : horseThisYear
      ? "ปีนี้ม้าเดินทางวิ่งเข้ามาพอดี"
      : "ม้าเดินทางไม่อยู่ในผัง การย้ายที่มักมาเป็นช่วง ๆ ตามรอบ";

  return {
    id: "travel",
    icon: "✈️",
    label: "การย้าย / เดินทาง (驛馬)",
    verdict,
    detail: [
      `ม้าเดินทางของผังนี้คือกิ่ง ${horseZh.join(" และ ")}`,
      natalHorse.length ? `มีอยู่แล้วที่${natalHorse.map((k) => PILLAR_TH[k]).join(" ")}` : "ไม่มีในผังกำเนิด",
      horseDecades.length
        ? `ทศวรรษที่ม้าวิ่งเข้า: ${horseDecades.map((d) => `${d.start_age}-${d.end_age} ปี (${d.ganzhi_zh})`).join(", ")}`
        : "ไม่มีทศวรรษไหนที่ม้าวิ่งเข้าในไทม์ไลน์นี้",
      horseThisYear ? `ปี ${chart.liu_nian.year} ม้าวิ่งเข้าพอดี เป็นปีที่ย้ายหรือเดินทางบ่อยกว่าปกติ` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    evidence: [
      `กิ่งปี ${chart.pillars.year.branch.zh} → ม้า ${DIZHI[horseYear].zh}`,
      `กิ่งวัน ${chart.pillars.day.branch.zh} → ม้า ${DIZHI[horseDay].zh}`,
    ],
  };
}

export function buildLifeReport(chart: ChartCore, gender: "male" | "female"): LifeReport {
  return {
    partner: partnerAspect(chart, gender),
    children: childrenAspect(chart),
    family: familyAspect(chart),
    character: characterAspect(chart),
    study: studyAspect(chart),
    health: healthAspect(chart),
    timing: timingAspect(chart),
    travel: travelAspect(chart),
  };
}

export const LIFE_ORDER: (keyof LifeReport)[] = [
  "character",
  "partner",
  "children",
  "family",
  "study",
  "health",
  "timing",
  "travel",
];

export type { Element };

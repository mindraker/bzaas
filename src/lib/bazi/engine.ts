import { Solar, type LunarInstance } from "lunar-javascript";
import {
  DIZHI,
  GOD_ROLE,
  SIX_CLASH,
  SIX_HARM,
  SIX_HARMONY,
  TIANGAN,
  authorityElement,
  branchByZh,
  hiddenStemsOf,
  inPairList,
  outputElement,
  resourceElement,
  stemByZh,
  tenGodFor,
  trineOf,
  wealthElement,
  WUXING,
} from "./tables";
import { buildLifeReport } from "./life";
import type {
  BranchHit,
  Chart,
  DaYunPillar,
  Element,
  ElementCount,
  LiuNian,
  LuckTheme,
  Pillar,
  PillarKey,
  PersonInput,
  Stats,
  Stem,
} from "./types";

/**
 * Bangkok civil time is the only input frame we accept. Solar-term boundaries are
 * defined against Beijing time, so we shift +1h before asking the calendar anything.
 * Everything shown back to the user stays in the original Bangkok values.
 */
const BANGKOK_TO_BEIJING_HOURS = 1;

function toPillar(ganzhi: string, dayMaster: Stem, isDayPillar = false): Pillar {
  const stem = stemByZh(ganzhi[0]);
  const branch = branchByZh(ganzhi[1]);
  const hidden = hiddenStemsOf(branch.index, dayMaster);
  return {
    ganzhi_zh: ganzhi,
    ganzhi_pinyin: `${stem.pinyin} ${branch.pinyin}`,
    stem,
    branch,
    hidden_stems: hidden,
    stem_ten_god: isDayPillar ? null : tenGodFor(dayMaster, stem),
    branch_ten_god: hidden[0]?.ten_god ?? "",
  };
}

function emptyCount(): ElementCount {
  return { Wood: 0, Fire: 0, Earth: 0, Metal: 0, Water: 0 };
}

/**
 * Hour pillar from the Bangkok wall clock. The branch opens on the odd hour with
 * Zi spanning 23:00-00:59, and the stem follows the five-rat rule off the day stem.
 */
function hourGanzhi(dayStemIndex: number, bangkokHour: number): string {
  const branchIndex = Math.floor(((bangkokHour + 1) % 24) / 2);
  const stemIndex = ((dayStemIndex % 5) * 2 + branchIndex) % 10;
  return TIANGAN[stemIndex].zh + DIZHI[branchIndex].zh;
}

/** 60-term sexagenary cycle index of a stem/branch pair. */
function ganzhiIndex(stemIdx: number, branchIdx: number): number {
  for (let i = 0; i < 60; i++) {
    if (i % 10 === stemIdx && i % 12 === branchIdx) return i;
  }
  throw new Error("invalid ganzhi pair");
}

function ganzhiAt(index: number): string {
  const i = ((index % 60) + 60) % 60;
  return TIANGAN[i % 10].zh + DIZHI[i % 12].zh;
}

/** 0-100 from a raw count, saturating around a full-chart dominance of 5 of 8. */
function scale(raw: number, max: number): number {
  return Math.max(0, Math.min(100, Math.round((raw / max) * 100)));
}

/**
 * Six stats, each a pure function of the element tally and the Day Master.
 * Weighted so a stat reads "how much of this chart's energy serves that role".
 */
function deriveStats(count: ElementCount, dm: Element): Stats {
  const total = WUXING.reduce((s, e) => s + count[e], 0) || 1;
  const self = count[dm];
  const resource = count[resourceElement(dm)];
  const output = count[outputElement(dm)];
  const wealth = count[wealthElement(dm)];
  const authority = count[authorityElement(dm)];

  // Evenness: 1 when all five elements are equal, 0 when one element holds everything.
  const ideal = total / 5;
  const spread = WUXING.reduce((s, e) => s + Math.abs(count[e] - ideal), 0);
  const evenness = 1 - spread / (2 * total * (4 / 5));

  return {
    vitality: scale(self * 1.6 + resource * 0.9, 8),
    wealth: scale(wealth * 1.7 + output * 0.7, 8),
    authority: scale(authority * 1.7 + self * 0.5, 8),
    insight: scale(resource * 1.7 + authority * 0.4, 8),
    expression: scale(output * 1.7 + self * 0.5, 8),
    balance: Math.max(0, Math.min(100, Math.round(evenness * 100))),
  };
}

const PILLAR_KEYS: PillarKey[] = ["year", "month", "day", "hour"];
const PILLAR_TH: Record<PillarKey, string> = {
  year: "เสาปี",
  month: "เสาเดือน",
  day: "เสาวัน",
  hour: "เสายาม",
};

/** How an incoming branch lands against each of the four natal branches. */
export function branchHits(incoming: number, pillars: Record<PillarKey, Pillar>): BranchHit[] {
  const out: BranchHit[] = [];
  for (const key of PILLAR_KEYS) {
    const natal = pillars[key].branch.index;
    const pair = { luck_branch: DIZHI[incoming].zh, natal_branch: DIZHI[natal].zh, natal_pillar: key };
    if (inPairList(SIX_CLASH, incoming, natal)) {
      out.push({ ...pair, kind: "clash", note: `ชนกับ${PILLAR_TH[key]} เรื่องที่เสานี้ดูแลจะถูกสั่นคลอน` });
    } else if (inPairList(SIX_HARMONY, incoming, natal)) {
      out.push({ ...pair, kind: "harmony", note: `รวมกับ${PILLAR_TH[key]} เรื่องของเสานี้จะลงตัวขึ้น` });
    } else if (inPairList(SIX_HARM, incoming, natal)) {
      out.push({ ...pair, kind: "harm", note: `เบียดกับ${PILLAR_TH[key]} ระวังเรื่องกวนใจเล็ก ๆ ที่สะสม` });
    } else {
      const trine = trineOf(incoming, natal);
      if (trine) {
        out.push({ ...pair, kind: "trine", note: `เข้าสามประสานกับ${PILLAR_TH[key]} หนุนธาตุ${trine.element}` });
      }
    }
  }
  return out;
}

const ROLE_THEME: Record<string, { title: string; detail: string }> = {
  self: {
    title: "รอบสร้างตัวตน",
    detail: "ทศวรรษที่ตัวเองแข็งขึ้น เพื่อนฝูงและคู่แข่งเข้ามาพร้อมกัน เหมาะลงแรงกับสิ่งที่เป็นของตัวเอง",
  },
  output: {
    title: "รอบปล่อยของ",
    detail: "พลังงานไหลออกทางผลงาน การสื่อสาร และงานสร้างสรรค์ ทศวรรษที่ควรทำให้คนเห็นฝีมือ",
  },
  wealth: {
    title: "รอบทรัพย์",
    detail: "เรื่องเงินและโอกาสทางธุรกิจเด่นกว่าปกติ แต่ต้องมีแรงพอจะกุมมันไว้ ไม่งั้นไหลผ่านมือ",
  },
  authority: {
    title: "รอบอำนาจ",
    detail: "ตำแหน่ง ความรับผิดชอบ และแรงกดดันจากระบบเข้ามาพร้อมกัน เป็นช่วงที่ชื่อจะไปไกลกว่าตัว",
  },
  resource: {
    title: "รอบแรงหนุน",
    detail: "ผู้ใหญ่ ครูบาอาจารย์ และความรู้เข้ามาเสริมกำลัง เหมาะเรียนต่อ วางระบบ และตั้งหลักใหม่",
  },
};

function luckTheme(stemGod: string, branchGod: string): LuckTheme {
  const primary = GOD_ROLE[stemGod] ?? "self";
  const secondary = GOD_ROLE[branchGod] ?? primary;
  const base = ROLE_THEME[primary];
  if (primary === secondary) {
    return { key: primary, title: base.title, detail: `${base.detail} รอบนี้ทั้งบนและล่างไปทางเดียวกัน แรงจึงชัดเป็นพิเศษ` };
  }
  const other = ROLE_THEME[secondary];
  return {
    key: `${primary}_${secondary}`,
    title: `${base.title} + ${other.title.replace("รอบ", "")}`,
    detail: `${base.detail} ข้างล่างยังพ่วง${other.title.replace("รอบ", "")}มาด้วย จึงเป็นทศวรรษที่ต้องเดินสองเรื่องขนานกัน`,
  };
}

export function computeChart(person: PersonInput): Chart {
  const [y, m, d] = person.birth_date.split("-").map(Number);
  const [hh, mm] = person.birth_time.split(":").map(Number);
  if ([y, m, d, hh, mm].some((n) => !Number.isFinite(n))) {
    throw new Error("invalid birth date or time");
  }
  // The regex on the route only checks shape. Reject dates the calendar does not
  // have (2 Feb 30, month 13) instead of letting Date silently roll them over.
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() !== m - 1 ||
    probe.getUTCDate() !== d ||
    y < 1900 ||
    y > 2100
  ) {
    throw new Error("invalid birth date");
  }
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    throw new Error("invalid birth time");
  }

  // Bangkok -> Beijing frame. Date arithmetic handles the day rollover for 23:xx.
  const beijing = new Date(Date.UTC(y, m - 1, d, hh + BANGKOK_TO_BEIJING_HOURS, mm));
  const solar = Solar.fromYmdHms(
    beijing.getUTCFullYear(),
    beijing.getUTCMonth() + 1,
    beijing.getUTCDate(),
    beijing.getUTCHours(),
    beijing.getUTCMinutes(),
    0,
  );
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();
  // Sect 1 is the traditional day-change-at-23:00 rule the spec asks for.
  ec.setSect(1);

  const dayGanzhi = ec.getDay();
  const day_master = stemByZh(dayGanzhi[0]);

  const pillars: Record<PillarKey, Pillar> = {
    year: toPillar(ec.getYear(), day_master),
    month: toPillar(ec.getMonth(), day_master),
    day: toPillar(dayGanzhi, day_master, true),
    // The Beijing shift moves year/month/day boundaries only. The hour branch is
    // read off the clock the person was actually born under, in Bangkok.
    hour: toPillar(hourGanzhi(day_master.index, hh), day_master),
  };

  // Unweighted tally: stem element + branch main-qi element across all four pillars.
  const element_count = emptyCount();
  for (const key of PILLAR_KEYS) {
    element_count[pillars[key].stem.element] += 1;
    element_count[pillars[key].branch.element] += 1;
  }

  const ten_gods: Record<PillarKey, string | null> = {
    year: pillars.year.stem_ten_god,
    month: pillars.month.stem_ten_god,
    day: null, // the Day pillar's stem IS the Day Master
    hour: pillars.hour.stem_ten_god,
  };

  const warnings: string[] = [];
  // Hour branches change every two hours on the odd hour; 23:00 opens the Zi branch.
  const minutesIntoDay = hh * 60 + mm;
  const offset = (minutesIntoDay + 60) % 120; // minutes since the branch opened
  if (offset < 15 || offset > 105) {
    warnings.push(
      "เกิดใกล้เส้นแบ่งยาม (±15 นาที) - ถ้าเวลาเกิดคลาดเคลื่อน เสาชั่วโมงอาจเปลี่ยน",
    );
  }
  if (hh === 23) {
    warnings.push("เกิดช่วงยามจื่อดึก (23:00+) ใช้กฎวันเปลี่ยนที่ 23:00 เสาวันจึงนับเป็นวันถัดไป");
  }

  const da_yun = computeDaYun(person, pillars, lunar, y, m, day_master);
  const liu_nian = computeLiuNian(pillars, day_master);

  const sorted = [...WUXING].sort((a, b) => element_count[b] - element_count[a]);
  const missing = WUXING.filter((e) => element_count[e] === 0);

  const base = {
    input: { year: y, month: m, day: d, hour: hh, minute: mm },
    pillars,
    day_master,
    element_count,
    ten_gods,
    warnings,
    da_yun,
    liu_nian,
    stats: deriveStats(element_count, day_master.element),
    strongest: sorted[0],
    weakest: sorted[sorted.length - 1],
    missing,
    wealth_element: wealthElement(day_master.element),
    authority_element: authorityElement(day_master.element),
  };

  return { ...base, life: buildLifeReport(base, person.gender) };
}

/**
 * Da Yun per spec 3.2.10: direction from year-stem polarity crossed with gender,
 * start age from the "3 days = 1 year" distance to the bounding solar term,
 * then one full sexagenary step per decade from the Month pillar.
 *
 * Index 0 is the Month pillar itself, standing for the pre-luck run from birth to
 * the first decade. That is the leading column every published chart shows.
 */
function computeDaYun(
  person: PersonInput,
  pillars: Record<PillarKey, Pillar>,
  lunar: LunarInstance,
  birthYear: number,
  birthMonth: number,
  dayMaster: Stem,
): DaYunPillar[] {
  const yearStemYang = pillars.year.stem.polarity === "Yang";
  const male = person.gender === "male";
  const forward = yearStemYang === male;

  const birthDate = new Date(lunar.getSolar().toYmdHms().replace(" ", "T"));
  const boundary = forward ? lunar.getNextJie() : lunar.getPrevJie();
  const boundaryDate = new Date(boundary.getSolar().toYmdHms().replace(" ", "T"));

  const days = Math.abs(boundaryDate.getTime() - birthDate.getTime()) / 86_400_000;
  // Traditional conversion: 3 days = 1 year, and the leftover day = 4 months.
  const startYears = Math.floor(days / 3);
  const startMonths = Math.min(11, Math.floor((days % 3) * 4));

  const monthIndex = ganzhiIndex(pillars.month.stem.index, pillars.month.branch.index);
  const now = new Date();
  const nowYear = now.getFullYear();

  const out: DaYunPillar[] = [];

  const push = (
    step: number,
    startAge: number,
    endAge: number,
    startYear: number,
    startMonth: number,
    endYear: number,
  ) => {
    const idx = step === 0 ? monthIndex : forward ? monthIndex + step : monthIndex - step;
    const gz = ganzhiAt(idx);
    const stem = stemByZh(gz[0]);
    const branch = branchByZh(gz[1]);
    const stem_ten_god = tenGodFor(dayMaster, stem);
    const hidden = hiddenStemsOf(branch.index, dayMaster);
    const branch_ten_god = hidden[0]?.ten_god ?? "";
    out.push({
      index: step,
      start_age: startAge,
      end_age: endAge,
      start_year: startYear,
      start_month: startMonth,
      end_year: endYear,
      ganzhi_zh: gz,
      stem,
      branch,
      stem_element: stem.element,
      branch_element: branch.element,
      stem_ten_god,
      branch_ten_god,
      hidden_stems: hidden,
      current: false,
      theme: luckTheme(stem_ten_god, branch_ten_god),
      hits: branchHits(branch.index, pillars),
    });
  };

  // The first luck pillar opens `startYears` years and `startMonths` months after
  // birth. Column 0 covers everything before that, still running on the Month pillar,
  // and ends exactly where column 1 begins.
  const totalMonths = birthMonth - 1 + startMonths;
  const firstStartYear = birthYear + startYears + Math.floor(totalMonths / 12);
  const firstStartMonth = (totalMonths % 12) + 1;

  push(0, 0, startYears, birthYear, birthMonth, firstStartYear);

  for (let step = 1; step <= 9; step++) {
    const ageYears = startYears + (step - 1) * 10;
    push(
      step,
      ageYears,
      ageYears + 10,
      firstStartYear + (step - 1) * 10,
      firstStartMonth,
      firstStartYear + step * 10,
    );
  }

  // Mark the decade today falls inside.
  const nowMonth = now.getMonth() + 1;
  for (let i = out.length - 1; i >= 0; i--) {
    const started =
      nowYear > out[i].start_year ||
      (nowYear === out[i].start_year && nowMonth >= out[i].start_month);
    if (started) {
      out[i].current = true;
      break;
    }
  }
  return out;
}

/** 流年 for the current calendar year, read against the natal chart. */
function computeLiuNian(pillars: Record<PillarKey, Pillar>, dayMaster: Stem): LiuNian {
  const year = new Date().getFullYear();
  // The sexagenary year cycle: 1984 was 甲子, index 0.
  const idx = (((year - 1984) % 60) + 60) % 60;
  const gz = ganzhiAt(idx);
  const stem = stemByZh(gz[0]);
  const branch = branchByZh(gz[1]);
  const stem_ten_god = tenGodFor(dayMaster, stem);
  const hidden = hiddenStemsOf(branch.index, dayMaster);
  const branch_ten_god = hidden[0]?.ten_god ?? "";
  const hits = branchHits(branch.index, pillars);

  const role = GOD_ROLE[stem_ten_god] ?? "self";
  const theme = ROLE_THEME[role];
  const clashes = hits.filter((h) => h.kind === "clash");
  const harmonies = hits.filter((h) => h.kind === "harmony" || h.kind === "trine");

  const headline = clashes.length
    ? `${year} เป็นปีที่มีของชนเข้ามา ${clashes.length} จุด`
    : harmonies.length
      ? `${year} เป็นปีที่ของเข้ากันได้ดี`
      : `${year} เป็นปีกลาง ๆ ไม่มีแรงกระแทกชัด`;

  const detail = [
    `ปีนี้เป็น ${gz} ลำต้นออกดาว${stem_ten_god} กิ่งออกดาว${branch_ten_god}`,
    `ธีมหลักของปีคือ${theme.title.replace("รอบ", "")}`,
    clashes.length ? `จุดที่ต้องระวัง: ${clashes.map((c) => c.note).join(" / ")}` : "",
    harmonies.length ? `จุดที่หนุน: ${harmonies.map((h) => h.note).join(" / ")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return { year, ganzhi_zh: gz, stem, branch, stem_ten_god, branch_ten_god, hits, headline, detail };
}

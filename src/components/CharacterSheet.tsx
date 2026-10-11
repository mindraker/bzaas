"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { X, Sparkle, Trash } from "@phosphor-icons/react";
import { Window } from "./Window";
import { SpiderChart } from "./SpiderChart";
import { ElementBars } from "./ElementBars";
import { PillarGrid } from "./PillarGrid";
import { LuckTimeline } from "./LuckTimeline";
import { LifeAspects } from "./LifeAspects";
import { SectionIcon, READING_SECTION_META } from "./CategoryIcon";
import { PairScoreCard, type PairScoreMember } from "./PairScoreCard";
import { spriteUrl, CLASS_BY_STEM, TRAITS_BY_STEM } from "@/lib/bazi/sprites";
import { ELEMENT_GLYPH, ELEMENT_HEX, ELEMENT_LABEL, type PersonView } from "@/lib/ui";
import { ELEMENT_TH, TEN_GOD_TH } from "@/lib/bazi/tables";
import type { Reading } from "@/lib/bazi/reading";
import type { MatchAnalysis } from "@/lib/bazi/match";
import type { PillarKey } from "@/lib/bazi/types";
import type { ReadingSectionId } from "@/lib/vibes";

/** Traditional reading order: Hour, Day, Month, Year, Day Master second from left. */
const PILLAR_ORDER: { key: PillarKey; caption: string }[] = [
  { key: "hour", caption: "เวลาเกิด" },
  { key: "day", caption: "วันเกิด" },
  { key: "month", caption: "เดือนเกิด" },
  { key: "year", caption: "ปีเกิด" },
];

type Tab = "chart" | "timeline" | "life" | "reading" | "match";

const TABS: { id: Tab; label: string }[] = [
  { id: "chart", label: "ผังปาจื่อ" },
  { id: "timeline", label: "ไทม์ไลน์" },
  { id: "life", label: "ชีวิตด้านอื่น" },
  { id: "reading", label: "คำอ่าน" },
  { id: "match", label: "คู่ที่เข้ากัน" },
];

const TAB_IDS = new Set<string>(["chart", "timeline", "life", "reading", "match"]);

function toMember(p: PersonView): PairScoreMember {
  return { id: p.id, name: p.name, stem: p.chart.day_master.zh, element: p.chart.day_master.element };
}

export function CharacterSheet({
  person,
  roster,
  onClose,
  onDelete,
  canDelete,
  onLlmResult,
}: {
  person: PersonView;
  /** The whole shared roster, so compatibility can be ranked without a second
   *  round-trip for names/sprites once the scores come back. */
  roster: PersonView[];
  onClose: () => void;
  onDelete: (id: string) => void;
  /** The roster is shared; only the account that added a character may remove it. */
  canDelete: boolean;
  onLlmResult: () => void;
}) {
  const [reading, setReading] = useState<Reading | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [llmNote, setLlmNote] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("chart");
  const [matches, setMatches] = useState<MatchAnalysis | null>(null);

  const rosterById = useMemo(() => new Map(roster.map((p) => [p.id, p])), [roster]);
  const selfMember = useMemo(() => toMember(person), [person]);

  const chart = person.chart;
  const dm = chart.day_master;
  const hex = ELEMENT_HEX[dm.element];
  const currentLuck = chart.da_yun.find((d) => d.current);

  // The template reading is the instant, always-correct baseline.
  useEffect(() => {
    let alive = true;
    setReading(null);
    setLlmNote(null);
    setMatches(null);
    // A shared link can point at a specific tab, so honour it before defaulting.
    const wanted = new URLSearchParams(window.location.search).get("tab");
    setTab(wanted && TAB_IDS.has(wanted) ? (wanted as Tab) : "chart");
    fetch(`/api/reading/${person.id}`)
      .then((r) => r.json())
      .then((d) => alive && setReading(d.reading))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [person.id]);

  // Compatibility scoring costs a request, so it is fetched only once the
  // player actually opens that tab, not eagerly alongside the chart.
  useEffect(() => {
    if (tab !== "match" || matches !== null) return;
    let alive = true;
    fetch(`/api/people/${person.id}/matches`)
      .then((r) => r.json())
      .then((d) => alive && setMatches(d.matches))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [tab, person.id, matches]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function enrich() {
    setEnriching(true);
    setLlmNote(null);
    try {
      const res = await fetch(`/api/reading/${person.id}`, { method: "POST" });
      const data = await res.json();
      setReading(data.reading);
      if (data.llm === false) setLlmNote("ยังต่อโมเดลไม่ได้ ตอนนี้แสดงคำอ่านจากเทมเพลต");
      else if (data.cached) setLlmNote("ดึงจากแคช ไม่ได้เรียกโมเดลใหม่");
      onLlmResult();
    } finally {
      setEnriching(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-start overflow-y-auto bg-night/85 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`ดวงของ ${person.name}`}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="window-in mx-auto w-full max-w-6xl">
        <Window
          title={`CHARACTER SHEET · ${CLASS_BY_STEM[dm.zh]}`}
          right={
            <div className="flex items-center gap-2">
              {canDelete ? (
                <button
                  onClick={() => onDelete(person.id)}
                  className="btn-pixel grid h-8 w-8 place-items-center"
                  aria-label="ลบตัวละครนี้"
                  title="ลบออกจาก ROSTER ที่ใช้ร่วมกัน จะหายจากปาร์ตี้ของทุกคนด้วย"
                >
                  <Trash size={15} weight="bold" />
                </button>
              ) : (
                <span
                  className="font-[family-name:var(--font-ui)] text-[11px] text-ink-dim"
                  title="ลบได้เฉพาะคนที่เพิ่มตัวละครนี้"
                >
                  {person.created_by_name ? `+ ${person.created_by_name}` : "SHARED"}
                </span>
              )}
              <button
                onClick={onClose}
                className="btn-pixel grid h-8 w-8 place-items-center"
                aria-label="ปิด"
              >
                <X size={15} weight="bold" />
              </button>
            </div>
          }
        >
          <div className="grid gap-4 lg:grid-cols-[236px_minmax(0,1fr)]">
            {/* Identity column */}
            <div className="flex flex-col items-center gap-3">
              <div
                className="win-sunken grid w-full place-items-center py-4"
                style={{ borderBottom: `3px solid ${hex}` }}
              >
                <Image
                  src={spriteUrl(dm.zh)}
                  alt={`${dm.pinyin} archetype sprite`}
                  width={158}
                  height={158}
                  className="pixel idle"
                  style={{ maxHeight: 158, maxWidth: "100%", width: "auto", height: "auto" }}
                  priority
                />
              </div>
              <div className="w-full text-center">
                <p className="m-0 text-[19px] font-semibold leading-tight">{person.name}</p>
                <p className="m-0 mt-1 font-[family-name:var(--font-ui)] text-[12px] tracking-[0.08em] text-ink-dim">
                  {person.gender === "male" ? "MALE" : "FEMALE"}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-1">
                {TRAITS_BY_STEM[dm.zh]?.map((t) => (
                  <span
                    key={t}
                    className="win-sunken px-2 py-1 font-[family-name:var(--font-ui)] text-[11px] tracking-[0.08em] text-ink-dim"
                  >
                    {t.toUpperCase()}
                  </span>
                ))}
              </div>
              <div className="win-sunken w-full p-2 text-center">
                <p className="m-0 font-[family-name:var(--font-ui)] text-[12px] tracking-[0.14em] text-ink-dim">
                  DAY MASTER
                </p>
                <p className="m-0 mt-1 text-[34px] leading-none" style={{ color: hex }}>
                  {dm.zh}
                </p>
                <p className="m-0 mt-1 font-[family-name:var(--font-ui)] text-[12px] font-semibold">
                  {dm.pinyin} · {ELEMENT_LABEL[dm.element]} {dm.polarity.toUpperCase()}
                </p>
              </div>
              <div className="win-sunken w-full p-2">
                <h3 className="m-0 mb-2 font-[family-name:var(--font-ui)] text-[12px] font-semibold tracking-[0.16em] text-ink-dim">
                  ELEMENT TALLY
                </h3>
                <ElementBars count={chart.element_count} />
              </div>
              {chart.warnings.length ? (
                <ul className="m-0 w-full list-none space-y-1 p-0">
                  {chart.warnings.map((w) => (
                    <li key={w} className="win-sunken px-2 py-1.5 text-[13px] leading-relaxed text-gold">
                      {w}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            {/* Tabbed detail column */}
            <div className="flex min-w-0 flex-col gap-3">
              <div role="tablist" aria-label="ส่วนต่าง ๆ ของดวง" className="flex flex-wrap gap-1.5">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => {
                      setTab(t.id);
                      const url = new URL(window.location.href);
                      url.searchParams.set("tab", t.id);
                      window.history.replaceState(null, "", url);
                    }}
                    className={`btn-pixel px-3 py-2 text-[13px] ${tab === t.id ? "btn-gold" : ""}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === "chart" ? (
                <div className="flex flex-col gap-3">
                  <div className="win-sunken p-2">
                    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="m-0 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-ink-dim">
                        FOUR PILLARS · 四柱
                      </h3>
                      <p className="m-0 text-[13px] text-ink-dim">
                        อ่านจากขวาไปซ้าย ปี · เดือน · วัน · เวลา · ช่องที่ไฮไลต์คือธาตุประจำวัน
                      </p>
                    </div>
                    <PillarGrid
                      columns={PILLAR_ORDER.map(({ key, caption }) => ({
                        caption,
                        stem: chart.pillars[key].stem,
                        branch: chart.pillars[key].branch,
                        hidden: chart.pillars[key].hidden_stems,
                        tenGod: chart.pillars[key].stem_ten_god,
                        highlight: key === "day",
                      }))}
                    />
                  </div>

                  <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_284px]">
                    <div className="win-sunken p-2">
                      <h3 className="m-0 mb-2 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-ink-dim">
                        KEY ELEMENTS
                      </h3>
                      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[14px]">
                        <dt className="text-ink-dim">ทรัพย์ 財</dt>
                        <dd className="m-0" style={{ color: ELEMENT_HEX[chart.wealth_element] }}>
                          {ELEMENT_GLYPH[chart.wealth_element]} {ELEMENT_TH[chart.wealth_element]}
                        </dd>
                        <dt className="text-ink-dim">อำนาจ 官殺</dt>
                        <dd className="m-0" style={{ color: ELEMENT_HEX[chart.authority_element] }}>
                          {ELEMENT_GLYPH[chart.authority_element]} {ELEMENT_TH[chart.authority_element]}
                        </dd>
                        <dt className="text-ink-dim">ธาตุเด่น</dt>
                        <dd className="m-0" style={{ color: ELEMENT_HEX[chart.strongest] }}>
                          {ELEMENT_GLYPH[chart.strongest]} {ELEMENT_TH[chart.strongest]}
                        </dd>
                        <dt className="text-ink-dim">ธาตุขาด</dt>
                        <dd className="m-0">
                          {chart.missing.length
                            ? chart.missing.map((e) => (
                                <span key={e} style={{ color: ELEMENT_HEX[e] }} className="mr-2">
                                  {ELEMENT_GLYPH[e]} {ELEMENT_TH[e]}
                                </span>
                              ))
                            : "ไม่ขาดเลย"}
                        </dd>
                        <dt className="text-ink-dim">สิบเทพเดือน</dt>
                        <dd className="m-0">
                          {chart.ten_gods.month} {TEN_GOD_TH[chart.ten_gods.month ?? ""] ?? ""}
                        </dd>
                      </dl>

                      {/* Where the person is right now, so the headline question is
                          answered without leaving this tab. */}
                      {currentLuck ? (
                        <div className="mt-3 border-t border-[#2b3878] pt-2">
                          <h4 className="m-0 mb-1.5 font-[family-name:var(--font-ui)] text-[12px] font-semibold tracking-[0.16em] text-ink-dim">
                            ตอนนี้อยู่ตรงไหน
                          </h4>
                          <p className="m-0 text-[14px] leading-relaxed">
                            ต้าอวิ้น{" "}
                            <span className="text-[18px]">
                              <span style={{ color: ELEMENT_HEX[currentLuck.stem_element] }}>
                                {currentLuck.ganzhi_zh[0]}
                              </span>
                              <span style={{ color: ELEMENT_HEX[currentLuck.branch_element] }}>
                                {currentLuck.ganzhi_zh[1]}
                              </span>
                            </span>{" "}
                            อายุ {currentLuck.start_age}-{currentLuck.end_age} ปี ({currentLuck.start_year}-
                            {currentLuck.end_year})
                          </p>
                          <p className="m-0 text-[14px] leading-relaxed text-gold">
                            {currentLuck.theme.title}
                          </p>
                          <p className="m-0 mt-1 text-[14px] leading-relaxed">
                            ปี {chart.liu_nian.year} เป็น{" "}
                            <span className="text-[16px]">{chart.liu_nian.ganzhi_zh}</span> ·{" "}
                            {chart.liu_nian.headline}
                          </p>
                          <button
                            type="button"
                            onClick={() => setTab("timeline")}
                            className="mt-1.5 font-[family-name:var(--font-ui)] text-[12px] tracking-[0.12em] text-ink-dim underline decoration-dotted underline-offset-4 hover:text-gold"
                          >
                            ดูไทม์ไลน์เต็ม
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <div className="win-sunken p-2">
                      <h3 className="m-0 mb-1 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-ink-dim">
                        STAT SPREAD
                      </h3>
                      <SpiderChart stats={chart.stats} color={hex} size={252} />
                    </div>
                  </div>
                </div>
              ) : null}

              {tab === "timeline" ? (
                <LuckTimeline daYun={chart.da_yun} liuNian={chart.liu_nian} />
              ) : null}

              {tab === "life" ? <LifeAspects life={chart.life} /> : null}

              {tab === "reading" ? (
                <div className="win-sunken flex flex-col gap-2 p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-ink-dim">
                      READING
                    </h3>
                    <button
                      onClick={enrich}
                      disabled={enriching}
                      className="btn-pixel flex items-center gap-1.5 px-2.5 py-2 text-[12px]"
                    >
                      <Sparkle size={14} weight="fill" />
                      {enriching ? "WRITING..." : "REWRITE WITH AI"}
                    </button>
                  </div>

                  {llmNote ? <p className="m-0 text-[13px] text-gold">{llmNote}</p> : null}

                  {reading === null ? (
                    <div className="flex flex-col gap-2" aria-busy="true">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="win h-14 opacity-40" />
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <p className="m-0 text-[15px] font-semibold text-gold">{reading.archetype}</p>
                      <div className="lg:columns-2 lg:gap-2 [&>details]:mb-2 [&>details]:break-inside-avoid">
                        {reading.sections.map((s) => {
                          const meta = READING_SECTION_META[s.id as ReadingSectionId];
                          return (
                          <details
                            key={s.id}
                            className="win px-2.5 py-2"
                            open={s.id === "core"}
                            style={meta ? { borderLeft: `3px solid ${meta.color}` } : undefined}
                          >
                            <summary className="flex cursor-pointer list-none items-center gap-1.5 font-[family-name:var(--font-ui)] text-[12px] font-semibold tracking-[0.14em] text-ink-dim">
                              <SectionIcon id={s.id} />
                              {s.label.toUpperCase()}
                            </summary>
                            <p className="m-0 mt-2 text-[15px] leading-relaxed">{s.hook}</p>
                            <p className="m-0 mt-1 text-[14px] leading-relaxed text-ink-dim">{s.fact}</p>
                            <p className="m-0 mt-1 text-[15px] leading-relaxed">{s.meaning}</p>
                            {s.caveat ? (
                              <p className="m-0 mt-1 text-[14px] leading-relaxed text-gold">{s.caveat}</p>
                            ) : null}
                          </details>
                          );
                        })}
                      </div>
                      <p className="m-0 text-[13px] leading-relaxed text-ink-dim">
                        {reading.disclaimer}
                      </p>
                    </div>
                  )}
                </div>
              ) : null}

              {tab === "match" ? (
                <MatchPanel
                  self={selfMember}
                  matches={matches}
                  rosterSize={roster.length}
                  rosterById={rosterById}
                />
              ) : null}
            </div>
          </div>
        </Window>
      </div>
    </div>
  );
}

/**
 * Suggests who in the shared roster this person would work best with and who
 * they'd have the best chemistry with - two different readings of the same
 * underlying pair-compatibility score, not two separate models.
 */
function MatchPanel({
  self,
  matches,
  rosterSize,
  rosterById,
}: {
  self: PairScoreMember;
  matches: MatchAnalysis | null;
  rosterSize: number;
  rosterById: Map<string, PersonView>;
}) {
  if (rosterSize <= 1) {
    return (
      <div className="win-sunken p-2">
        <p className="m-0 text-[14px] text-ink-dim">
          รอสเตอร์มีตัวละครนี้อยู่คนเดียว ต้องมีคนอื่นก่อนถึงจะหาคู่ที่เข้ากันได้
        </p>
      </div>
    );
  }

  if (matches === null) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        {[0, 1].map((i) => (
          <div key={i} className="win h-20 opacity-40" />
        ))}
      </div>
    );
  }

  const highlights: { title: string; cand: typeof matches.best_overall; score: number; reason: string }[] = [
    matches.best_work
      ? { title: "เพื่อนร่วมงานที่เข้าขาที่สุด", cand: matches.best_work, score: matches.best_work.work_score, reason: matches.best_work.work_reason }
      : null,
    matches.best_relationship
      ? {
          title: "คู่ที่เคมีเข้ากันที่สุด",
          cand: matches.best_relationship,
          score: matches.best_relationship.relationship_score,
          reason: matches.best_relationship.relationship_reason,
        }
      : null,
  ].filter((h): h is NonNullable<typeof h> => h !== null);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {highlights.map(({ title, cand, score, reason }) => {
          const other = cand && rosterById.get(cand.person_id);
          if (!cand || !other) return null;
          return (
            <div key={title} className="flex flex-col gap-1.5">
              <h4 className="m-0 font-[family-name:var(--font-ui)] text-[12px] font-semibold tracking-[0.14em] text-ink-dim">
                {title}
              </h4>
              <ul className="m-0 list-none p-0">
                <PairScoreCard a={self} b={toMember(other)} score={score} headline={reason} />
              </ul>
            </div>
          );
        })}
      </div>

      <div className="win-sunken p-2">
        <h3 className="m-0 mb-2 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-ink-dim">
          เทียบกับทั้งรอสเตอร์ · เรียงตามคะแนนรวม
        </h3>
        <ul className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-2">
          {matches.ranked.map((c) => {
            const other = rosterById.get(c.person_id);
            if (!other) return null;
            return (
              <PairScoreCard
                key={c.person_id}
                a={self}
                b={toMember(other)}
                score={c.overall_score}
                headline={c.headline}
                tag={c.person_id === matches.best_overall?.person_id ? { label: "BEST MATCH", tone: "good" } : null}
              />
            );
          })}
        </ul>
      </div>
    </div>
  );
}

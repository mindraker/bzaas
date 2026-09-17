"use client";

import { useEffect, useState } from "react";
import { Sparkle } from "@phosphor-icons/react";
import { Window } from "./Window";
import { RelationGraph, type GraphNode } from "./RelationGraph";
import { PairScoreCard, Portrait, scoreColor } from "./PairScoreCard";
import { VibeBadge } from "./CategoryIcon";
import { ELEMENT_GLYPH, ELEMENT_HEX, ELEMENT_LABEL } from "@/lib/ui";
import { WUXING } from "@/lib/bazi/tables";
import type { PairCompat, PartyAnalysis } from "@/lib/bazi/relations";
import type { Element } from "@/lib/bazi/types";
import type { RelationshipVibe } from "@/lib/vibes";

export interface PartyBrief {
  title: string;
  verdict: string;
  roles: { person: string; role: string; why: string }[];
  synergy_notes: string[];
  watch_outs: string[];
  chemistry: { people: string[]; vibe: RelationshipVibe; note: string }[];
  next_pick: string;
}

/** Briefs name people by string; the board already has their sprite data, so this
 *  turns a name back into a portrait-able member. Falls back to a loose match in
 *  case the model paraphrases a name slightly. */
function findMember(members: GraphNode[], name: string): GraphNode | undefined {
  return (
    members.find((m) => m.name === name) ??
    members.find((m) => m.name.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(m.name.toLowerCase()))
  );
}

export interface PartyState {
  party_id: string;
  members: GraphNode[];
  analysis: PartyAnalysis;
  pair_detail: Record<string, PairCompat>;
  party_hash: string;
}

/**
 * The full-width analysis board for the selected party. Everything above the
 * TACTICAL BRIEF is computed locally and is already on screen when this renders;
 * only the brief costs a model call.
 */
export function PartyPanel({
  state,
  partyName,
  onLlmResult,
}: {
  state: PartyState | null;
  partyName: string | null;
  onLlmResult: () => void;
}) {
  const [brief, setBrief] = useState<PartyBrief | null>(null);
  const [briefKey, setBriefKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // Switching parties must not leave the previous party's brief on screen.
  const partyId = state?.party_id ?? null;
  useEffect(() => {
    setBrief(null);
    setBriefKey(null);
    setNote(null);
  }, [partyId]);

  const title = partyName ? `PARTY ANALYSIS · ${partyName}` : "PARTY ANALYSIS";

  if (!state || state.members.length === 0) {
    return (
      <Window title={title}>
        <div className="grid min-h-[160px] place-items-center px-4 text-center">
          <div>
            <p className="m-0 font-[family-name:var(--font-ui)] text-[13px] text-ink-dim">
              NO MEMBERS
            </p>
            <p className="m-0 mt-2 max-w-[52ch] text-[15px] leading-relaxed text-ink-dim">
              {partyName
                ? "ลากตัวละครจาก ROSTER มาวางในปาร์ตี้นี้ แล้วระบบจะคำนวณความเข้ากันให้ทันที"
                : "เลือกปาร์ตี้ด้านบนก่อน แล้วผลวิเคราะห์จะขึ้นตรงนี้"}
            </p>
          </div>
        </div>
      </Window>
    );
  }

  const { analysis, members, pair_detail } = state;
  const stale = brief !== null && briefKey !== `${state.party_id}:${state.party_hash}`;

  async function generateBrief() {
    if (!state) return;
    setLoading(true);
    setNote(null);
    try {
      const res = await fetch("/api/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ party_id: state.party_id }),
      });
      const data = await res.json();
      if (data.brief) {
        setBrief(data.brief);
        setBriefKey(`${state.party_id}:${state.party_hash}`);
        if (data.cached) setNote("ดึงจากแคช ไม่ได้เรียกโมเดลใหม่");
      } else {
        setNote("ยังต่อโมเดลไม่ได้ ส่วนคะแนนและกราฟด้านบนคำนวณเองอยู่แล้ว");
      }
      onLlmResult();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Window
      title={title}
      right={
        <span
          className="font-[family-name:var(--font-ui)] text-[13px]"
          style={{ color: scoreColor(analysis.rating) }}
        >
          {analysis.rating}/100
        </span>
      }
    >
      <div className="flex flex-col gap-3">
        {members.length === 1 ? (
          <p className="m-0 text-[15px] leading-relaxed text-ink-dim">
            มีสมาชิกคนเดียว เพิ่มอีกคนแล้วระบบจะเริ่มจับคู่ความสัมพันธ์ให้
          </p>
        ) : (
          // Wide enough for the graph to sit beside the pair list instead of
          // pushing it a full screen down.
          <div className="grid gap-3 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
            <div className="win-sunken grid place-items-center p-3">
              <RelationGraph nodes={members} edges={analysis.pairs} size={400} />
            </div>

            <div className="win-sunken p-3">
              <h3 className="m-0 mb-2 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-ink-dim">
                PAIR SCORES
              </h3>
              <ul className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-2">
                {(() => {
                  const sorted = [...analysis.pairs].sort((x, y) => y.score - x.score);
                  const best = sorted.length > 1 ? sorted[0] : null;
                  const worst = sorted.length > 1 ? sorted[sorted.length - 1] : null;
                  return sorted.map((p) => {
                    const a = members.find((m) => m.id === p.a)!;
                    const b = members.find((m) => m.id === p.b)!;
                    const detail = pair_detail[`${p.a}:${p.b}`];
                    const tag =
                      best && p.a === best.a && p.b === best.b
                        ? ({ label: "BEST MATCH", tone: "good" } as const)
                        : worst && p.a === worst.a && p.b === worst.b
                          ? ({ label: "WATCH OUT", tone: "bad" } as const)
                          : null;
                    return (
                      <PairScoreCard
                        key={`${p.a}-${p.b}`}
                        a={a}
                        b={b}
                        score={p.score}
                        headline={detail?.headline}
                        interactions={detail?.interactions}
                        tag={tag}
                      />
                    );
                  });
                })()}
              </ul>
            </div>
          </div>
        )}

        <div className="win-sunken p-3">
          <h3 className="m-0 mb-2 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-ink-dim">
            PARTY ELEMENTS
          </h3>
          <ul className="m-0 grid list-none grid-cols-5 gap-2 p-0">
            {WUXING.map((el: Element) => {
              const v = analysis.element_coverage[el];
              return (
                <li key={el} className="win px-1 py-2 text-center">
                  <span className="block text-[19px] leading-none" style={{ color: ELEMENT_HEX[el] }}>
                    {ELEMENT_GLYPH[el]}
                  </span>
                  <span className="mt-1 block font-[family-name:var(--font-ui)] text-[10px] text-ink-dim">
                    {ELEMENT_LABEL[el]}
                  </span>
                  <span
                    className="mt-0.5 block font-[family-name:var(--font-ui)] text-[15px]"
                    style={{ color: v === 0 ? "#f04a35" : "#f2f4ff" }}
                  >
                    {v}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        {(analysis.synergies.length > 0 || analysis.frictions.length > 0) && (
          <div className="grid gap-3 md:grid-cols-2">
            {analysis.synergies.length > 0 && (
              <div className="win-sunken p-3">
                <h3 className="m-0 mb-1.5 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-wood">
                  SYNERGIES
                </h3>
                <ul className="m-0 list-none space-y-1.5 p-0">
                  {analysis.synergies.map((s) => (
                    <li key={s.key}>
                      <p className="m-0 text-[14px] text-ink">{s.title}</p>
                      <p className="m-0 text-[13px] leading-snug text-ink-dim">{s.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {analysis.frictions.length > 0 && (
              <div className="win-sunken p-3">
                <h3 className="m-0 mb-1.5 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-fire">
                  WATCH OUT
                </h3>
                <ul className="m-0 list-none space-y-1.5 p-0">
                  {analysis.frictions.map((f) => (
                    <li key={f.key}>
                      <p className="m-0 text-[14px] text-ink">{f.title}</p>
                      <p className="m-0 text-[13px] leading-snug text-ink-dim">{f.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {members.length >= 2 && (
          <div className="win-sunken flex flex-col gap-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-ink-dim">
                TACTICAL BRIEF
              </h3>
              <button
                onClick={generateBrief}
                disabled={loading}
                className="btn-pixel flex items-center gap-1.5 px-2 py-1.5 text-[12px]"
              >
                <Sparkle size={12} weight="fill" />
                {loading ? "THINKING..." : brief ? "REGENERATE" : "GENERATE"}
              </button>
            </div>

            {note ? <p className="m-0 text-[13px] text-gold">{note}</p> : null}
            {stale ? (
              <p className="m-0 text-[13px] text-gold">ปาร์ตี้เปลี่ยนไปแล้ว กด REGENERATE เพื่ออัปเดต</p>
            ) : null}

            {loading && !brief ? (
              <div className="flex flex-col gap-2" aria-busy="true">
                {[0, 1].map((i) => (
                  <div key={i} className="win h-12 opacity-40" />
                ))}
              </div>
            ) : brief ? (
              <div className="flex flex-col gap-2">
                <p className="m-0 font-[family-name:var(--font-ui)] text-[15px] text-gold">
                  {brief.title}
                </p>
                <p className="m-0 max-w-[78ch] text-[15px] leading-relaxed">{brief.verdict}</p>
                <ul className="m-0 grid list-none gap-1.5 p-0 md:grid-cols-2">
                  {brief.roles.map((r) => {
                    const m = findMember(members, r.person);
                    return (
                      <li key={r.person} className="win flex items-start gap-2 px-2 py-1.5">
                        {m ? <Portrait member={m} /> : null}
                        <div className="min-w-0">
                          <p className="m-0 text-[14px]">
                            <span className="text-gold">{r.role}</span>
                            <span className="text-ink-dim"> · </span>
                            {r.person}
                          </p>
                          <p className="m-0 mt-0.5 text-[13px] leading-snug text-ink-dim">{r.why}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="grid gap-2 md:grid-cols-2">
                  {brief.synergy_notes.length > 0 && (
                    <ul className="m-0 list-none space-y-1 p-0">
                      {brief.synergy_notes.map((s) => (
                        <li key={s} className="max-w-[62ch] text-[14px] leading-relaxed">
                          <span className="text-wood">+ </span>
                          {s}
                        </li>
                      ))}
                    </ul>
                  )}
                  {brief.watch_outs.length > 0 && (
                    <ul className="m-0 list-none space-y-1 p-0">
                      {brief.watch_outs.map((w) => (
                        <li key={w} className="max-w-[62ch] text-[14px] leading-relaxed">
                          <span className="text-fire">! </span>
                          {w}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {brief.chemistry?.length > 0 ? (
                  <div className="win-sunken p-2.5">
                    <h4 className="m-0 mb-2 font-[family-name:var(--font-ui)] text-[11px] tracking-widest text-ink-dim">
                      เคมีนอกเรื่องงาน
                    </h4>
                    <ul className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-2">
                      {brief.chemistry.map((c, i) => {
                        const a = findMember(members, c.people[0]);
                        const b = findMember(members, c.people[1]);
                        return (
                          <li key={i} className="win flex items-start gap-2 px-2 py-1.5">
                            <div className="flex shrink-0 items-center gap-1">
                              {a ? <Portrait member={a} /> : null}
                              {b ? <Portrait member={b} mirrored /> : null}
                            </div>
                            <div className="min-w-0">
                              <VibeBadge vibe={c.vibe} />
                              <p className="m-0 mt-1 text-[13px] leading-snug text-ink-dim">{c.note}</p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}

                <p className="m-0 text-[14px] leading-relaxed text-ink-dim">
                  ควรเติมต่อ: {brief.next_pick}
                </p>
              </div>
            ) : (
              <p className="m-0 max-w-[70ch] text-[14px] leading-relaxed text-ink-dim">
                คะแนนและกราฟข้างบนคำนวณเองทั้งหมด กดปุ่มนี้ถ้าอยากได้บรีฟแบบเล่าเป็นเรื่อง
              </p>
            )}
          </div>
        )}
      </div>
    </Window>
  );
}

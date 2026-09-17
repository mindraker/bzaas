"use client";

import { Handshake, Lightning, MagicWand, Sparkle, Sword } from "@phosphor-icons/react";
import { Window } from "./Window";
import { PairScoreCard, Portrait, scoreColor } from "./PairScoreCard";
import { VibeBadge } from "./CategoryIcon";
import { spriteUrl } from "@/lib/bazi/sprites";
import { ELEMENT_GLYPH, ELEMENT_HEX, ELEMENT_LABEL } from "@/lib/ui";
import { WUXING } from "@/lib/bazi/tables";
import type { PairCompat, PartyAnalysis } from "@/lib/bazi/relations";
import type { AllianceAnalysis } from "@/lib/bazi/alliance";
import type { Element } from "@/lib/bazi/types";
import type { RelationshipVibe } from "@/lib/vibes";

export interface AllianceMember {
  id: string;
  name: string;
  stem: string;
  element: Element;
}

export interface SideAnalysis {
  party_id: string;
  members: AllianceMember[];
  analysis: PartyAnalysis;
  party_hash: string;
}

export interface AlliancePayload {
  left: SideAnalysis;
  right: SideAnalysis;
  cross: AllianceAnalysis;
  cross_pair_detail: Record<string, PairCompat>;
  alliance_hash: string;
}

export interface AllianceBrief {
  alliance_name: string;
  verdict: string;
  pairings: { left: string; right: string; note: string }[];
  compatibilities: string[];
  conflicts: string[];
  chemistry: { left: string; right: string; vibe: RelationshipVibe; note: string }[];
  formation: string;
}

/** A brief names people by string; find their side's sprite data back by name,
 *  loosely, in case the model paraphrases a name slightly. */
function findAllianceMember(members: AllianceMember[], name: string): AllianceMember | undefined {
  return (
    members.find((m) => m.name === name) ??
    members.find((m) => m.name.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(m.name.toLowerCase()))
  );
}

function yFor(i: number, count: number, top: number, bottom: number): number {
  if (count <= 1) return (top + bottom) / 2;
  return top + (i * (bottom - top)) / (count - 1);
}

/**
 * The battlefield: two sides of sprites facing off with a magic-beam mesh between
 * them. Every beam is a real cross-pair score, not decoration - colour, width and
 * the sparkle/bolt glyph at its midpoint all read straight off `cross.pairs`.
 */
function BattleDiagram({
  left,
  right,
  cross,
  crossPairDetail,
  onOpenPerson,
}: {
  left: SideAnalysis;
  right: SideAnalysis;
  cross: AllianceAnalysis;
  crossPairDetail: Record<string, PairCompat>;
  onOpenPerson: (id: string) => void;
}) {
  const W = 720;
  const rows = Math.max(left.members.length, right.members.length, 1);
  const H = Math.max(240, 76 * rows + 60);
  const pad = 56;
  const leftX = 96;
  const rightX = W - 96;
  const midX = W / 2;
  const midY = H / 2;

  const leftPos = left.members.map((_, i) => ({ x: leftX, y: yFor(i, left.members.length, pad, H - pad) }));
  const rightPos = right.members.map((_, i) => ({ x: rightX, y: yFor(i, right.members.length, pad, H - pad) }));

  return (
    <figure className="m-0">
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="สมรภูมิความสัมพันธ์ระหว่างสองปาร์ตี้">
        <defs>
          <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="vsGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f5c542" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#f5c542" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* faint ground mist */}
        <rect x="0" y="0" width={W} height={H} fill="url(#vsGlow)" opacity={0.35} />

        {/* the beam mesh, every cross pair */}
        {cross.pairs.map((p) => {
          const li = left.members.findIndex((m) => m.id === p.a);
          const ri = right.members.findIndex((m) => m.id === p.b);
          if (li < 0 || ri < 0) return null;
          const p1 = leftPos[li];
          const p2 = rightPos[ri];
          const detail = crossPairDetail[`${p.a}:${p.b}`];
          const isClash = detail?.interactions.some((i) => i.kind === "clash") ?? false;
          const isBest = cross.best_pair && p.a === cross.best_pair.a && p.b === cross.best_pair.b;
          const isWorst = cross.worst_pair && p.a === cross.worst_pair.a && p.b === cross.worst_pair.b;
          const notable = isBest || isWorst;

          const color = scoreColor(p.score);
          const deviation = Math.abs(p.score - 50);
          const width = notable ? 3.2 : Math.max(0.75, Math.min(2.4, deviation / 22));
          const opacity = notable ? 0.95 : Math.max(0.14, Math.min(0.6, deviation / 60));

          const mx = (p1.x + p2.x) / 2;
          const my = (p1.y + p2.y) / 2;
          const bow = (my - midY) * 0.18;

          return (
            <g key={`${p.a}-${p.b}`}>
              <path
                d={`M ${p1.x + 30} ${p1.y} Q ${mx} ${my + bow} ${p2.x - 30} ${p2.y}`}
                fill="none"
                stroke={color}
                strokeWidth={width}
                strokeDasharray={isClash ? "2 4" : undefined}
                opacity={opacity}
                filter={notable ? "url(#glow)" : undefined}
                className={notable ? (isClash ? "clash-beam" : "spark-beam") : undefined}
              />
              {notable ? (
                <text
                  x={mx}
                  y={my + bow}
                  textAnchor="middle"
                  fontSize={16}
                  fill={color}
                  className={isClash ? "" : "spark-glyph"}
                >
                  {isClash ? "⚡" : "✦"}
                </text>
              ) : null}
            </g>
          );
        })}

        {/* VS banner */}
        <g>
          <circle cx={midX} cy={midY} r={30} fill="#0a0f33" stroke="#f5c542" strokeWidth={2} className="vs-spin" />
          <circle
            cx={midX}
            cy={midY}
            r={38}
            fill="none"
            stroke="#f5c542"
            strokeWidth={1.5}
            strokeDasharray="4 6"
            opacity={0.6}
            className="vs-spin-rev"
          />
          <text
            x={midX}
            y={midY - 2}
            textAnchor="middle"
            fontSize={13}
            fill="#f5c542"
            className="font-[family-name:var(--font-display)]"
          >
            VS
          </text>
          <text x={midX} y={midY + 14} textAnchor="middle" fontSize={10} fill="#9aa4d8" className="font-[family-name:var(--font-ui)]">
            {cross.rating}
          </text>
        </g>

        {/* left roster */}
        {left.members.map((m, i) => {
          const p = leftPos[i];
          const hex = ELEMENT_HEX[m.element];
          return (
            <g key={m.id} className="cursor-pointer" onClick={() => onOpenPerson(m.id)}>
              <rect x={p.x - 27} y={p.y - 27} width={54} height={54} fill="#0a0f33" stroke={hex} strokeWidth={2.5} />
              <image
                href={spriteUrl(m.stem)}
                x={p.x - 22}
                y={p.y - 22}
                width={44}
                height={44}
                style={{ imageRendering: "pixelated" }}
              />
              <text x={p.x} y={p.y + 42} textAnchor="middle" fontSize={11} fill="#f2f4ff" className="font-[family-name:var(--font-ui)]">
                {m.name.length > 8 ? `${m.name.slice(0, 7)}…` : m.name}
              </text>
              <text x={p.x} y={p.y - 34} textAnchor="middle" fontSize={11} fill={hex}>
                {ELEMENT_GLYPH[m.element]}
              </text>
            </g>
          );
        })}

        {/* right roster, mirrored orientation */}
        {right.members.map((m, i) => {
          const p = rightPos[i];
          const hex = ELEMENT_HEX[m.element];
          return (
            <g key={m.id} className="cursor-pointer" onClick={() => onOpenPerson(m.id)}>
              <rect x={p.x - 27} y={p.y - 27} width={54} height={54} fill="#0a0f33" stroke={hex} strokeWidth={2.5} />
              <image
                href={spriteUrl(m.stem)}
                x={p.x - 22}
                y={p.y - 22}
                width={44}
                height={44}
                transform={`scale(-1,1) translate(${-(2 * p.x)},0)`}
                style={{ imageRendering: "pixelated" }}
              />
              <text x={p.x} y={p.y + 42} textAnchor="middle" fontSize={11} fill="#f2f4ff" className="font-[family-name:var(--font-ui)]">
                {m.name.length > 8 ? `${m.name.slice(0, 7)}…` : m.name}
              </text>
              <text x={p.x} y={p.y - 34} textAnchor="middle" fontSize={11} fill={hex}>
                {ELEMENT_GLYPH[m.element]}
              </text>
            </g>
          );
        })}
      </svg>

      <figcaption className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-dim">
        <span className="flex items-center gap-1.5 text-wood">
          <span aria-hidden>✦</span> คู่เข้ากันที่สุด
        </span>
        <span className="flex items-center gap-1.5 text-fire">
          <span aria-hidden>⚡</span> คู่ปะทะที่สุด
        </span>
        <span>เส้นสว่าง = เข้ากัน · เส้นจาง = เฉย ๆ</span>
      </figcaption>
    </figure>
  );
}

function ElementRow({ coverage, missing }: { coverage: Record<Element, number>; missing: Element[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-5 gap-2 p-0">
      {WUXING.map((el) => (
        <li key={el} className="win px-1 py-2 text-center">
          <span className="block text-[19px] leading-none" style={{ color: ELEMENT_HEX[el] }}>
            {ELEMENT_GLYPH[el]}
          </span>
          <span className="mt-1 block font-[family-name:var(--font-ui)] text-[10px] text-ink-dim">
            {ELEMENT_LABEL[el]}
          </span>
          <span
            className="mt-0.5 block font-[family-name:var(--font-ui)] text-[15px]"
            style={{ color: missing.includes(el) ? "#f04a35" : "#f2f4ff" }}
          >
            {coverage[el]}
          </span>
        </li>
      ))}
    </ul>
  );
}

function InternalMini({ side, label }: { side: SideAnalysis; label: string }) {
  return (
    <div className="win-sunken p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="m-0 font-[family-name:var(--font-ui)] text-[11px] tracking-widest text-ink-dim">
          {label} · INTERNAL SYNERGY
        </h4>
        <span className="font-[family-name:var(--font-ui)] text-[13px]" style={{ color: scoreColor(side.analysis.rating) }}>
          {side.analysis.rating}/100
        </span>
      </div>
      {side.analysis.synergies[0] ? (
        <p className="m-0 mt-1.5 text-[13px] leading-snug text-wood">+ {side.analysis.synergies[0].title}</p>
      ) : null}
      {side.analysis.frictions[0] ? (
        <p className="m-0 mt-0.5 text-[13px] leading-snug text-fire">! {side.analysis.frictions[0].title}</p>
      ) : null}
    </div>
  );
}

export function BattleField({
  data,
  onOpenPerson,
  brief,
  briefLoading,
  briefNote,
  stale,
  onGenerateBrief,
}: {
  data: AlliancePayload;
  onOpenPerson: (id: string) => void;
  brief: AllianceBrief | null;
  briefLoading: boolean;
  briefNote: string | null;
  stale: boolean;
  onGenerateBrief: () => void;
}) {
  const { left, right, cross } = data;

  return (
    <div className="flex flex-col gap-3">
      <Window
        title="BATTLEFIELD"
        right={
          <span className="font-[family-name:var(--font-ui)] text-[13px]" style={{ color: scoreColor(cross.rating) }}>
            ALLIANCE {cross.rating}/100
          </span>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <InternalMini side={left} label="LEFT" />
            <InternalMini side={right} label="RIGHT" />
          </div>

          <div className="win-sunken p-2">
            <BattleDiagram left={left} right={right} cross={cross} crossPairDetail={data.cross_pair_detail} onOpenPerson={onOpenPerson} />
          </div>

          {cross.pairs.length > 0 ? (
            <div className="win-sunken p-3">
              <h3 className="m-0 mb-2 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-ink-dim">
                CROSS-PAIR SCORES
              </h3>
              <ul className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-2">
                {[...cross.pairs]
                  .sort((a, b) => b.score - a.score)
                  .map((p) => {
                    const detail = data.cross_pair_detail[`${p.a}:${p.b}`];
                    const memberA = left.members.find((m) => m.id === p.a)!;
                    const memberB = right.members.find((m) => m.id === p.b)!;
                    const isBest = cross.best_pair && p.a === cross.best_pair.a && p.b === cross.best_pair.b;
                    const isWorst = cross.worst_pair && p.a === cross.worst_pair.a && p.b === cross.worst_pair.b;
                    return (
                      <PairScoreCard
                        key={`${p.a}-${p.b}`}
                        a={memberA}
                        b={memberB}
                        score={p.score}
                        headline={detail?.headline}
                        interactions={detail?.interactions}
                        tag={
                          isBest
                            ? { label: "BEST COMBO", tone: "good" }
                            : isWorst
                              ? { label: "AVOID PAIRING", tone: "bad" }
                              : null
                        }
                      />
                    );
                  })}
              </ul>
            </div>
          ) : null}

          <div className="win-sunken p-3">
            <h3 className="m-0 mb-2 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-ink-dim">
              COMBINED ELEMENTS
            </h3>
            <ElementRow coverage={cross.combined_element_coverage} missing={cross.combined_missing_elements} />
          </div>

          {(cross.synergies.length > 0 || cross.frictions.length > 0) && (
            <div className="grid gap-3 md:grid-cols-2">
              {cross.synergies.length > 0 && (
                <div className="win-sunken p-3">
                  <h3 className="m-0 mb-1.5 flex items-center gap-1.5 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-wood">
                    <Handshake size={14} weight="fill" /> COMPATIBLE
                  </h3>
                  <ul className="m-0 list-none space-y-1.5 p-0">
                    {cross.synergies.map((s) => (
                      <li key={s.key}>
                        <p className="m-0 text-[14px] text-ink">{s.title}</p>
                        <p className="m-0 text-[13px] leading-snug text-ink-dim">{s.detail}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {cross.frictions.length > 0 && (
                <div className="win-sunken p-3">
                  <h3 className="m-0 mb-1.5 flex items-center gap-1.5 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-fire">
                    <Lightning size={14} weight="fill" /> CONFLICTS
                  </h3>
                  <ul className="m-0 list-none space-y-1.5 p-0">
                    {cross.frictions.map((f) => (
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

          <div className="win-sunken flex flex-col gap-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 font-[family-name:var(--font-ui)] text-[12px] tracking-widest text-ink-dim">
                WAR COUNCIL BRIEF
              </h3>
              <button onClick={onGenerateBrief} disabled={briefLoading} className="btn-pixel flex items-center gap-1.5 px-2 py-1.5 text-[12px]">
                <MagicWand size={12} weight="fill" />
                {briefLoading ? "SUMMONING..." : brief ? "REGENERATE" : "SUMMON COUNCIL"}
              </button>
            </div>

            {briefNote ? <p className="m-0 text-[13px] text-gold">{briefNote}</p> : null}
            {stale ? <p className="m-0 text-[13px] text-gold">ทัพเปลี่ยนไปแล้ว กด REGENERATE เพื่ออัปเดต</p> : null}

            {briefLoading && !brief ? (
              <div className="flex flex-col gap-2" aria-busy="true">
                {[0, 1].map((i) => (
                  <div key={i} className="win h-12 opacity-40" />
                ))}
              </div>
            ) : brief ? (
              <div className="flex flex-col gap-2">
                <p className="m-0 flex items-center gap-1.5 font-[family-name:var(--font-ui)] text-[15px] text-gold">
                  <Sword size={14} weight="fill" /> {brief.alliance_name}
                </p>
                <p className="m-0 max-w-[78ch] text-[15px] leading-relaxed">{brief.verdict}</p>

                {brief.pairings.length > 0 ? (
                  <ul className="m-0 grid list-none gap-1.5 p-0 md:grid-cols-2">
                    {brief.pairings.map((p, i) => {
                      const a = findAllianceMember(left.members, p.left);
                      const b = findAllianceMember(right.members, p.right);
                      return (
                        <li key={i} className="win flex items-start gap-2 px-2 py-1.5">
                          <div className="flex shrink-0 items-center gap-1">
                            {a ? <Portrait member={a} /> : null}
                            {b ? <Portrait member={b} mirrored /> : null}
                          </div>
                          <div className="min-w-0">
                            <p className="m-0 text-[14px]">
                              <span className="text-gold">{p.left}</span>
                              <span className="text-ink-dim"> × </span>
                              <span className="text-gold">{p.right}</span>
                            </p>
                            <p className="m-0 mt-0.5 text-[13px] leading-snug text-ink-dim">{p.note}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}

                <div className="grid gap-2 md:grid-cols-2">
                  {brief.compatibilities.length > 0 && (
                    <ul className="m-0 list-none space-y-1 p-0">
                      {brief.compatibilities.map((s) => (
                        <li key={s} className="max-w-[62ch] text-[14px] leading-relaxed">
                          <span className="text-wood">
                            <Sparkle size={12} weight="fill" className="mb-0.5 inline" />{" "}
                          </span>
                          {s}
                        </li>
                      ))}
                    </ul>
                  )}
                  {brief.conflicts.length > 0 && (
                    <ul className="m-0 list-none space-y-1 p-0">
                      {brief.conflicts.map((w) => (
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
                      เคมีนอกเรื่องงานข้ามกิลด์
                    </h4>
                    <ul className="m-0 grid list-none gap-1.5 p-0 sm:grid-cols-2">
                      {brief.chemistry.map((c, i) => {
                        const a = findAllianceMember(left.members, c.left);
                        const b = findAllianceMember(right.members, c.right);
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

                <p className="m-0 text-[14px] leading-relaxed text-ink-dim">กลยุทธ์: {brief.formation}</p>
              </div>
            ) : (
              <p className="m-0 max-w-[70ch] text-[14px] leading-relaxed text-ink-dim">
                คะแนนและสมรภูมิด้านบนคำนวณเองทั้งหมด กดปุ่มนี้ถ้าอยากได้แผนรบแบบเล่าเป็นเรื่อง
              </p>
            )}
          </div>
        </div>
      </Window>
    </div>
  );
}

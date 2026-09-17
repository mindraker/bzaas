"use client";

import Image from "next/image";
import { spriteUrl } from "@/lib/bazi/sprites";
import { ELEMENT_HEX } from "@/lib/ui";
import type { Element } from "@/lib/bazi/types";
import type { BranchInteraction } from "@/lib/bazi/relations";

export interface PairScoreMember {
  id: string;
  name: string;
  stem: string;
  element: Element;
}

export function scoreColor(score: number): string {
  if (score >= 72) return "#35c47a";
  if (score >= 55) return "#f2b83f";
  return "#f04a35";
}

const MAX_DOTS = 6;

/** One member's sprite, facing inward toward the other side of the card. Exported
 *  so any list that names a subject (brief roles, pairings, chemistry notes) can
 *  show their portrait instead of just their name. */
export function Portrait({ member, mirrored = false }: { member: PairScoreMember; mirrored?: boolean }) {
  const hex = ELEMENT_HEX[member.element];
  return (
    <div className="flex w-14 shrink-0 flex-col items-center gap-1">
      <div
        className="grid h-11 w-11 place-items-center overflow-hidden border-2"
        style={{ borderColor: hex, background: "#0a0f33" }}
      >
        <Image
          src={spriteUrl(member.stem)}
          alt=""
          width={38}
          height={38}
          className="pixel idle"
          style={{
            maxHeight: 38,
            maxWidth: 38,
            width: "auto",
            height: "auto",
            transform: mirrored ? "scaleX(-1)" : undefined,
          }}
        />
      </div>
      <p className="m-0 w-full truncate text-center font-[family-name:var(--font-ui)] text-[10px] leading-tight text-ink-dim">
        {member.name}
      </p>
    </div>
  );
}

/** Every branch interaction gets its own glyph - a sparkle for harmony or a trine,
 *  a bolt for a clash - so the pair's texture reads at a glance instead of as a
 *  "N harmony · N clash" line every card repeats. */
function InteractionDots({ interactions }: { interactions: BranchInteraction[] }) {
  if (interactions.length === 0) {
    return <span className="text-[11px] text-ink-dim" aria-hidden>·</span>;
  }
  const shown = interactions.slice(0, MAX_DOTS);
  const rest = interactions.length - shown.length;
  return (
    <div className="flex flex-wrap items-center justify-center gap-0.5">
      {shown.map((it, i) => (
        <span
          key={i}
          className={it.kind === "clash" ? "clash-beam" : "spark-glyph"}
          style={{ color: it.kind === "clash" ? "#f04a35" : "#35c47a", fontSize: 11, lineHeight: 1 }}
        >
          {it.kind === "clash" ? "⚡" : "✦"}
        </span>
      ))}
      {rest > 0 ? <span className="font-[family-name:var(--font-ui)] text-[9px] text-ink-dim">+{rest}</span> : null}
    </div>
  );
}

/**
 * A pair score, drawn as two facing sprites with a score meter between them
 * instead of a line of stem glyphs and a "N harmony · N clash" caption. Used for
 * both a party's own internal pairs and cross-party alliance pairs, so a player
 * reads every screen with the same battle-card language.
 */
export function PairScoreCard({
  a,
  b,
  score,
  headline,
  interactions = [],
  tag,
}: {
  a: PairScoreMember;
  b: PairScoreMember;
  score: number;
  headline?: string | null;
  interactions?: BranchInteraction[];
  tag?: { label: string; tone: "good" | "bad" } | null;
}) {
  const color = scoreColor(score);
  return (
    <li className="win relative flex flex-col gap-1.5 px-2 py-2">
      {tag ? (
        <span
          className="absolute right-1.5 top-1.5 font-[family-name:var(--font-ui)] text-[9px] tracking-wide"
          style={{ color: tag.tone === "good" ? "#35c47a" : "#f04a35" }}
        >
          {tag.tone === "good" ? "✦" : "⚡"} {tag.label}
        </span>
      ) : null}

      <div className="flex items-center justify-center gap-2">
        <Portrait member={a} />

        <div className="flex flex-col items-center gap-1 px-1">
          <span
            className="font-[family-name:var(--font-ui)] text-[22px] leading-none"
            style={{ color }}
          >
            {score}
          </span>
          <div className="h-1 w-16 overflow-hidden bg-[#050813]">
            <div className="bar-fill h-full" style={{ width: `${score}%`, background: color }} />
          </div>
          <InteractionDots interactions={interactions} />
        </div>

        <Portrait member={b} mirrored />
      </div>

      {headline ? <p className="m-0 text-center text-[12px] leading-snug text-ink-dim">{headline}</p> : null}
    </li>
  );
}

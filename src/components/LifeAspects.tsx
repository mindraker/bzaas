"use client";

import { useState } from "react";
import { LIFE_ORDER } from "@/lib/bazi/life";
import type { LifeReport } from "@/lib/bazi/types";

/**
 * The add-on reading: relationships, family, character, study, health, timing, and
 * travel. Each card shows the verdict up front and keeps the chart facts it was read
 * from behind a toggle, so nothing here is an unsourced claim.
 */
export function LifeAspects({ life }: { life: LifeReport }) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="lg:columns-2 lg:gap-2 [&>article]:mb-2 [&>article]:break-inside-avoid">
      {LIFE_ORDER.map((key) => {
        const a = life[key];
        const showing = open === a.id;
        return (
          <article key={a.id} className="win flex flex-col gap-1.5 px-2.5 py-2">
            <h4 className="m-0 flex items-center gap-2 font-[family-name:var(--font-ui)] text-[12px] font-semibold tracking-[0.14em] text-ink-dim">
              <span aria-hidden className="text-[15px]">
                {a.icon}
              </span>
              {a.label}
            </h4>
            <p className="m-0 text-[15px] leading-relaxed text-gold">{a.verdict}</p>
            <p className="m-0 text-[14px] leading-relaxed">{a.detail}</p>
            {a.caveat ? (
              <p className="m-0 text-[13px] leading-relaxed text-ink-dim">{a.caveat}</p>
            ) : null}

            <button
              type="button"
              onClick={() => setOpen(showing ? null : a.id)}
              aria-expanded={showing}
              className="self-start font-[family-name:var(--font-ui)] text-[11px] tracking-[0.12em] text-ink-dim underline decoration-dotted underline-offset-4 hover:text-gold"
            >
              {showing ? "ซ่อนที่มา" : "ดูที่มาจากผัง"}
            </button>
            {showing ? (
              <ul className="m-0 list-none space-y-0.5 border-t border-[#2b3878] p-0 pt-1.5">
                {a.evidence.map((e) => (
                  <li key={e} className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
                    {e}
                  </li>
                ))}
              </ul>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

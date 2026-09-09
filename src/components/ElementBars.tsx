import { ELEMENT_GLYPH, ELEMENT_HEX, ELEMENT_LABEL } from "@/lib/ui";
import { WUXING } from "@/lib/bazi/tables";
import type { ElementCount } from "@/lib/bazi/types";

/**
 * The eight-character element tally. Bars sit on a sunken track with a 2px surface
 * gap, and every row carries its glyph and label so the colour is never the only cue.
 */
export function ElementBars({ count, max = 8 }: { count: ElementCount; max?: number }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
      {WUXING.map((el) => {
        const value = count[el];
        const pct = Math.max(2, (value / max) * 100);
        return (
          <li key={el} className="flex items-center gap-2">
            <span
              className="grid h-5 w-5 shrink-0 place-items-center text-[15px] leading-none"
              style={{ color: ELEMENT_HEX[el] }}
              aria-hidden
            >
              {ELEMENT_GLYPH[el]}
            </span>
            <span className="w-11 shrink-0 font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
              {ELEMENT_LABEL[el]}
            </span>
            <span className="win-sunken relative h-3 flex-1">
              <span
                className="bar-fill absolute inset-y-0.5 left-0.5 block"
                style={{ width: `calc(${pct}% - 4px)`, background: ELEMENT_HEX[el] }}
              />
            </span>
            <span className="w-4 shrink-0 text-right font-[family-name:var(--font-ui)] text-[13px]">
              {value}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

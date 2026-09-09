import { ELEMENT_HEX } from "@/lib/ui";
import { ANIMAL_TH } from "@/lib/bazi/tables";
import type { Branch, HiddenStem, Polarity, Stem } from "@/lib/bazi/types";

/**
 * The published-chart layout: a stem row over a branch row, each branch listing its
 * hidden stems at decreasing weight for decreasing qi. Columns run Hour, Day, Month,
 * Year, which is the traditional reading order and puts the Day Master second.
 */

function polarityLabel(p: Polarity): string {
  return p === "Yang" ? "YANG" : "YIN";
}

function elementLabel(el: string, p: Polarity): string {
  return `${polarityLabel(p)} ${el.toUpperCase()}`;
}

export function StemCell({
  stem,
  caption,
  highlight = false,
  tenGod,
  size = "lg",
}: {
  stem: Stem;
  caption: string;
  highlight?: boolean;
  tenGod?: string | null;
  size?: "lg" | "sm";
}) {
  const hex = ELEMENT_HEX[stem.element];
  const big = size === "lg";
  return (
    <div
      className="win-sunken flex flex-col items-center justify-center gap-1 px-1.5 py-2 text-center"
      style={
        highlight
          ? { background: hex, boxShadow: `inset 0 0 0 2px #05070f, 0 0 0 2px ${hex}` }
          : undefined
      }
    >
      <p className="m-0 font-[family-name:var(--font-ui)] text-[10px] tracking-[0.16em]"
         style={{ color: highlight ? "#08101f" : "#9aa4d8" }}>
        {caption}
      </p>
      <p
        className={`m-0 leading-none ${big ? "text-[34px]" : "text-[26px]"}`}
        style={{ color: highlight ? "#08101f" : hex }}
      >
        {stem.zh}
      </p>
      <p
        className="m-0 font-[family-name:var(--font-ui)] text-[10px] font-semibold leading-tight tracking-[0.08em]"
        style={{ color: highlight ? "#08101f" : hex }}
      >
        {elementLabel(stem.element, stem.polarity)}
      </p>
      <p
        className="m-0 text-[12px] leading-tight"
        style={{ color: highlight ? "#0d1630" : "#9aa4d8" }}
      >
        {tenGod === null ? "日主 ตัวเรา" : (tenGod ?? "")}
      </p>
    </div>
  );
}

export function BranchCell({
  branch,
  hidden,
  size = "lg",
}: {
  branch: Branch;
  hidden: HiddenStem[];
  size?: "lg" | "sm";
}) {
  const hex = ELEMENT_HEX[branch.element];
  const big = size === "lg";
  // Main qi reads largest, residual qi smallest, matching the published charts.
  const weights = ["text-[12px]", "text-[11px]", "text-[10px]"];
  return (
    <div className="win-sunken flex flex-col items-center gap-1 px-1.5 py-2 text-center">
      <p className={`m-0 leading-none ${big ? "text-[34px]" : "text-[26px]"}`} style={{ color: hex }}>
        {branch.zh}
      </p>
      <p
        className="m-0 font-[family-name:var(--font-ui)] text-[11px] font-semibold leading-tight tracking-[0.06em]"
        style={{ color: hex }}
      >
        {branch.animal.toUpperCase()}
      </p>
      <p className="m-0 font-[family-name:var(--font-ui)] text-[10px] leading-tight text-ink-dim">
        {elementLabel(branch.element, branch.polarity)}
      </p>
      <p className="m-0 text-[11px] leading-tight text-ink-dim">{ANIMAL_TH[branch.animal]}</p>
      <ul className="m-0 mt-0.5 flex w-full list-none flex-col gap-0.5 border-t border-[#2b3878] p-0 pt-1">
        {hidden.map((h, i) => (
          <li
            key={h.zh}
            className={`leading-tight ${weights[Math.min(i, 2)]}`}
            style={{ color: ELEMENT_HEX[h.element] }}
          >
            <span>{h.zh}</span>{" "}
            <span className="font-[family-name:var(--font-ui)] tracking-[0.04em] opacity-90">
              {elementLabel(h.element, h.polarity)}
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 text-[11px] leading-tight text-ink-dim">{hidden[0]?.ten_god}</p>
    </div>
  );
}

export interface PillarColumn {
  caption: string;
  stem: Stem;
  branch: Branch;
  hidden: HiddenStem[];
  tenGod?: string | null;
  highlight?: boolean;
}

export function PillarGrid({ columns, size = "lg" }: { columns: PillarColumn[]; size?: "lg" | "sm" }) {
  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
    >
      {columns.map((c) => (
        <StemCell
          key={`s-${c.caption}`}
          stem={c.stem}
          caption={c.caption}
          highlight={c.highlight}
          tenGod={c.tenGod}
          size={size}
        />
      ))}
      {columns.map((c) => (
        <BranchCell key={`b-${c.caption}`} branch={c.branch} hidden={c.hidden} size={size} />
      ))}
    </div>
  );
}

"use client";

import { MagnifyingGlass } from "@phosphor-icons/react";
import { ALL_CLASSES } from "@/lib/bazi/sprites";

/**
 * Name search plus a class filter, both view-only: they narrow which roster cards
 * render, nothing about membership or ownership. Kept as one small bar so it reads
 * as part of the ROSTER window rather than a separate panel.
 */
export function RosterFilters({
  query,
  onQuery,
  cls,
  onClass,
  shown,
  total,
}: {
  query: string;
  onQuery: (v: string) => void;
  cls: string;
  onClass: (v: string) => void;
  shown: number;
  total: number;
}) {
  const filtered = query.trim() !== "" || cls !== "all";

  return (
    <div className="mb-2 flex flex-col gap-1">
      <div className="flex gap-1.5">
        <div className="relative min-w-0 flex-1">
          <MagnifyingGlass
            size={12}
            weight="bold"
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-ink-dim"
          />
          <input
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="ค้นหาชื่อ..."
            aria-label="ค้นหาชื่อในรอสเตอร์"
            className="field w-full py-1.5 pl-6 pr-2 text-[13px]"
          />
        </div>
        <select
          value={cls}
          onChange={(e) => onClass(e.target.value)}
          aria-label="กรองตามคลาส"
          className="field shrink-0 py-1.5 pl-1.5 pr-1 text-[11px]"
        >
          <option value="all">ALL CLASS</option>
          {ALL_CLASSES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      {filtered ? (
        <p className="m-0 font-[family-name:var(--font-ui)] text-[11px] text-ink-dim">
          พบ {shown}/{total}
        </p>
      ) : null}
    </div>
  );
}

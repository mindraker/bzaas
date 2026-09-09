"use client";

import { useId, useState } from "react";
import { STAT_AXES } from "@/lib/ui";
import type { Stats } from "@/lib/bazi/types";

/**
 * Six-axis radar for one person's stats. One series, so no legend box: the panel
 * title names it and every axis is directly labeled. Rings are recessive; the hover
 * layer gives the exact value per axis.
 */
export function SpiderChart({
  stats,
  color,
  size = 240,
}: {
  stats: Stats;
  color: string;
  size?: number;
}) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);

  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 34;
  const n = STAT_AXES.length;

  const point = (i: number, value: number) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    const d = (value / 100) * r;
    return [cx + Math.cos(angle) * d, cy + Math.sin(angle) * d] as const;
  };

  const values = STAT_AXES.map((a) => stats[a.key]);
  const polygon = values.map((v, i) => point(i, v).join(",")).join(" ");

  return (
    <figure className="m-0 flex flex-col items-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-labelledby={`${id}-t`}
        className="overflow-visible"
      >
        <title id={`${id}-t`}>
          แผนภูมิค่าพลังหกด้าน: {STAT_AXES.map((a, i) => `${a.short} ${values[i]}`).join(", ")}
        </title>

        {/* Recessive rings, stepped so the grid reads as a pixel dial not a smooth web. */}
        {[25, 50, 75, 100].map((ring) => (
          <polygon
            key={ring}
            points={STAT_AXES.map((_, i) => point(i, ring).join(",")).join(" ")}
            fill="none"
            stroke="#3a4894"
            strokeWidth={ring === 100 ? 2 : 1}
            strokeOpacity={ring === 100 ? 0.9 : 0.42}
          />
        ))}
        {STAT_AXES.map((_, i) => {
          const [x, y] = point(i, 100);
          return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="#3a4894" strokeWidth={1} strokeOpacity={0.42} />;
        })}

        <polygon points={polygon} fill={color} fillOpacity={0.28} stroke={color} strokeWidth={2} />

        {STAT_AXES.map((axis, i) => {
          const [px, py] = point(i, values[i]);
          const [lx, ly] = point(i, 128);
          const isHover = hover === i;
          return (
            <g key={axis.key}>
              <rect
                x={px - 4}
                y={py - 4}
                width={8}
                height={8}
                fill={color}
                stroke="#05070f"
                strokeWidth={2}
              />
              {/* Hit target is larger than the mark. */}
              <circle
                cx={px}
                cy={py}
                r={14}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                role="button"
                aria-label={`${axis.label} ${values[i]}`}
                className="cursor-pointer outline-none"
              />
              <text
                x={lx}
                y={ly - 4}
                textAnchor="middle"
                className="font-[family-name:var(--font-ui)]"
                fontSize={10}
                fill={isHover ? "#f5c542" : "#9aa4d8"}
              >
                {axis.short}
              </text>
              <text
                x={lx}
                y={ly + 8}
                textAnchor="middle"
                className="font-[family-name:var(--font-ui)]"
                fontSize={11}
                fill={isHover ? "#f5c542" : "#f2f4ff"}
              >
                {values[i]}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-[13px] text-ink-dim">
        {hover === null
          ? "ค่าพลังคำนวณจากการนับธาตุและสิบเทพ"
          : `${STAT_AXES[hover].label} · ${values[hover]}/100`}
      </figcaption>
    </figure>
  );
}

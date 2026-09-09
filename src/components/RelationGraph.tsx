"use client";

import { ELEMENT_GLYPH, ELEMENT_HEX } from "@/lib/ui";
import type { Element } from "@/lib/bazi/types";
import type { PairRelation } from "@/lib/bazi/relations";

export interface GraphNode {
  id: string;
  name: string;
  stem: string;
  element: Element;
}

/**
 * Fixed radial layout, not force-directed: with at most six nodes a circle is
 * stable, deterministic between renders, and never animates into a tangle.
 * Edge meaning is carried by line style plus an arrow marker, never by colour alone.
 */
export function RelationGraph({
  nodes,
  edges,
  size = 340,
}: {
  nodes: GraphNode[];
  edges: { a: string; b: string; relation: PairRelation; score: number }[];
  size?: number;
}) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 46;

  const pos = new Map<string, { x: number; y: number }>();
  nodes.forEach((n, i) => {
    const angle = (Math.PI * 2 * i) / nodes.length - Math.PI / 2;
    pos.set(n.id, { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r });
  });

  return (
    <figure className="m-0">
      <svg width="100%" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="แผนผังความสัมพันธ์ของปาร์ตี้">
        <defs>
          <marker id="arw" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill="#9aa4d8" />
          </marker>
          <marker id="arw-block" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <rect x="0" y="0" width="4" height="7" fill="#f04a35" />
          </marker>
        </defs>

        {edges.map((e) => {
          const from = e.relation === "b_produces_a" || e.relation === "b_controls_a" ? e.b : e.a;
          const to = from === e.a ? e.b : e.a;
          const p1 = pos.get(from);
          const p2 = pos.get(to);
          if (!p1 || !p2) return null;

          const control = e.relation === "a_controls_b" || e.relation === "b_controls_a";
          const peer = e.relation === "peer";

          // Stop the line short of the node square so the arrow head stays visible.
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const len = Math.hypot(dx, dy) || 1;
          const pad = 30;
          const x1 = p1.x + (dx / len) * pad;
          const y1 = p1.y + (dy / len) * pad;
          const x2 = p2.x - (dx / len) * pad;
          const y2 = p2.y - (dy / len) * pad;

          // Bow each edge away from the centre. With six nodes every chord would
          // otherwise pile through the middle and the graph reads as a scribble.
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2;
          const toCentre = Math.hypot(mx - cx, my - cy) || 1;
          const bow = 0.22 * Math.hypot(x2 - x1, y2 - y1);
          const qx = mx + ((mx - cx) / toCentre) * bow;
          const qy = my + ((my - cy) / toCentre) * bow;

          return (
            <path
              key={`${e.a}-${e.b}`}
              d={`M ${x1} ${y1} Q ${qx} ${qy} ${x2} ${y2}`}
              fill="none"
              stroke={control ? "#f04a35" : peer ? "#5a6bb0" : "#9aa4d8"}
              strokeWidth={2}
              strokeDasharray={peer ? "3 4" : control ? "7 3" : undefined}
              markerEnd={peer ? undefined : control ? "url(#arw-block)" : "url(#arw)"}
              opacity={peer ? 0.55 : 0.9}
            />
          );
        })}

        {nodes.map((n) => {
          const p = pos.get(n.id)!;
          const hex = ELEMENT_HEX[n.element];
          return (
            <g key={n.id}>
              <rect
                x={p.x - 17}
                y={p.y - 17}
                width={34}
                height={34}
                fill="#0a0f33"
                stroke={hex}
                strokeWidth={3}
              />
              <text x={p.x} y={p.y + 7} textAnchor="middle" fontSize={18} fill={hex}>
                {n.stem}
              </text>
              <text
                x={p.x}
                y={p.y + 36}
                textAnchor="middle"
                fontSize={10}
                fill="#f2f4ff"
                className="font-[family-name:var(--font-ui)]"
              >
                {n.name.length > 9 ? `${n.name.slice(0, 8)}…` : n.name}
              </text>
              <text x={p.x} y={p.y - 22} textAnchor="middle" fontSize={10} fill={hex}>
                {ELEMENT_GLYPH[n.element]}
              </text>
            </g>
          );
        })}
      </svg>

      <figcaption className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-dim">
        <span className="flex items-center gap-1.5">
          <svg width="26" height="8" aria-hidden>
            <line x1="0" y1="4" x2="20" y2="4" stroke="#9aa4d8" strokeWidth="2" markerEnd="url(#arw)" />
          </svg>
          ส่งพลังให้
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="26" height="8" aria-hidden>
            <line
              x1="0"
              y1="4"
              x2="20"
              y2="4"
              stroke="#f04a35"
              strokeWidth="2"
              strokeDasharray="7 3"
              markerEnd="url(#arw-block)"
            />
          </svg>
          คุมกรอบให้
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="26" height="8" aria-hidden>
            <line x1="0" y1="4" x2="24" y2="4" stroke="#5a6bb0" strokeWidth="2" strokeDasharray="3 4" />
          </svg>
          ธาตุเดียวกัน
        </span>
      </figcaption>
    </figure>
  );
}

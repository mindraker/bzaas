"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { spriteUrl, CLASS_BY_STEM } from "@/lib/bazi/sprites";
import { ELEMENT_GLYPH, ELEMENT_HEX, ELEMENT_LABEL, type PersonView, type Zone } from "@/lib/ui";

export function CardFace({
  person,
  compact = false,
  dragging = false,
  footnote,
}: {
  person: PersonView;
  compact?: boolean;
  dragging?: boolean;
  /** Attribution line. The roster is shared, so cards say who added them. */
  footnote?: string | null;
}) {
  const dm = person.chart.day_master;
  const hex = ELEMENT_HEX[dm.element];
  const size = compact ? 68 : 92;

  return (
    <div
      className="win relative flex w-full flex-col items-center gap-1 px-2 pt-2 pb-2"
      style={{ borderTop: `3px solid ${hex}` }}
    >
      {/* The sprites have varied intrinsic sizes, so the box is capped in both axes
          inline. A percentage height would depend on how the grid resolves and has
          already let tall sprites spill over the name once. */}
      <div
        className="relative grid w-full place-items-center overflow-hidden"
        style={{ height: size }}
      >
        <Image
          src={spriteUrl(dm.zh)}
          alt={`${dm.pinyin} archetype sprite`}
          width={size}
          height={size}
          className={`pixel ${dragging ? "" : "idle"}`}
          style={{ maxHeight: size, maxWidth: "100%", width: "auto", height: "auto" }}
          priority={false}
        />
      </div>

      {/* Fixed three-line meta block: every card is the same height whatever the
          name length or class, so a six-across party row never goes ragged. */}
      <p className="m-0 w-full truncate text-center font-[family-name:var(--font-ui)] text-[14px] leading-tight">
        {person.name}
      </p>

      <p className="m-0 flex w-full items-center justify-center gap-1 truncate font-[family-name:var(--font-ui)] text-[11px] tracking-wider text-ink-dim">
        <span style={{ color: hex }} aria-hidden>
          {ELEMENT_GLYPH[dm.element]}
        </span>
        <span>{ELEMENT_LABEL[dm.element]}</span>
      </p>

      <p className="m-0 w-full truncate text-center font-[family-name:var(--font-ui)] text-[11px] tracking-wider text-ink-dim">
        {CLASS_BY_STEM[dm.zh]}
      </p>

      {footnote ? (
        <p
          className="m-0 w-full truncate text-center font-[family-name:var(--font-ui)] text-[10px] tracking-wider"
          style={{ color: footnote === "MINE" ? "#f5c542" : "#6b74a8" }}
          title={footnote === "MINE" ? "คุณเป็นคนเพิ่มตัวละครนี้" : `เพิ่มโดย ${footnote}`}
        >
          {footnote === "MINE" ? "MINE" : `+ ${footnote}`}
        </p>
      ) : null}
    </div>
  );
}

export function DraggableCard({
  person,
  origin,
  compact,
  onOpen,
  badge,
  action,
  footnote,
}: {
  person: PersonView;
  origin: Zone;
  compact?: boolean;
  onOpen: (id: string) => void;
  footnote?: string | null;
  /** Small corner mark, e.g. how many parties this person is already in. */
  badge?: ReactNode;
  /** Optional corner control; the keyboard path for what a drag would do. */
  action?: ReactNode;
}) {
  // One person can be rendered in the roster and inside a party at the same time,
  // so the draggable id has to carry the origin - a bare person id would collide
  // and dnd-kit would drag whichever node registered last.
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `${origin}:${person.id}`,
    data: { zone: origin, personId: person.id },
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        opacity: isDragging ? 0.35 : 1,
        touchAction: "none",
      }}
      className="group relative"
    >
      <button
        type="button"
        {...listeners}
        {...attributes}
        onClick={() => onOpen(person.id)}
        aria-label={`เปิดดวงของ ${person.name}`}
        className="block w-full cursor-grab text-left transition-transform duration-100 active:cursor-grabbing hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
      >
        <CardFace person={person} compact={compact} dragging={isDragging} footnote={footnote} />
      </button>
      {badge ? <div className="pointer-events-none absolute left-1 top-1">{badge}</div> : null}
      {action ? <div className="absolute right-1 top-1">{action}</div> : null}
    </div>
  );
}

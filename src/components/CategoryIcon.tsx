"use client";

import type { Icon } from "@phosphor-icons/react";
import {
  BoxingGlove,
  Briefcase,
  Coffee,
  Coins,
  Fingerprint,
  GraduationCap,
  HandHeart,
  Heart,
  House,
  MoonStars,
  Plant,
  Star,
  WarningCircle,
} from "@phosphor-icons/react";
import type { ReadingSectionId, RelationshipVibe } from "@/lib/vibes";

/** One icon and one accent colour per reading section, so a collapsed section
 *  reads as a category at a glance instead of as another line of uppercase text. */
export const READING_SECTION_META: Record<ReadingSectionId, { icon: Icon; color: string }> = {
  core: { icon: Fingerprint, color: "#aeb6f5" },
  relationships: { icon: HandHeart, color: "#f0729e" },
  money: { icon: Coins, color: "#f2b83f" },
  career: { icon: Briefcase, color: "#2a74e6" },
  strengthen: { icon: Plant, color: "#35c47a" },
  luck: { icon: MoonStars, color: "#f5c542" },
};

/** Same idea for the non-work "chemistry" a brief calls out between two people. */
export const VIBE_META: Record<RelationshipVibe, { icon: Icon; label: string; color: string }> = {
  friendship: { icon: Coffee, label: "มิตรภาพ", color: "#35c47a" },
  rivalry: { icon: BoxingGlove, label: "คู่แข่ง", color: "#f2b83f" },
  mentor_mentee: { icon: GraduationCap, label: "พี่เลี้ยง-ลูกศิษย์", color: "#aeb6f5" },
  romantic_spark: { icon: Heart, label: "เคมีแบบคู่รัก", color: "#f0729e" },
  family_like: { icon: House, label: "เหมือนครอบครัว", color: "#f2b83f" },
  tension: { icon: WarningCircle, label: "ตึงเครียดส่วนตัว", color: "#f04a35" },
  kindred_spirits: { icon: Star, label: "คลื่นเดียวกัน", color: "#f5c542" },
};

export function VibeBadge({ vibe }: { vibe: RelationshipVibe }) {
  const meta = VIBE_META[vibe];
  if (!meta) return null;
  const Icon = meta.icon;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 border-2 px-1.5 py-0.5 font-[family-name:var(--font-ui)] text-[10px] tracking-wide"
      style={{ borderColor: meta.color, color: meta.color }}
    >
      <Icon size={11} weight="fill" />
      {meta.label}
    </span>
  );
}

export function SectionIcon({ id, size = 14 }: { id: ReadingSectionId | string; size?: number }) {
  const meta = READING_SECTION_META[id as ReadingSectionId];
  if (!meta) return null;
  const Icon = meta.icon;
  return <Icon size={size} weight="fill" color={meta.color} aria-hidden />;
}

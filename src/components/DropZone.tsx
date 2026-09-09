"use client";

import type { ReactNode } from "react";
import { useDroppable } from "@dnd-kit/core";
import type { Zone } from "@/lib/ui";

export function DropZone({
  zone,
  children,
  full = false,
  className = "",
}: {
  zone: Zone;
  children: ReactNode;
  full?: boolean;
  className?: string;
}) {
  const { setNodeRef, isOver, active } = useDroppable({ id: zone, disabled: full });
  const dragging = Boolean(active);
  const blocked = full && dragging && active?.data.current?.zone !== zone;

  return (
    <div
      ref={setNodeRef}
      data-over={isOver || undefined}
      className={`win-sunken relative min-h-[128px] p-2 transition-shadow duration-150 ${className}`}
      style={{
        boxShadow: blocked
          ? "inset 0 0 0 2px #050813, inset 0 0 0 4px #6b2f28"
          : isOver
            ? "inset 0 0 0 2px #050813, inset 0 0 0 4px #f5c542"
            : undefined,
      }}
    >
      {children}
      {blocked ? (
        <p className="absolute inset-x-2 bottom-2 m-0 text-center font-[family-name:var(--font-ui)] text-[12px] text-danger">
          PARTY FULL
        </p>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Sword, X } from "@phosphor-icons/react";
import { Window } from "./Window";
import { BattleField, type AllianceBrief, type AlliancePayload } from "./BattleField";
import type { PartyView } from "@/lib/ui";

type Side = "left" | "right";
type SlotId = "slot-left" | "slot-right";

function PartyBanner({
  party,
  side,
}: {
  party: PartyView;
  side: Side | null;
}) {
  return (
    <span className="flex items-center gap-2">
      {side ? (
        <span
          className="font-[family-name:var(--font-ui)] text-[11px]"
          style={{ color: side === "left" ? "#35c47a" : "#f04a35" }}
        >
          {side === "left" ? "◀" : "▶"}
        </span>
      ) : null}
      <span className="max-w-[16ch] truncate">{party.name}</span>
      <span className="text-ink-dim">×{party.member_ids.length}</span>
    </span>
  );
}

function DraggablePartyChip({
  party,
  side,
  disabled,
  onClick,
}: {
  party: PartyView;
  side: Side | null;
  disabled: boolean;
  onClick: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `chip:${party.id}`,
    data: { partyId: party.id },
    disabled,
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      onClick={onClick}
      style={{ transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.35 : 1, touchAction: "none" }}
      className={`btn-pixel flex cursor-grab items-center gap-2 px-3 py-2 text-[13px] active:cursor-grabbing ${side ? "btn-gold" : ""}`}
    >
      <PartyBanner party={party} side={side} />
    </button>
  );
}

function BattleSlot({
  id,
  label,
  side,
  party,
  onClear,
}: {
  id: SlotId;
  label: string;
  side: Side;
  party: PartyView | null;
  onClear: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const accent = side === "left" ? "#35c47a" : "#f04a35";

  return (
    <div
      ref={setNodeRef}
      className="win-sunken relative flex min-h-[92px] flex-col items-center justify-center gap-1.5 p-3 text-center transition-shadow duration-150"
      style={{
        boxShadow: isOver
          ? `inset 0 0 0 2px #050813, inset 0 0 0 4px ${accent}`
          : party
            ? `inset 0 0 0 2px #050813, inset 0 0 0 3px ${accent}`
            : undefined,
      }}
    >
      <p className="m-0 font-[family-name:var(--font-ui)] text-[11px] tracking-widest text-ink-dim">{label}</p>
      {party ? (
        <>
          <p className="m-0 truncate text-[16px] text-ink">{party.name}</p>
          <p className="m-0 font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
            {party.member_ids.length} สมาชิก
          </p>
          <button
            type="button"
            onClick={onClear}
            aria-label={`เอา ${party.name} ออกจากสมรภูมิ`}
            className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center border-2 border-[#050813] bg-[#2a1416] text-danger"
          >
            <X size={10} weight="bold" />
          </button>
        </>
      ) : (
        <p className="m-0 max-w-[26ch] text-[13px] leading-relaxed text-ink-dim">
          ลากปาร์ตี้จากด้านบนมาวางที่นี่
        </p>
      )}
    </div>
  );
}

/**
 * The Guild War tab: pick two of the caller's own saved parties, drop them onto
 * the battlefield, and compare them without disturbing either party's own
 * internal analysis. Deterministic cross-synergy is one click; the LLM war
 * council brief is a second, separate click, so a casual look never bills a
 * model call.
 */
export function GuildWar({
  parties,
  onOpenPerson,
}: {
  parties: PartyView[];
  onOpenPerson: (id: string) => void;
}) {
  const [leftId, setLeftId] = useState<string | null>(null);
  const [rightId, setRightId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [data, setData] = useState<AlliancePayload | null>(null);
  const [loadingCross, setLoadingCross] = useState(false);
  const [crossError, setCrossError] = useState<string | null>(null);
  const [brief, setBrief] = useState<AllianceBrief | null>(null);
  const [briefKey, setBriefKey] = useState<string | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefNote, setBriefNote] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const eligible = useMemo(() => parties.filter((p) => p.member_ids.length > 0), [parties]);
  const left = parties.find((p) => p.id === leftId) ?? null;
  const right = parties.find((p) => p.id === rightId) ?? null;

  // A new matchup always starts from a clean slate: the old cross-analysis and
  // brief belong to the previous pair of parties, and showing them here would
  // read as a result for a fight that was never fought.
  useEffect(() => {
    setData(null);
    setCrossError(null);
    setBrief(null);
    setBriefKey(null);
    setBriefNote(null);
  }, [leftId, rightId]);

  function assign(side: Side, partyId: string) {
    if (side === "left") {
      setLeftId(partyId);
      if (partyId === rightId) setRightId(null);
    } else {
      setRightId(partyId);
      if (partyId === leftId) setLeftId(null);
    }
  }

  function onChipClick(party: PartyView) {
    if (party.id === leftId) return setLeftId(null);
    if (party.id === rightId) return setRightId(null);
    if (!leftId) return assign("left", party.id);
    if (!rightId) return assign("right", party.id);
    // Both slots are full: a fresh click replaces the right slot, so a click
    // always does something instead of silently no-op-ing.
    assign("right", party.id);
  }

  function onDragStart(e: DragStartEvent) {
    setDragId(String(e.active.id));
  }

  function onDragEnd(e: DragEndEvent) {
    setDragId(null);
    const target = e.over?.id as SlotId | undefined;
    if (!target) return;
    const partyId = e.active.data.current?.partyId as string | undefined;
    if (!partyId) return;
    assign(target === "slot-left" ? "left" : "right", partyId);
  }

  async function calculateSynergy() {
    if (!leftId || !rightId) return;
    setLoadingCross(true);
    setCrossError(null);
    try {
      const res = await fetch(`/api/alliance?a=${encodeURIComponent(leftId)}&b=${encodeURIComponent(rightId)}`);
      const json = await res.json();
      if (!res.ok) {
        setCrossError(json.error ?? "คำนวณไม่สำเร็จ");
        return;
      }
      setData(json);
    } finally {
      setLoadingCross(false);
    }
  }

  async function generateBrief() {
    if (!leftId || !rightId || !data) return;
    setBriefLoading(true);
    setBriefNote(null);
    try {
      const res = await fetch("/api/alliance/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ a: leftId, b: rightId }),
      });
      const json = await res.json();
      if (json.brief) {
        setBrief(json.brief);
        setBriefKey(data.alliance_hash);
        if (json.cached) setBriefNote("ดึงจากแคช ไม่ได้เรียกโมเดลใหม่");
      } else {
        setBriefNote(
          json.error ? "เรียกโมเดลไม่สำเร็จ" : "ยังต่อโมเดลไม่ได้ ส่วนคะแนนและสมรภูมิด้านบนคำนวณเองอยู่แล้ว",
        );
      }
    } finally {
      setBriefLoading(false);
    }
  }

  const draggedParty = dragId ? parties.find((p) => `chip:${p.id}` === dragId) : null;
  const stale = brief !== null && briefKey !== data?.alliance_hash;

  return (
    <div className="flex flex-col gap-4">
      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <Window
          title="GUILD ROSTER"
          right={
            <span className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
              ลากหรือกดปาร์ตี้ลงสมรภูมิ
            </span>
          }
        >
          {eligible.length === 0 ? (
            <p className="m-0 text-[14px] leading-relaxed text-ink-dim">
              ยังไม่มีปาร์ตี้ที่มีสมาชิกเลย ไปสร้างและเติมปาร์ตี้ในแท็บ ROSTER ก่อน แล้วกลับมาจับคู่ทำศึกที่นี่
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {eligible.map((p) => (
                <DraggablePartyChip
                  key={p.id}
                  party={p}
                  side={p.id === leftId ? "left" : p.id === rightId ? "right" : null}
                  disabled={false}
                  onClick={() => onChipClick(p)}
                />
              ))}
            </div>
          )}
        </Window>

        <Window title="BATTLE SLOTS" bodyClassName="p-3">
          <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
            <BattleSlot id="slot-left" label="LEFT GUILD" side="left" party={left} onClear={() => setLeftId(null)} />
            <Sword size={22} weight="fill" className="mx-auto text-gold" aria-hidden />
            <BattleSlot id="slot-right" label="RIGHT GUILD" side="right" party={right} onClear={() => setRightId(null)} />
          </div>
        </Window>

        <DragOverlay dropAnimation={null}>
          {draggedParty ? (
            <div className="btn-pixel btn-gold rotate-1 px-3 py-2 text-[13px]">
              <PartyBanner party={draggedParty} side={null} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {left && right ? (
        <div className="win-sunken flex flex-wrap items-center justify-between gap-3 p-3">
          <p className="m-0 max-w-[62ch] text-[14px] leading-relaxed text-ink-dim">
            คำนวณว่า <span className="text-ink">{left.name}</span> กับ <span className="text-ink">{right.name}</span>{" "}
            ร่วมมือกันแล้วจะเป็นยังไง คู่ไหนเข้าขา คู่ไหนจะปะทะ
          </p>
          <button onClick={calculateSynergy} disabled={loadingCross} className="btn-pixel btn-gold flex shrink-0 items-center gap-1.5 px-3 py-2 text-[13px]">
            <Sword size={14} weight="fill" />
            {loadingCross ? "กำลังคำนวณ..." : "CALCULATE SYNERGY"}
          </button>
        </div>
      ) : (
        <p className="m-0 text-[14px] leading-relaxed text-ink-dim">
          เลือกปาร์ตี้สองปาร์ตี้ที่ต่างกันลงในช่องซ้ายและขวาก่อน แล้วปุ่มคำนวณจะโผล่มา
        </p>
      )}

      {crossError ? <p className="m-0 text-[13px] text-danger">{crossError}</p> : null}

      {data ? (
        <BattleField
          data={data}
          onOpenPerson={onOpenPerson}
          brief={brief}
          briefLoading={briefLoading}
          briefNote={briefNote}
          stale={stale}
          onGenerateBrief={generateBrief}
        />
      ) : null}
    </div>
  );
}

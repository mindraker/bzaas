"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FloppyDisk, Plus, Trash, X } from "@phosphor-icons/react";
import { Window } from "./Window";
import { DropZone } from "./DropZone";
import { DraggableCard } from "./CharacterCard";
import { PARTY_LIMIT, type PartyView, type PersonView } from "@/lib/ui";

/**
 * Party tabs, the name editor, and the six member slots. Selecting a tab is what
 * points the analysis below at a party, so the selected tab carries a hard gold
 * edge rather than a colour shift alone.
 */
export function PartyBoard({
  parties,
  selectedId,
  people,
  busy,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onRemoveMember,
  onOpen,
}: {
  parties: PartyView[];
  selectedId: string | null;
  people: PersonView[];
  busy: boolean;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onRemoveMember: (personId: string) => void;
  onOpen: (id: string) => void;
}) {
  const selected = parties.find((p) => p.id === selectedId) ?? null;
  const byId = new Map(people.map((p) => [p.id, p]));
  const members = selected
    ? selected.member_ids.map((id) => byId.get(id)).filter((p): p is PersonView => Boolean(p))
    : [];

  return (
    <Window
      title="PARTY"
      right={
        selected ? (
          <span className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
            {members.length}/{PARTY_LIMIT}
          </span>
        ) : null
      }
    >
      <div className="flex flex-col gap-3">
        <PartyTabs
          parties={parties}
          selectedId={selectedId}
          busy={busy}
          onSelect={onSelect}
          onCreate={onCreate}
        />

        {selected ? (
          <>
            <NameEditor party={selected} onRename={onRename} onDelete={onDelete} />
            <DropZone zone="party" full={members.length >= PARTY_LIMIT} className="min-h-[196px]">
              {members.length === 0 ? (
                <p className="m-0 grid min-h-[176px] place-items-center px-4 text-center text-[15px] leading-relaxed text-ink-dim">
                  ลากตัวละครจาก ROSTER มาวางที่นี่ ระบบจะคำนวณความเข้ากันให้ทันที
                  <br />
                  ตัวละครหนึ่งคนอยู่ได้หลายปาร์ตี้พร้อมกัน
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-6">
                  {members.map((m) => (
                    <DraggableCard
                      key={m.id}
                      person={m}
                      origin="party"
                      size="md"
                      onOpen={onOpen}
                      action={
                        <button
                          type="button"
                          onClick={() => onRemoveMember(m.id)}
                          aria-label={`เอา ${m.name} ออกจาก ${selected.name}`}
                          title="เอาออกจากปาร์ตี้"
                          className="grid h-5 w-5 place-items-center border-2 border-[#050813] bg-[#2a1416] text-danger opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
                        >
                          <X size={10} weight="bold" />
                        </button>
                      }
                    />
                  ))}
                </div>
              )}
            </DropZone>
          </>
        ) : (
          <div className="win-sunken grid min-h-[176px] place-items-center px-4 text-center">
            <div>
              <p className="m-0 font-[family-name:var(--font-ui)] text-[13px] text-ink-dim">
                NO PARTY SAVED
              </p>
              <p className="m-0 mt-2 text-[15px] leading-relaxed text-ink-dim">
                กด + NEW PARTY ด้านบนเพื่อสร้างปาร์ตี้แรก ตั้งชื่อได้ตามใจ
              </p>
            </div>
          </div>
        )}
      </div>
    </Window>
  );
}

function PartyTabs({
  parties,
  selectedId,
  busy,
  onSelect,
  onCreate,
}: {
  parties: PartyView[];
  selectedId: string | null;
  busy: boolean;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  function submit() {
    const name = draft.trim();
    if (!name) return setAdding(false);
    onCreate(name.slice(0, 40));
    setDraft("");
    setAdding(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="ปาร์ตี้ที่บันทึกไว้">
      {parties.map((p) => {
        const active = p.id === selectedId;
        return (
          <button
            key={p.id}
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(p.id)}
            className="flex items-center gap-1.5 border-2 px-2 py-1.5 font-[family-name:var(--font-ui)] text-[13px] transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            style={{
              borderColor: active ? "#f5c542" : "#3d4d94",
              background: active ? "#1b1f4d" : "#0a0f33",
              color: active ? "#f5c542" : "#9aa4d8",
            }}
          >
            <span className="max-w-[16ch] truncate">{p.name}</span>
            <span
              className="border-l-2 pl-1.5 text-[11px] opacity-70"
              style={{ borderColor: active ? "#f5c542" : "#3d4d94" }}
              title={`${p.member_ids.length} คนในปาร์ตี้นี้`}
            >
              {p.member_ids.length}
            </span>
          </button>
        );
      })}

      {adding ? (
        <span className="flex items-center gap-1">
          <input
            ref={inputRef}
            value={draft}
            maxLength={40}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
              if (e.key === "Escape") setAdding(false);
            }}
            placeholder="ชื่อปาร์ตี้"
            aria-label="ชื่อปาร์ตี้ใหม่"
            className="field w-[13ch] px-2 py-1 text-[13px]"
          />
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            aria-label="บันทึกปาร์ตี้ใหม่"
            className="btn-pixel px-2 py-1.5"
          >
            <Check size={12} weight="bold" />
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          disabled={busy}
          className="btn-pixel flex items-center gap-1 px-2 py-1.5 text-[12px]"
        >
          <Plus size={12} weight="bold" />
          NEW PARTY
        </button>
      )}
    </div>
  );
}

/** The name commits on Enter, on blur, or on the save button - never silently. */
function NameEditor({
  party,
  onRename,
  onDelete,
}: {
  party: PartyView;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}) {
  const [draft, setDraft] = useState(party.name);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    setDraft(party.name);
    setConfirming(false);
  }, [party.id, party.name]);

  const dirty = draft.trim() !== party.name && draft.trim().length > 0;

  function commit() {
    if (!dirty) return setDraft(party.name);
    onRename(party.id, draft.trim().slice(0, 40));
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`party-name-${party.id}`}>
        ชื่อปาร์ตี้
      </label>
      <input
        id={`party-name-${party.id}`}
        value={draft}
        maxLength={40}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setDraft(party.name);
        }}
        className="field min-w-0 flex-1 px-2 py-1.5 text-[15px]"
      />
      <button
        type="button"
        onClick={commit}
        disabled={!dirty}
        className="btn-pixel flex items-center gap-1.5 px-2 py-1.5 text-[12px] disabled:opacity-40"
      >
        <FloppyDisk size={12} weight="fill" />
        SAVE
      </button>

      {confirming ? (
        <span className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onDelete(party.id)}
            className="btn-pixel px-2 py-1.5 text-[12px] text-danger"
          >
            ลบจริง
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="btn-pixel px-2 py-1.5 text-[12px]"
          >
            ยกเลิก
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`ลบปาร์ตี้ ${party.name}`}
          className="btn-pixel px-2 py-1.5 text-[12px]"
        >
          <Trash size={12} weight="fill" />
        </button>
      )}
    </div>
  );
}

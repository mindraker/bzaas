"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Window } from "./Window";
import { DropZone } from "./DropZone";
import { CardFace, DraggableCard } from "./CharacterCard";
import { SummonForm } from "./SummonForm";
import { CharacterSheet } from "./CharacterSheet";
import { PartyPanel, type PartyState } from "./PartyPanel";
import { PARTY_LIMIT, type PersonView, type Zone } from "@/lib/ui";

export function App() {
  const [people, setPeople] = useState<PersonView[]>([]);
  const [party, setParty] = useState<PartyState | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [llm, setLlm] = useState<LlmStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [urlRead, setUrlRead] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const refreshLlm = useCallback(async () => {
    const res = await fetch("/api/status");
    setLlm((await res.json()).llm);
  }, []);

  const refreshParty = useCallback(async () => {
    const res = await fetch("/api/party");
    setParty(await res.json());
  }, []);

  // Deep link so a chart can be shared or bookmarked, and so the sheet survives reload.
  // The writer below must not run before this read has committed, or it would strip
  // the very parameters we are about to honour.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("c");
    if (id) setOpenId(id);
    setUrlRead(true);
  }, []);

  useEffect(() => {
    if (!urlRead) return;
    const url = new URL(window.location.href);
    if (openId) url.searchParams.set("c", openId);
    else {
      url.searchParams.delete("c");
      url.searchParams.delete("tab");
    }
    window.history.replaceState(null, "", url);
  }, [openId, urlRead]);

  useEffect(() => {
    Promise.all([
      fetch("/api/people").then((r) => r.json()),
      fetch("/api/party").then((r) => r.json()),
      fetch("/api/status").then((r) => r.json()),
    ])
      .then(([p, pt, st]) => {
        setPeople(p.people);
        setParty(pt);
        setLlm(st.llm);
      })
      .finally(() => setLoaded(true));
  }, []);

  const zones = useMemo(() => {
    const by: Record<Zone, PersonView[]> = { vault: [], roster: [], party: [] };
    for (const p of people) by[p.zone].push(p);
    for (const key of Object.keys(by) as Zone[]) by[key].sort((a, b) => a.position - b.position);
    return by;
  }, [people]);

  async function createPerson(input: {
    name: string;
    birth_date: string;
    birth_time: string;
    gender: "male" | "female";
  }): Promise<string | null> {
    setBusy(true);
    try {
      const res = await fetch("/api/people", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return data.error ?? "สร้างตัวละครไม่สำเร็จ";
      setPeople((prev) => [...prev, data.person]);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function removePerson(id: string) {
    setPeople((prev) => prev.filter((p) => p.id !== id));
    setOpenId(null);
    await fetch(`/api/people/${id}`, { method: "DELETE" });
    await refreshParty();
  }

  function onDragStart(e: DragStartEvent) {
    setDragId(String(e.active.id));
  }

  /**
   * Optimistic move: the board repaints immediately, then the server applies the
   * whole move in one transaction and hands back the recomputed party in the same
   * response, so a drop costs exactly one round trip.
   */
  async function onDragEnd(e: DragEndEvent) {
    setDragId(null);
    const id = String(e.active.id);
    const target = e.over?.id as Zone | undefined;
    if (!target) return;

    const person = people.find((p) => p.id === id);
    if (!person || person.zone === target) return;
    if (target === "party" && zones.party.length >= PARTY_LIMIT) return;

    const position = zones[target].length;
    const previous = people;
    setPeople((prev) => prev.map((p) => (p.id === id ? { ...p, zone: target, position } : p)));

    try {
      const res = await fetch("/api/party", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ moves: [{ id, zone: target, position }] }),
      });
      if (!res.ok) throw new Error("move rejected");
      setParty(await res.json());
    } catch {
      setPeople(previous);
      await refreshParty();
    }
  }

  const dragged = dragId ? people.find((p) => p.id === dragId) : null;
  const open = openId ? people.find((p) => p.id === openId) : null;

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="mx-auto max-w-[1400px] px-3 py-4 sm:px-5 sm:py-6">
        <Header llm={llm} count={people.length} partySize={zones.party.length} />

        <div className="mt-4 grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)_380px]">
          <div className="flex flex-col gap-4">
            <SummonForm onCreated={createPerson} busy={busy} />
            <Window title="VAULT" right={<Count n={zones.vault.length} />}>
              <DropZone zone="vault">
                <ZoneGrid
                  people={zones.vault}
                  loaded={loaded}
                  cols="grid-cols-2"
                  compact
                  onOpen={setOpenId}
                  empty="ตัวละครที่เพิ่งเรียกมาจะมาอยู่ตรงนี้ ลากไป ROSTER ได้เลย"
                />
              </DropZone>
            </Window>
          </div>

          <Window
            title="ROSTER"
            right={<Count n={zones.roster.length} />}
            className="self-start"
          >
            <DropZone zone="roster" className="min-h-[248px]">
              <ZoneGrid
                people={zones.roster}
                loaded={loaded}
                cols="grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
                onOpen={setOpenId}
                empty="ลากตัวละครจาก VAULT มาที่นี่เพื่อเก็บเข้าคลังตัวละครที่พร้อมลงสนาม"
              />
            </DropZone>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="m-0 font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-gold">
                  PARTY
                </h2>
                <span className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">
                  {zones.party.length}/{PARTY_LIMIT}
                </span>
              </div>
              <DropZone zone="party" full={zones.party.length >= PARTY_LIMIT} className="min-h-[176px]">
                <ZoneGrid
                  people={zones.party}
                  loaded={loaded}
                  cols="grid-cols-3 sm:grid-cols-4 xl:grid-cols-6"
                  compact
                  onOpen={setOpenId}
                  empty="วางตัวละครที่นี่แล้วระบบจะคำนวณความเข้ากัน ความสัมพันธ์ และซินเนอร์จี้ให้ทันที"
                />
              </DropZone>
            </div>
          </Window>

          <div className="lg:sticky lg:top-4 lg:self-start">
            <PartyPanel state={party} onLlmResult={refreshLlm} />
          </div>
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {dragged ? (
          <div className="w-[132px] rotate-2 drop-shadow-[0_10px_0_rgba(0,0,0,0.45)]">
            <CardFace person={dragged} compact dragging />
          </div>
        ) : null}
      </DragOverlay>

      {open ? (
        <CharacterSheet
          person={open}
          onClose={() => setOpenId(null)}
          onDelete={removePerson}
          onLlmResult={refreshLlm}
        />
      ) : null}
    </DndContext>
  );
}

function Count({ n }: { n: number }) {
  return <span className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">{n}</span>;
}

function ZoneGrid({
  people,
  loaded,
  cols,
  compact,
  onOpen,
  empty,
}: {
  people: PersonView[];
  loaded: boolean;
  cols: string;
  compact?: boolean;
  onOpen: (id: string) => void;
  empty: string;
}) {
  if (!loaded) {
    return (
      <div className={`grid gap-2 ${cols}`} aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="win h-[136px] opacity-30" />
        ))}
      </div>
    );
  }
  if (people.length === 0) {
    return (
      <p className="m-0 grid min-h-[104px] place-items-center px-4 text-center text-[14px] leading-relaxed text-ink-dim">
        {empty}
      </p>
    );
  }
  return (
    <div className={`grid gap-2 ${cols}`}>
      {people.map((p) => (
        <DraggableCard key={p.id} person={p} compact={compact} onOpen={onOpen} />
      ))}
    </div>
  );
}

export interface LlmStatus {
  available: boolean;
  source: string | null;
  reason: string | null;
  warning: string | null;
  endpoint: string;
  models: { reading: string; party: string };
}

function Header({
  llm,
  count,
  partySize,
}: {
  llm: LlmStatus | null;
  count: number;
  partySize: number;
}) {
  return (
    <header className="win flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div>
        <h1 className="m-0 font-[family-name:var(--font-display)] text-[22px] leading-none tracking-[0.08em] text-gold sm:text-[26px]">
          BZAAS
        </h1>
        <p className="m-0 mt-2 font-[family-name:var(--font-ui)] text-[12px] tracking-[0.12em] text-ink-dim">
          BAZI AS A SERVICE
        </p>
      </div>
      <dl className="m-0 flex items-center gap-4 sm:gap-6">
        <div className="text-right">
          <dt className="m-0 font-[family-name:var(--font-ui)] text-[11px] text-ink-dim">ROSTER</dt>
          <dd className="m-0 font-[family-name:var(--font-ui)] text-[16px]">{count}</dd>
        </div>
        <div className="text-right">
          <dt className="m-0 font-[family-name:var(--font-ui)] text-[11px] text-ink-dim">PARTY</dt>
          <dd className="m-0 font-[family-name:var(--font-ui)] text-[16px]">
            {partySize}/{PARTY_LIMIT}
          </dd>
        </div>
        <div className="text-right">
          <dt className="m-0 font-[family-name:var(--font-ui)] text-[11px] text-ink-dim">AI</dt>
          <dd
            className="m-0 font-[family-name:var(--font-ui)] text-[13px]"
            style={{ color: llm?.available ? "#35c47a" : "#9aa4d8" }}
            title={
              llm
                ? [
                    llm.available ? `credential: ${llm.source}` : llm.reason,
                    `endpoint: ${llm.endpoint}`,
                    `models: ${llm.models.reading} / ${llm.models.party}`,
                  ]
                    .filter(Boolean)
                    .join("\n")
                : undefined
            }
          >
            {llm === null ? "..." : llm.available ? "ONLINE" : "OFFLINE"}
          </dd>
        </div>
      </dl>
    </header>
  );
}

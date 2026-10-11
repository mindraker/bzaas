"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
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
import { PartyBoard } from "./PartyBoard";
import { PartyPanel, type PartyState } from "./PartyPanel";
import { ProfileMenu, type Me, type Profile } from "./ProfileMenu";
import { RosterFilters } from "./RosterFilters";
import { SignIn } from "./SignIn";
import { GuildWar } from "./GuildWar";
import { CLASS_BY_STEM } from "@/lib/bazi/sprites";
import { PARTY_LIMIT, type PartyView, type PersonView, type Zone } from "@/lib/ui";

const LAST_PARTY_KEY = "bzaas:last-party";

export function App() {
  const [people, setPeople] = useState<PersonView[]>([]);
  const [parties, setParties] = useState<PartyView[]>([]);
  const [selectedParty, setSelectedParty] = useState<string | null>(null);
  const [party, setParty] = useState<PartyState | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [llm, setLlm] = useState<LlmStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [urlRead, setUrlRead] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [passwordReady, setPasswordReady] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [rosterQuery, setRosterQuery] = useState("");
  const [rosterClass, setRosterClass] = useState("all");
  const [view, setView] = useState<"roster" | "guildwar">("roster");

  // Mouse drags start after a small move; touch drags need a short press-and-hold
  // first so a normal swipe still scrolls the roster instead of starting a drag.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const refreshLlm = useCallback(async () => {
    const res = await fetch("/api/status");
    setLlm((await res.json()).llm);
  }, []);

  const loadAnalysis = useCallback(async (partyId: string | null) => {
    if (!partyId) return setParty(null);
    const res = await fetch(`/api/party?id=${encodeURIComponent(partyId)}`);
    if (!res.ok) return setParty(null);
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

  // Identity first. Nothing else is fetched until we know who is asking, because
  // every data route 401s without a session anyway.
  useEffect(() => {
    const url = new URL(window.location.href);
    const err = url.searchParams.get("auth_error");
    if (err) {
      setAuthError(err);
      url.searchParams.delete("auth_error");
      window.history.replaceState(null, "", url);
    }
    if (url.searchParams.get("signed_out") === "1") {
      setSignedOut(true);
      url.searchParams.delete("signed_out");
      window.history.replaceState(null, "", url);
    }

    fetch("/api/me")
      .then((r) => r.json())
      .then((d) => {
        setMe(d.user);
        setProfile(d.profile ?? null);
        setGoogleReady(Boolean(d.google_enabled));
        setPasswordReady(Boolean(d.password_enabled));
      })
      .catch(() => setMe(null))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!me) return;
    Promise.all([
      fetch("/api/people").then((r) => r.json()),
      fetch("/api/parties").then((r) => r.json()),
      fetch("/api/status").then((r) => r.json()),
    ])
      .then(([p, pt, st]) => {
        setPeople(p.people);
        setParties(pt.parties);
        setLlm(st.llm);

        // Reopen whichever party was last selected, so a reload lands where the
        // user left off rather than on party one.
        const remembered = window.localStorage.getItem(LAST_PARTY_KEY);
        const pick =
          (pt.parties as PartyView[]).find((x) => x.id === remembered)?.id ??
          (pt.parties as PartyView[])[0]?.id ??
          null;
        setSelectedParty(pick);
        return loadAnalysis(pick);
      })
      .finally(() => setLoaded(true));
  }, [loadAnalysis, me]);

  const refreshProfile = useCallback(async () => {
    const d = await fetch("/api/me").then((r) => r.json());
    setProfile(d.profile ?? null);
  }, []);

  async function signOut() {
    // Best effort: stops One Tap from re-selecting this account on the way out.
    // The sign-in screen calls it too, which is the path that always runs.
    try {
      window.google?.accounts?.id?.disableAutoSelect();
    } catch {
      // GIS is not loaded on the board. Nothing to clear.
    }
    await fetch("/api/auth/logout", { method: "POST" });
    // A full reload rather than clearing state by hand: it guarantees nothing from
    // the previous account is left in memory or in a stale request in flight.
    window.location.href = "/?signed_out=1";
  }

  useEffect(() => {
    if (selectedParty) window.localStorage.setItem(LAST_PARTY_KEY, selectedParty);
  }, [selectedParty]);

  const roster = useMemo(
    () => [...people].sort((a, b) => a.position - b.position),
    [people],
  );

  /** View-only narrowing of the roster grid. Membership, ownership, and every
   *  other computation still runs off the full `people` list. */
  const filteredRoster = useMemo(() => {
    const q = rosterQuery.trim().toLowerCase();
    if (!q && rosterClass === "all") return roster;
    return roster.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q)) return false;
      if (rosterClass !== "all" && CLASS_BY_STEM[p.chart.day_master.zh] !== rosterClass) {
        return false;
      }
      return true;
    });
  }, [roster, rosterQuery, rosterClass]);

  /** How many saved parties each person appears in, for the roster badge. */
  const membershipCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of parties) {
      for (const id of p.member_ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [parties]);

  const selected = parties.find((p) => p.id === selectedParty) ?? null;
  const memberSet = useMemo(() => new Set(selected?.member_ids ?? []), [selected]);

  function flash(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3200);
  }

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
      void refreshProfile();
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function removePerson(id: string) {
    const previousPeople = people;
    const previousParties = parties;
    setPeople((prev) => prev.filter((p) => p.id !== id));
    setParties((prev) =>
      prev.map((p) => ({ ...p, member_ids: p.member_ids.filter((m) => m !== id) })),
    );
    setOpenId(null);

    const res = await fetch(`/api/people/${id}`, { method: "DELETE" });
    if (!res.ok) {
      // The roster is shared, so the server refuses a delete from anyone but the
      // account that added the character. Put the board back and say why.
      const data = await res.json().catch(() => ({}));
      setPeople(previousPeople);
      setParties(previousParties);
      flash(data.error ?? "ลบตัวละครไม่สำเร็จ");
      return;
    }
    void refreshProfile();
    await loadAnalysis(selectedParty);
  }

  async function createParty(name: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/parties", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) return flash("สร้างปาร์ตี้ไม่สำเร็จ");
      const { party: created } = (await res.json()) as { party: PartyView };
      setParties((prev) => [...prev, created]);
      setSelectedParty(created.id);
      void refreshProfile();
      await loadAnalysis(created.id);
    } finally {
      setBusy(false);
    }
  }

  async function renameParty(id: string, name: string) {
    const previous = parties;
    setParties((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)));
    const res = await fetch(`/api/parties/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      setParties(previous);
      flash("เปลี่ยนชื่อปาร์ตี้ไม่สำเร็จ");
    }
  }

  async function deletePartyById(id: string) {
    const remaining = parties.filter((p) => p.id !== id);
    setParties(remaining);
    const next = id === selectedParty ? (remaining[0]?.id ?? null) : selectedParty;
    setSelectedParty(next);
    await fetch(`/api/parties/${id}`, { method: "DELETE" });
    void refreshProfile();
    await loadAnalysis(next);
  }

  async function selectParty(id: string) {
    setSelectedParty(id);
    setParty(null);
    await loadAnalysis(id);
  }

  /**
   * Membership is a set operation, not a move: the card stays in the roster and the
   * person may sit in several parties at once. The board repaints optimistically,
   * then one PATCH applies the change and returns the recomputed analysis with it,
   * so a drop still costs exactly one round trip.
   */
  async function mutateMembership(personId: string, op: "add" | "remove") {
    if (!selectedParty) return flash("สร้างหรือเลือกปาร์ตี้ก่อน");
    const previousParties = parties;
    const previousAnalysis = party;

    setParties((prev) =>
      prev.map((p) =>
        p.id !== selectedParty
          ? p
          : {
              ...p,
              member_ids:
                op === "add"
                  ? p.member_ids.includes(personId)
                    ? p.member_ids
                    : [...p.member_ids, personId]
                  : p.member_ids.filter((m) => m !== personId),
            },
      ),
    );

    try {
      const res = await fetch(`/api/parties/${selectedParty}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(op === "add" ? { add: personId } : { remove: personId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "rejected");
      }
      const data = (await res.json()) as { party: PartyView } & PartyState;
      setParties((prev) => prev.map((p) => (p.id === data.party.id ? data.party : p)));
      setParty(data);
      void refreshProfile();
    } catch (e) {
      setParties(previousParties);
      setParty(previousAnalysis);
      flash((e as Error).message === "party is full" ? "ปาร์ตี้เต็มแล้ว" : "อัปเดตปาร์ตี้ไม่สำเร็จ");
    }
  }

  function onDragStart(e: DragStartEvent) {
    setDragId(String(e.active.id));
  }

  function onDragEnd(e: DragEndEvent) {
    setDragId(null);
    const target = e.over?.id as Zone | undefined;
    if (!target) return;

    const origin = e.active.data.current?.zone as Zone | undefined;
    const personId = e.active.data.current?.personId as string | undefined;
    if (!personId || !origin) return;

    if (target === "party" && origin === "roster") {
      if (memberSet.has(personId)) return flash("อยู่ในปาร์ตี้นี้อยู่แล้ว");
      if (memberSet.size >= PARTY_LIMIT) return flash("ปาร์ตี้เต็มแล้ว");
      void mutateMembership(personId, "add");
    } else if (target === "roster" && origin === "party") {
      void mutateMembership(personId, "remove");
    }
  }

  const draggedOrigin = dragId?.split(":")[0] as Zone | undefined;
  const draggedId = dragId?.split(":").slice(1).join(":") ?? null;
  const dragged = draggedId ? people.find((p) => p.id === draggedId) : null;
  // The ghost under the cursor should look like whichever card is actually moving,
  // not always the party size - a roster drag would otherwise float a card twice
  // the size of the one that was just picked up.
  const draggedSize = draggedOrigin === "roster" ? "sm" : "md";
  const open = openId ? people.find((p) => p.id === openId) : null;

  // Hold the frame until we know whether there is a session, so the sign-in screen
  // never flashes over an already-authenticated board.
  if (!authChecked) {
    return (
      <div className="grid min-h-[100dvh] place-items-center" aria-busy="true">
        <p className="m-0 font-[family-name:var(--font-ui)] text-[13px] text-ink-dim">LOADING...</p>
      </div>
    );
  }

  if (!me) {
    return (
      <SignIn
        error={authError}
        configured={googleReady}
        signedOut={signedOut}
        passwordEnabled={passwordReady}
        // A full load so the board mounts with the session already in place.
        onSignedIn={() => (window.location.href = "/")}
      />
    );
  }

  return (
    <>
      <div className="mx-auto max-w-[1400px] px-3 py-4 sm:px-5 sm:py-6">
        <Header
          llm={llm}
          count={people.length}
          parties={parties.length}
          partySize={memberSet.size}
          me={me}
          profile={profile}
          onSignOut={signOut}
        />

        <MainTabs view={view} onChange={setView} />

        {view === "roster" ? (
          <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
            <div className="mt-4 grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
              {/* The roster's own list already scrolls internally, but a long SUMMON
                  form plus a full roster panel can still add up to more than a short
                  viewport - sticky alone cannot pin a box taller than the screen. This
                  caps the whole sidebar to the viewport as a fallback, so PARTY stays
                  reachable for a drop without a page-level scroll stealing the roster
                  out of view first. */}
              <div className="flex flex-col gap-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto">
                <SummonForm onCreated={createPerson} busy={busy} />
                <Window title="ROSTER" right={<Count n={people.length} />}>
                  <RosterFilters
                    query={rosterQuery}
                    onQuery={setRosterQuery}
                    cls={rosterClass}
                    onClass={setRosterClass}
                    shown={filteredRoster.length}
                    total={roster.length}
                  />
                  <DropZone zone="roster" className="max-h-[440px] min-h-[160px] overflow-y-auto">
                    <RosterGrid
                      people={filteredRoster}
                      totalCount={roster.length}
                      loaded={loaded}
                      inParty={memberSet}
                      membershipCount={membershipCount}
                      meId={me.id}
                      onOpen={setOpenId}
                    />
                  </DropZone>
                </Window>
              </div>

              <div className="flex min-w-0 flex-col gap-4">
                <PartyBoard
                  parties={parties}
                  selectedId={selectedParty}
                  people={people}
                  busy={busy}
                  onSelect={selectParty}
                  onCreate={createParty}
                  onRename={renameParty}
                  onDelete={deletePartyById}
                  onRemoveMember={(id) => void mutateMembership(id, "remove")}
                  onOpen={setOpenId}
                />
                <PartyPanel state={party} partyName={selected?.name ?? null} onLlmResult={refreshLlm} />
              </div>
            </div>

            <DragOverlay dropAnimation={null}>
              {dragged ? (
                <div
                  className={`rotate-2 drop-shadow-[0_10px_0_rgba(0,0,0,0.45)] ${draggedSize === "sm" ? "w-[76px]" : "w-[132px]"}`}
                >
                  <CardFace person={dragged} size={draggedSize} dragging />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        ) : (
          <div className="mt-4">
            <GuildWar parties={parties} onOpenPerson={setOpenId} />
          </div>
        )}
      </div>

      {toast ? (
        <p
          role="status"
          className="win fixed inset-x-4 bottom-4 z-50 m-0 mx-auto max-w-[32ch] px-3 py-2 text-center text-[14px] text-gold"
        >
          {toast}
        </p>
      ) : null}

      {open ? (
        <CharacterSheet
          person={open}
          roster={people}
          onClose={() => setOpenId(null)}
          onDelete={removePerson}
          canDelete={open.created_by === me.id}
          onLlmResult={refreshLlm}
        />
      ) : null}
    </>
  );
}

function MainTabs({
  view,
  onChange,
}: {
  view: "roster" | "guildwar";
  onChange: (v: "roster" | "guildwar") => void;
}) {
  const tabs: { id: "roster" | "guildwar"; label: string }[] = [
    { id: "roster", label: "ROSTER" },
    { id: "guildwar", label: "⚔ GUILD WAR" },
  ];
  return (
    <div role="tablist" aria-label="มุมมองหลัก" className="mt-4 flex flex-wrap gap-1.5">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={view === t.id}
          onClick={() => onChange(t.id)}
          className={`btn-pixel px-4 py-2 font-[family-name:var(--font-ui)] text-[13px] tracking-widest ${view === t.id ? "btn-gold" : ""}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className="font-[family-name:var(--font-ui)] text-[12px] text-ink-dim">{n}</span>;
}

function RosterGrid({
  people,
  totalCount,
  loaded,
  inParty,
  membershipCount,
  meId,
  onOpen,
}: {
  people: PersonView[];
  /** The unfiltered roster size, so an empty *filtered* list reads differently
   *  from a genuinely empty roster. */
  totalCount: number;
  loaded: boolean;
  inParty: Set<string>;
  membershipCount: Map<string, number>;
  meId: string;
  onOpen: (id: string) => void;
}) {
  if (!loaded) {
    return (
      <div className="grid grid-cols-4 gap-1.5" aria-busy="true">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="win h-[72px] opacity-30" />
        ))}
      </div>
    );
  }
  if (people.length === 0) {
    return (
      <p className="m-0 grid min-h-[140px] place-items-center px-4 text-center text-[14px] leading-relaxed text-ink-dim">
        {totalCount === 0
          ? "ยังไม่มีใครเพิ่มตัวละคร เรียกตัวละครด้วยฟอร์มด้านบน แล้วลากการ์ดไปวางในปาร์ตี้ทางขวา"
          : "ไม่พบตัวละครที่ตรงกับตัวกรอง ลองเปลี่ยนคำค้นหาหรือคลาส"}
      </p>
    );
  }
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {people.map((p) => {
        const n = membershipCount.get(p.id) ?? 0;
        const mine = p.created_by === meId;
        return (
          <DraggableCard
            key={p.id}
            person={p}
            origin="roster"
            size="sm"
            onOpen={onOpen}
            // The roster is shared, so say whose character this is. "MINE" is the
            // one that matters: it is the only one this account can delete.
            footnote={
              mine ? "MINE" : (p.created_by_name ?? "").trim() || null
            }
            badge={
              n > 0 ? (
                <span
                  title={`อยู่ใน ${n} ปาร์ตี้`}
                  className="grid h-3.5 min-w-3.5 place-items-center border border-[#050813] px-0.5 font-[family-name:var(--font-ui)] text-[8px]"
                  style={{
                    background: inParty.has(p.id) ? "#f5c542" : "#1b1f4d",
                    color: inParty.has(p.id) ? "#050813" : "#9aa4d8",
                  }}
                >
                  ×{n}
                </span>
              ) : null
            }
          />
        );
      })}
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
  parties,
  partySize,
  me,
  profile,
  onSignOut,
}: {
  llm: LlmStatus | null;
  count: number;
  parties: number;
  partySize: number;
  me: Me;
  profile: Profile | null;
  onSignOut: () => void;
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
          <dt className="m-0 font-[family-name:var(--font-ui)] text-[11px] text-ink-dim">PARTIES</dt>
          <dd className="m-0 font-[family-name:var(--font-ui)] text-[16px]">{parties}</dd>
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
      <ProfileMenu me={me} profile={profile} onSignOut={onSignOut} />
    </header>
  );
}

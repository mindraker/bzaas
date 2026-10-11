import { createHash, randomUUID } from "node:crypto";
import { db, now, ENGINE_VERSION } from ".";
import { computeChart } from "../bazi/engine";
import { computePairCompat, analyzeParty, type PairCompat, type PartyAnalysis } from "../bazi/relations";
import { analyzeMatches, type MatchAnalysis } from "../bazi/match";
import type { Chart, PersonInput } from "../bazi/types";

export const PARTY_LIMIT = 6;

export interface PersonRow {
  id: string;
  name: string;
  birth_date: string;
  birth_time: string;
  gender: "male" | "female";
  position: number;
  chart_hash: string;
  chart: Chart;
  created_at: number;
  /** Who added this character. The roster is shared, so this is attribution and it
   *  is what decides who may delete the row. */
  created_by: string | null;
  created_by_name: string | null;
}

/**
 * A person as the browser is allowed to see them.
 *
 * Birth date and time are deliberately absent, and so is `chart.input`, which
 * carries the same values in another shape. The roster is shared between every
 * signed-in user, so anything sent here is readable by all of them - hiding the
 * fields in the markup while still shipping them in the JSON would only be
 * cosmetic. Nothing in the client needs them: the chart was already computed
 * server-side, and every recompute reads the stored row, never this projection.
 */
export type PublicChart = Omit<Chart, "input">;

export interface PublicPerson extends Omit<PersonRow, "birth_date" | "birth_time" | "chart"> {
  chart: PublicChart;
}

export function publicPerson(p: PersonRow): PublicPerson {
  const { birth_date, birth_time, chart, ...rest } = p;
  void birth_date;
  void birth_time;
  const { input, ...publicChart } = chart;
  void input;
  return { ...rest, chart: publicChart };
}

export interface PartyRow {
  id: string;
  name: string;
  /** Owner. Parties are private: only this user reads or writes them. */
  user_id: string | null;
  position: number;
  created_at: number;
  updated_at: number;
  /** Ordered member ids. The full person rows are fetched only when analysing. */
  member_ids: string[];
}

interface RawRow {
  id: string;
  name: string;
  birth_date: string;
  birth_time: string;
  gender: string;
  zone: string;
  position: number;
  chart_hash: string;
  chart_json: string;
  created_at: number;
  engine_version: number;
  computed_year: number;
  created_by: string | null;
  created_by_name: string | null;
}

const PERSON_COLS = `id,name,birth_date,birth_time,gender,zone,position,chart_hash,chart_json,created_at,engine_version,computed_year,created_by`;

/** Person columns plus the adder's display name, which the roster card shows. */
const SELECT_COLS = `${PERSON_COLS.split(",").map((c) => `p.${c}`).join(",")}, u.name AS created_by_name`;
const PEOPLE_FROM = `people p LEFT JOIN users u ON u.id = p.created_by`;

/**
 * A stored chart is stale when the engine changed shape, or when the calendar year
 * turned over: the annual pillar and the "current decade" flag are both read against
 * today. Recompute once, write it back, and every later read is a plain row fetch
 * again.
 */
function refreshIfStale(r: RawRow): RawRow {
  const thisYear = new Date().getFullYear();
  if (r.engine_version === ENGINE_VERSION && r.computed_year === thisYear) return r;

  const chart = computeChart({
    id: r.id,
    name: r.name,
    birth_date: r.birth_date,
    birth_time: r.birth_time,
    gender: r.gender as "male" | "female",
  });
  const chart_json = JSON.stringify(chart);
  const chart_hash = chartHash({
    birth_date: r.birth_date,
    birth_time: r.birth_time,
    gender: r.gender as "male" | "female",
  });
  db()
    .prepare(
      `UPDATE people SET chart_json = ?, chart_hash = ?, engine_version = ?, computed_year = ? WHERE id = ?`,
    )
    .run(chart_json, chart_hash, ENGINE_VERSION, thisYear, r.id);
  return { ...r, chart_json, chart_hash, engine_version: ENGINE_VERSION, computed_year: thisYear };
}

function hydrate(raw: RawRow): PersonRow {
  const r = refreshIfStale(raw);
  return {
    id: r.id,
    name: r.name,
    birth_date: r.birth_date,
    birth_time: r.birth_time,
    gender: r.gender as "male" | "female",
    position: r.position,
    chart_hash: r.chart_hash,
    chart: JSON.parse(r.chart_json) as Chart,
    created_at: r.created_at,
    created_by: r.created_by,
    created_by_name: r.created_by_name,
  };
}

/**
 * Birth data fully determines the chart, so it is the cache key for everything
 * downstream. The engine version is folded in so that changing the engine or the
 * prompts retires the old cached readings instead of serving them against a new
 * chart shape.
 */
export function chartHash(input: Omit<PersonInput, "id" | "name">): string {
  return createHash("sha256")
    .update(`v${ENGINE_VERSION}|${input.birth_date}|${input.birth_time}|${input.gender}`)
    .digest("hex")
    .slice(0, 32);
}

/** The roster is shared: every signed-in user sees every character. */
export function listPeople(): PersonRow[] {
  const rows = db()
    .prepare(`SELECT ${SELECT_COLS} FROM ${PEOPLE_FROM} ORDER BY p.position, p.created_at`)
    .all() as unknown as RawRow[];
  return rows.map(hydrate);
}

export function getPerson(id: string): PersonRow | null {
  const row = db()
    .prepare(`SELECT ${SELECT_COLS} FROM ${PEOPLE_FROM} WHERE p.id = ?`)
    .get(id) as unknown as RawRow | undefined;
  return row ? hydrate(row) : null;
}

export function createPerson(input: {
  name: string;
  birth_date: string;
  birth_time: string;
  gender: "male" | "female";
  created_by: string;
}): PersonRow {
  const id = randomUUID();
  // The chart is computed exactly once, here, and then only ever read back.
  const chart = computeChart({ id, ...input });
  const hash = chartHash(input);
  const maxPos = (db().prepare(`SELECT COALESCE(MAX(position),-1) AS p FROM people`).get() as
    | { p: number }
    | undefined)?.p ?? -1;

  db()
    .prepare(
      `INSERT INTO people (id,name,birth_date,birth_time,gender,chart_json,chart_hash,zone,position,created_at,engine_version,computed_year,created_by)
       VALUES (?,?,?,?,?,?,?,'roster',?,?,?,?,?)`,
    )
    .run(
      id,
      input.name,
      input.birth_date,
      input.birth_time,
      input.gender,
      JSON.stringify(chart),
      hash,
      maxPos + 1,
      now(),
      ENGINE_VERSION,
      new Date().getFullYear(),
      input.created_by,
    );

  return getPerson(id)!;
}

/**
 * The roster is shared, so removing a character pulls them out of every party they
 * are in, including other users'. Only the account that added them may do it.
 */
export function deletePerson(id: string, userId: string): "deleted" | "not_owner" | "missing" {
  const row = db().prepare(`SELECT created_by FROM people WHERE id = ?`).get(id) as unknown as
    | { created_by: string | null }
    | undefined;
  if (!row) return "missing";
  if (row.created_by !== userId) return "not_owner";
  db().prepare(`DELETE FROM people WHERE id = ?`).run(id);
  return "deleted";
}

/** How many parties hold this character, and how many of those are someone else's. */
export function personImpact(id: string, userId: string): { parties: number; others: number } {
  const r = db()
    .prepare(
      `SELECT COUNT(*) AS parties,
              COALESCE(SUM(CASE WHEN pt.user_id <> ? THEN 1 ELSE 0 END), 0) AS others
         FROM party_members m JOIN parties pt ON pt.id = m.party_id
        WHERE m.person_id = ?`,
    )
    .get(userId, id) as unknown as { parties: number; others: number };
  return r;
}

/** Applies a whole roster reorder in one transaction so it never renders half-moved. */
export function reorderRoster(moves: { id: string; position: number }[]): void {
  const conn = db();
  const stmt = conn.prepare(`UPDATE people SET position = ? WHERE id = ?`);
  conn.exec("BEGIN");
  try {
    for (const m of moves) stmt.run(m.position, m.id);
    conn.exec("COMMIT");
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  }
}

/* ------------------------------------------------------------------ parties */

/**
 * Parties are private. Every read is scoped to one owner, so a party is never
 * visible to another account even by guessing its id - see `getParty`, which takes
 * the same owner argument rather than trusting the caller to filter afterwards.
 */
export function listParties(userId: string): PartyRow[] {
  const parties = db()
    .prepare(
      `SELECT id,name,user_id,position,created_at,updated_at FROM parties
        WHERE user_id = ? ORDER BY position, created_at`,
    )
    .all(userId) as unknown as Omit<PartyRow, "member_ids">[];
  if (parties.length === 0) return [];

  // One pass over the join table rather than a query per party: the whole board
  // is drawn from this, and it is fetched on every mutation.
  const links = db()
    .prepare(
      `SELECT m.party_id, m.person_id FROM party_members m
         JOIN parties pt ON pt.id = m.party_id
        WHERE pt.user_id = ? ORDER BY m.party_id, m.position`,
    )
    .all(userId) as unknown as { party_id: string; person_id: string }[];

  const byParty = new Map<string, string[]>();
  for (const l of links) {
    const list = byParty.get(l.party_id);
    if (list) list.push(l.person_id);
    else byParty.set(l.party_id, [l.person_id]);
  }
  return parties.map((p) => ({ ...p, member_ids: byParty.get(p.id) ?? [] }));
}

/** Returns null both when the party does not exist and when it belongs to someone
 *  else, so a caller cannot tell those two cases apart. */
export function getParty(id: string, userId: string): PartyRow | null {
  return listParties(userId).find((p) => p.id === id) ?? null;
}

export function createParty(name: string, userId: string): PartyRow {
  const id = randomUUID();
  const ts = now();
  const maxPos = (db()
    .prepare(`SELECT COALESCE(MAX(position),-1) AS p FROM parties WHERE user_id = ?`)
    .get(userId) as { p: number } | undefined)?.p ?? -1;
  db()
    .prepare(`INSERT INTO parties (id,name,user_id,position,created_at,updated_at) VALUES (?,?,?,?,?,?)`)
    .run(id, name, userId, maxPos + 1, ts, ts);
  return { id, name, user_id: userId, position: maxPos + 1, created_at: ts, updated_at: ts, member_ids: [] };
}

// Every mutation carries the owner in its WHERE clause. Checking ownership first and
// then writing unconditionally would leave a window between the two.
export function renameParty(id: string, userId: string, name: string): void {
  db()
    .prepare(`UPDATE parties SET name = ?, updated_at = ? WHERE id = ? AND user_id = ?`)
    .run(name, now(), id, userId);
}

export function deleteParty(id: string, userId: string): void {
  // party_members cascades; the people themselves are untouched, which is the
  // whole point of the join table.
  db().prepare(`DELETE FROM parties WHERE id = ? AND user_id = ?`).run(id, userId);
}

export type AddResult = "added" | "already" | "full" | "no_such_party" | "no_such_person";

/** Adding is idempotent, so a double drop costs one no-op write and nothing else. */
export function addMember(partyId: string, userId: string, personId: string): AddResult {
  const conn = db();
  const party = conn.prepare(`SELECT id FROM parties WHERE id = ? AND user_id = ?`).get(partyId, userId);
  if (!party) return "no_such_party";
  const person = conn.prepare(`SELECT id FROM people WHERE id = ?`).get(personId);
  if (!person) return "no_such_person";

  const existing = conn
    .prepare(`SELECT COUNT(*) AS n, COALESCE(MAX(position),-1) AS p FROM party_members WHERE party_id = ?`)
    .get(partyId) as unknown as { n: number; p: number };
  const dup = conn
    .prepare(`SELECT 1 AS x FROM party_members WHERE party_id = ? AND person_id = ?`)
    .get(partyId, personId);
  if (dup) return "already";
  if (existing.n >= PARTY_LIMIT) return "full";

  conn
    .prepare(`INSERT INTO party_members (party_id,person_id,position,added_at) VALUES (?,?,?,?)`)
    .run(partyId, personId, existing.p + 1, now());
  touch(partyId);
  return "added";
}

export function removeMember(partyId: string, userId: string, personId: string): void {
  db()
    .prepare(
      `DELETE FROM party_members WHERE party_id = ? AND person_id = ?
         AND party_id IN (SELECT id FROM parties WHERE user_id = ?)`,
    )
    .run(partyId, personId, userId);
  touch(partyId);
}

function touch(partyId: string): void {
  db().prepare(`UPDATE parties SET updated_at = ? WHERE id = ?`).run(now(), partyId);
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join(":");
}

/**
 * Pair results are pure functions of two charts, so they are memoised by chart hash.
 * Adding one member to a party of n costs n new computations, not n squared.
 */
export function getPairCompat(a: PersonRow, b: PersonRow): PairCompat {
  const key = pairKey(a.chart_hash, b.chart_hash);
  const cached = db().prepare(`SELECT json FROM pair_compat WHERE pair_key = ?`).get(key) as
    | { json: string }
    | undefined;
  if (cached) {
    const value = JSON.parse(cached.json) as PairCompat & { _order: string };
    // The cache is stored in sorted-hash order; flip directional fields if the
    // caller asked in the other order.
    return value._order === a.chart_hash ? strip(value) : flip(strip(value));
  }

  const sortedFirst = [a.chart_hash, b.chart_hash].sort()[0];
  const [x, y] = sortedFirst === a.chart_hash ? [a, b] : [b, a];
  const computed = computePairCompat(x.chart, y.chart);
  db()
    .prepare(`INSERT OR REPLACE INTO pair_compat (pair_key,json,created_at) VALUES (?,?,?)`)
    .run(key, JSON.stringify({ ...computed, _order: x.chart_hash }), now());

  return sortedFirst === a.chart_hash ? computed : flip(computed);
}

function strip(v: PairCompat & { _order?: string }): PairCompat {
  const { _order, ...rest } = v;
  void _order;
  return rest as PairCompat;
}

function flip(c: PairCompat): PairCompat {
  const relation =
    c.relation === "a_produces_b"
      ? "b_produces_a"
      : c.relation === "b_produces_a"
        ? "a_produces_b"
        : c.relation === "a_controls_b"
          ? "b_controls_a"
          : c.relation === "b_controls_a"
            ? "a_controls_b"
            : "peer";
  return {
    ...c,
    relation,
    a_covers_b: c.b_covers_a,
    b_covers_a: c.a_covers_b,
    interactions: c.interactions.map((i) => ({ ...i, a_branch: i.b_branch, b_branch: i.a_branch })),
  };
}

export function partyMembers(partyId: string): PersonRow[] {
  const rows = db()
    .prepare(
      `SELECT ${SELECT_COLS}
         FROM party_members m
         JOIN people p ON p.id = m.person_id
         LEFT JOIN users u ON u.id = p.created_by
        WHERE m.party_id = ? ORDER BY m.position`,
    )
    .all(partyId) as unknown as RawRow[];
  return rows.map(hydrate);
}

export function analyzePartyById(partyId: string): {
  members: PersonRow[];
  analysis: PartyAnalysis;
  partyHash: string;
} {
  const members = partyMembers(partyId);
  const analysis = analyzeParty(
    members.map((m) => ({ id: m.id, name: m.name, chart: m.chart })),
    (a, b) => getPairCompat(byId(members, a.id), byId(members, b.id)),
  );
  return { members, analysis, partyHash: partyHashOf(members) };
}

function byId(members: PersonRow[], id: string): PersonRow {
  const m = members.find((x) => x.id === id);
  if (!m) throw new Error(`member not found: ${id}`);
  return m;
}

/**
 * Ranks the rest of the shared roster against one person for the "who's most
 * compatible" feature on their character sheet. Reuses the same cached
 * `pair_compat` lookups as party analysis, so this costs nothing extra once a
 * pair has been scored anywhere else in the app.
 */
export function matchesForPerson(id: string): { person: PersonRow; analysis: MatchAnalysis } | null {
  const person = getPerson(id);
  if (!person) return null;
  const others = listPeople().filter((p) => p.id !== id);
  const all = [person, ...others];
  const analysis = analyzeMatches(
    { id: person.id, name: person.name, chart: person.chart },
    others.map((o) => ({ id: o.id, name: o.name, chart: o.chart })),
    (a, b) => getPairCompat(byId(all, a.id), byId(all, b.id)),
  );
  return { person, analysis };
}

export function partyHashOf(members: PersonRow[]): string {
  return createHash("sha256")
    .update(members.map((m) => m.chart_hash).sort().join("|"))
    .digest("hex")
    .slice(0, 32);
}

/**
 * Sorted so that which party got dragged to the left slot vs the right one never
 * matters: the same two guilds always land on the same cache row.
 */
export function allianceHashOf(partyHashA: string, partyHashB: string): string {
  return createHash("sha256")
    .update([partyHashA, partyHashB].sort().join("|"))
    .digest("hex")
    .slice(0, 32);
}

export interface Profile {
  /** Characters this user added to the shared roster. */
  characters_added: number;
  /** This user's own parties. */
  parties: number;
  /** Total characters in the shared roster, whoever added them. */
  roster_total: number;
  /** Distinct people this user has placed in their parties. */
  characters_used: number;
}

/** The numbers behind the profile card. Four counts, one round trip. */
export function profileFor(userId: string): Profile {
  const one = (sql: string, ...args: string[]) =>
    (db().prepare(sql).get(...args) as unknown as { n: number }).n;

  return {
    characters_added: one(`SELECT COUNT(*) AS n FROM people WHERE created_by = ?`, userId),
    parties: one(`SELECT COUNT(*) AS n FROM parties WHERE user_id = ?`, userId),
    roster_total: one(`SELECT COUNT(*) AS n FROM people`),
    characters_used: one(
      `SELECT COUNT(DISTINCT m.person_id) AS n FROM party_members m
         JOIN parties pt ON pt.id = m.party_id WHERE pt.user_id = ?`,
      userId,
    ),
  };
}

export function getCachedReading(hash: string): { model: string; json: string } | null {
  const row = db().prepare(`SELECT model,json FROM readings WHERE chart_hash = ?`).get(hash) as
    | { model: string; json: string }
    | undefined;
  return row ?? null;
}

export function putCachedReading(hash: string, model: string, json: string): void {
  db()
    .prepare(`INSERT OR REPLACE INTO readings (chart_hash,model,json,created_at) VALUES (?,?,?,?)`)
    .run(hash, model, json, now());
}

export function getCachedBrief(hash: string): { model: string; json: string } | null {
  const row = db().prepare(`SELECT model,json FROM party_briefs WHERE party_hash = ?`).get(hash) as
    | { model: string; json: string }
    | undefined;
  return row ?? null;
}

export function putCachedBrief(hash: string, model: string, json: string): void {
  db()
    .prepare(`INSERT OR REPLACE INTO party_briefs (party_hash,model,json,created_at) VALUES (?,?,?,?)`)
    .run(hash, model, json, now());
}

export function getCachedAllianceBrief(hash: string): { model: string; json: string } | null {
  const row = db().prepare(`SELECT model,json FROM alliance_briefs WHERE alliance_hash = ?`).get(hash) as
    | { model: string; json: string }
    | undefined;
  return row ?? null;
}

export function putCachedAllianceBrief(hash: string, model: string, json: string): void {
  db()
    .prepare(`INSERT OR REPLACE INTO alliance_briefs (alliance_hash,model,json,created_at) VALUES (?,?,?,?)`)
    .run(hash, model, json, now());
}

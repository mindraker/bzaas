import { createHash, randomUUID } from "node:crypto";
import { db, now, ENGINE_VERSION } from ".";
import { computeChart } from "../bazi/engine";
import { computePairCompat, analyzeParty, type PairCompat, type PartyAnalysis } from "../bazi/relations";
import type { Chart, PersonInput } from "../bazi/types";

export type Zone = "vault" | "roster" | "party";

export interface PersonRow {
  id: string;
  name: string;
  birth_date: string;
  birth_time: string;
  gender: "male" | "female";
  zone: Zone;
  position: number;
  chart_hash: string;
  chart: Chart;
  created_at: number;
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
}

const SELECT_COLS = `id,name,birth_date,birth_time,gender,zone,position,chart_hash,chart_json,created_at,engine_version,computed_year`;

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
    zone: r.zone as Zone,
    position: r.position,
    chart_hash: r.chart_hash,
    chart: JSON.parse(r.chart_json) as Chart,
    created_at: r.created_at,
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

export function listPeople(): PersonRow[] {
  const rows = db()
    .prepare(`SELECT ${SELECT_COLS} FROM people ORDER BY zone, position, created_at`)
    .all() as unknown as RawRow[];
  return rows.map(hydrate);
}

export function getPerson(id: string): PersonRow | null {
  const row = db()
    .prepare(`SELECT ${SELECT_COLS} FROM people WHERE id = ?`)
    .get(id) as unknown as RawRow | undefined;
  return row ? hydrate(row) : null;
}

export function createPerson(input: {
  name: string;
  birth_date: string;
  birth_time: string;
  gender: "male" | "female";
}): PersonRow {
  const id = randomUUID();
  // The chart is computed exactly once, here, and then only ever read back.
  const chart = computeChart({ id, ...input });
  const hash = chartHash(input);
  const maxPos = (db().prepare(`SELECT COALESCE(MAX(position),-1) AS p FROM people WHERE zone='vault'`).get() as
    | { p: number }
    | undefined)?.p ?? -1;

  db()
    .prepare(
      `INSERT INTO people (id,name,birth_date,birth_time,gender,chart_json,chart_hash,zone,position,created_at,engine_version,computed_year)
       VALUES (?,?,?,?,?,?,?,'vault',?,?,?,?)`,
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
    );

  return getPerson(id)!;
}

export function deletePerson(id: string): void {
  db().prepare(`DELETE FROM people WHERE id = ?`).run(id);
}

export function movePerson(id: string, zone: Zone, position: number): void {
  db().prepare(`UPDATE people SET zone = ?, position = ? WHERE id = ?`).run(zone, position, id);
}

/** Applies a whole drag result in one transaction so the board never renders half-moved. */
export function reorder(moves: { id: string; zone: Zone; position: number }[]): void {
  const conn = db();
  const stmt = conn.prepare(`UPDATE people SET zone = ?, position = ? WHERE id = ?`);
  conn.exec("BEGIN");
  try {
    for (const m of moves) stmt.run(m.zone, m.position, m.id);
    conn.exec("COMMIT");
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  }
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

export function partyMembers(): PersonRow[] {
  const rows = db()
    .prepare(`SELECT ${SELECT_COLS} FROM people WHERE zone = 'party' ORDER BY position`)
    .all() as unknown as RawRow[];
  return rows.map(hydrate);
}

export function analyzeCurrentParty(): { members: PersonRow[]; analysis: PartyAnalysis; partyHash: string } {
  const members = partyMembers();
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

export function partyHashOf(members: PersonRow[]): string {
  return createHash("sha256")
    .update(members.map((m) => m.chart_hash).sort().join("|"))
    .digest("hex")
    .slice(0, 32);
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

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const DB_PATH = process.env.BZAAS_DB ?? resolve(process.cwd(), "data", "bzaas.db");

let instance: DatabaseSync | null = null;

/**
 * One in-process SQLite handle for the whole server. WAL keeps reads from blocking
 * the writes that drag-and-drop fires off, and every query below runs off an index.
 */
export function db(): DatabaseSync {
  if (instance) return instance;
  mkdirSync(dirname(DB_PATH), { recursive: true });
  const conn = new DatabaseSync(DB_PATH);
  conn.exec("PRAGMA journal_mode = WAL");
  conn.exec("PRAGMA synchronous = NORMAL");
  conn.exec("PRAGMA foreign_keys = ON");
  migrate(conn);
  instance = conn;
  return conn;
}

/**
 * Bumped whenever the engine changes the shape or content of a stored chart. Rows
 * carrying an older stamp are recomputed on read, once, and written back.
 */
export const ENGINE_VERSION = 2;

function migrate(conn: DatabaseSync) {
  conn.exec(`
    CREATE TABLE IF NOT EXISTS people (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      birth_date  TEXT NOT NULL,
      birth_time  TEXT NOT NULL,
      gender      TEXT NOT NULL CHECK (gender IN ('male','female')),
      chart_json  TEXT NOT NULL,
      chart_hash  TEXT NOT NULL,
      zone        TEXT NOT NULL DEFAULT 'vault' CHECK (zone IN ('vault','roster','party')),
      position    INTEGER NOT NULL DEFAULT 0,
      created_at  INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_people_zone ON people (zone, position);
    CREATE INDEX IF NOT EXISTS idx_people_hash ON people (chart_hash);

    -- Deterministic pair result, keyed by the two chart hashes so identical birth
    -- data anywhere in the app reuses the same row.
    CREATE TABLE IF NOT EXISTS pair_compat (
      pair_key    TEXT PRIMARY KEY,
      json        TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    );

    -- LLM output cached by chart hash. Same birth data is never billed twice.
    CREATE TABLE IF NOT EXISTS readings (
      chart_hash  TEXT PRIMARY KEY,
      model       TEXT NOT NULL,
      json        TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    );

    -- LLM party narrative cached by the sorted set of member chart hashes.
    CREATE TABLE IF NOT EXISTS party_briefs (
      party_hash  TEXT PRIMARY KEY,
      model       TEXT NOT NULL,
      json        TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    );
  `);

  // Added after the first release; older files will not have them.
  addColumn(conn, "people", "engine_version", "INTEGER NOT NULL DEFAULT 0");
  addColumn(conn, "people", "computed_year", "INTEGER NOT NULL DEFAULT 0");
}

function addColumn(conn: DatabaseSync, table: string, column: string, decl: string) {
  const cols = conn.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[];
  if (cols.some((c) => c.name === column)) return;
  conn.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${decl}`);
}

export function now(): number {
  return Date.now();
}

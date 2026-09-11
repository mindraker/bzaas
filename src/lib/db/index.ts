import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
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

    -- LLM guild-war brief cached by the sorted pair of the two parties' hashes, so
    -- swapping which side is "left" or "right" still hits the same row.
    CREATE TABLE IF NOT EXISTS alliance_briefs (
      alliance_hash TEXT PRIMARY KEY,
      model         TEXT NOT NULL,
      json          TEXT NOT NULL,
      created_at    INTEGER NOT NULL
    );

    -- A saved, named party. Parties are first-class rows so a person can sit in
    -- several of them at once, which a column on the people table cannot express.
    CREATE TABLE IF NOT EXISTS parties (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      position    INTEGER NOT NULL DEFAULT 0,
      created_at  INTEGER NOT NULL,
      updated_at  INTEGER NOT NULL
    );

    -- Membership is many-to-many. The primary key makes a double-add a no-op, and
    -- both cascades keep the join table from outliving either side.
    CREATE TABLE IF NOT EXISTS party_members (
      party_id    TEXT NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
      person_id   TEXT NOT NULL REFERENCES people(id)  ON DELETE CASCADE,
      position    INTEGER NOT NULL DEFAULT 0,
      added_at    INTEGER NOT NULL,
      PRIMARY KEY (party_id, person_id)
    );

    CREATE INDEX IF NOT EXISTS idx_party_members_party  ON party_members (party_id, position);
    CREATE INDEX IF NOT EXISTS idx_party_members_person ON party_members (person_id);

    -- One row per Google account. google_sub is the subject claim: it is stable for
    -- the life of the account, unlike the email address, so it is the join key.
    -- An account is either a Google identity or a local username/password, and the
    -- CHECK makes "neither" unrepresentable rather than merely unlikely.
    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      google_sub    TEXT UNIQUE,
      username      TEXT UNIQUE,
      password_hash TEXT,
      email         TEXT NOT NULL DEFAULT '',
      name          TEXT NOT NULL,
      picture       TEXT,
      created_at    INTEGER NOT NULL,
      last_seen_at  INTEGER NOT NULL,
      CHECK (google_sub IS NOT NULL OR (username IS NOT NULL AND password_hash IS NOT NULL))
    );

    -- Failed sign-in attempts, for throttling. Keyed by username so a slow attacker
    -- cannot walk one account's password list unimpeded.
    CREATE TABLE IF NOT EXISTS login_attempts (
      username   TEXT PRIMARY KEY,
      failures   INTEGER NOT NULL DEFAULT 0,
      last_at    INTEGER NOT NULL,
      locked_until INTEGER NOT NULL DEFAULT 0
    );

    -- Only the SHA-256 of the session token is stored. A dump of this table cannot
    -- be replayed as a cookie, because the token itself was never written down.
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_exp  ON sessions (expires_at);

    -- An in-flight OAuth authorization. Holds the PKCE verifier and the CSRF state
    -- server-side so neither has to survive a round trip in a cookie.
    CREATE TABLE IF NOT EXISTS oauth_tx (
      id         TEXT PRIMARY KEY,
      state      TEXT NOT NULL,
      verifier   TEXT NOT NULL,
      nonce      TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    -- One Tap has no redirect to bind, so the nonce is what stops a captured ID
    -- token being replayed. Issued here, embedded in the token by Google, and
    -- consumed exactly once on the way back in.
    CREATE TABLE IF NOT EXISTS onetap_nonce (
      nonce      TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);

  // Added after the first release; older files will not have them.
  addColumn(conn, "people", "engine_version", "INTEGER NOT NULL DEFAULT 0");
  addColumn(conn, "people", "computed_year", "INTEGER NOT NULL DEFAULT 0");

  // Ownership, added with authentication. Both are nullable: rows that predate
  // sign-in have no owner until the first account claims them.
  addColumn(conn, "parties", "user_id", "TEXT REFERENCES users(id) ON DELETE CASCADE");
  addColumn(conn, "people", "created_by", "TEXT REFERENCES users(id) ON DELETE SET NULL");
  conn.exec(`CREATE INDEX IF NOT EXISTS idx_parties_user ON parties (user_id, position)`);

  addLocalAccounts(conn);
  adoptLegacyZones(conn);
}

/**
 * Username/password accounts alongside the Google ones.
 *
 * `google_sub` was NOT NULL, which SQLite cannot relax with ALTER TABLE, and
 * storing a fake subject for a local account would put a lie in a column named
 * after Google. So the table is rebuilt once: ids are preserved, which is what
 * every foreign key elsewhere points at.
 */
function addLocalAccounts(conn: DatabaseSync) {
  const cols = conn.prepare(`PRAGMA table_info(users)`).all() as unknown as {
    name: string;
    notnull: number;
  }[];
  if (cols.length === 0) return; // fresh database; the CREATE below already matches
  const sub = cols.find((c) => c.name === "google_sub");
  const done = cols.some((c) => c.name === "username") && sub?.notnull === 0;
  if (done) return;

  // Foreign keys are suspended for the swap only. Ids do not change, so every
  // referencing row stays valid; re-enabling runs the integrity check.
  conn.exec(`PRAGMA foreign_keys = OFF`);
  conn.exec("BEGIN");
  try {
    conn.exec(`
      CREATE TABLE users_new (
        id            TEXT PRIMARY KEY,
        google_sub    TEXT UNIQUE,
        username      TEXT UNIQUE,
        password_hash TEXT,
        email         TEXT NOT NULL DEFAULT '',
        name          TEXT NOT NULL,
        picture       TEXT,
        created_at    INTEGER NOT NULL,
        last_seen_at  INTEGER NOT NULL,
        CHECK (google_sub IS NOT NULL OR (username IS NOT NULL AND password_hash IS NOT NULL))
      );
      INSERT INTO users_new (id,google_sub,username,password_hash,email,name,picture,created_at,last_seen_at)
        SELECT id,google_sub,NULL,NULL,email,name,picture,created_at,last_seen_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    conn.exec("COMMIT");
  } catch (e) {
    conn.exec("ROLLBACK");
    conn.exec(`PRAGMA foreign_keys = ON`);
    throw e;
  }
  conn.exec(`PRAGMA foreign_keys = ON`);
}

/**
 * Parties used to be a single `zone` on each person, so at most one could exist.
 * Lift whoever was standing in that one party into a real saved party, and fold
 * the old vault back into the roster it has now replaced. Both steps clear their
 * own trigger, so this is a no-op on every boot after the first.
 */
function adoptLegacyZones(conn: DatabaseSync) {
  const stranded = conn
    .prepare(`SELECT id FROM people WHERE zone = 'party' ORDER BY position`)
    .all() as unknown as { id: string }[];

  if (stranded.length > 0) {
    const id = randomUUID();
    const ts = Date.now();
    conn
      .prepare(`INSERT INTO parties (id,name,position,created_at,updated_at) VALUES (?,?,?,?,?)`)
      .run(id, "PARTY 1", 0, ts, ts);
    const add = conn.prepare(
      `INSERT OR IGNORE INTO party_members (party_id,person_id,position,added_at) VALUES (?,?,?,?)`,
    );
    stranded.forEach((p, i) => add.run(id, p.id, i, ts));
  }

  // The vault is gone: everyone lives in the roster now.
  conn.exec(`UPDATE people SET zone = 'roster' WHERE zone <> 'roster'`);
}

function addColumn(conn: DatabaseSync, table: string, column: string, decl: string) {
  const cols = conn.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[];
  if (cols.some((c) => c.name === column)) return;
  conn.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${decl}`);
}

export function now(): number {
  return Date.now();
}

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { db, now } from "../db";
import type { GoogleIdentity } from "./google";

export const SESSION_COOKIE = "bzaas_session";
export const TX_COOKIE = "bzaas_oauth_tx";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const TX_TTL_MS = 10 * 60 * 1000; // one login attempt

export interface User {
  id: string;
  /** Null for a local username/password account. */
  google_sub: string | null;
  username?: string | null;
  email: string;
  name: string;
  picture: string | null;
  created_at: number;
  last_seen_at: number;
}

/**
 * The cookie carries a random token; the table stores only its SHA-256. A dump of
 * `sessions` therefore cannot be replayed as a cookie - the token itself is never
 * written down anywhere on the server.
 */
function hash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

let warnedInsecure = false;

/**
 * Whether the session cookie may carry `Secure`.
 *
 * A `Secure` cookie is silently discarded by the browser on a plain-http origin -
 * no error, no warning, the Set-Cookie simply does nothing. Deciding this from
 * NODE_ENV alone breaks every http deployment: sign-in appears to succeed and the
 * user lands back on the login screen. So it is decided from the *scheme the user
 * actually reached us on*, in descending order of trustworthiness:
 *
 *   1. BZAAS_BASE_URL, when set - the operator stating the public origin outright.
 *   2. X-Forwarded-Proto - a TLS-terminating reverse proxy, where this process
 *      legitimately sees http while the browser is on https.
 *   3. The request's own scheme.
 *
 * localhost is exempt from the browser rule, which is why development never hit it.
 */
export function secureCookies(req?: Request): boolean {
  if (process.env.BZAAS_INSECURE_COOKIES === "1") return false;

  const scheme = effectiveScheme(req);
  if (scheme === "https") return true;

  if (process.env.NODE_ENV === "production" && !warnedInsecure) {
    warnedInsecure = true;
    console.warn(
      "[bzaas] serving over http, so the session cookie is being set without Secure. " +
        "Sign-in works, but the cookie travels in the clear - put this behind HTTPS " +
        "for anything real. If TLS is terminated by a proxy, set BZAAS_BASE_URL to the " +
        "https origin (or have the proxy send X-Forwarded-Proto) and this goes away.",
    );
  }
  return false;
}

function effectiveScheme(req?: Request): "http" | "https" {
  const configured = process.env.BZAAS_BASE_URL?.trim();
  if (configured) return configured.startsWith("https://") ? "https" : "http";

  if (req) {
    // Only the first entry matters; a proxy chain appends to the right.
    const forwarded = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    if (forwarded === "https") return "https";
    if (forwarded === "http") return "http";
    try {
      return new URL(req.url).protocol === "https:" ? "https" : "http";
    } catch {
      // Fall through.
    }
  }
  return "http";
}

/* ------------------------------------------------------------------ oauth tx */

export function startOAuthTx(state: string, verifier: string, nonce: string): string {
  const id = randomUUID();
  const ts = now();
  const conn = db();
  conn.prepare(`DELETE FROM oauth_tx WHERE expires_at < ?`).run(ts);
  conn
    .prepare(`INSERT INTO oauth_tx (id,state,verifier,nonce,created_at,expires_at) VALUES (?,?,?,?,?,?)`)
    .run(id, state, verifier, nonce, ts, ts + TX_TTL_MS);
  return id;
}

/** Single use: the row is consumed whether or not it turns out to match. */
export function takeOAuthTx(id: string): { state: string; verifier: string; nonce: string } | null {
  const conn = db();
  const row = conn
    .prepare(`SELECT state, verifier, nonce, expires_at FROM oauth_tx WHERE id = ?`)
    .get(id) as unknown as
    | { state: string; verifier: string; nonce: string; expires_at: number }
    | undefined;
  conn.prepare(`DELETE FROM oauth_tx WHERE id = ?`).run(id);
  if (!row || row.expires_at < now()) return null;
  return { state: row.state, verifier: row.verifier, nonce: row.nonce };
}

/* -------------------------------------------------------------------- users */

/**
 * Upsert on the Google subject, not on the email address: an account can change its
 * address, and matching on email would let a re-registered address inherit somebody
 * else's data.
 */
export function upsertUser(identity: GoogleIdentity): { user: User; created: boolean } {
  const conn = db();
  const ts = now();
  const existing = conn
    .prepare(`SELECT * FROM users WHERE google_sub = ?`)
    .get(identity.sub) as unknown as User | undefined;

  if (existing) {
    conn
      .prepare(`UPDATE users SET email = ?, name = ?, picture = ?, last_seen_at = ? WHERE id = ?`)
      .run(identity.email, identity.name, identity.picture, ts, existing.id);
    return {
      user: { ...existing, email: identity.email, name: identity.name, picture: identity.picture, last_seen_at: ts },
      created: false,
    };
  }

  const id = randomUUID();
  conn
    .prepare(
      `INSERT INTO users (id,google_sub,email,name,picture,created_at,last_seen_at) VALUES (?,?,?,?,?,?,?)`,
    )
    .run(id, identity.sub, identity.email, identity.name, identity.picture, ts, ts);

  return {
    user: {
      id,
      google_sub: identity.sub,
      email: identity.email,
      name: identity.name,
      picture: identity.picture,
      created_at: ts,
      last_seen_at: ts,
    },
    created: true,
  };
}

export function countUsers(): number {
  return (db().prepare(`SELECT COUNT(*) AS n FROM users`).get() as unknown as { n: number }).n;
}

/**
 * Everything created before sign-in existed has no owner. The first account to sign
 * in adopts it, so an upgrade does not silently orphan a roster and its parties.
 * Runs once: after it, nothing is left with a null owner.
 */
export function adoptOwnerlessData(userId: string): { people: number; parties: number } {
  const conn = db();
  const people = conn.prepare(`SELECT COUNT(*) AS n FROM people WHERE created_by IS NULL`).get() as unknown as { n: number };
  const parties = conn.prepare(`SELECT COUNT(*) AS n FROM parties WHERE user_id IS NULL`).get() as unknown as { n: number };
  conn.prepare(`UPDATE people  SET created_by = ? WHERE created_by IS NULL`).run(userId);
  conn.prepare(`UPDATE parties SET user_id    = ? WHERE user_id    IS NULL`).run(userId);
  return { people: people.n, parties: parties.n };
}

/* ----------------------------------------------------------------- sessions */

/* ------------------------------------------------------------ one tap nonce */

/**
 * One Tap has no redirect and no PKCE exchange, so the nonce is the only thing
 * binding a credential to this server and this attempt.
 */
export function issueOneTapNonce(): string {
  const nonce = randomBytes(24).toString("base64url");
  const ts = now();
  const conn = db();
  conn.prepare(`DELETE FROM onetap_nonce WHERE expires_at < ?`).run(ts);
  conn
    .prepare(`INSERT INTO onetap_nonce (nonce,created_at,expires_at) VALUES (?,?,?)`)
    .run(nonce, ts, ts + TX_TTL_MS);
  return nonce;
}

/** Single use, so the same credential can never be presented twice. */
export function consumeOneTapNonce(nonce: string): boolean {
  const conn = db();
  const row = conn
    .prepare(`SELECT expires_at FROM onetap_nonce WHERE nonce = ?`)
    .get(nonce) as unknown as { expires_at: number } | undefined;
  conn.prepare(`DELETE FROM onetap_nonce WHERE nonce = ?`).run(nonce);
  return Boolean(row && row.expires_at >= now());
}

/* ----------------------------------------------------------------- sessions */

export function createSession(userId: string): { token: string; expiresAt: number } {
  const token = randomBytes(32).toString("base64url");
  const ts = now();
  const expiresAt = ts + SESSION_TTL_MS;
  const conn = db();
  conn.prepare(`DELETE FROM sessions WHERE expires_at < ?`).run(ts);
  conn
    .prepare(`INSERT INTO sessions (token_hash,user_id,created_at,expires_at) VALUES (?,?,?,?)`)
    .run(hash(token), userId, ts, expiresAt);
  return { token, expiresAt };
}

export function destroySession(token: string): void {
  db().prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(hash(token));
}

export function userForToken(token: string): User | null {
  const row = db()
    .prepare(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .get(hash(token), now()) as unknown as User | undefined;
  return row ?? null;
}

/**
 * Everything that has to happen when an identity has been established, whichever
 * flow established it. Both the redirect callback and One Tap go through here, so
 * the two cannot drift apart on session lifetime or on first-user adoption.
 */
export function completeSignIn(identity: GoogleIdentity): {
  user: User;
  token: string;
  expiresAt: number;
} {
  const firstEver = countUsers() === 0;
  const { user } = upsertUser(identity);
  if (firstEver) adoptOwnerlessData(user.id);
  const { token, expiresAt } = createSession(user.id);
  return { user, token, expiresAt };
}

/**
 * Session for an already-authenticated local account. Mirrors what completeSignIn
 * does for Google, including first-account adoption, so the two paths agree.
 */
export function establishLocalSession(
  user: User,
  firstEver: boolean,
): { token: string; expiresAt: number } {
  if (firstEver) adoptOwnerlessData(user.id);
  return createSession(user.id);
}

/** The signed-in user for the current request, or null. */
export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return userForToken(token);
}

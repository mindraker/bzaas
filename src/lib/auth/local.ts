import { randomUUID } from "node:crypto";
import { db, now } from "../db";
import { fakeVerify, hashPassword, verifyPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./password";
import type { User } from "./session";

export const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,24}$/;

/** Failed attempts allowed before a short lockout, and how long that lasts. */
const MAX_FAILURES = 8;
const LOCKOUT_MS = 15 * 60 * 1000;

export type RegisterResult =
  | { ok: true; user: User; firstEver: boolean }
  | { ok: false; error: string };

export type LoginResult =
  | { ok: true; user: User }
  | { ok: false; error: string; retryAfterMs?: number };

export function validateUsername(raw: string): string | null {
  return USERNAME_PATTERN.test(raw) ? raw : null;
}

/**
 * Usernames are compared case-insensitively, so "Ohm" and "ohm" cannot both exist.
 * The typed form is kept as the display name; the lowercase form is the key.
 */
function key(username: string): string {
  return username.toLowerCase();
}

export async function registerLocalUser(input: {
  username: string;
  password: string;
  displayName?: string;
}): Promise<RegisterResult> {
  const username = validateUsername(input.username.trim());
  if (!username) {
    return { ok: false, error: "ชื่อผู้ใช้ต้องยาว 3-24 ตัว ใช้ได้เฉพาะ a-z 0-9 . _ -" };
  }
  if (input.password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: `รหัสผ่านต้องยาวอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัว` };
  }
  if (input.password.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: "รหัสผ่านยาวเกินไป" };
  }

  const conn = db();
  const taken = conn.prepare(`SELECT 1 AS x FROM users WHERE username = ?`).get(key(username));
  if (taken) return { ok: false, error: "ชื่อผู้ใช้นี้ถูกใช้แล้ว" };

  const password_hash = await hashPassword(input.password);
  const id = randomUUID();
  const ts = now();
  const name = (input.displayName ?? "").trim().slice(0, 40) || username;
  const firstEver =
    (conn.prepare(`SELECT COUNT(*) AS n FROM users`).get() as unknown as { n: number }).n === 0;

  try {
    conn
      .prepare(
        `INSERT INTO users (id,google_sub,username,password_hash,email,name,picture,created_at,last_seen_at)
         VALUES (?,NULL,?,?,'',?,NULL,?,?)`,
      )
      .run(id, key(username), password_hash, name, ts, ts);
  } catch {
    // The UNIQUE index is the real arbiter; the check above is only a nicer message,
    // and two simultaneous registrations could both pass it.
    return { ok: false, error: "ชื่อผู้ใช้นี้ถูกใช้แล้ว" };
  }

  return {
    ok: true,
    firstEver,
    user: {
      id,
      google_sub: null,
      email: "",
      name,
      picture: null,
      created_at: ts,
      last_seen_at: ts,
    },
  };
}

export async function loginLocalUser(input: {
  username: string;
  password: string;
}): Promise<LoginResult> {
  const username = key(input.username.trim());
  const conn = db();

  const lock = lockState(username);
  if (lock > 0) {
    return {
      ok: false,
      error: "ลองผิดหลายครั้งเกินไป รอสักครู่แล้วลองใหม่",
      retryAfterMs: lock,
    };
  }

  const row = conn
    .prepare(`SELECT * FROM users WHERE username = ?`)
    .get(username) as unknown as (User & { password_hash: string | null }) | undefined;

  if (!row || !row.password_hash) {
    // Spend the same time as a real check, so a missing account cannot be told
    // apart from a wrong password by watching the clock.
    await fakeVerify();
    noteFailure(username);
    return { ok: false, error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" };
  }

  if (!(await verifyPassword(input.password, row.password_hash))) {
    noteFailure(username);
    return { ok: false, error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" };
  }

  clearFailures(username);
  conn.prepare(`UPDATE users SET last_seen_at = ? WHERE id = ?`).run(now(), row.id);
  return {
    ok: true,
    user: {
      id: row.id,
      google_sub: row.google_sub,
      email: row.email,
      name: row.name,
      picture: row.picture,
      created_at: row.created_at,
      last_seen_at: now(),
    },
  };
}

/** Milliseconds still to wait, or 0 when not locked. */
function lockState(username: string): number {
  const row = db()
    .prepare(`SELECT locked_until FROM login_attempts WHERE username = ?`)
    .get(username) as unknown as { locked_until: number } | undefined;
  if (!row) return 0;
  const left = row.locked_until - now();
  return left > 0 ? left : 0;
}

function noteFailure(username: string): void {
  const conn = db();
  const ts = now();
  const row = conn
    .prepare(`SELECT failures FROM login_attempts WHERE username = ?`)
    .get(username) as unknown as { failures: number } | undefined;

  const failures = (row?.failures ?? 0) + 1;
  const locked_until = failures >= MAX_FAILURES ? ts + LOCKOUT_MS : 0;

  conn
    .prepare(
      `INSERT INTO login_attempts (username,failures,last_at,locked_until) VALUES (?,?,?,?)
       ON CONFLICT(username) DO UPDATE SET failures = ?, last_at = ?, locked_until = ?`,
    )
    .run(username, failures, ts, locked_until, failures, ts, locked_until);
}

function clearFailures(username: string): void {
  db().prepare(`DELETE FROM login_attempts WHERE username = ?`).run(username);
}

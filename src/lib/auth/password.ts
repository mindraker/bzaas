import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

/** promisify() drops the options overload, so wrap it by hand and keep the types. */
function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/**
 * scrypt, which ships with Node, so password hashing costs no native dependency -
 * the same reason this project uses node:sqlite. It is memory-hard, which is what
 * makes GPU cracking expensive; a plain SHA of a password is not a password hash.
 *
 * N=2^16 with r=8 needs 64MB and about 120ms per attempt on this machine. The
 * parameters are stored inside each hash, so they can be raised later without
 * invalidating anyone's existing password.
 */
const PARAMS = { N: 65536, r: 8, p: 1 } as const;
const KEY_LEN = 32;
const SALT_LEN = 16;

/** Node refuses to allocate past maxmem, which defaults to 32MB - below what N needs. */
function maxmem(N: number, r: number): number {
  return 256 * N * r;
}

export const MIN_PASSWORD_LENGTH = 8;
/** Long enough to matter, capped so a huge body cannot be used to burn CPU. */
export const MAX_PASSWORD_LENGTH = 200;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const { N, r, p } = PARAMS;
  const key = await scryptAsync(password, salt, KEY_LEN, { N, r, p, maxmem: maxmem(N, r) });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

/**
 * Constant-time comparison. A byte-by-byte `===` leaks, through timing, how much of
 * a guessed hash was correct.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [scheme, nRaw, rRaw, pRaw, saltB64, keyB64] = stored.split("$");
    if (scheme !== "scrypt") return false;

    const N = Number(nRaw);
    const r = Number(rRaw);
    const p = Number(pRaw);
    if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
    // Refuse absurd stored parameters rather than trying to allocate for them.
    if (N < 1024 || N > 1 << 20 || r < 1 || r > 32 || p < 1 || p > 16) return false;

    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(keyB64, "base64");
    if (salt.length === 0 || expected.length === 0) return false;

    const actual = await scryptAsync(password, salt, expected.length, {
      N,
      r,
      p,
      maxmem: maxmem(N, r),
    });

    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Burns roughly the time a real verification would, for a username that does not
 * exist. Without it, "no such user" answers measurably faster than "wrong password"
 * and the login form becomes a way to enumerate accounts.
 */
export async function fakeVerify(): Promise<void> {
  const { N, r, p } = PARAMS;
  await scryptAsync("decoy", randomBytes(SALT_LEN), KEY_LEN, { N, r, p, maxmem: maxmem(N, r) });
}

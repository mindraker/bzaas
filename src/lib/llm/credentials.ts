import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type CredentialKind = "api_key" | "oauth";

export interface Credential {
  kind: CredentialKind;
  value: string;
  /** A human label for the source. Never the secret, and never a full path. */
  source: string;
  /** Set when the source is usable but not appropriate for production. */
  warning?: string;
}

let cached: Credential | null | undefined;

/**
 * Credential resolution, most secure first.
 *
 * File-based secrets win because an environment variable is readable by anything
 * that can run `docker inspect`, read `/proc/<pid>/environ`, or scrape a crash dump,
 * and it is trivially captured by log shippers. A mounted file can be root-owned and
 * mode 0400, and it never appears in process metadata.
 *
 * The local Claude Code store is last and is a developer convenience only. In a
 * container it will simply not be there.
 */
const SOURCES: { label: string; read: () => Credential | null }[] = [
  {
    label: "ANTHROPIC_API_KEY_FILE",
    read: () => fromFile(process.env.ANTHROPIC_API_KEY_FILE, "api_key", "ANTHROPIC_API_KEY_FILE"),
  },
  {
    label: "ANTHROPIC_AUTH_TOKEN_FILE",
    read: () =>
      fromFile(process.env.ANTHROPIC_AUTH_TOKEN_FILE, "oauth", "ANTHROPIC_AUTH_TOKEN_FILE"),
  },
  {
    label: "ANTHROPIC_API_KEY",
    read: () => fromEnv(process.env.ANTHROPIC_API_KEY, "api_key", "ANTHROPIC_API_KEY"),
  },
  {
    label: "ANTHROPIC_AUTH_TOKEN",
    read: () => fromEnv(process.env.ANTHROPIC_AUTH_TOKEN, "oauth", "ANTHROPIC_AUTH_TOKEN"),
  },
  { label: "Claude Code credential file", read: readClaudeCodeFile },
  { label: "macOS keychain", read: readKeychain },
];

/**
 * The local Claude Code store is a developer convenience. A production process must
 * never quietly authenticate as whoever happens to be logged into this machine, so
 * those sources are compiled out of the search when NODE_ENV is production.
 */
const LOCAL_SOURCES = new Set(["Claude Code credential file", "macOS keychain"]);

export function resolveCredential(): Credential | null {
  if (cached !== undefined) return cached;
  cached = lookup();
  return cached;
}

/** Test seam: forces the next resolveCredential() to read the sources again. */
export function resetCredentialCache(): void {
  cached = undefined;
}

function lookup(): Credential | null {
  const allowLocal = process.env.NODE_ENV !== "production";
  for (const s of SOURCES) {
    if (!allowLocal && LOCAL_SOURCES.has(s.label)) continue;
    try {
      const found = s.read();
      if (found) return found;
    } catch {
      // A source that throws is a source that is not configured here. Never log the
      // error body: a bad path or a parse failure can echo secret material.
    }
  }
  return null;
}

function fromEnv(raw: string | undefined, kind: CredentialKind, label: string): Credential | null {
  const value = raw?.trim();
  if (!value) return null;
  return {
    kind,
    value,
    source: label,
    warning: `${label} is an environment variable, which is visible to anything that can inspect this process. Prefer ${label}_FILE with a mounted secret.`,
  };
}

function fromFile(
  path: string | undefined,
  kind: CredentialKind,
  label: string,
): Credential | null {
  if (!path) return null;
  const value = readFileSync(path, "utf8").trim();
  if (!value) return null;

  let warning: string | undefined;
  try {
    const mode = statSync(path).mode & 0o777;
    // Group- or world-readable secrets are a finding, not a preference.
    if (mode & 0o077) {
      warning = `the secret file is mode ${mode.toString(8)}; tighten it to 0400`;
    }
  } catch {
    // Cannot stat it, but we could read it. Not worth failing the boot over.
  }

  return { kind, value, source: label, warning };
}

function readClaudeCodeFile(): Credential | null {
  const path = join(homedir(), ".claude", ".credentials.json");
  const cred = fromJson(readFileSync(path, "utf8"), "Claude Code credential file");
  if (!cred) return null;
  return { ...cred, warning: DEV_ONLY };
}

function readKeychain(): Credential | null {
  if (process.platform !== "darwin") return null;
  const out = execFileSync(
    "security",
    ["find-generic-password", "-s", "Claude Code-credentials", "-w"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );
  const cred = fromJson(out, "macOS keychain");
  if (!cred) return null;
  return { ...cred, warning: DEV_ONLY };
}

const DEV_ONLY =
  "using the local Claude Code credential, which is a developer convenience and is not available in a container. Set ANTHROPIC_API_KEY_FILE for anything deployed.";

/** The store shape has moved around across versions, so find the token by name. */
function fromJson(raw: string, source: string): Credential | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const token = findKey(parsed, ["accessToken", "access_token"]);
  if (token) return { kind: "oauth", value: token, source };
  const key = findKey(parsed, ["apiKey", "api_key"]);
  if (key) return { kind: "api_key", value: key, source };
  return null;
}

function findKey(node: unknown, names: string[], depth = 0): string | null {
  if (depth > 4 || node === null || typeof node !== "object") return null;
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (names.includes(k) && typeof v === "string" && v.length > 0) return v;
  }
  for (const v of Object.values(node as Record<string, unknown>)) {
    const found = findKey(v, names, depth + 1);
    if (found) return found;
  }
  return null;
}

/**
 * The only representation of a credential that is ever allowed to leave the process.
 * A truncated hash identifies which key is loaded, and rotating the key changes it,
 * without putting any character of the credential itself into a log line.
 */
export function fingerprint(value: string): string {
  const digest = createHash("sha256").update(value).digest("hex").slice(0, 12);
  return `sha256:${digest} (${value.length} chars)`;
}

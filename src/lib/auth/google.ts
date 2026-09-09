import { createHash, randomBytes } from "node:crypto";
import { readFileSync, statSync } from "node:fs";

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  /** Label of the source the secret came from. Never the secret itself. */
  source: string;
  warning?: string;
}

let cached: GoogleConfig | null | undefined;

/**
 * Same precedence as the Anthropic credential: a mounted file beats an environment
 * variable, because an env var is readable by anything that can run `docker inspect`
 * or read /proc/<pid>/environ, and it is routinely swept up by log shippers.
 */
export function googleConfig(): GoogleConfig | null {
  if (cached !== undefined) return cached;
  cached = resolve();
  return cached;
}

export function resetGoogleConfigCache(): void {
  cached = undefined;
}

function resolve(): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) return null;

  const fromFile = readSecretFile(process.env.GOOGLE_CLIENT_SECRET_FILE);
  if (fromFile) {
    return {
      clientId,
      clientSecret: fromFile.value,
      source: "GOOGLE_CLIENT_SECRET_FILE",
      warning: fromFile.warning,
    };
  }

  const fromEnv = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (fromEnv) {
    return {
      clientId,
      clientSecret: fromEnv,
      source: "GOOGLE_CLIENT_SECRET",
      warning:
        "GOOGLE_CLIENT_SECRET is an environment variable, which is visible to anything that can inspect this process. Prefer GOOGLE_CLIENT_SECRET_FILE with a mounted secret.",
    };
  }
  return null;
}

function readSecretFile(path: string | undefined): { value: string; warning?: string } | null {
  if (!path) return null;
  try {
    const value = readFileSync(path, "utf8").trim();
    if (!value) return null;
    let warning: string | undefined;
    try {
      const mode = statSync(path).mode & 0o777;
      if (mode & 0o077) warning = `the secret file is mode ${mode.toString(8)}; tighten it to 0400`;
    } catch {
      // Readable but not stat-able. Not worth failing the boot over.
    }
    return { value, warning };
  } catch {
    // A path that does not resolve is a source that is not configured here. Never
    // log the error body: a bad path can echo secret material.
    return null;
  }
}

/**
 * The public origin this app is reached at. Google matches redirect_uri exactly, so
 * this must be the registered value. It is read from configuration rather than from
 * the request's Host header, which an attacker controls.
 */
export function baseUrl(req: Request): string {
  const configured = process.env.BZAAS_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return new URL(req.url).origin;
}

export function redirectUri(req: Request): string {
  return `${baseUrl(req)}/api/auth/callback`;
}

export interface Pkce {
  state: string;
  nonce: string;
  verifier: string;
  challenge: string;
}

export function newPkce(): Pkce {
  const verifier = randomBytes(32).toString("base64url");
  return {
    state: randomBytes(24).toString("base64url"),
    nonce: randomBytes(16).toString("base64url"),
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

export function authorizeUrl(
  cfg: GoogleConfig,
  req: Request,
  p: Pkce,
  opts: { selectAccount?: boolean } = {},
): string {
  const url = new URL(AUTH_ENDPOINT);
  url.searchParams.set("client_id", cfg.clientId);
  url.searchParams.set("redirect_uri", redirectUri(req));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", p.state);
  url.searchParams.set("nonce", p.nonce);
  url.searchParams.set("code_challenge", p.challenge);
  url.searchParams.set("code_challenge_method", "S256");
  // No `prompt` by default. A user already signed in to exactly one Google account
  // is bounced straight back, so signing in really is one click. Forcing
  // `select_account` every time would add a chooser step to the common case.
  //
  // The chooser is still reachable on demand - after signing out, and from the
  // "use another account" link - which is when a user actually wants it.
  if (opts.selectAccount) url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
  emailVerified: boolean;
}

/**
 * Exchanges the authorization code and returns the verified identity.
 *
 * The ID token's signature is deliberately not re-verified here. This is the
 * server-side authorization-code flow: the token arrives in the body of a direct
 * TLS connection to Google's own token endpoint, authenticated with the client
 * secret. Google's documentation calls out exactly this case as one where signature
 * validation is redundant. The claims below still have to be checked, because they
 * bind the token to this client and to this particular login attempt.
 */
export async function exchangeCode(
  cfg: GoogleConfig,
  req: Request,
  code: string,
  expected: { verifier: string; nonce: string },
): Promise<GoogleIdentity> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: redirectUri(req),
      grant_type: "authorization_code",
      code_verifier: expected.verifier,
    }),
  });

  if (!res.ok) {
    // Google echoes only an error code here, but never pass its body through to the
    // client: treat it as opaque.
    throw new Error(`token exchange failed with ${res.status}`);
  }

  const body = (await res.json()) as { id_token?: string };
  if (!body.id_token) throw new Error("token response carried no id_token");

  const claims = decodeJwtPayload(body.id_token);

  if (!ISSUERS.has(String(claims.iss))) throw new Error("unexpected issuer");
  if (claims.aud !== cfg.clientId) throw new Error("token was issued for another client");
  if (claims.nonce !== expected.nonce) throw new Error("nonce mismatch");
  if (typeof claims.exp !== "number" || claims.exp * 1000 <= Date.now()) {
    throw new Error("token is expired");
  }
  if (typeof claims.sub !== "string" || !claims.sub) throw new Error("token carried no subject");

  // An unverified address could be someone else's. It is never used as an identity.
  const emailVerified = claims.email_verified === true || claims.email_verified === "true";
  if (!emailVerified) throw new Error("this Google account has no verified email address");

  return {
    sub: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    name:
      (typeof claims.name === "string" && claims.name.trim()) ||
      (typeof claims.email === "string" ? claims.email.split("@")[0] : "") ||
      "ผู้ใช้",
    picture: typeof claims.picture === "string" ? claims.picture : null,
    emailVerified,
  };
}

type Claims = Record<string, unknown>;

function decodeJwtPayload(jwt: string): Claims {
  const parts = jwt.split(".");
  if (parts.length !== 3) throw new Error("malformed id_token");
  const json = Buffer.from(parts[1], "base64url").toString("utf8");
  const parsed = JSON.parse(json) as unknown;
  if (!parsed || typeof parsed !== "object") throw new Error("malformed id_token payload");
  return parsed as Claims;
}

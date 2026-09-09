import { createPublicKey, verify as cryptoVerify, type KeyObject } from "node:crypto";
import type { GoogleIdentity } from "./google";

const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

/** Tolerance for clock skew between this host and Google, in seconds. */
const SKEW = 60;

interface Jwk {
  kid: string;
  kty: string;
  alg?: string;
  use?: string;
  n: string;
  e: string;
}

let cache: { keys: Map<string, KeyObject>; expiresAt: number } | null = null;
let inflight: Promise<Map<string, KeyObject>> | null = null;

/**
 * Google's signing keys, cached for as long as its own Cache-Control says. A single
 * in-flight fetch is shared, so a burst of sign-ins cannot stampede the endpoint.
 */
async function signingKeys(force = false): Promise<Map<string, KeyObject>> {
  if (!force && cache && cache.expiresAt > Date.now()) return cache.keys;
  if (!force && inflight) return inflight;

  inflight = (async () => {
    const res = await fetch(JWKS_URL);
    if (!res.ok) throw new Error(`could not fetch Google signing keys (${res.status})`);
    const body = (await res.json()) as { keys?: Jwk[] };

    const keys = new Map<string, KeyObject>();
    for (const jwk of body.keys ?? []) {
      if (jwk.kty !== "RSA" || !jwk.kid) continue;
      // Node imports a JWK directly, so there is no hand-rolled ASN.1 anywhere here.
      keys.set(jwk.kid, createPublicKey({ key: jwk as unknown as JsonWebKey, format: "jwk" }));
    }
    if (keys.size === 0) throw new Error("Google returned no usable signing keys");

    cache = { keys, expiresAt: Date.now() + maxAgeMs(res.headers.get("cache-control")) };
    return keys;
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

function maxAgeMs(header: string | null): number {
  const m = header?.match(/max-age=(\d+)/);
  const seconds = m ? Number(m[1]) : 3600;
  // Never trust it to be enormous, and never re-fetch more than once a minute.
  return Math.min(Math.max(seconds, 60), 24 * 3600) * 1000;
}

type Claims = Record<string, unknown>;

function decode(part: string): Claims {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Claims;
}

/**
 * Verifies an ID token that arrived through the browser, as One Tap's does.
 *
 * This is the case where the signature genuinely has to be checked. In the
 * authorization-code flow the token comes back over a direct TLS connection to
 * Google's token endpoint, authenticated with the client secret, so its origin is
 * already established. Here the token is handed to us by the page, so nothing but
 * the signature says Google issued it.
 */
export async function verifyGoogleIdToken(
  jwt: string,
  expected: { clientId: string; nonce: string },
): Promise<GoogleIdentity> {
  const parts = jwt.split(".");
  if (parts.length !== 3) throw new Error("malformed credential");

  const header = decode(parts[0]);
  // Pinned to RS256. Accepting whatever the token asks for is how "alg: none" and
  // algorithm-confusion attacks get in.
  if (header.alg !== "RS256") throw new Error("unexpected token algorithm");
  const kid = typeof header.kid === "string" ? header.kid : null;
  if (!kid) throw new Error("credential names no signing key");

  const data = Buffer.from(`${parts[0]}.${parts[1]}`);
  const signature = Buffer.from(parts[2], "base64url");

  let keys = await signingKeys();
  let key = keys.get(kid);
  if (!key) {
    // Unknown kid: Google rotates keys, so refresh once before giving up.
    keys = await signingKeys(true);
    key = keys.get(kid);
  }
  if (!key) throw new Error("credential was signed by an unknown key");
  if (!cryptoVerify("RSA-SHA256", data, key, signature)) {
    throw new Error("credential signature is not valid");
  }

  const claims = decode(parts[1]);
  const nowSec = Math.floor(Date.now() / 1000);

  if (!ISSUERS.has(String(claims.iss))) throw new Error("unexpected issuer");
  if (claims.aud !== expected.clientId) throw new Error("credential was issued for another client");
  if (typeof claims.exp !== "number" || claims.exp + SKEW <= nowSec) throw new Error("credential is expired");
  if (typeof claims.iat === "number" && claims.iat - SKEW > nowSec) throw new Error("credential is not yet valid");
  // The nonce is what makes a captured credential useless: it was issued by this
  // server, for this one attempt, and is consumed by the caller.
  if (claims.nonce !== expected.nonce) throw new Error("nonce mismatch");
  if (typeof claims.sub !== "string" || !claims.sub) throw new Error("credential carried no subject");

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

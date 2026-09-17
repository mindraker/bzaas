import Anthropic from "@anthropic-ai/sdk";
import { fingerprint, resolveCredential } from "./credentials";

/**
 * Model routing. Per-person readings are high volume and mostly rephrasing facts
 * we already computed, so Sonnet 5 carries them. The party brief has to hold every
 * member's chart plus every pair result in mind at once, so it goes to Opus 5.
 *
 * Both are overridable without a rebuild, which is what you want when a deployment
 * has to be pinned or rolled back in a hurry.
 */
export const MODELS = {
  reading: process.env.BZAAS_MODEL_READING?.trim() || "claude-sonnet-5",
  party: process.env.BZAAS_MODEL_PARTY?.trim() || "claude-opus-5",
} as const;

/** Optional gateway or proxy in front of the API. Not a secret; safe in compose. */
export const BASE_URL = process.env.ANTHROPIC_BASE_URL?.trim() || undefined;

const TIMEOUT_MS = Number(process.env.BZAAS_LLM_TIMEOUT_MS ?? 120_000);
const MAX_RETRIES = Number(process.env.BZAAS_LLM_MAX_RETRIES ?? 2);

/**
 * The party and alliance briefs run Opus 5 with high-effort adaptive thinking over
 * a full pair matrix (up to 36 cross-pairs for two full guilds), so generation time
 * swings a lot from one request to the next. The default timeout above is sized for
 * the much lighter per-person reading and is too tight for these, which is what
 * turns "slow" into an intermittent "AI can't be reached" for the exact same feature.
 */
export const HEAVY_TIMEOUT_MS = Number(process.env.BZAAS_LLM_HEAVY_TIMEOUT_MS ?? 300_000);

let client: Anthropic | null | undefined;
/**
 * A credential can resolve and still be rejected: a Claude Code subscription OAuth
 * token is not valid for direct Messages API calls. One 401 is enough to know, so
 * we record it and let the UI report OFFLINE instead of promising a feature twice.
 */
let rejected: string | null = null;
let announced = false;

export function anthropic(): Anthropic | null {
  if (client !== undefined) return client;
  const cred = resolveCredential();
  if (!cred) {
    client = null;
    announceOnce();
    return null;
  }

  const common = {
    baseURL: BASE_URL,
    timeout: TIMEOUT_MS,
    maxRetries: MAX_RETRIES,
  };

  client =
    cred.kind === "api_key"
      ? new Anthropic({ apiKey: cred.value, ...common })
      : new Anthropic({
          authToken: cred.value,
          defaultHeaders: { "anthropic-beta": "oauth-2025-04-20" },
          ...common,
        });

  announceOnce();
  return client;
}

/**
 * One boot line so an operator can confirm which source won, without ever putting
 * the secret itself into a log stream.
 */
function announceOnce(): void {
  if (announced) return;
  announced = true;
  const cred = resolveCredential();
  if (!cred) {
    console.warn(
      "[bzaas] no Anthropic credential resolved. AI readings will fall back to templates.",
    );
    return;
  }
  console.info(
    `[bzaas] Anthropic credential from ${cred.source} ${fingerprint(cred.value)}` +
      ` · endpoint ${BASE_URL ?? "default"} · models ${MODELS.reading} / ${MODELS.party}`,
  );
  if (cred.warning) console.warn(`[bzaas] ${cred.warning}`);
}

export function noteFailure(error: unknown): void {
  if (error instanceof Anthropic.AuthenticationError) {
    rejected = "credential resolved but was rejected by the API";
  } else if (error instanceof Anthropic.PermissionDeniedError) {
    rejected = "credential lacks permission for the Messages API";
  }
}

export interface LlmStatus {
  available: boolean;
  /** A source label such as ANTHROPIC_API_KEY_FILE. Never the secret. */
  source: string | null;
  reason: string | null;
  warning: string | null;
  endpoint: string;
  models: { reading: string; party: string };
}

export function llmStatus(): LlmStatus {
  // Status is usually the first thing touched after boot, and it must not be the
  // path that skips the one line an operator needs in the log.
  announceOnce();
  const cred = resolveCredential();
  const base = {
    endpoint: BASE_URL ?? "api.anthropic.com",
    models: { reading: MODELS.reading, party: MODELS.party },
  };
  if (!cred) {
    return {
      ...base,
      available: false,
      source: null,
      warning: null,
      reason: "no credential configured. Set ANTHROPIC_API_KEY_FILE or ANTHROPIC_API_KEY.",
    };
  }
  if (rejected) {
    return { ...base, available: false, source: cred.source, warning: cred.warning ?? null, reason: rejected };
  }
  return { ...base, available: true, source: cred.source, warning: cred.warning ?? null, reason: null };
}

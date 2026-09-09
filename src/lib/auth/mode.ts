/**
 * Which sign-in methods this deployment offers.
 *
 * Google is temporarily switched off in favour of local accounts while the OAuth
 * client is being set up. None of the Google code was removed - the routes, the One
 * Tap verifier and the redirect flow are all still here and still tested. Flipping
 * BZAAS_AUTH_MODE back to "google" (or "both") re-enables them with no code change.
 */
export type AuthMode = "password" | "google" | "both";

export function authMode(): AuthMode {
  const raw = process.env.BZAAS_AUTH_MODE?.trim().toLowerCase();
  if (raw === "google" || raw === "both" || raw === "password") return raw;
  return "password";
}

export function passwordEnabled(): boolean {
  return authMode() !== "google";
}

export function googleEnabled(): boolean {
  return authMode() !== "password";
}

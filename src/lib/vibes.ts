/**
 * Shared category vocabularies for the LLM-written briefs. Kept dependency-free
 * (no zod, no React) so both the server schemas (prompts.ts) and the client icon
 * maps (CategoryIcon.tsx) import the same source of truth instead of drifting.
 */

/** The non-work "chemistry" flavour between two people, cross-party or within one
 *  party. A fixed vocabulary lets the UI map every entry to a specific icon
 *  instead of guessing one from free text. */
export const RELATIONSHIP_VIBES = [
  "friendship",
  "rivalry",
  "mentor_mentee",
  "romantic_spark",
  "family_like",
  "tension",
  "kindred_spirits",
] as const;

export type RelationshipVibe = (typeof RELATIONSHIP_VIBES)[number];

/** Reading section ids. "relationships" is the non-work counterpart to the other
 *  five, which are all implicitly about work, money, or self. */
export const READING_SECTION_IDS = [
  "core",
  "relationships",
  "money",
  "career",
  "strengthen",
  "luck",
] as const;

export type ReadingSectionId = (typeof READING_SECTION_IDS)[number];

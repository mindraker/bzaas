import { NextResponse } from "next/server";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { analyzePartyById, getCachedBrief, getPairCompat, getParty, putCachedBrief } from "@/lib/db/repo";
import { isDenied, requireUser } from "@/lib/auth/guard";
import { anthropic, HEAVY_TIMEOUT_MS, MODELS, noteFailure } from "@/lib/llm/client";
import { PARTY_SYSTEM, PartyBriefSchema, partyPrompt } from "@/lib/llm/prompts";

export const dynamic = "force-dynamic";

/**
 * The party brief is the one genuinely hard reasoning task here, so it runs on Opus 5.
 * Cached by the sorted set of member chart hashes: the same party never re-bills, and
 * reordering the party does not invalidate the cache.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const body = (await req.json().catch(() => ({}))) as { party_id?: string };
  const partyId = body.party_id ?? "";
  // Scoped to the caller, so a brief can never be generated for someone else's party.
  if (!partyId || !getParty(partyId, auth.user.id)) {
    return NextResponse.json({ error: "party_id required" }, { status: 400 });
  }

  const { members, analysis, partyHash } = analyzePartyById(partyId);
  if (members.length < 2) {
    return NextResponse.json({ error: "need at least two party members" }, { status: 400 });
  }

  const cached = getCachedBrief(partyHash);
  if (cached) {
    return NextResponse.json({ brief: JSON.parse(cached.json), cached: true, llm: true });
  }

  const client = anthropic();
  if (!client) return NextResponse.json({ brief: null, cached: false, llm: false });

  const byId = new Map(members.map((m) => [m.id, m]));
  const pairLines = analysis.pairs.map((p) => {
    const a = byId.get(p.a)!;
    const b = byId.get(p.b)!;
    const compat = getPairCompat(a, b);
    const marks = compat.interactions
      .map((i) => `${i.a_branch}${i.b_branch}${i.kind === "clash" ? "ชน" : i.kind === "harmony" ? "รวม" : "สามประสาน"}`)
      .join(" ");
    return `- ${a.name} + ${b.name}: ${p.score}/100 (${p.relation})${marks ? ` [${marks}]` : ""}`;
  });

  try {
    const response = await client.messages.parse(
      {
        model: MODELS.party,
        max_tokens: 8000,
        system: PARTY_SYSTEM,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: zodOutputFormat(PartyBriefSchema) },
        messages: [
          {
            role: "user",
            content: partyPrompt(
              members.map((m) => ({ name: m.name, chart: m.chart })),
              analysis,
              pairLines,
            ),
          },
        ],
      },
      { timeout: HEAVY_TIMEOUT_MS },
    );

    const brief = response.parsed_output;
    if (!brief) throw new Error("model returned no structured output");

    putCachedBrief(partyHash, MODELS.party, JSON.stringify(brief));
    return NextResponse.json({ brief, cached: false, llm: true });
  } catch (e) {
    noteFailure(e);
    return NextResponse.json({ brief: null, cached: false, llm: false, error: (e as Error).message });
  }
}

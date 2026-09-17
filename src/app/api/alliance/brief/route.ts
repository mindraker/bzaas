import { NextResponse } from "next/server";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getCachedAllianceBrief, getParty, putCachedAllianceBrief } from "@/lib/db/repo";
import { alliancePayload } from "@/lib/alliance-payload";
import { isDenied, requireUser } from "@/lib/auth/guard";
import { anthropic, HEAVY_TIMEOUT_MS, MODELS, noteFailure } from "@/lib/llm/client";
import { ALLIANCE_SYSTEM, AllianceBriefSchema, alliancePrompt } from "@/lib/llm/prompts";

export const dynamic = "force-dynamic";

/**
 * The war council brief is the one genuinely hard reasoning task in Guild War, so
 * it runs on the same model as a party brief. Cached by the sorted pair of party
 * hashes: the same two guilds never re-bill, whichever slot each sits in.
 */
export async function POST(req: Request) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const body = (await req.json().catch(() => ({}))) as { a?: string; b?: string };
  const a = body.a ?? "";
  const b = body.b ?? "";
  if (!a || !b || a === b || !getParty(a, auth.user.id) || !getParty(b, auth.user.id)) {
    return NextResponse.json({ error: "two different parties required" }, { status: 400 });
  }

  const payload = alliancePayload(a, b);
  if (payload.left.members.length === 0 || payload.right.members.length === 0) {
    return NextResponse.json({ error: "both parties need at least one member" }, { status: 400 });
  }

  const cached = getCachedAllianceBrief(payload.alliance_hash);
  if (cached) {
    return NextResponse.json({ brief: JSON.parse(cached.json), cached: true, llm: true });
  }

  const client = anthropic();
  if (!client) return NextResponse.json({ brief: null, cached: false, llm: false });

  const crossPairLines = payload.cross.pairs.map((p) => {
    const detail = payload.cross_pair_detail[`${p.a}:${p.b}`];
    const leftName = payload.left.members.find((m) => m.id === p.a)!.name;
    const rightName = payload.right.members.find((m) => m.id === p.b)!.name;
    const marks = detail.interactions
      .map((i) => `${i.a_branch}${i.b_branch}${i.kind === "clash" ? "ชน" : i.kind === "harmony" ? "รวม" : "สามประสาน"}`)
      .join(" ");
    return `- ${leftName} + ${rightName}: ${p.score}/100 (${p.relation})${marks ? ` [${marks}]` : ""}`;
  });

  try {
    const response = await client.messages.parse(
      {
        model: MODELS.party,
        max_tokens: 8000,
        system: ALLIANCE_SYSTEM,
        thinking: { type: "adaptive" },
        output_config: { effort: "high", format: zodOutputFormat(AllianceBriefSchema) },
        messages: [
          {
            role: "user",
            content: alliancePrompt(payload.left.members, payload.right.members, payload.cross, crossPairLines),
          },
        ],
      },
      { timeout: HEAVY_TIMEOUT_MS },
    );

    const brief = response.parsed_output;
    if (!brief) throw new Error("model returned no structured output");

    putCachedAllianceBrief(payload.alliance_hash, MODELS.party, JSON.stringify(brief));
    return NextResponse.json({ brief, cached: false, llm: true });
  } catch (e) {
    noteFailure(e);
    return NextResponse.json({ brief: null, cached: false, llm: false, error: (e as Error).message });
  }
}

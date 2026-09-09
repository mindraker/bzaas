import { NextResponse } from "next/server";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getCachedReading, getPerson, putCachedReading } from "@/lib/db/repo";
import { buildReading } from "@/lib/bazi/reading";
import { isDenied, requireUser } from "@/lib/auth/guard";
import { anthropic, MODELS, noteFailure } from "@/lib/llm/client";
import { READING_SYSTEM, ReadingSchema, readingPrompt } from "@/lib/llm/prompts";
import type { Reading } from "@/lib/bazi/reading";

export const dynamic = "force-dynamic";

/**
 * The template reading renders instantly and is always correct. The LLM pass is an
 * upgrade of the phrasing only, cached by chart hash so identical birth data is
 * never billed twice.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const { id } = await ctx.params;
  const person = getPerson(id);
  if (!person) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ reading: buildReading(person.chart, person.name) });
}

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const { id } = await ctx.params;
  const person = getPerson(id);
  if (!person) return NextResponse.json({ error: "not found" }, { status: 404 });

  const cached = getCachedReading(person.chart_hash);
  if (cached) {
    return NextResponse.json({ reading: JSON.parse(cached.json) as Reading, cached: true });
  }

  const client = anthropic();
  if (!client) {
    return NextResponse.json({
      reading: buildReading(person.chart, person.name),
      cached: false,
      llm: false,
    });
  }

  try {
    const response = await client.messages.parse({
      model: MODELS.reading,
      max_tokens: 4000,
      system: READING_SYSTEM,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: zodOutputFormat(ReadingSchema) },
      messages: [{ role: "user", content: readingPrompt(person.chart, person.name) }],
    });

    const parsed = response.parsed_output;
    if (!parsed) throw new Error("model returned no structured output");

    const reading: Reading = {
      archetype: parsed.archetype,
      tagline: parsed.tagline,
      sections: parsed.sections.map((s) => ({
        id: s.id,
        label: s.label,
        hook: s.hook,
        fact: s.fact,
        meaning: s.meaning,
        caveat: s.caveat || undefined,
      })),
      disclaimer: parsed.disclaimer,
      source: "llm",
    };

    putCachedReading(person.chart_hash, MODELS.reading, JSON.stringify(reading));
    return NextResponse.json({ reading, cached: false, llm: true });
  } catch (e) {
    noteFailure(e);
    // A model failure never costs the user their reading.
    return NextResponse.json({
      reading: buildReading(person.chart, person.name),
      cached: false,
      llm: false,
      error: (e as Error).message,
    });
  }
}

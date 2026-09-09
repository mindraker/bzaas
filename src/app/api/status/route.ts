import { NextResponse } from "next/server";
import { llmStatus } from "@/lib/llm/client";

export const dynamic = "force-dynamic";

/**
 * Reports which credential source won and where calls go, never the credential.
 * `source` is a label like ANTHROPIC_API_KEY_FILE, not a path and not a value.
 */
export async function GET() {
  return NextResponse.json({ llm: llmStatus() });
}

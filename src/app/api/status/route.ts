import { NextResponse } from "next/server";
import { llmStatus } from "@/lib/llm/client";
import { isDenied, requireUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

/**
 * Reports which credential source won and where calls go, never the credential.
 * `source` is a label like ANTHROPIC_API_KEY_FILE, not a path and not a value.
 */
export async function GET() {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;
  return NextResponse.json({ llm: llmStatus() });
}

import { NextResponse } from "next/server";
import { matchesForPerson } from "@/lib/db/repo";
import { isDenied, requireUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const { id } = await ctx.params;
  const result = matchesForPerson(id);
  if (!result) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ matches: result.analysis });
}

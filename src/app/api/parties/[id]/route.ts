import { NextResponse } from "next/server";
import { addMember, deleteParty, getParty, removeMember, renameParty } from "@/lib/db/repo";
import { isDenied, requireUser } from "@/lib/auth/guard";
import { partyPayload } from "@/lib/party-payload";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const { id } = await ctx.params;
  const party = getParty(id, auth.user.id);
  // Someone else's party is reported as missing, not as forbidden: a 403 would
  // confirm that the id exists.
  if (!party) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ party, ...partyPayload(id) });
}

/**
 * Rename and membership share one endpoint so a drop is exactly one round trip:
 * the mutation applies and the recomputed analysis comes back in the same response.
 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    add?: string;
    remove?: string;
  };

  if (!getParty(id, auth.user.id)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  if (typeof body.name === "string") {
    const name = body.name.trim().slice(0, 40);
    if (!name) return NextResponse.json({ error: "party name required" }, { status: 400 });
    renameParty(id, auth.user.id, name);
  }

  if (body.add) {
    const result = addMember(id, auth.user.id, body.add);
    if (result === "full") {
      return NextResponse.json({ error: "party is full" }, { status: 409 });
    }
    if (result === "no_such_person") {
      return NextResponse.json({ error: "no such person" }, { status: 404 });
    }
  }

  if (body.remove) removeMember(id, auth.user.id, body.remove);

  return NextResponse.json({ party: getParty(id, auth.user.id), ...partyPayload(id) });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const { id } = await ctx.params;
  // Checked before the write so the answer is honest: the delete is scoped to the
  // owner either way, but reporting success for a no-op would be a lie, and it
  // would answer differently from GET and PATCH on the same id.
  if (!getParty(id, auth.user.id)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  deleteParty(id, auth.user.id);
  return NextResponse.json({ ok: true });
}

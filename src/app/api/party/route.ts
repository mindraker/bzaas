import { NextResponse } from "next/server";
import { getParty } from "@/lib/db/repo";
import { isDenied, requireUser } from "@/lib/auth/guard";
import { partyPayload } from "@/lib/party-payload";

export const dynamic = "force-dynamic";

/** Deterministic analysis for one saved party. Cheap, cached per pair. */
export async function GET(req: Request) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  if (!getParty(id, auth.user.id)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json(partyPayload(id));
}

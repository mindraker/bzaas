import { NextResponse } from "next/server";
import { createParty, listParties } from "@/lib/db/repo";
import { isDenied, requireUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

/** Only ever this user's parties. */
export async function GET() {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;
  return NextResponse.json({ parties: listParties(auth.user.id) });
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const body = (await req.json().catch(() => ({}))) as { name?: string };
  const name = (body.name ?? "").trim().slice(0, 40);
  if (!name) return NextResponse.json({ error: "party name required" }, { status: 400 });
  return NextResponse.json({ party: createParty(name, auth.user.id) }, { status: 201 });
}

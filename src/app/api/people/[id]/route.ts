import { NextResponse } from "next/server";
import { deletePerson, getPerson, personImpact, publicPerson } from "@/lib/db/repo";
import { isDenied, requireUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const { id } = await ctx.params;
  const person = getPerson(id);
  if (!person) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ person: publicPerson(person), impact: personImpact(id, auth.user.id) });
}

/**
 * The roster is shared, so a delete reaches into other users' parties too. Only the
 * account that added the character may do it.
 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const { id } = await ctx.params;
  const result = deletePerson(id, auth.user.id);
  if (result === "missing") return NextResponse.json({ error: "not found" }, { status: 404 });
  if (result === "not_owner") {
    return NextResponse.json(
      { error: "ลบได้เฉพาะตัวละครที่ตัวเองเป็นคนเพิ่ม" },
      { status: 403 },
    );
  }
  return NextResponse.json({ ok: true });
}

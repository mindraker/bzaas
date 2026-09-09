import { NextResponse } from "next/server";
import { createPerson, listPeople, publicPerson } from "@/lib/db/repo";
import { isDenied, requireUser } from "@/lib/auth/guard";

export const dynamic = "force-dynamic";

/** The roster is shared, so this is the same list for every signed-in user. */
export async function GET() {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;
  return NextResponse.json({ people: listPeople().map(publicPerson), me: auth.user.id });
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if (isDenied(auth)) return auth.response;

  const body = (await req.json()) as {
    name?: string;
    birth_date?: string;
    birth_time?: string;
    gender?: string;
  };

  const name = (body.name ?? "").trim().slice(0, 40);
  const birth_date = body.birth_date ?? "";
  const birth_time = body.birth_time ?? "";
  const gender = body.gender === "female" ? "female" : "male";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth_date)) {
    return NextResponse.json({ error: "birth_date must be YYYY-MM-DD" }, { status: 400 });
  }
  if (!/^\d{2}:\d{2}$/.test(birth_time)) {
    return NextResponse.json({ error: "birth_time must be HH:mm" }, { status: 400 });
  }

  try {
    const person = createPerson({
      name: name || "ไร้นาม",
      birth_date,
      birth_time,
      gender,
      created_by: auth.user.id,
    });
    return NextResponse.json({ person: publicPerson(person) }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Liveness only, and deliberately unauthenticated so the container healthcheck can
 * reach it. It reports nothing about configuration, credentials, or data - that is
 * what /api/status is for, and that one requires a session.
 */
export async function GET() {
  return NextResponse.json({ ok: true });
}

import type { NextRequest } from "next/server";
import { liveClient } from "@/lib/server/liveClient";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

/**
 * Without `since`: is a session on, and which one. With `session` and `since`:
 * the rows recorded after that sequence number.
 */
export function GET(request: NextRequest) {
  const client = liveClient();
  const session = client?.session.session() ?? null;
  const status = client && session
    ? { live: client.live, connected: client.connected, session, meetingName: client.session.meetingName, totalLaps: client.session.totalLaps }
    : { live: false, connected: false, session: null, meetingName: "", totalLaps: null };

  const since = request.nextUrl.searchParams.get("since");
  if (since === null) return Response.json(status, { headers });
  if (!/^\d{1,9}$/.test(since)) return Response.json({ error: "invalid_parameter" }, { status: 400, headers });
  if (!client || !session || request.nextUrl.searchParams.get("session") !== String(session.session_key)) {
    return Response.json({ error: "session_over" }, { status: 409, headers });
  }
  return Response.json({ ...status, sequence: client.session.sequence, rows: client.session.rows(Number(since)) }, { headers });
}

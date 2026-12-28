import type { NextRequest } from "next/server";
import { compactCarData, compactLocations } from "@/lib/compact";
import { openf1 } from "@/lib/server/openf1";
import { failure, json } from "@/lib/server/respond";
import { validateRange } from "@/lib/server/validate";

/** Compact, time-bounded GPS (`location`) and telemetry (`car`) windows. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ kind: string }> },
) {
  const { kind } = await params;
  if (kind !== "location" && kind !== "car") {
    return Response.json({ error: "unknown_endpoint" }, { status: 404 });
  }
  try {
    const range = validateRange(request.nextUrl.searchParams, kind === "car");
    const query = new URLSearchParams({
      session_key: range.sessionKey,
      "date>": new Date(range.from).toISOString(),
      "date<": new Date(range.to).toISOString(),
    });
    if (range.driver) query.set("driver_number", range.driver);

    // Data older than ten minutes is final.
    const isFinal = range.to < Date.now() - 600_000;
    const ttl = isFinal ? 3600 : 2;
    const raw = await openf1(kind === "car" ? "car_data" : "location", query, ttl * 1000);
    const rows = JSON.parse(raw);
    const body = kind === "car" ? compactCarData(rows) : compactLocations(rows);
    return json(JSON.stringify(body), rows.length ? ttl : 2);
  } catch (error) {
    return failure(error);
  }
}

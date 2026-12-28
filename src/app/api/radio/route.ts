import type { NextRequest } from "next/server";
import { radioUrl } from "@/lib/radio";

const MAX_BYTES = 10 * 1024 * 1024;

/** Team radio clips, relayed for browsers that cannot reach the original host. */
export async function GET(request: NextRequest) {
  const url = radioUrl(request.nextUrl.searchParams.get("clip") ?? "");
  if (!url) return Response.json({ error: "invalid_parameter" }, { status: 400 });
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), cache: "no-store", redirect: "error" });
    const size = Number(res.headers.get("content-length"));
    if (!res.ok || !res.body || !size || size > MAX_BYTES) {
      return Response.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    return new Response(res.body, {
      headers: { "Content-Type": "audio/mpeg", "Content-Length": String(size), "Cache-Control": "public, max-age=86400" },
    });
  } catch {
    return Response.json({ error: "upstream_unreachable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

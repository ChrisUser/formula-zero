import type { NextRequest } from "next/server";

const BASE_URL = "https://api.multiviewer.app/api/v1/circuits";
const cache = new Map<string, string>();

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const [root, circuit, year] = path;
  if (
    path.length !== 3 || root !== "circuits" ||
    !/^\d{1,4}$/.test(circuit) || !/^20\d{2}$/.test(year)
  ) {
    return Response.json({ error: "unknown_endpoint" }, { status: 404 });
  }

  const key = `${circuit}/${year}`;
  let body = cache.get(key);
  for (let attempt = 0; !body && attempt < 3; attempt++) {
    try {
      const res = await fetch(`${BASE_URL}/${key}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
        redirect: "error",
      });
      if (res.status === 404) return Response.json({ error: "not_found" }, { status: 404 });
      if (!res.ok) continue;
      const { x, y, rotation, corners } = await res.json();
      body = JSON.stringify({ x, y, rotation, corners });
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      cache.set(key, body);
    } catch {
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  if (!body) return Response.json({ error: "upstream_unreachable" }, { status: 502 });
  return new Response(body, {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" },
  });
}

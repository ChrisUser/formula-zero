import { NextRequest, NextResponse } from "next/server";

const BASE_URL = "https://api.openf1.org/v1";

const CACHE_RULES: Record<string, string> = {
  drivers: "public, max-age=300",
  sessions: "public, max-age=300",
  meetings: "public, max-age=300",
  weather: "public, max-age=10",
  stints: "public, max-age=10",
  location: "public, max-age=0, s-maxage=1",
  car_data: "public, max-age=0, s-maxage=1",
  position: "public, max-age=0, s-maxage=1",
  intervals: "public, max-age=0, s-maxage=1",
  laps: "public, max-age=2",
  pit: "public, max-age=2",
  race_control: "public, max-age=2",
  team_radio: "public, max-age=2",
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ endpoint: string[] }> },
) {
  const { endpoint } = await params;
  const path = endpoint.join("/");
  const searchParams = request.nextUrl.searchParams.toString();
  const upstreamUrl = `${BASE_URL}/${path}${searchParams ? `?${searchParams}` : ""}`;

  const start = Date.now();

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: {
        Accept: "application/json",
      },
    });

    const latency = Date.now() - start;

    if (process.env.NODE_ENV === "development") {
      console.log(
        `[proxy] GET /${path} -> ${upstream.status} (${latency}ms)`,
      );
    }

    if (upstream.status === 429) {
      const retryAfter = upstream.headers.get("Retry-After") || "5";
      return NextResponse.json(
        { error: "rate_limited", retry_after: retryAfter },
        {
          status: 429,
          headers: { "Retry-After": retryAfter },
        },
      );
    }

    if (upstream.status >= 500) {
      return NextResponse.json(
        { error: "upstream_error", status: upstream.status },
        { status: 502 },
      );
    }

    const data = await upstream.json();
    const cacheControl = CACHE_RULES[path] || "public, max-age=5";

    // OpenF1 returns 404 with {"detail":"No results found."} for empty datasets.
    // Normalize to 200 with empty array so the client doesn't treat it as an error.
    if (upstream.status === 404 && data?.detail === "No results found.") {
      return NextResponse.json([], {
        status: 200,
        headers: { "Cache-Control": cacheControl },
      });
    }

    // OpenF1 returns 422 when too much data is requested without filters.
    // Return empty array instead of letting the error propagate.
    if (upstream.status === 422) {
      if (process.env.NODE_ENV === "development") {
        console.warn(`[proxy] GET /${path} -> 422 (needs more filters)`);
      }
      return NextResponse.json([], {
        status: 200,
        headers: { "Cache-Control": "no-cache" },
      });
    }

    return NextResponse.json(data, {
      status: upstream.status,
      headers: {
        "Cache-Control": cacheControl,
      },
    });
  } catch (err) {
    const latency = Date.now() - start;
    if (process.env.NODE_ENV === "development") {
      console.error(`[proxy] GET /${path} -> ERROR (${latency}ms)`, err);
    }

    return NextResponse.json(
      { error: "proxy_error", message: "Failed to reach upstream API" },
      { status: 502 },
    );
  }
}

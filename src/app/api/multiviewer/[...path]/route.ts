import { NextRequest, NextResponse } from "next/server";

const BASE_URL = "https://api.multiviewer.app/api/v1";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const upstreamUrl = `${BASE_URL}/${path.join("/")}`;

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: { Accept: "application/json" },
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: "multiviewer_error", status: upstream.status },
        { status: upstream.status >= 500 ? 502 : upstream.status },
      );
    }

    const data = await upstream.json();

    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "proxy_error", message: "Failed to reach MultiViewer API" },
      { status: 502 },
    );
  }
}

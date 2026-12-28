import type { NextRequest } from "next/server";
import { openf1 } from "@/lib/server/openf1";
import { failure, json } from "@/lib/server/respond";
import { ENDPOINTS } from "@/lib/server/validate";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ endpoint: string[] }> },
) {
  const { endpoint } = await params;
  const name = endpoint.length === 1 ? endpoint[0] : "";
  if (!Object.hasOwn(ENDPOINTS, name)) {
    return Response.json({ error: "unknown_endpoint" }, { status: 404 });
  }
  try {
    const maxAge = ENDPOINTS[name];
    return json(await openf1(name, request.nextUrl.searchParams, maxAge * 1000), maxAge);
  } catch (error) {
    return failure(error);
  }
}

import "server-only";
import { UpstreamError } from "./openf1";
import { BadRequest } from "./validate";

export function json(body: string, maxAge: number): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAge}`,
    },
  });
}

/** Map failures to stable codes; upstream details never reach the browser. */
export function failure(error: unknown): Response {
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (error instanceof BadRequest) {
    return Response.json({ error: error.message }, { status: 400, headers });
  }
  if (error instanceof UpstreamError) {
    if (error.retryAfter) headers["Retry-After"] = String(error.retryAfter);
    return Response.json({ error: error.code }, { status: error.status, headers });
  }
  console.error("[api] unexpected error", error);
  return Response.json({ error: "internal_error" }, { status: 500, headers });
}

/** Start listening when the server starts, so a session is complete from lap 1. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { liveClient } = await import("@/lib/server/liveClient");
    liveClient();
  }
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { installDnsFallback } = await import("@/lib/server/dns");
  installDnsFallback(["api.openf1.org", "api.multiviewer.app", "livetiming.formula1.com"]);
  // Start listening with the server, so a session is complete from lap 1.
  const { liveClient } = await import("@/lib/server/liveClient");
  liveClient();
}

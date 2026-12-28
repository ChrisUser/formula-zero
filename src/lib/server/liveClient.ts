import "server-only";
import { LiveSession, TOPICS } from "@/lib/liveFeed";

/**
 * Follows Formula 1's public live-timing service: the anonymous connection the
 * official live-timing page uses. Only topics served without a login are
 * requested; GPS and car telemetry need an F1 TV subscription and are left out.
 *
 * One connection is shared by every viewer, and only exists around sessions.
 */

const HOST = process.env.LIVE_TIMING_HOST || "livetiming.formula1.com";
/** Overridable for tests against a local replay server. */
const SECURE = process.env.LIVE_TIMING_INSECURE !== "1";
const HTTP = `${SECURE ? "https" : "http"}://${HOST}`;
const WS = `${SECURE ? "wss" : "ws"}://${HOST}`;
const RECORD = "\x1e";

const IDLE_CHECK_MS = 60_000;
/** The service pushes a heartbeat every 15 s or so. */
const SILENCE_MS = 60_000;
const MAX_BACKOFF_MS = 60_000;
/** Keep listening this long after the last sign of life of a session. */
const LINGER_MS = 20 * 60_000;

class LiveClient {
  readonly session = new LiveSession();
  private socket: WebSocket | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setInterval> | undefined;
  private failures = 0;
  private lastMessage = 0;
  private lastActive = 0;
  connected = false;

  start() {
    void this.check();
  }

  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.check(), ms);
    this.timer.unref?.();
  }

  private async check() {
    if (this.socket) return;
    try {
      const res = await fetch(`${HTTP}/static/StreamingStatus.json`, { signal: AbortSignal.timeout(10_000), cache: "no-store" });
      const body = res.ok ? await res.text() : "";
      const available = /"Status"\s*:\s*"Available"/.test(body);
      if (available || Date.now() - this.lastActive < LINGER_MS) return await this.connect();
      this.failures = 0;
      this.schedule(IDLE_CHECK_MS);
    } catch {
      this.retry();
    }
  }

  private retry() {
    this.disconnect();
    this.schedule(Math.min(MAX_BACKOFF_MS, 2_000 * 2 ** this.failures++));
  }

  private disconnect() {
    clearInterval(this.watchdog);
    const socket = this.socket;
    this.socket = null;
    this.connected = false;
    if (socket) {
      socket.onclose = socket.onerror = socket.onmessage = null;
      socket.close();
    }
  }

  private async connect() {
    const res = await fetch(`${HTTP}/signalrcore/negotiate?negotiateVersion=1`, {
      method: "POST", signal: AbortSignal.timeout(10_000), cache: "no-store",
    });
    if (!res.ok) throw new Error(`negotiate ${res.status}`);
    const { connectionToken } = (await res.json()) as { connectionToken?: string };
    if (!connectionToken) throw new Error("negotiate without token");
    // The load balancer pins the connection to a server through its cookie.
    const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const socket = new WebSocket(`${WS}/signalrcore?id=${encodeURIComponent(connectionToken)}`, { headers: { cookie } } as unknown as string[]);
    this.socket = socket;
    this.lastMessage = Date.now();
    let ready = false;

    socket.onopen = () => socket.send(JSON.stringify({ protocol: "json", version: 1 }) + RECORD);
    socket.onmessage = (event) => {
      this.lastMessage = Date.now();
      for (const part of String(event.data).split(RECORD)) {
        if (!part) continue;
        let message: { type?: number; target?: string; arguments?: unknown[]; result?: unknown; error?: string };
        try { message = JSON.parse(part); } catch { continue; }
        if (!ready) {
          if (message.error) return this.retry();
          ready = true;
          socket.send(JSON.stringify({ type: 1, invocationId: "1", target: "Subscribe", arguments: [TOPICS] }) + RECORD);
        } else if (message.type === 3) {
          if (message.error) return this.retry();
          this.session.init(message.result, new Date().toISOString());
          this.connected = true;
          this.failures = 0;
          this.touch();
        } else if (message.type === 1 && message.target === "feed" && message.arguments) {
          const [topic, data, utc] = message.arguments;
          if (typeof topic === "string") this.session.apply(topic, data, String(utc));
          this.touch();
        } else if (message.type === 6) {
          socket.send(JSON.stringify({ type: 6 }) + RECORD);
        } else if (message.type === 7) {
          return this.retry();
        }
      }
    };
    socket.onerror = socket.onclose = () => this.retry();

    clearInterval(this.watchdog);
    this.watchdog = setInterval(() => {
      if (Date.now() - this.lastMessage > SILENCE_MS) return this.retry();
      // Session over: release the connection and go back to checking.
      if (this.connected && !this.live && Date.now() - this.lastActive > LINGER_MS) {
        this.disconnect();
        this.schedule(IDLE_CHECK_MS);
      }
    }, 5_000);
    this.watchdog.unref?.();
  }

  private touch() {
    if (this.live) this.lastActive = Date.now();
  }

  /** A session that is about to start, running, or only just over. */
  get live(): boolean {
    const session = this.session.session();
    if (!session || ["Finalised", "Ends"].includes(this.session.status)) return false;
    const now = Date.now();
    return now > Date.parse(session.date_start) - 45 * 60_000 && now < Date.parse(session.date_end) + 3 * 3_600_000;
  }
}

/** One client per process, also across development reloads. */
const store = globalThis as unknown as { __liveClient?: LiveClient };

export function liveClient(): LiveClient | null {
  if (process.env.LIVE_TIMING === "off") return null;
  if (!store.__liveClient) {
    store.__liveClient = new LiveClient();
    store.__liveClient.start();
  }
  return store.__liveClient;
}

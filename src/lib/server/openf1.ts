import "server-only";
import { validateQuery } from "./validate";

/**
 * Single gateway to api.openf1.org: bounded cache, in-flight dedupe, shared
 * rate limiting, timeouts and retries on network failure.
 */

const API_ROOT = "https://api.openf1.org";
const TIMEOUT_MS = 20_000;
const MAX_CACHE_BYTES = 64 * 1024 * 1024;
const MAX_BODY_BYTES = 25 * 1024 * 1024;
/** Give up instead of holding a request open for longer than this. */
const MAX_QUEUE_WAIT_MS = 45_000;

export class UpstreamError extends Error {
  constructor(
    public status: number,
    public code: string,
    public retryAfter?: number,
  ) {
    super(code);
  }
}

// ---- Rate limiting (free tier: 3 req/s, 30 req/min, per server IP) ----

const sent: number[] = [];
let gate: Promise<void> = Promise.resolve();
let waiting = 0;
let blockedUntil = 0;

function takeSlot(): Promise<void> {
  // Reject early when the backlog alone would exceed the maximum wait.
  if (waiting > 25) return Promise.reject(new UpstreamError(429, "rate_limited", 20));
  waiting++;
  const queuedAt = Date.now();
  const turn = gate.then(async () => {
    try {
      for (;;) {
        const now = Date.now();
        while (sent.length && now - sent[0] > 60_000) sent.shift();
        const perSecond = sent.length >= 3 ? sent[sent.length - 3] + 1_050 - now : 0;
        const perMinute = sent.length >= 29 ? sent[sent.length - 29] + 60_500 - now : 0;
        const wait = Math.max(perSecond, perMinute, blockedUntil - now);
        if (wait <= 0) break;
        if (now + wait - queuedAt > MAX_QUEUE_WAIT_MS) {
          throw new UpstreamError(429, "rate_limited", Math.ceil(wait / 1000));
        }
        await sleep(wait);
      }
      sent.push(Date.now());
    } finally {
      waiting--;
    }
  });
  gate = turn.catch(() => {});
  return turn;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ---- Cache ----

interface Entry {
  body: string;
  expiresAt: number;
}
const cache = new Map<string, Entry>();
let cacheBytes = 0;
const inflight = new Map<string, Promise<string>>();

function readCache(key: string, allowStale = false): string | null {
  const hit = cache.get(key);
  if (!hit) return null;
  cache.delete(key);
  cache.set(key, hit); // most recently used goes last
  // Expired entries stay as a fallback for when OpenF1 is locked or unreachable.
  return allowStale || hit.expiresAt >= Date.now() ? hit.body : null;
}

function writeCache(key: string, body: string, ttlMs: number) {
  if (ttlMs <= 0 || body.length > MAX_CACHE_BYTES / 4) return;
  const previous = cache.get(key);
  if (previous) cacheBytes -= previous.body.length;
  cache.delete(key);
  cache.set(key, { body, expiresAt: Date.now() + ttlMs });
  cacheBytes += body.length;
  for (const [oldest, entry] of cache) {
    if (cacheBytes <= MAX_CACHE_BYTES) break;
    cache.delete(oldest);
    cacheBytes -= entry.body.length;
  }
}

async function request(url: string): Promise<string> {
  let lastError: UpstreamError = new UpstreamError(502, "upstream_unreachable");

  for (let attempt = 0; attempt < 4; attempt++) {
    // Short DNS or network hiccups are the usual cause of a retry.
    if (attempt > 0) await sleep(800 * attempt * attempt);
    await takeSlot();
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
        redirect: "error",
      });
      if (res.status === 429) {
        const retryAfter = Math.min(60, Number(res.headers.get("Retry-After")) || 5);
        blockedUntil = Date.now() + retryAfter * 1000;
        lastError = new UpstreamError(429, "rate_limited", retryAfter);
        continue;
      }
      if (res.status >= 500) {
        lastError = new UpstreamError(502, "upstream_error");
        continue;
      }
      const body = await res.text();
      if (body.length > MAX_BODY_BYTES) throw new UpstreamError(502, "upstream_too_large");
      if (res.ok) return body;
      // OpenF1 answers 404 {"detail":"No results found."} for empty datasets.
      if (res.status === 404 && body.includes("No results found")) return "[]";
      if (res.status === 401 || res.status === 403) {
        throw new UpstreamError(401, "archive_locked");
      }
      throw new UpstreamError(res.status === 422 ? 422 : 502, "upstream_rejected");
    } catch (error) {
      if (error instanceof UpstreamError) throw error;
      lastError = new UpstreamError(502, "upstream_unreachable");
    }
  }
  throw lastError;
}

// ---- Finished sessions never change: remember when each one ended ----

const FINAL_AFTER_MS = 3 * 3_600_000;
const FINAL_TTL_MS = 6 * 3_600_000;
const sessionEnds = new Map<string, number>();

function rememberSessions(body: string) {
  for (const s of JSON.parse(body) as { session_key: number; date_end: string }[]) {
    sessionEnds.set(String(s.session_key), Date.parse(s.date_end));
  }
}

/** Fetch an allowlisted OpenF1 endpoint and return the raw JSON text. */
export async function openf1(
  endpoint: string,
  params: URLSearchParams,
  ttlMs: number,
): Promise<string> {
  // One driver across sessions is a small answer; any other endpoint needs a session or season.
  const query = validateQuery(params, endpoint === "drivers" ? ["session_key", "meeting_key", "driver_number"] : undefined);
  const key = `${endpoint}?${query}`;
  const ended = sessionEnds.get(params.get("session_key") ?? "");
  if (ended && Date.now() - ended > FINAL_AFTER_MS) ttlMs = Math.max(ttlMs, FINAL_TTL_MS);
  const cached = readCache(key);
  if (cached !== null) return cached;

  let pending = inflight.get(key);
  if (!pending) {
    pending = request(`${API_ROOT}/v1/${key}`)
      .then((body) => {
        if (endpoint === "sessions") rememberSessions(body);
        // An empty answer may just mean "not published yet": keep it briefly.
        writeCache(key, body, body === "[]" ? Math.min(ttlMs, 15_000) : ttlMs);
        return body;
      })
      .catch((error) => {
        const stale = readCache(key, true);
        if (stale !== null) return stale;
        throw error;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  return pending;
}

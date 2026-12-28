import { describe, expect, it, vi } from "vitest";
import { withFallback } from "@/lib/server/dns";

const failing = (code: string) =>
  vi.fn((_host: string, _options: unknown, cb: (e: NodeJS.ErrnoException) => void) => cb(Object.assign(new Error(code), { code })));
type Lookup = Parameters<typeof withFallback>[0];
const run = (lookup: Lookup, host: string, options: unknown) =>
  new Promise<unknown[]>((done) => lookup(host, options, (...args) => done(args)));

describe("DNS fallback", () => {
  const hosts = new Set(["api.test"]);
  it("answers in both shapes lookup supports, and caches", async () => {
    const resolve = vi.fn(async () => ["1.2.3.4"]);
    const lookup = withFallback(failing("ENOTFOUND") as Lookup, resolve, hosts);
    expect(await run(lookup, "api.test", { all: true })).toEqual([null, [{ address: "1.2.3.4", family: 4 }]]);
    expect(await run(lookup, "api.test", {})).toEqual([null, "1.2.3.4", 4]);
    expect(resolve).toHaveBeenCalledTimes(1);
  });
  it("leaves working lookups, other hosts and other errors alone", async () => {
    const resolve = vi.fn(async () => ["1.2.3.4"]);
    const fine: Lookup = (_h, _o, cb) => cb(null, "9.9.9.9", 4);
    expect((await run(withFallback(fine, resolve, hosts), "api.test", {}))[1]).toBe("9.9.9.9");
    expect((await run(withFallback(failing("ENOTFOUND") as Lookup, resolve, hosts), "other.test", {}))[0]).toBeInstanceOf(Error);
    expect((await run(withFallback(failing("EACCES") as Lookup, resolve, hosts), "api.test", {}))[0]).toBeInstanceOf(Error);
    expect(resolve).not.toHaveBeenCalled();
  });
  it("reports the original error when nobody can resolve the host", async () => {
    const lookup = withFallback(failing("ENOTFOUND") as Lookup, async () => [], hosts);
    expect((await run(lookup, "api.test", {}))[0]).toMatchObject({ code: "ENOTFOUND" });
  });
});

import type { LookupAddress } from "node:dns";

/**
 * Some home networks drop ordinary DNS answers for minutes at a time while
 * encrypted DNS keeps working. When the system cannot resolve one of the hosts
 * this app depends on, ask a public resolver over HTTPS instead.
 *
 * The connection itself is unchanged: certificates are still checked against
 * the host name. DNS_FALLBACK=off disables it.
 */

type Resolve = (host: string) => Promise<string[]>;
type Callback = (error: NodeJS.ErrnoException | null, address?: string | LookupAddress[], family?: number) => void;
type Lookup = (host: string, options: unknown, callback: Callback) => void;

const RESOLVERS = [
  (host: string) => `https://1.1.1.1/dns-query?type=A&name=${encodeURIComponent(host)}`,
  (host: string) => `https://8.8.8.8/resolve?type=A&name=${encodeURIComponent(host)}`,
];
const CACHE_MS = 5 * 60_000;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/** Wrap a `dns.lookup`, falling back to `resolve` for the given hosts only. */
export function withFallback(system: Lookup, resolve: Resolve, hosts: ReadonlySet<string>): Lookup {
  const cache = new Map<string, { addresses: string[]; expires: number }>();

  return (host, optionsOrCallback, maybeCallback) => {
    const callback = (typeof optionsOrCallback === "function" ? optionsOrCallback : maybeCallback) as Callback;
    const options = typeof optionsOrCallback === "function" ? {} : optionsOrCallback;
    const all = typeof options === "object" && options !== null && (options as { all?: boolean }).all === true;

    system(host, options, (error, address, family) => {
      if (!error || !hosts.has(host) || !["ENOTFOUND", "EAI_AGAIN"].includes(error.code ?? "")) {
        return callback(error, address, family);
      }
      const answer = (addresses: string[]) =>
        all ? callback(null, addresses.map((a) => ({ address: a, family: 4 }))) : callback(null, addresses[0], 4);
      const known = cache.get(host);
      if (known && known.expires > Date.now()) return answer(known.addresses);
      resolve(host).then(
        (addresses) => {
          if (addresses.length === 0) return callback(error);
          cache.set(host, { addresses, expires: Date.now() + CACHE_MS });
          answer(addresses);
        },
        () => callback(error),
      );
    });
  };
}

/** Resolve over HTTPS; the resolvers are addressed by IP, so this needs no DNS. */
export async function resolveOverHttps(host: string): Promise<string[]> {
  for (const url of RESOLVERS) {
    try {
      const res = await fetch(url(host), {
        headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(4_000), cache: "no-store", redirect: "error",
      });
      if (!res.ok) continue;
      const body = (await res.json()) as { Answer?: { type: number; data: string }[] };
      const addresses = (body.Answer ?? []).filter((a) => a.type === 1 && IPV4.test(a.data)).map((a) => a.data);
      if (addresses.length > 0) return addresses;
    } catch { /* try the next resolver */ }
  }
  return [];
}

export function installDnsFallback(hosts: string[]) {
  const flag = globalThis as unknown as { __dnsFallback?: boolean };
  if (process.env.DNS_FALLBACK === "off" || flag.__dnsFallback) return;
  flag.__dnsFallback = true;
  // Sockets read `lookup` from this object on every connection.
  const dns = process.getBuiltinModule("node:dns") as unknown as { lookup: Lookup };
  dns.lookup = withFallback(dns.lookup, resolveOverHttps, new Set(hosts));
}

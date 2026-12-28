const PREFIX = "https://livetiming.formula1.com/static/";
const CLIP = /^20\d{2}\/[^/?#\\]+\/[^/?#\\]+\/TeamRadio\/[\w-]+\.mp3$/;

/** Path of a team radio clip below the public folder, or null for anything else. */
export function radioPath(url: string): string | null {
  if (!url.startsWith(PREFIX)) return null;
  const path = url.slice(PREFIX.length);
  return CLIP.test(path) && !path.includes("..") && !/%2e|%2f|%5c/i.test(path) ? path : null;
}

/** Same clip through our own server, for when the browser cannot reach Formula 1's. */
export function radioFallback(url: string): string | null {
  const path = radioPath(url);
  return path && `/api/radio?clip=${encodeURIComponent(path)}`;
}

export const radioUrl = (path: string) => radioPath(PREFIX + path) && PREFIX + path;

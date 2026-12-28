import { expect, it } from "vitest";
import { radioFallback, radioPath, radioUrl } from "@/lib/radio";

const clip = "2026/2026-11-08_São_Paulo_Grand_Prix/2026-11-08_Race/TeamRadio/VER_3_20261108_143427.mp3";

it("relays team radio clips and nothing else", () => {
  expect(radioUrl(clip)).toBe(`https://livetiming.formula1.com/static/${clip}`);
  expect(radioFallback(`https://livetiming.formula1.com/static/${clip}`)).toBe(`/api/radio?clip=${encodeURIComponent(clip)}`);
  for (const bad of ["", "../token", "2026/a/b/TeamRadio/../../x.mp3", "2026/%2e%2e/b/TeamRadio/x.mp3", "2026/a/b/CarData.z.json", `${clip}?x=1`]) {
    expect(radioUrl(bad)).toBeNull();
  }
  expect(radioPath(`https://evil.test/static/${clip}`)).toBeNull();
});

"use client";

import { useState } from "react";
import { teamColor } from "@/lib/constants";
import type { Driver } from "@/types/f1";

export function Headshot({ driver, size }: { driver: Driver; size: number }) {
  const [failed, setFailed] = useState(false);
  const url = driver.headshot_url?.replace("/1col/", "/2col/");
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full text-[10px] font-bold text-background"
      style={{ width: size, height: size, backgroundColor: teamColor(driver.team_colour) }}
    >
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- tiny CDN thumbnails, optimizer disabled
        <img src={url} alt="" width={size} height={size} loading="lazy" className="size-full object-cover object-top" onError={() => setFailed(true)} />
      ) : (
        driver.driver_number
      )}
    </span>
  );
}

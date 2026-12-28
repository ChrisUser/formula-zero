"use client";

import { useEffect } from "react";
import { usePlayer } from "@/stores/player";
import { useUIStore } from "@/stores/uiStore";

export const SHORTCUTS: [string, string][] = [
  ["Space", "Play or pause"],
  ["← →", "Skip 10 seconds"],
  ["↑ ↓", "Previous or next driver"],
  ["1–9, 0", "Select P1 to P10"],
  ["G", "Gap to leader or car ahead"],
  ["L", "Driver labels on the map"],
  ["T", "Next tab: tyres, laps, championship"],
  ["Esc", "Clear selection"],
  ["?", "This list"],
];

export function useKeyboardShortcuts() {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || target.closest("input, select, textarea, dialog")) return;
      const ui = useUIStore.getState();
      const player = usePlayer.getState();
      const order = player.snapshot?.drivers.map((d) => d.driver.driver_number) ?? [];
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

      if (key === " ") {
        // Space must keep activating focused buttons and tabs.
        if (target.closest("button")) return;
        player.togglePlay();
      } else if (key === "ArrowLeft" || key === "ArrowRight") {
        player.seek(player.time + (key === "ArrowRight" ? 10_000 : -10_000));
      } else if (key === "ArrowUp" || key === "ArrowDown") {
        const index = order.indexOf(ui.selectedDriverNumber ?? -1);
        const next = index < 0 ? (key === "ArrowDown" ? 0 : order.length - 1) : index + (key === "ArrowDown" ? 1 : -1);
        if (order[next] !== undefined) ui.selectDriver(order[next]);
      } else if (key === "Escape") ui.selectDriver(null);
      else if (key === "g") ui.toggleGapMode();
      else if (key === "l") ui.toggleTrackLabels();
      else if (key === "t") ui.setInsightTab(({ tyres: "laps", laps: "championship", championship: "tyres" } as const)[ui.insightTab]);
      else if (key === "?") ui.setHelpOpen(true);
      else if (/^\d$/.test(key)) {
        const driver = order[key === "0" ? 9 : Number(key) - 1];
        if (driver !== undefined) ui.selectDriver(driver);
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
}

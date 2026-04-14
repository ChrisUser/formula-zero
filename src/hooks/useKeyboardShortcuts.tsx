"use client";

import { useEffect, useState, useCallback } from "react";
import { useUIStore } from "@/stores/uiStore";
import { useRaceStore } from "@/stores/raceStore";

export function useKeyboardShortcuts() {
  const {
    selectDriver,
    selectedDriverNumber,
    toggleGapMode,
    toggleTrackLabels,
    toggleTireStrategy,
  } = useUIStore();
  const { positions } = useRaceStore();
  const [showHelp, setShowHelp] = useState(false);

  const getSortedDriverNumbers = useCallback(() => {
    const entries = Array.from(positions.entries());
    entries.sort((a, b) => a[1].position - b[1].position);
    return entries.map(([num]) => num);
  }, [positions]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

      const sorted = getSortedDriverNumbers();

      switch (e.key) {
        case "ArrowUp": {
          e.preventDefault();
          if (!selectedDriverNumber) {
            if (sorted.length > 0) selectDriver(sorted[sorted.length - 1]);
          } else {
            const idx = sorted.indexOf(selectedDriverNumber);
            if (idx > 0) selectDriver(sorted[idx - 1]);
          }
          break;
        }
        case "ArrowDown": {
          e.preventDefault();
          if (!selectedDriverNumber) {
            if (sorted.length > 0) selectDriver(sorted[0]);
          } else {
            const idx = sorted.indexOf(selectedDriverNumber);
            if (idx < sorted.length - 1) selectDriver(sorted[idx + 1]);
          }
          break;
        }
        case "Escape":
          selectDriver(null);
          setShowHelp(false);
          break;
        case "g":
        case "G":
          toggleGapMode();
          break;
        case "l":
        case "L":
          toggleTrackLabels();
          break;
        case "t":
        case "T":
          toggleTireStrategy();
          break;
        case "?":
          setShowHelp((s) => !s);
          break;
        default: {
          const num = parseInt(e.key);
          if (!isNaN(num)) {
            const pos = num === 0 ? 10 : num;
            if (pos - 1 < sorted.length) {
              selectDriver(sorted[pos - 1]);
            }
          }
        }
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [
    selectedDriverNumber,
    selectDriver,
    toggleGapMode,
    toggleTrackLabels,
    toggleTireStrategy,
    getSortedDriverNumbers,
  ]);

  return { showHelp, setShowHelp };
}

export function KeyboardHelpOverlay({
  onClose,
}: {
  onClose: () => void;
}) {
  const shortcuts = [
    { key: "\u2191 / \u2193", desc: "Navigate drivers" },
    { key: "Esc", desc: "Deselect driver" },
    { key: "G", desc: "Toggle gap/interval" },
    { key: "L", desc: "Toggle track labels" },
    { key: "T", desc: "Toggle tire strategy" },
    { key: "1-9, 0", desc: "Select by position" },
    { key: "?", desc: "Toggle shortcuts" },
  ];

  return (
    <div
      className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-surface border border-border rounded-xl p-5 w-72 animate-[fadeIn_150ms_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-[10px] font-bold uppercase tracking-widest text-text-muted mb-4">
          Keyboard Shortcuts
        </h3>
        <div className="space-y-2.5">
          {shortcuts.map((s) => (
            <div key={s.key} className="flex items-center justify-between">
              <kbd className="px-2 py-1 bg-surface-elevated border border-border rounded text-[10px] font-mono text-text-secondary">
                {s.key}
              </kbd>
              <span className="text-[11px] text-text-secondary">{s.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

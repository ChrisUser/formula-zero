"use client";

import { useEffect, useRef } from "react";
import { IconButton } from "@/components/icons";
import { SHORTCUTS } from "@/hooks/useKeyboardShortcuts";
import { useUIStore } from "@/stores/uiStore";

export function HelpDialog() {
  const { helpOpen, setHelpOpen } = useUIStore();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (helpOpen) ref.current?.showModal();
    else ref.current?.close();
  }, [helpOpen]);
  return (
    <dialog
      ref={ref} onClose={() => setHelpOpen(false)} onClick={(e) => { if (e.target === e.currentTarget) setHelpOpen(false); }}
      aria-labelledby="help-title"
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-lg border border-border bg-surface p-5 text-text-primary backdrop:bg-black/70"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 id="help-title" className="font-semibold">Keyboard shortcuts</h2>
        <IconButton icon="close" label="Close" onClick={() => setHelpOpen(false)} />
      </div>
      <dl className="space-y-2 text-sm">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys} className="flex items-center justify-between gap-4">
            <dt className="text-text-secondary">{action}</dt>
            <dd><kbd className="rounded border border-border bg-surface-elevated px-2 py-0.5 font-mono text-xs">{keys}</kbd></dd>
          </div>
        ))}
      </dl>
    </dialog>
  );
}

"use client";

/** Placeholder block. The pulse is the only motion, and stops with reduced motion. */
export function Bone({ className }: { className: string }) {
  return <span aria-hidden className={`block rounded bg-surface-elevated motion-safe:animate-pulse ${className}`} />;
}

function Frame({ title, className = "", children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-surface ${className}`}>
      <p className="flex h-10 shrink-0 items-center border-b border-border px-3 text-sm font-semibold text-text-muted">{title}</p>
      {children}
    </div>
  );
}

const lines = (n: number, render: (i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => render(i));

export function TelemetrySkeleton() {
  return (
    <div role="status" aria-label="Loading car data" className="space-y-5">
      <div className="flex gap-6"><Bone className="h-9 w-24" /><Bone className="h-9 w-14" /></div>
      <div className="space-y-3">{lines(3, (i) => <Bone key={i} className="h-2" />)}</div>
    </div>
  );
}

/** Same layout as the dashboard, so nothing jumps when the data arrives. */
export function DashboardSkeleton({ title, detail, progress, label, onCancel }: {
  title?: string; detail?: string; progress?: number; label: string; onCancel?: () => void;
}) {
  const percent = Math.round((progress ?? 0) * 100);
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="relative flex h-12 shrink-0 items-center gap-3 border-b border-border bg-surface px-3">
        <h1 className="text-base font-black tracking-tight" aria-label="FormulaZero">F<span className="text-accent-text">0</span></h1>
        <p className="min-w-0 flex-1 truncate text-sm">
          {title ? <><span className="font-semibold">{title}</span> <span className="text-text-muted">{detail}</span></> : <Bone className="h-4 w-56 max-w-full" />}
        </p>
        <p role="status" className="hidden text-xs text-text-muted sm:block">{label}</p>
        {onCancel && <button type="button" onClick={onCancel} className="h-9 rounded-md bg-surface-elevated px-3 text-xs font-semibold text-text-secondary hover:bg-surface-hover hover:text-text-primary">Cancel</button>}
        <div role="progressbar" aria-label="Loading session" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="absolute inset-x-0 -bottom-px h-0.5">
          <div className="h-full origin-left bg-accent transition-transform duration-300" style={{ transform: `scaleX(${progress ?? 0})` }} />
        </div>
      </header>
      <div aria-hidden className="flex min-h-0 flex-1 flex-col gap-1.5 p-1.5 lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:grid-rows-[minmax(260px,1fr)_auto_minmax(220px,0.7fr)] xl:grid-cols-[400px_minmax(0,1fr)_300px] xl:grid-rows-[minmax(280px,1.4fr)_minmax(220px,1fr)]">
        <Frame title="Running order" className="hidden lg:row-span-full lg:flex">
          <div className="mt-7">
            {lines(22, (i) => (
              <div key={i} className="flex h-10 items-center gap-2.5 px-3">
                <Bone className="h-3 w-4" /><Bone className="size-7 !rounded-full" /><Bone className="h-3 w-16" /><span className="flex-1" /><Bone className="h-3 w-14" /><Bone className="h-3 w-14" />
              </div>
            ))}
          </div>
        </Frame>
        <div className="relative flex min-h-[300px] items-center justify-center overflow-hidden rounded-lg border border-border bg-surface max-lg:flex-1">
          <svg viewBox="0 0 300 160" className="h-3/5 w-3/5 motion-safe:animate-pulse" fill="none" stroke="var(--color-surface-elevated)" strokeWidth={7} strokeLinejoin="round">
            <path d="M40 120 C10 100 30 40 80 45 S130 95 165 70 S190 15 240 25 S290 80 250 100 S190 95 160 125 S70 140 40 120Z" />
          </svg>
        </div>
        <Frame title="Telemetry" className="flex min-h-[270px]">
          <div className="space-y-5 p-3"><div className="flex items-center gap-3"><Bone className="size-11 !rounded-full" /><Bone className="h-4 w-32" /></div><TelemetrySkeleton /></div>
        </Frame>
        <div className="hidden min-h-0 gap-1.5 lg:grid lg:grid-cols-2 xl:col-span-2">
          <Frame title="Tyres" className="flex">
            <div className="space-y-2 p-3">{lines(9, (i) => <div key={i} className="flex gap-3"><Bone className="h-4 w-8" /><Bone className="h-4 flex-1" /></div>)}</div>
          </Frame>
          <Frame title="Race control" className="flex">
            <div className="space-y-4 p-3">{lines(7, (i) => <div key={i} className="flex gap-3"><Bone className="h-3 w-12" /><Bone className={`h-3 ${["w-3/4", "w-1/2", "w-2/3"][i % 3]}`} /></div>)}</div>
          </Frame>
        </div>
      </div>
      <div aria-hidden className="flex h-14 shrink-0 items-center gap-3 border-t border-border bg-surface px-3"><Bone className="h-9 w-28" /><Bone className="h-1.5 flex-1" /><Bone className="h-8 w-20" /></div>
    </div>
  );
}

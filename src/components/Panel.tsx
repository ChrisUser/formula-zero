"use client";

/** A panel whose header is either a title or a set of tabs. */
export function Panel({ title, aside, children, className = "" }: {
  title: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-surface ${className}`}>
      <header className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        {typeof title === "string" ? <h2 className="text-sm font-semibold">{title}</h2> : title}
        {aside}
      </header>
      {children}
    </section>
  );
}

export function Tabs<T extends string>({ label, tabs, active, onChange }: {
  label: string; tabs: { id: T; label: string }[]; active: T; onChange: (id: T) => void;
}) {
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const index = (tabs.findIndex((t) => t.id === active) + step + tabs.length) % tabs.length;
    onChange(tabs[index].id);
    (e.currentTarget.children[index] as HTMLElement).focus();
  };
  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="-ml-2 flex h-full">
      {tabs.map((t) => (
        <button
          key={t.id} role="tab" type="button" aria-selected={t.id === active} tabIndex={t.id === active ? 0 : -1}
          onClick={() => onChange(t.id)}
          className={`border-b-2 px-2 text-sm font-semibold transition-colors ${
            t.id === active ? "border-accent text-text-primary" : "border-transparent text-text-muted hover:text-text-primary"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="m-auto max-w-[38ch] p-4 text-center text-xs leading-relaxed text-text-muted">{children}</p>;
}

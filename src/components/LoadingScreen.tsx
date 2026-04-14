"use client";

interface Props {
  progress: number;
  label: string;
}

function SkeletonBlock({
  className,
  delay = 0,
}: {
  className: string;
  delay?: number;
}) {
  return (
    <div
      className={`bg-surface-elevated rounded animate-pulse ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    />
  );
}

export function LoadingScreen({ progress, label }: Props) {
  const pct = Math.round(progress * 100);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background">
      {/* Skeleton dashboard preview */}
      <div className="w-full max-w-5xl px-8 mb-12 opacity-[0.08]">
        {/* Header skeleton */}
        <SkeletonBlock className="h-12 mb-3 rounded-lg" />

        <div className="grid grid-cols-[320px_1fr] gap-3">
          {/* Timing tower skeleton */}
          <div className="space-y-[2px]">
            {Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="flex items-center gap-2 h-8">
                <SkeletonBlock className="w-5 h-5 rounded" delay={i * 40} />
                <SkeletonBlock
                  className="w-6 h-6 !rounded-full"
                  delay={i * 40 + 20}
                />
                <SkeletonBlock
                  className="flex-1 h-5 rounded"
                  delay={i * 40 + 40}
                />
              </div>
            ))}
          </div>

          {/* Track + panels skeleton */}
          <div className="space-y-3">
            <SkeletonBlock className="h-52 rounded-lg" delay={100} />
            <SkeletonBlock className="h-24 rounded-lg" delay={200} />
            <div className="grid grid-cols-3 gap-2">
              <SkeletonBlock className="h-20 rounded-lg" delay={300} />
              <SkeletonBlock className="h-20 rounded-lg" delay={350} />
              <SkeletonBlock className="h-20 rounded-lg" delay={400} />
            </div>
          </div>
        </div>
      </div>

      {/* Logo */}
      <h1 className="text-4xl font-black tracking-tight mb-2">
        Formula<span className="text-accent">Zero</span>
      </h1>
      <p className="text-sm text-text-muted mb-8">{label}</p>

      {/* Progress bar */}
      <div className="w-72">
        <div className="h-1 bg-border rounded-full overflow-hidden">
          <div
            className="h-full bg-accent rounded-full transition-all duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="text-right mt-2">
          <span className="font-mono text-xs text-text-muted">{pct}%</span>
        </div>
      </div>
    </div>
  );
}

const PATHS = {
  play: "M7 5l12 7-12 7z",
  pause: "M8 5v14M16 5v14",
  back: "M11 7l-5 5 5 5M18 7l-5 5 5 5",
  forward: "M13 7l5 5-5 5M6 7l5 5-5 5",
  plus: "M12 6v12M6 12h12",
  minus: "M6 12h12",
  reset: "M5 12a7 7 0 1 0 2-5M5 5v4h4",
  tag: "M4 12V5h7l8 8-7 7zM8 9h.01",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  collapse: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
  link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  check: "M5 12l5 5 9-10",
  help: "M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.7M12 17h.01",
  close: "M6 6l12 12M18 6L6 18",
  flag: "M6 21V4M6 5h12l-3 4 3 4H6",
  warning: "M12 4l9 16H3zM12 10v4M12 17h.01",
  info: "M12 11v6M12 7h.01",
  car: "M4 15v-3l2-5h12l2 5v3zM7 18v-3M17 18v-3",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24" width={size} height={size} aria-hidden className={className}
      fill={name === "play" ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" className="animate-spin">
      <path d="M12 3a9 9 0 0 1 9 9" />
    </svg>
  );
}

export function IconButton({
  icon, label, pressed, className = "", ...props
}: { icon: IconName; label: string; pressed?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button" aria-label={label} title={label} aria-pressed={pressed}
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-md transition-colors ${
        pressed ? "bg-surface-hover text-text-primary" : "bg-surface-elevated text-text-secondary hover:bg-surface-hover hover:text-text-primary"
      } ${className}`}
      {...props}
    >
      <Icon name={icon} />
    </button>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Empty } from "@/components/Panel";
import { formatGap, formatLapTime } from "@/lib/formatters";
import type { DriverSnapshot } from "@/lib/timeline";
import { usePlayer } from "@/stores/player";
import { useUIStore } from "@/stores/uiStore";

/** Fixed by role and validated for colour-blind safety on the panel surface. */
const COLORS = ["#3987e5", "#d95926"];
const M = { top: 10, right: 14, bottom: 22, left: 52 };

export function LapComparison() {
  const snapshot = usePlayer((s) => s.snapshot);
  const { selectedDriverNumber, compareDriverNumber, selectDriver, compareWith } = useUIStore();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [asTable]);

  const drivers = snapshot?.drivers ?? [];
  const find = (n: number | null) => drivers.find((d) => d.driver.driver_number === n);
  const main = find(selectedDriverNumber) ?? drivers[0];
  const mainIndex = drivers.indexOf(main);
  const other = find(compareDriverNumber && compareDriverNumber !== main?.driver.driver_number ? compareDriverNumber : null)
    ?? drivers[mainIndex > 0 ? mainIndex - 1 : 1];
  const pair = useMemo(() => [main, other].filter(Boolean) as DriverSnapshot[], [main, other]);

  const model = useMemo(() => {
    const times = pair.flatMap((d) => d.laps.map((l) => l.lap_duration).filter((t): t is number => !!t)).sort((a, b) => a - b);
    if (times.length < 2) return null;
    const maxLap = Math.max(...pair.map((d) => d.laps.at(-1)?.lap_number ?? 0));
    const low = times[0];
    // Pit and safety-car laps would flatten everything else: cap the axis.
    const cap = Math.min(times.at(-1)!, times[times.length >> 1] * 1.05);
    const span = Math.max(0.5, cap - low);
    const step = [0.2, 0.5, 1, 2, 5, 10].find((s) => span / s <= 4) ?? 20;
    const min = Math.floor(low / step) * step;
    const max = Math.ceil((low + span) / step) * step;
    const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
    return { maxLap, min, max, ticks };
  }, [pair]);

  const picker = (index: number, value: number | undefined, onChange: (n: number) => void, label: string) => (
    <label className="flex items-center gap-1.5">
      <span className="h-0.5 w-3.5 rounded" style={{ backgroundColor: COLORS[index] }} />
      <span className="sr-only">{label}</span>
      <select value={value ?? ""} onChange={(e) => onChange(Number(e.target.value))}
        className="rounded-md border border-border bg-surface-elevated px-1.5 py-1 text-xs font-semibold">
        {drivers.map((d) => <option key={d.driver.driver_number} value={d.driver.driver_number}>{d.driver.name_acronym}</option>)}
      </select>
    </label>
  );

  const time = (d: DriverSnapshot, lap: number) => d.laps.find((l) => l.lap_number === lap)?.lap_duration ?? null;
  const delta = (lap: number) => {
    const [a, b] = pair.map((d) => time(d, lap));
    return a && b ? a - b : null;
  };

  const plot = model && size.w > 0 ? (() => {
    const x = (lap: number) => M.left + ((lap - 1) / Math.max(1, model.maxLap - 1)) * (size.w - M.left - M.right);
    const y = (t: number) => M.top + (1 - (Math.min(t, model.max) - model.min) / (model.max - model.min)) * (size.h - M.top - M.bottom);
    const every = [1, 2, 5, 10, 20].find((s) => model.maxLap / s <= size.w / 60) ?? 25;
    return { x, y, lapTicks: Array.from({ length: Math.floor(model.maxLap / every) }, (_, i) => (i + 1) * every) };
  })() : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-3 px-3 py-1.5 text-[11px] text-text-muted">
        {picker(0, main?.driver.driver_number, selectDriver, "Driver")}
        <span>against</span>
        {picker(1, other?.driver.driver_number, compareWith, "Compared driver")}
        <button type="button" aria-pressed={asTable} onClick={() => setAsTable(!asTable)} className="ml-auto rounded-md px-2 py-1 font-medium hover:bg-surface-hover hover:text-text-primary">
          {asTable ? "Show chart" : "Show table"}
        </button>
      </div>

      {!model ? <Empty>Lap times appear here after two completed laps.</Empty> : asTable ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <table className="w-full text-right font-mono text-xs tabular-nums">
            <thead className="sticky top-0 bg-surface text-[11px] text-text-muted">
              <tr><th className="px-3 py-1 font-normal">Lap</th>{pair.map((d) => <th key={d.driver.driver_number} className="px-3 font-normal">{d.driver.name_acronym}</th>)}<th className="px-3 font-normal">Difference</th></tr>
            </thead>
            <tbody>
              {Array.from({ length: model.maxLap }, (_, i) => model.maxLap - i).map((lap) => {
                const diff = delta(lap);
                return (
                  <tr key={lap} className="border-t border-border-subtle">
                    <td className="px-3 py-1 text-text-muted">{lap}</td>
                    {pair.map((d) => <td key={d.driver.driver_number} className="px-3">{formatLapTime(time(d, lap))}</td>)}
                    <td className="px-3">{diff === null ? "–" : diff < 0 ? diff.toFixed(3) : formatGap(diff)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative min-h-[120px] flex-1">
          {plot && (
            <svg
              width={size.w} height={size.h} tabIndex={0} role="img" className="absolute inset-0"
              aria-label={`Lap times of ${pair.map((d) => d.driver.name_acronym).join(" and ")}. Use the arrow keys to read each lap, or show the table.`}
              onPointerMove={(e) => {
                const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
                const f = (px - M.left) / (size.w - M.left - M.right);
                setHover(Math.min(model.maxLap, Math.max(1, Math.round(f * (model.maxLap - 1)) + 1)));
              }}
              onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
              onKeyDown={(e) => {
                const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                e.stopPropagation();
                setHover((h) => Math.min(model.maxLap, Math.max(1, (h ?? 0) + step)));
              }}
            >
              {model.ticks.map((t) => (
                <g key={t}>
                  <line x1={M.left} x2={size.w - M.right} y1={plot.y(t)} y2={plot.y(t)} stroke="var(--color-border)" />
                  <text x={M.left - 6} y={plot.y(t) + 3} textAnchor="end" className="fill-text-muted font-mono text-[10px] tabular-nums">{formatLapTime(t).slice(0, -2)}</text>
                </g>
              ))}
              {plot.lapTicks.map((lap) => (
                <text key={lap} x={plot.x(lap)} y={size.h - 6} textAnchor="middle" className="fill-text-muted font-mono text-[10px]">{lap}</text>
              ))}
              {hover && <line x1={plot.x(hover)} x2={plot.x(hover)} y1={M.top} y2={size.h - M.bottom} stroke="var(--color-text-muted)" />}
              {pair.map((d, i) => {
                let pen = "M";
                const path = d.laps.map((l) => {
                  if (!l.lap_duration) { pen = "M"; return ""; }
                  const command = `${pen}${plot.x(l.lap_number)},${plot.y(l.lap_duration)}`;
                  pen = "L";
                  return command;
                }).join("");
                const at = hover ?? d.laps.at(-1)?.lap_number ?? 0;
                const value = time(d, at);
                return (
                  <g key={d.driver.driver_number}>
                    <path d={path} fill="none" stroke={COLORS[i]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                    {value && <circle cx={plot.x(at)} cy={plot.y(value)} r={4} fill={COLORS[i]} stroke="var(--color-surface)" strokeWidth={2} />}
                  </g>
                );
              })}
            </svg>
          )}
          {plot && hover && (
            <div
              className="pointer-events-none absolute top-2 z-10 rounded-md border border-border bg-surface-elevated px-2.5 py-2 text-xs shadow-[0_4px_12px_rgb(0_0_0/0.4)]"
              style={plot.x(hover) > size.w / 2 ? { right: size.w - plot.x(hover) + 10 } : { left: plot.x(hover) + 10 }}
            >
              <p className="mb-1 text-[11px] text-text-muted">Lap {hover}</p>
              {pair.map((d, i) => (
                <p key={d.driver.driver_number} className="flex items-center gap-2">
                  <span className="h-0.5 w-3 rounded" style={{ backgroundColor: COLORS[i] }} />
                  <span className="font-mono font-semibold tabular-nums">{formatLapTime(time(d, hover))}</span>
                  <span className="text-text-muted">{d.driver.name_acronym}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
      {model && !asTable && <p className="shrink-0 px-3 pb-1.5 text-[10px] text-text-muted">Lap number along the bottom. Slow laps (pit stops, safety car) are capped at the top edge.</p>}
    </div>
  );
}

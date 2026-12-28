"use client";

import { useState } from "react";
import { Empty } from "@/components/Panel";
import { teamColor } from "@/lib/constants";
import { usePlayer } from "@/stores/player";

export function ChampionshipTable() {
  const { drivers, teams } = usePlayer((s) => s.championship);
  const snapshot = usePlayer((s) => s.snapshot);
  const absentDrivers = usePlayer((s) => s.absentDrivers);
  const finished = usePlayer((s) => s.snapshot?.status === "finished" || s.time >= s.end);
  const [view, setView] = useState<"drivers" | "teams">("drivers");
  if (!drivers.length && !teams.length) return <Empty>Championship points are published after races and sprints.</Empty>;

  const entries = [...(snapshot?.drivers.map((d) => d.driver) ?? []), ...absentDrivers];
  const rows = (view === "drivers"
    ? drivers.map((d) => {
        const driver = entries.find((e) => e.driver_number === d.driver_number);
        return { ...d, name: driver?.full_name ?? `Driver no. ${d.driver_number}`, colour: driver?.team_colour };
      })
    : teams.map((t) => ({ ...t, name: t.team_name, colour: entries.find((e) => e.team_name === t.team_name)?.team_colour }))
  )
    // Before the flag, show the standings going into the race: no spoilers.
    .map((r) => ({
      name: r.name, colour: r.colour,
      position: finished ? r.position_current : r.position_start,
      points: finished ? r.points_current : (r.points_start ?? 0),
      won: r.points_current - (r.points_start ?? 0),
      moved: (r.position_start ?? r.position_current) - r.position_current,
    }))
    .sort((a, b) => (a.position ?? 99) - (b.position ?? 99));

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex items-center gap-1 px-3 py-1.5 text-[11px]">
        {(["drivers", "teams"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
            className={`rounded-md px-2 py-1 font-medium capitalize ${view === v ? "bg-surface-hover text-text-primary" : "text-text-muted hover:text-text-primary"}`}>{v}</button>
        ))}
        <span className="ml-auto text-text-muted">{finished ? "After this race" : "Going into this race"}</span>
      </div>
      <table className="w-full text-xs">
        <thead className="sr-only"><tr><th>Position</th><th>Name</th><th>Change</th><th>Points</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-t border-border-subtle">
              <td className="w-9 py-1.5 text-right font-mono tabular-nums text-text-muted">{r.position ?? "–"}</td>
              <td className="px-3"><span className="mr-2 inline-block h-3 w-1 rounded-sm align-middle" style={{ backgroundColor: teamColor(r.colour) }} />{r.name}</td>
              <td className="w-20 text-right font-mono text-[11px] tabular-nums">
                {finished && r.moved !== 0 && <span className={r.moved > 0 ? "text-green-best" : "text-red-slow"}>{r.moved > 0 ? "▲" : "▼"}{Math.abs(r.moved)} </span>}
                {finished && r.won > 0 && <span className="text-text-muted">+{r.won}</span>}
              </td>
              <td className="w-16 px-3 text-right font-mono font-bold tabular-nums">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

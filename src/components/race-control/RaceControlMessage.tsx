"use client";

import type { RaceControlMessage as RCMessage } from "@/types/f1";
import { useRaceStore } from "@/stores/raceStore";
import { formatTime } from "@/lib/formatters";

function getFlagIcon(msg: RCMessage): { icon: string; color: string } {
  const flag = msg.flag?.toUpperCase();
  const category = msg.category?.toUpperCase();

  if (flag === "RED") return { icon: "\u25CF", color: "#ef4444" };
  if (flag === "YELLOW" || flag === "DOUBLE YELLOW")
    return { icon: "\u25CF", color: "#eab308" };
  if (flag === "GREEN") return { icon: "\u25CF", color: "#22c55e" };
  if (flag === "CHEQUERED") return { icon: "\u{1F3C1}", color: "#f7f4f1" };
  if (category === "SAFETYCAR" || category === "SAFETY CAR")
    return { icon: "SC", color: "#f97316" };
  if (category === "DRS")
    return {
      icon: "DRS",
      color: msg.message?.includes("ENABLED") ? "#22c55e" : "#ef4444",
    };
  if (
    msg.message?.includes("PENALTY") ||
    msg.message?.includes("INVESTIGATION")
  )
    return { icon: "PEN", color: "#f7f4f1" };

  return { icon: "\u25CF", color: "#67676d" };
}

interface Props {
  message: RCMessage;
}

export function RaceControlMessageRow({ message }: Props) {
  const { drivers } = useRaceStore();
  const { icon, color } = getFlagIcon(message);
  const driver = message.driver_number
    ? drivers.get(message.driver_number)
    : null;

  return (
    <div className="flex items-start gap-2 px-3 py-2 border-b border-border-subtle hover:bg-surface-elevated/50 transition-colors">
      <span
        className="text-[10px] font-bold shrink-0 mt-0.5 w-6 text-center"
        style={{ color }}
      >
        {icon}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <span className="text-[9px] font-mono text-text-muted tabular-nums">
            {formatTime(message.date)}
          </span>
          {driver && (
            <span
              className="text-[9px] font-bold"
              style={{ color: `#${driver.team_colour}` }}
            >
              {driver.name_acronym}
            </span>
          )}
          {message.sector && (
            <span className="text-[9px] text-text-muted">
              S{message.sector}
            </span>
          )}
        </div>
        <p className="text-[11px] text-text-secondary leading-tight">
          {message.message}
        </p>
      </div>
    </div>
  );
}

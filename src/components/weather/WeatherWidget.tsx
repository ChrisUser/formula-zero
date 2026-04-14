"use client";

import { useRaceStore } from "@/stores/raceStore";
import { degreesToCompass } from "@/lib/formatters";

interface Props {
  compact?: boolean;
}

export function WeatherWidget({ compact }: Props) {
  const { weather } = useRaceStore();

  if (!weather) {
    if (compact) return null;
    return (
      <div className="rounded-lg border border-border bg-surface h-full flex items-center justify-center text-text-muted text-xs">
        No weather data
      </div>
    );
  }

  const icon = weather.rainfall === 1
    ? "\u{1F327}\uFE0F"
    : weather.humidity > 70
      ? "\u2601\uFE0F"
      : "\u2600\uFE0F";

  const windKmh = (weather.wind_speed * 3.6).toFixed(0);

  // Compact overlay mode for track map
  if (compact) {
    return (
      <div className="bg-surface/90 border border-border rounded-lg px-2.5 py-2 text-[9px]">
        <div className="flex items-center gap-1.5 mb-1">
          <span className="text-sm">{icon}</span>
          <span className="font-bold uppercase text-[8px] tracking-wider">
            {weather.rainfall === 1 ? "WET" : "DRY"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-text-secondary font-mono tabular-nums">
          <span>Air {weather.air_temperature.toFixed(0)}&deg;</span>
          <span>Trk {weather.track_temperature.toFixed(0)}&deg;</span>
          <span>Hum {weather.humidity.toFixed(0)}%</span>
          <span>Wnd {windKmh}{degreesToCompass(weather.wind_direction)}</span>
        </div>
      </div>
    );
  }

  // Full panel mode
  return (
    <div className="rounded-lg border border-border bg-surface h-full flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border">
        <span className="text-[10px] font-bold uppercase tracking-widest text-text-muted">Weather</span>
      </div>
      <div className="flex-1 p-3">
        <div className="flex items-center justify-between mb-3">
          <div className="text-3xl">{icon}</div>
          <div className="text-right">
            <div className="text-xs font-bold uppercase">{weather.rainfall === 1 ? "WET" : "DRY"}</div>
            <div className="text-[10px] text-text-muted">Conditions</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          <div className="flex justify-between"><span className="text-text-muted">Air</span><span className="font-mono tabular-nums">{weather.air_temperature.toFixed(1)}&deg;C</span></div>
          <div className="flex justify-between"><span className="text-text-muted">Track</span><span className="font-mono tabular-nums">{weather.track_temperature.toFixed(1)}&deg;C</span></div>
          <div className="flex justify-between"><span className="text-text-muted">Humidity</span><span className="font-mono tabular-nums">{weather.humidity.toFixed(0)}%</span></div>
          <div className="flex justify-between"><span className="text-text-muted">Wind</span><span className="font-mono tabular-nums">{windKmh} km/h {degreesToCompass(weather.wind_direction)}</span></div>
          <div className="flex justify-between col-span-2"><span className="text-text-muted">Pressure</span><span className="font-mono tabular-nums">{weather.pressure.toFixed(1)} mbar</span></div>
        </div>
      </div>
    </div>
  );
}

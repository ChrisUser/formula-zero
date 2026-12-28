"use client";

import { degreesToCompass } from "@/lib/formatters";
import { usePlayer } from "@/stores/player";

export function WeatherWidget() {
  const weather = usePlayer((s) => s.snapshot?.weather);
  if (!weather) return null;
  const wet = weather.rainfall > 0;
  const facts = [
    `Air ${weather.air_temperature.toFixed(0)}°`,
    `Track ${weather.track_temperature.toFixed(0)}°`,
    `Humidity ${weather.humidity.toFixed(0)}%`,
    `Wind ${(weather.wind_speed * 3.6).toFixed(0)} km/h ${degreesToCompass(weather.wind_direction)}`,
  ];
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-text-secondary">
      <span className={`font-semibold ${wet ? "text-tire-wet" : "text-text-primary"}`}>{wet ? "Rain" : "Dry"}</span>
      {facts.map((f) => <span key={f} className="tabular-nums">{f}</span>)}
    </p>
  );
}

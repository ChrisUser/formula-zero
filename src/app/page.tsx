"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useSessionStore } from "@/stores/sessionStore";
import { useRaceStore } from "@/stores/raceStore";
import { SessionPickerModal } from "@/components/session/SessionPickerModal";
import { LoadingScreen } from "@/components/LoadingScreen";
import { TimingTower } from "@/components/timing-tower/TimingTower";
import { TrackMap } from "@/components/track-map/TrackMap";
import { TelemetryPanel } from "@/components/telemetry/TelemetryPanel";
import { RaceControlFeed } from "@/components/race-control/RaceControlFeed";
import { TeamRadioPlayer } from "@/components/team-radio/TeamRadioPlayer";
import { WeatherWidget } from "@/components/weather/WeatherWidget";
import { TireTimeline } from "@/components/tire-strategy/TireTimeline";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useLiveData } from "@/hooks/useLiveData";
import {
  useKeyboardShortcuts,
  KeyboardHelpOverlay,
} from "@/hooks/useKeyboardShortcuts";
import type { Meeting, Session } from "@/types/f1";

type MobileTab = "timing" | "track" | "live";

function MobileTabBar({ active, onChange }: { active: MobileTab; onChange: (tab: MobileTab) => void }) {
  const tabs: { id: MobileTab; label: string }[] = [
    { id: "timing", label: "Standings" },
    { id: "track", label: "Track" },
    { id: "live", label: "Live" },
  ];
  return (
    <div className="flex items-stretch bg-surface border-t border-border md:hidden">
      {tabs.map((tab) => (
        <button key={tab.id} onClick={() => onChange(tab.id)}
          className={`flex-1 py-3 text-[11px] font-bold uppercase tracking-wider transition-colors ${
            active === tab.id ? "text-accent border-b-2 border-accent" : "text-text-muted"
          }`}>{tab.label}</button>
      ))}
    </div>
  );
}

interface DashboardProps {
  onChangeSession: () => void;
  isReplay: boolean;
  isPaused: boolean;
  replaySpeed: number;
  currentLap: number;
  totalLaps: number;
  onStartReplay: () => void;
  onPauseReplay: () => void;
  onResumeReplay: () => void;
  onStopReplay: () => void;
  onSetReplaySpeed: (speed: number) => void;
}

function Dashboard(props: DashboardProps) {
  const {
    onChangeSession, isReplay, isPaused, replaySpeed, currentLap, totalLaps,
    onStartReplay, onPauseReplay, onResumeReplay, onStopReplay, onSetReplaySpeed,
  } = props;
  const { showHelp, setShowHelp } = useKeyboardShortcuts();
  const [mobileTab, setMobileTab] = useState<MobileTab>("timing");
  const { currentMeeting, currentSession, isLive } = useSessionStore();
  const { teamRadios } = useRaceStore();
  const trackContainerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const hasRadio = teamRadios.length > 0;

  const toggleFullscreen = useCallback(() => {
    const el = trackContainerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }, []);

  // Listen for fullscreen change (e.g. Esc key)
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Header */}
      <header className="flex items-center h-11 border-b border-border bg-surface shrink-0">
        <div className="flex items-center px-4 h-full border-r border-border">
          <h1 className="text-sm font-black tracking-tight">F<span className="text-accent">0</span></h1>
        </div>

        <div className="flex-1 flex items-center gap-3 px-4">
          <div className="flex items-center gap-2">
            {isLive && (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
              </span>
            )}
            {isReplay && !isPaused && (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
              </span>
            )}
            {isReplay && isPaused && <span className="inline-flex rounded-full h-2 w-2 bg-yellow-500" />}
            <span className="text-[11px] font-bold uppercase tracking-wider text-text-primary">{currentSession?.session_name}</span>
            <span className="text-[10px] text-text-muted hidden sm:inline">{currentMeeting?.meeting_name}</span>
            {isReplay && <span className="text-[9px] font-bold text-blue-400 uppercase">{isPaused ? "Paused" : `${replaySpeed}x`}</span>}
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-3 h-full">
          {!isLive && !isReplay && (
            <button onClick={onStartReplay}
              className="h-7 px-3 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 transition-colors flex items-center gap-1.5">
              <span className="text-xs">{"\u25B6"}</span> Replay
            </button>
          )}
          {isReplay && (
            <>
              {/* Pause/Resume — square */}
              <button onClick={isPaused ? onResumeReplay : onPauseReplay}
                className="w-8 h-8 rounded-md text-sm font-bold bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 transition-colors flex items-center justify-center"
                title={isPaused ? "Resume" : "Pause"}>
                {isPaused ? "\u25B6" : "\u23F8"}
              </button>
              {/* Stop — square, same size */}
              <button onClick={onStopReplay}
                className="w-8 h-8 rounded-md text-sm font-bold bg-surface-elevated text-text-muted hover:text-accent hover:bg-surface-hover transition-colors flex items-center justify-center"
                title="Stop replay">
                {"\u23F9"}
              </button>
              {/* Divider */}
              <div className="w-px h-5 bg-border mx-0.5" />
              {/* Speed controls */}
              <div className="flex items-center gap-0.5">
                {[1, 2, 5, 10].map((s) => (
                  <button key={s} onClick={() => onSetReplaySpeed(s)}
                    className={`h-7 px-2 rounded-md text-[10px] font-mono font-bold transition-colors ${
                      replaySpeed === s
                        ? "bg-blue-500/20 text-blue-400 ring-1 ring-blue-500/30"
                        : "text-text-muted hover:text-text-secondary hover:bg-surface-elevated"
                    }`}>{s}x</button>
                ))}
              </div>
            </>
          )}
          {/* Divider */}
          <div className="w-px h-5 bg-border mx-0.5" />
          <button onClick={() => setShowHelp(true)} className="w-8 h-8 flex items-center justify-center rounded-md text-[11px] text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors" title="Keyboard shortcuts (?)">?</button>
          <button onClick={onChangeSession} className="h-8 px-3 rounded-md text-[10px] font-bold uppercase tracking-wider bg-surface-elevated text-text-secondary hover:text-accent hover:bg-surface-hover transition-colors">Change</button>
        </div>
      </header>

      <div className="sm:hidden px-3 py-1.5 border-b border-border bg-surface-elevated flex justify-between items-center">
        <span className="text-[10px] text-text-muted truncate">{currentMeeting?.meeting_name}</span>
        <button onClick={onChangeSession} className="text-[10px] text-accent font-bold">Change</button>
      </div>

      {/* Desktop + Tablet layout */}
      <div className="hidden md:flex flex-1 min-h-0 p-1.5 gap-1.5">
        {/* Left: Timing Tower */}
        <div className="w-[340px] shrink-0 lg:block hidden overflow-hidden">
          <TimingTower />
        </div>

        {/* Right: everything else */}
        <div className="flex-1 flex flex-col gap-1.5 min-h-0 overflow-y-auto">
          {/* Track Map with weather overlay + lap counter + fullscreen */}
          <div className="flex gap-1.5 min-h-[280px]">
            <div ref={trackContainerRef} className={`flex-1 min-h-[280px] relative ${isFullscreen ? "bg-background" : ""}`}>
              <TrackMap />

              {/* Lap counter — top left */}
              {totalLaps > 0 && (
                <div className="absolute top-2 left-2 bg-surface/90 border border-border rounded-lg px-2.5 py-1.5 z-10">
                  <div className="text-[8px] font-bold uppercase tracking-widest text-text-muted">Lap</div>
                  <div className="text-base font-mono font-bold leading-none">
                    {currentLap}<span className="text-text-muted text-[10px]">/{totalLaps}</span>
                  </div>
                </div>
              )}

              {/* Weather widget — bottom left overlay */}
              <div className="absolute bottom-2 left-2 z-10 w-[160px]">
                <WeatherWidget compact />
              </div>

              {/* Fullscreen button — bottom right */}
              <button
                onClick={toggleFullscreen}
                className="absolute bottom-2 right-2 z-10 w-7 h-7 bg-surface-elevated/90 border border-border rounded text-xs text-text-secondary hover:text-text-primary transition-colors flex items-center justify-center"
                title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              >
                {isFullscreen ? "\u2716" : "\u26F6"}
              </button>
            </div>

            <div className="w-[280px] shrink-0 hidden xl:block">
              <TelemetryPanel />
            </div>
          </div>

          <div className="xl:hidden h-[180px] shrink-0">
            <TelemetryPanel />
          </div>

          {/* Bottom panels: Race Control + Tire Strategy (+ Team Radio if available) */}
          <div className={`grid gap-1.5 min-h-[140px] ${hasRadio ? "grid-cols-1 md:grid-cols-3" : "grid-cols-1 md:grid-cols-2"}`}>
            <RaceControlFeed />
            <TireTimeline alwaysExpanded />
            {hasRadio && <TeamRadioPlayer />}
          </div>
        </div>
      </div>

      {/* Mobile layout */}
      <div className="md:hidden flex-1 min-h-0 overflow-y-auto p-1.5">
        <div className={mobileTab === "timing" ? "block" : "hidden"}>
          <div className="space-y-1.5">
            <TimingTower />
            <TireTimeline />
          </div>
        </div>
        <div className={mobileTab === "track" ? "block" : "hidden"}>
          <div className="space-y-1.5">
            <div className="h-[300px] relative">
              <TrackMap />
              {totalLaps > 0 && (
                <div className="absolute top-2 left-2 bg-surface/90 border border-border rounded-lg px-2 py-1 z-10">
                  <div className="text-[8px] font-bold uppercase tracking-widest text-text-muted">Lap</div>
                  <div className="text-sm font-mono font-bold">{currentLap}<span className="text-text-muted text-[9px]">/{totalLaps}</span></div>
                </div>
              )}
            </div>
            <TelemetryPanel />
          </div>
        </div>
        <div className={mobileTab === "live" ? "block" : "hidden"}>
          <div className="space-y-1.5">
            <div className="h-[250px]"><RaceControlFeed /></div>
            {hasRadio && <div className="h-[200px]"><TeamRadioPlayer /></div>}
            <WeatherWidget />
          </div>
        </div>
      </div>

      <MobileTabBar active={mobileTab} onChange={setMobileTab} />
      {showHelp && <KeyboardHelpOverlay onClose={() => setShowHelp(false)} />}
    </div>
  );
}

export default function Home() {
  const { setMeeting, setSession, setIsLive } = useSessionStore();
  const {
    phase, loadProgress, loadLabel, loadSession, backToPicker,
    startReplay, pauseReplay, resumeReplay, stopReplay,
    isReplay, isPaused, replaySpeed, setReplaySpeed,
    currentLap, totalLaps,
  } = useLiveData();

  const handleSelect = useCallback(
    (meeting: Meeting, session: Session) => {
      setMeeting(meeting); setSession(session);
      const now = new Date();
      setIsLive(now >= new Date(session.date_start) && now <= new Date(session.date_end));
      loadSession(session.session_key);
    },
    [setMeeting, setSession, setIsLive, loadSession],
  );

  return (
    <ErrorBoundary>
      {phase === "picker" && <SessionPickerModal onSelect={handleSelect} />}
      {phase === "loading" && <LoadingScreen progress={loadProgress} label={loadLabel} />}
      {phase === "ready" && (
        <Dashboard
          onChangeSession={backToPicker}
          isReplay={isReplay} isPaused={isPaused} replaySpeed={replaySpeed}
          currentLap={currentLap} totalLaps={totalLaps}
          onStartReplay={startReplay} onPauseReplay={pauseReplay}
          onResumeReplay={resumeReplay} onStopReplay={stopReplay}
          onSetReplaySpeed={setReplaySpeed}
        />
      )}
    </ErrorBoundary>
  );
}

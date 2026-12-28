"use client";

import { useEffect, useState } from "react";
import { ChampionshipTable } from "@/components/championship/ChampionshipTable";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { HelpDialog } from "@/components/HelpDialog";
import { IconButton } from "@/components/icons";
import { LapComparison } from "@/components/laps/LapComparison";
import { Panel, Tabs } from "@/components/Panel";
import { PlaybackBar } from "@/components/playback/PlaybackBar";
import { RaceControlFeed } from "@/components/race-control/RaceControlFeed";
import { SessionPicker } from "@/components/session/SessionPicker";
import { TeamRadioPlayer } from "@/components/team-radio/TeamRadioPlayer";
import { TelemetryPanel } from "@/components/telemetry/TelemetryPanel";
import { TimingTower } from "@/components/timing-tower/TimingTower";
import { TireTimeline } from "@/components/tire-strategy/TireTimeline";
import { TrackMap } from "@/components/track-map/TrackMap";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { fetchLiveStatus, query } from "@/lib/openf1";
import { usePlayer } from "@/stores/player";
import { useUIStore } from "@/stores/uiStore";

type View = "timing" | "track" | "feeds";
const VIEWS: { id: View; label: string }[] = [
  { id: "timing", label: "Order" }, { id: "track", label: "Track" }, { id: "feeds", label: "Insights" },
];

function Header() {
  const { meeting, session, live, missing, liveError, close, time } = usePlayer();
  const setHelpOpen = useUIStore((s) => s.setHelpOpen);
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set("t", String(Math.round(time / 1000)));
    try {
      await navigator.clipboard.writeText(url.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", url.href);
    }
  };

  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-border bg-surface px-3 py-1.5">
      <h1 className="text-base font-black tracking-tight" aria-label="FormulaZero">F<span className="text-accent-text">0</span></h1>
      <p className="min-w-0 flex-1 truncate text-sm">
        <span className="font-semibold">{session?.session_name}</span>{" "}
        <span className="text-text-muted">{meeting?.meeting_name} {session?.year}</span>
        {live && <span className="ml-2 rounded bg-green-best px-1.5 py-0.5 text-xs font-bold text-background">Live</span>}
      </p>
      {(liveError || missing.length > 0) && (
        <p role="status" className="hidden max-w-[45ch] truncate text-xs text-yellow-normal md:block" title={liveError ?? undefined}>
          {liveError ?? `Not available: ${missing.join(", ")}`}
        </p>
      )}
      <IconButton icon={copied ? "check" : "link"} label={copied ? "Link copied" : "Copy link to this moment"} onClick={copyLink} />
      <IconButton icon="help" label="Keyboard shortcuts (?)" onClick={() => setHelpOpen(true)} className="max-md:hidden" />
      <button type="button" onClick={close} className="h-9 whitespace-nowrap rounded-md bg-surface-elevated px-3 text-xs font-semibold text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary">Change session</button>
    </header>
  );
}

function Dashboard() {
  useKeyboardShortcuts();
  const [view, setView] = useState<View>("track");
  const { insightTab, setInsightTab, feedTab, setFeedTab } = useUIStore();
  const isRace = usePlayer((s) => s.isRace);
  const on = (v: View) => (view === v ? "" : "max-lg:hidden");
  const tab = !isRace && insightTab === "championship" ? "tyres" : insightTab;

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Header />
      <main className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-1.5 lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:grid-rows-[minmax(260px,1fr)_auto_minmax(220px,0.7fr)] xl:grid-cols-[400px_minmax(0,1fr)_300px] xl:grid-rows-[minmax(280px,1.4fr)_minmax(220px,1fr)]">
        <div className={`min-h-0 max-lg:flex-1 lg:row-span-full ${on("timing")}`}><TimingTower /></div>
        <div className={`min-h-[300px] max-lg:flex-1 ${on("track")}`}><TrackMap /></div>
        <div className={`min-h-[270px] ${on("track")}`}><TelemetryPanel /></div>
        <div className={`grid min-h-0 gap-1.5 max-lg:flex-1 max-lg:auto-rows-[minmax(300px,1fr)] lg:grid-cols-2 xl:col-span-2 ${on("feeds")}`}>
          <Panel title={
            <Tabs label="Analysis" active={tab} onChange={setInsightTab}
              tabs={[{ id: "tyres", label: "Tyres" }, { id: "laps", label: "Lap times" }, ...(isRace ? [{ id: "championship" as const, label: "Championship" }] : [])]} />
          }>
            {tab === "tyres" ? <TireTimeline /> : tab === "laps" ? <LapComparison /> : <ChampionshipTable />}
          </Panel>
          <Panel title={
            <Tabs label="Messages" active={feedTab} onChange={setFeedTab}
              tabs={[{ id: "control", label: "Race control" }, { id: "radio", label: "Team radio" }]} />
          }>
            {feedTab === "control" && <RaceControlFeed />}
            <TeamRadioPlayer hidden={feedTab !== "radio"} />
          </Panel>
        </div>
      </main>
      <PlaybackBar />
      <nav aria-label="Views" className="flex shrink-0 border-t border-border bg-surface lg:hidden">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}
            className={`flex-1 border-t-2 py-3 text-sm font-semibold ${view === v.id ? "border-accent" : "border-transparent text-text-muted"}`}>{v.label}</button>
        ))}
      </nav>
      <HelpDialog />
    </div>
  );
}

function Loading() {
  const { progress, loadLabel, meeting, session, close } = usePlayer();
  const percent = Math.round(progress * 100);
  return (
    <main className="m-auto w-full max-w-sm px-6">
      <h1 className="text-xl font-semibold">{meeting?.meeting_name}</h1>
      <p className="mb-5 text-sm text-text-secondary">{session?.session_name} {session?.year}</p>
      <div role="progressbar" aria-label="Loading session" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-surface-hover">
        <div className="h-full origin-left bg-accent transition-transform duration-300" style={{ transform: `scaleX(${progress})` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-text-muted">
        <span>{loadLabel}</span>
        <button type="button" onClick={close} className="font-medium text-text-secondary underline-offset-4 hover:underline">Cancel</button>
      </div>
    </main>
  );
}

export default function Home() {
  const phase = usePlayer((s) => s.phase);
  const [restoring, setRestoring] = useState(true);

  // Deep links: ?session=<key>&t=<epoch seconds>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const key = Number(params.get("session"));
    const at = Number(params.get("t"));
    const restore = async () => {
      if (Number.isInteger(key) && key > 0) {
        try {
          const live = await fetchLiveStatus().catch(() => null);
          if (live?.live && live.session?.session_key === key) {
            const { meeting_key, circuit_key, circuit_short_name, country_name, date_start, date_end, year } = live.session;
            void usePlayer.getState().open({
              meeting_key, circuit_key, circuit_short_name, country_name, date_start, date_end, year, meeting_name: live.meetingName,
            }, live.session, "live");
            setRestoring(false);
            return;
          }
          const [session] = await query("sessions", { session_key: key });
          const [meeting] = session ? await query("meetings", { meeting_key: session.meeting_key }) : [];
          if (session && meeting) void usePlayer.getState().open(meeting, session, at > 0 ? at * 1000 : "start");
        } catch { /* fall through to the picker */ }
      }
      setRestoring(false);
    };
    void restore();
  }, []);

  if (restoring) return null;
  return (
    <ErrorBoundary>
      {phase === "picker" && <SessionPicker />}
      {phase === "loading" && <Loading />}
      {phase === "ready" && <Dashboard />}
    </ErrorBoundary>
  );
}

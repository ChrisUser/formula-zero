"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Bone } from "@/components/Skeleton";
import { formatCountdown } from "@/lib/formatters";
import { describeError, fetchLiveStatus, query, type LiveStatus } from "@/lib/openf1";
import { usePlayer } from "@/stores/player";
import type { Meeting, Session } from "@/types/f1";

const FIRST_SEASON = 2023;
interface Season { meetings: Meeting[]; sessions: Session[] }

const dates = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const shortName = (m: Meeting) => m.meeting_name.replace(/ Grand Prix$/, "");
/** The archive opens roughly half an hour after a session ends. */
const isArchived = (s: Session, now: number) => Date.parse(s.date_end) + 1_800_000 < now;

async function fetchSeason(year: number, signal: AbortSignal): Promise<Season> {
  const [meetings, sessions] = await Promise.all([query("meetings", { year }, signal), query("sessions", { year }, signal)]);
  const byDate = (a: { date_start: string }, b: { date_start: string }) => Date.parse(a.date_start) - Date.parse(b.date_start);
  return { meetings: meetings.toSorted(byDate), sessions: sessions.filter((s) => !s.is_cancelled).toSorted(byDate) };
}

export function SessionPicker() {
  const { open, error: openError } = usePlayer();
  const [now, setNow] = useState(() => Date.now());
  const thisYear = new Date(now).getUTCFullYear();
  const [year, setYear] = useState(thisYear);
  const [attempt, setAttempt] = useState(0);
  const [seasons, setSeasons] = useState<Record<number, Season>>({});
  const [failure, setFailure] = useState<{ year: number; message: string } | null>(null);
  const [meetingKey, setMeetingKey] = useState<number | null>(null);
  const [sessionKey, setSessionKey] = useState<number | null>(null);
  const season = seasons[year];
  const loaded = Boolean(season);
  const calendar = useRef<HTMLDivElement>(null);

  const [live, setLive] = useState<LiveStatus | null>(null);

  useEffect(() => {
    const refresh = () => {
      setNow(Date.now());
      fetchLiveStatus().then((status) => setLive(status.live ? status : null), () => {});
    };
    refresh();
    const id = setInterval(refresh, 20_000);
    return () => clearInterval(id);
  }, []);

  const followLive = () => {
    if (!live?.session) return;
    const s = live.session;
    const meeting: Meeting = {
      meeting_key: s.meeting_key, meeting_name: live.meetingName, circuit_key: s.circuit_key,
      circuit_short_name: s.circuit_short_name, country_name: s.country_name,
      date_start: s.date_start, date_end: s.date_end, year: s.year,
    };
    void open(meeting, s, "live");
  };

  useEffect(() => {
    if (loaded) return;
    const controller = new AbortController();
    fetchSeason(year, controller.signal).then(
      (data) => {
        setSeasons((all) => ({ ...all, [year]: data }));
        // In January the new season is still empty: start from last year's finale.
        const started = data.sessions.some((s) => isArchived(s, Date.now()));
        if (!started && year === new Date().getUTCFullYear() && year > FIRST_SEASON) setYear(year - 1);
      },
      (error) => { if (!controller.signal.aborted) setFailure({ year, message: describeError(error) }); },
    );
    return () => controller.abort();
  }, [year, loaded, attempt]);

  const latest = useMemo(() => season?.sessions.findLast((s) => isArchived(s, now)), [season, now]);
  const next = useMemo(
    () => Object.values(seasons).flatMap((s) => s.sessions).filter((s) => Date.parse(s.date_start) > now)
      .sort((a, b) => Date.parse(a.date_start) - Date.parse(b.date_start))[0],
    [seasons, now],
  );
  const meeting = season?.meetings.find((m) => m.meeting_key === (meetingKey ?? latest?.meeting_key));
  const sessions = season?.sessions.filter((s) => s.meeting_key === meeting?.meeting_key) ?? [];
  const available = sessions.filter((s) => isArchived(s, now));
  const session = available.find((s) => s.session_key === sessionKey) ?? available.at(-1);
  const selectedKey = meeting?.meeting_key;
  const failed = failure?.year === year && !loaded;

  // Bring the preselected event into view inside the scrolling calendar.
  useEffect(() => {
    const list = calendar.current;
    const item = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (list && item) list.scrollTop = item.offsetTop - list.offsetTop - list.clientHeight / 2 + item.clientHeight / 2;
  }, [selectedKey, loaded]);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-black tracking-tight">Formula<span className="text-accent-text">Zero</span></h1>
          <p className="mt-1 text-sm text-text-secondary">Replay any Formula 1 session with real car positions, or follow it live.</p>
        </div>
        {next && (
          <p className="text-xs text-text-muted">Next: {next.country_name} {next.session_name}, in {formatCountdown(Date.parse(next.date_start) - now)}</p>
        )}
      </header>

      {openError && <p role="alert" className="mb-4 rounded-lg border border-red-slow/50 bg-red-slow/10 px-4 py-3 text-sm">{openError}</p>}

      {live?.session && (
        <section aria-label="Live session" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent bg-surface p-4">
          <div>
            <p className="font-semibold">{live.meetingName}, {live.session.session_name}</p>
            <p className="text-sm text-text-secondary">{Date.parse(live.session.date_start) > now ? `Starts in ${formatCountdown(Date.parse(live.session.date_start) - now)}` : "On track now"}</p>
          </div>
          <button type="button" onClick={followLive} className="rounded-md bg-accent px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover">Follow live</button>
        </section>
      )}

      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <div role="group" aria-label="Season" className="flex overflow-x-auto border-b border-border">
          {Array.from({ length: thisYear - FIRST_SEASON + 1 }, (_, i) => FIRST_SEASON + i).map((y) => (
            <button key={y} type="button" aria-pressed={y === year}
              onClick={() => { setYear(y); setMeetingKey(null); setSessionKey(null); setFailure(null); }}
              className={`min-w-16 flex-1 border-b-2 py-3 text-sm font-semibold transition-colors ${y === year ? "border-accent bg-surface-elevated" : "border-transparent text-text-muted hover:text-text-primary"}`}
            >{y}</button>
          ))}
        </div>

        <div className="p-4">
          {failed ? (
            <div role="alert" className="py-10 text-center text-sm">
              <p className="mx-auto max-w-[50ch] text-text-secondary">{failure.message}</p>
              <button type="button" onClick={() => { setFailure(null); setAttempt((n) => n + 1); }} className="mt-4 rounded-md bg-surface-hover px-4 py-2 font-medium hover:bg-border">Try again</button>
            </div>
          ) : (
            <div ref={calendar} className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3" aria-busy={!season}>
              {!season && Array.from({ length: 12 }, (_, i) => <Bone key={i} className="h-[66px]" />)}
              {season?.meetings.map((m) => {
                const disabled = m.is_cancelled || Date.parse(m.date_start) > now;
                const active = m.meeting_key === meeting?.meeting_key;
                return (
                  <button key={m.meeting_key} type="button" disabled={disabled} aria-pressed={active}
                    onClick={() => { setMeetingKey(m.meeting_key); setSessionKey(null); }}
                    className={`rounded-md border px-3 py-2.5 text-left transition-colors ${active ? "border-accent bg-surface-hover" : "border-transparent bg-surface-elevated enabled:hover:bg-surface-hover"} disabled:cursor-not-allowed disabled:bg-transparent disabled:text-text-muted`}
                  >
                    <span className="block truncate text-sm font-semibold">{shortName(m)}</span>
                    <span className="text-[11px] text-text-muted">
                      {m.is_cancelled ? "Cancelled" : dates.formatRange(new Date(m.date_start), new Date(m.date_end))}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!season && !failed && (
          <div aria-hidden className="space-y-3 border-t border-border p-4">
            <Bone className="h-4 w-44" />
            <div className="flex gap-2">{Array.from({ length: 5 }, (_, i) => <Bone key={i} className="h-9 w-24" />)}</div>
            <div className="flex gap-2"><Bone className="h-11 flex-1" /><Bone className="h-11 flex-1" /></div>
          </div>
        )}

        {meeting && (
          <div className="border-t border-border p-4">
            <h2 className="mb-3 text-sm font-semibold">{meeting.meeting_name}</h2>
            <div role="group" aria-label="Session" className="mb-4 flex flex-wrap gap-2">
              {sessions.map((s) => (
                <button key={s.session_key} type="button" disabled={!isArchived(s, now)} aria-pressed={s === session} onClick={() => setSessionKey(s.session_key)}
                  className={`rounded-md border px-3.5 py-2 text-sm font-medium transition-colors ${s === session ? "border-accent bg-surface-hover" : "border-transparent bg-surface-elevated enabled:hover:bg-surface-hover"} disabled:text-text-muted`}
                >{s.session_name}</button>
              ))}
              {sessions.length === 0 && <p className="text-sm text-text-muted">No sessions are published for this event.</p>}
            </div>
            {session && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => open(meeting, session, "start")} className="flex-1 rounded-md bg-accent px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover">
                  Watch from the start
                </button>
                <button type="button" onClick={() => open(meeting, session, "end")} className="flex-1 rounded-md bg-surface-hover px-4 py-3 text-sm font-semibold transition-colors hover:bg-border">Go to the result</button>
              </div>
            )}
          </div>
        )}
      </div>
      <p className="mt-5 text-xs leading-relaxed text-text-muted">Unofficial project, not associated with Formula 1. Archive from OpenF1, live timing from Formula 1&rsquo;s public feed, circuit outlines from MultiViewer.</p>
    </main>
  );
}

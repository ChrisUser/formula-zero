"use client";

import { useEffect, useState, useCallback } from "react";
import { useSessionStore } from "@/stores/sessionStore";
import { fetchMeetings, fetchSessions, fetchDrivers } from "@/lib/openf1";
import type { Meeting, Session } from "@/types/f1";
import { SessionClock } from "./SessionClock";

export function SessionSelector() {
  const {
    currentMeeting,
    currentSession,
    meetings,
    sessions,
    isLive,
    setMeeting,
    setSession,
    setMeetings,
    setSessions,
    setIsLive,
  } = useSessionStore();

  const [sessionsWithData, setSessionsWithData] = useState<Set<number>>(
    new Set(),
  );
  const [loading, setLoading] = useState(true);

  const checkSessionData = useCallback(async (sessionList: Session[]) => {
    const available = new Set<number>();
    const checks = sessionList.map(async (s) => {
      try {
        const drivers = await fetchDrivers({ session_key: s.session_key });
        if (drivers.length > 0) available.add(s.session_key);
      } catch {
        // no data available
      }
    });
    await Promise.all(checks);
    setSessionsWithData(available);
    return available;
  }, []);

  // Load meetings on mount
  useEffect(() => {
    const currentYear = new Date().getFullYear();
    fetchMeetings({ year: currentYear })
      .then((data) => {
        const sorted = [...data].sort(
          (a, b) =>
            (b.meeting_key) - (a.meeting_key),
        );
        setMeetings(sorted);
        if (sorted.length > 0 && !currentMeeting) {
          setMeeting(sorted[0]);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Load sessions when meeting changes
  useEffect(() => {
    if (!currentMeeting) return;

    fetchSessions({ meeting_key: currentMeeting.meeting_key })
      .then(async (data) => {
        setSessions(data);
        const available = await checkSessionData(data);

        // Auto-select latest session with data
        if (!currentSession || currentSession.meeting_key !== currentMeeting.meeting_key) {
          const withData = data.filter((s) => available.has(s.session_key));
          if (withData.length > 0) {
            setSession(withData[withData.length - 1]);
          } else if (data.length > 0) {
            setSession(data[data.length - 1]);
          }
        }
      })
      .catch(console.error);
  }, [currentMeeting]); // eslint-disable-line react-hooks/exhaustive-deps

  // Check live status
  useEffect(() => {
    if (!currentSession) {
      setIsLive(false);
      return;
    }
    const check = () => {
      const now = new Date();
      const start = new Date(currentSession.date_start);
      const end = new Date(currentSession.date_end);
      setIsLive(now >= start && now <= end);
    };
    check();
    const interval = setInterval(check, 10000);
    return () => clearInterval(interval);
  }, [currentSession, setIsLive]);

  const handleMeetingChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const key = Number(e.target.value);
    const meeting = meetings.find((m) => m.meeting_key === key) || null;
    setMeeting(meeting);
    setSession(null);
  };

  const handleSessionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const key = Number(e.target.value);
    const session = sessions.find((s) => s.session_key === key) || null;
    setSession(session);
  };

  // Find next upcoming session for countdown
  const nextSession = sessions.find(
    (s) => new Date(s.date_start) > new Date(),
  );

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-text-secondary text-sm">
        Loading...
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <select
        value={currentMeeting?.meeting_key ?? ""}
        onChange={handleMeetingChange}
        className="bg-surface-elevated border border-border rounded px-2 py-1 text-sm text-text-primary outline-none focus:border-accent"
      >
        <option value="" disabled>
          Select GP
        </option>
        {meetings.map((m) => (
          <option key={m.meeting_key} value={m.meeting_key}>
            {m.meeting_name}
          </option>
        ))}
      </select>

      <select
        value={currentSession?.session_key ?? ""}
        onChange={handleSessionChange}
        className="bg-surface-elevated border border-border rounded px-2 py-1 text-sm text-text-primary outline-none focus:border-accent"
      >
        <option value="" disabled>
          Select Session
        </option>
        {sessions.map((s) => (
          <option
            key={s.session_key}
            value={s.session_key}
            disabled={!sessionsWithData.has(s.session_key)}
            className={
              sessionsWithData.has(s.session_key)
                ? ""
                : "text-text-secondary opacity-50"
            }
          >
            {s.session_name}
            {!sessionsWithData.has(s.session_key) ? " (no data)" : ""}
          </option>
        ))}
      </select>

      {isLive ? (
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500" />
          </span>
          <span className="text-green-500 text-xs font-bold uppercase">
            Live
          </span>
        </div>
      ) : nextSession ? (
        <SessionClock session={nextSession} mode="countdown" />
      ) : null}

      {currentSession && <SessionClock session={currentSession} mode="status" />}
    </div>
  );
}

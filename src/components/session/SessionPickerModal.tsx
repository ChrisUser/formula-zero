"use client";

import { useEffect, useState } from "react";
import { fetchMeetings, fetchSessions } from "@/lib/openf1";
import type { Meeting, Session } from "@/types/f1";

interface Props {
  onSelect: (meeting: Meeting, session: Session) => void;
}

function formatDateRange(start: string, end: string): string {
  const s = new Date(start);
  const e = new Date(end);
  const monthFmt = new Intl.DateTimeFormat("en", { month: "short" });
  const sDay = s.getUTCDate();
  const eDay = e.getUTCDate();
  const sMonth = monthFmt.format(s);
  const eMonth = monthFmt.format(e);

  if (sMonth === eMonth) {
    return `${sDay}-${eDay} ${sMonth}`;
  }
  return `${sDay} ${sMonth} - ${eDay} ${eMonth}`;
}

export function SessionPickerModal({ onSelect }: Props) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [loadingMeetings, setLoadingMeetings] = useState(true);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [year, setYear] = useState(new Date().getFullYear());

  const now = Date.now();

  useEffect(() => {
    setLoadingMeetings(true);
    setSelectedMeeting(null);
    setSelectedSession(null);
    setSessions([]);
    fetchMeetings({ year })
      .then((data) => {
        // Chronological order (earliest first)
        const sorted = [...data].sort(
          (a, b) => new Date(a.date_start).getTime() - new Date(b.date_start).getTime(),
        );
        setMeetings(sorted);
      })
      .catch(console.error)
      .finally(() => setLoadingMeetings(false));
  }, [year]);

  useEffect(() => {
    if (!selectedMeeting) {
      setSessions([]);
      return;
    }
    setLoadingSessions(true);
    setSelectedSession(null);
    fetchSessions({ meeting_key: selectedMeeting.meeting_key })
      .then(setSessions)
      .catch(console.error)
      .finally(() => setLoadingSessions(false));
  }, [selectedMeeting]);

  const canConfirm = selectedMeeting && selectedSession;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background overflow-y-auto py-8">
      <div className="w-full max-w-2xl mx-4 animate-[fadeIn_400ms_ease-out]">
        {/* Logo */}
        <div className="text-center mb-10">
          <h1 className="text-5xl font-black tracking-tight mb-2">
            Formula<span className="text-accent">Zero</span>
          </h1>
          <p className="text-sm text-text-secondary">
            Real-time F1 race dashboard
          </p>
        </div>

        <div className="bg-surface rounded-xl border border-border overflow-hidden">
          {/* Year tabs */}
          <div className="flex border-b border-border">
            {[2024, 2025, 2026].map((y) => (
              <button
                key={y}
                onClick={() => setYear(y)}
                className={`flex-1 py-3 text-sm font-bold tracking-wider transition-all ${
                  year === y
                    ? "text-text-primary bg-surface-elevated border-b-2 border-accent"
                    : "text-text-muted hover:text-text-secondary"
                }`}
              >
                {y}
              </button>
            ))}
          </div>

          {/* Grand Prix grid */}
          <div className="p-4">
            <label className="block text-[10px] font-bold uppercase tracking-widest text-text-muted mb-3">
              Select Grand Prix
            </label>
            {loadingMeetings ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[72px] bg-surface-elevated rounded-lg animate-pulse"
                    style={{ animationDelay: `${i * 80}ms` }}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-80 overflow-y-auto pr-1">
                {meetings.map((m, i) => {
                  const isActive =
                    selectedMeeting?.meeting_key === m.meeting_key;
                  const isFuture = new Date(m.date_start).getTime() > now;
                  const dateStr = formatDateRange(m.date_start, m.date_end);

                  return (
                    <button
                      key={m.meeting_key}
                      onClick={() => !isFuture && setSelectedMeeting(m)}
                      disabled={isFuture}
                      className={`text-left p-3 rounded-lg transition-all duration-150 animate-[fadeIn_300ms_ease-out] ${
                        isFuture
                          ? "bg-surface-elevated/50 border border-transparent opacity-40 cursor-not-allowed"
                          : isActive
                            ? "bg-accent/10 border-accent/50 border ring-1 ring-accent/20"
                            : "bg-surface-elevated border border-transparent hover:border-border hover:bg-surface-hover cursor-pointer"
                      }`}
                      style={{ animationDelay: `${i * 30}ms` }}
                    >
                      <div
                        className={`text-sm font-bold leading-tight mb-0.5 ${
                          isActive
                            ? "text-accent"
                            : isFuture
                              ? "text-text-muted"
                              : "text-text-primary"
                        }`}
                      >
                        {m.meeting_name
                          .replace(" Grand Prix", "")
                          .replace(" GP", "")}
                      </div>
                      <div className="text-[10px] text-text-muted leading-tight">
                        {m.country_name}
                      </div>
                      <div className="text-[9px] text-text-muted mt-1 font-mono">
                        {dateStr}
                        {isFuture && (
                          <span className="ml-1 text-text-muted/60">
                            (upcoming)
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Session buttons */}
          {selectedMeeting && (
            <div className="px-4 pb-4">
              <label className="block text-[10px] font-bold uppercase tracking-widest text-text-muted mb-3">
                Select Session
              </label>
              {loadingSessions ? (
                <div className="flex gap-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-10 w-24 bg-surface-elevated rounded-lg animate-pulse"
                    />
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 animate-[fadeIn_200ms_ease-out]">
                  {sessions.map((s) => {
                    const isActive =
                      selectedSession?.session_key === s.session_key;
                    return (
                      <button
                        key={s.session_key}
                        onClick={() => setSelectedSession(s)}
                        className={`px-5 py-2.5 rounded-lg text-sm font-bold transition-all duration-150 ${
                          isActive
                            ? "bg-accent text-white shadow-lg shadow-accent/25"
                            : "bg-surface-elevated text-text-primary hover:bg-surface-hover"
                        }`}
                      >
                        {s.session_name}
                      </button>
                    );
                  })}
                  {sessions.length === 0 && (
                    <p className="text-xs text-text-muted">
                      No sessions available
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Confirm bar */}
          <div className="p-4 bg-surface-elevated border-t border-border">
            <button
              disabled={!canConfirm}
              onClick={() => {
                if (selectedMeeting && selectedSession) {
                  onSelect(selectedMeeting, selectedSession);
                }
              }}
              className={`w-full py-3.5 rounded-lg text-sm font-bold uppercase tracking-wider transition-all duration-200 ${
                canConfirm
                  ? "bg-accent text-white hover:bg-red-700 shadow-lg shadow-accent/20 cursor-pointer"
                  : "bg-border text-text-muted cursor-not-allowed"
              }`}
            >
              {canConfirm
                ? `Load ${selectedMeeting!.meeting_name.replace(" Grand Prix", " GP")} \u2014 ${selectedSession!.session_name}`
                : "Select a Grand Prix and session"}
            </button>
          </div>
        </div>

        <p className="text-center text-[10px] text-text-muted mt-6">
          Powered by OpenF1 API
        </p>
      </div>
    </div>
  );
}

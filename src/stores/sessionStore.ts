import { create } from "zustand";
import type { Meeting, Session } from "@/types/f1";

interface SessionState {
  currentMeeting: Meeting | null;
  currentSession: Session | null;
  meetings: Meeting[];
  sessions: Session[];
  isLive: boolean;

  setMeeting: (meeting: Meeting | null) => void;
  setSession: (session: Session | null) => void;
  setMeetings: (meetings: Meeting[]) => void;
  setSessions: (sessions: Session[]) => void;
  setIsLive: (isLive: boolean) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  currentMeeting: null,
  currentSession: null,
  meetings: [],
  sessions: [],
  isLive: false,

  setMeeting: (meeting) => set({ currentMeeting: meeting }),
  setSession: (session) => set({ currentSession: session }),
  setMeetings: (meetings) => set({ meetings }),
  setSessions: (sessions) => set({ sessions }),
  setIsLive: (isLive) => set({ isLive }),
}));

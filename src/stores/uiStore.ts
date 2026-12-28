import { create } from "zustand";

export type InsightTab = "tyres" | "laps" | "championship";
export type FeedTab = "control" | "radio";

interface UIState {
  selectedDriverNumber: number | null;
  /** Second driver in the lap comparison; null follows the car ahead. */
  compareDriverNumber: number | null;
  gapMode: "leader" | "interval";
  trackLabelsVisible: boolean;
  insightTab: InsightTab;
  feedTab: FeedTab;
  helpOpen: boolean;

  selectDriver: (driverNumber: number | null) => void;
  compareWith: (driverNumber: number | null) => void;
  toggleGapMode: () => void;
  toggleTrackLabels: () => void;
  setInsightTab: (tab: InsightTab) => void;
  setFeedTab: (tab: FeedTab) => void;
  setHelpOpen: (open: boolean) => void;
}

export const useUIStore = create<UIState>()((set) => ({
  selectedDriverNumber: null,
  compareDriverNumber: null,
  gapMode: "leader",
  trackLabelsVisible: true,
  insightTab: "tyres",
  feedTab: "control",
  helpOpen: false,

  selectDriver: (selectedDriverNumber) => set({ selectedDriverNumber }),
  compareWith: (compareDriverNumber) => set({ compareDriverNumber }),
  toggleGapMode: () => set((s) => ({ gapMode: s.gapMode === "leader" ? "interval" : "leader" })),
  toggleTrackLabels: () => set((s) => ({ trackLabelsVisible: !s.trackLabelsVisible })),
  setInsightTab: (insightTab) => set({ insightTab }),
  setFeedTab: (feedTab) => set({ feedTab }),
  setHelpOpen: (helpOpen) => set({ helpOpen }),
}));

import { create } from "zustand";

interface UIState {
  selectedDriverNumber: number | null;
  gapMode: "leader" | "interval";
  trackLabelsVisible: boolean;
  tireStrategyExpanded: boolean;

  selectDriver: (driverNumber: number | null) => void;
  toggleGapMode: () => void;
  toggleTrackLabels: () => void;
  toggleTireStrategy: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  selectedDriverNumber: null,
  gapMode: "leader",
  trackLabelsVisible: true,
  tireStrategyExpanded: false,

  selectDriver: (driverNumber) =>
    set({ selectedDriverNumber: driverNumber }),
  toggleGapMode: () =>
    set((state) => ({
      gapMode: state.gapMode === "leader" ? "interval" : "leader",
    })),
  toggleTrackLabels: () =>
    set((state) => ({ trackLabelsVisible: !state.trackLabelsVisible })),
  toggleTireStrategy: () =>
    set((state) => ({ tireStrategyExpanded: !state.tireStrategyExpanded })),
}));

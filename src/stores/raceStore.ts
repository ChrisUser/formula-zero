import { create } from "zustand";
import type {
  Driver,
  Position,
  Interval,
  Lap,
  CarLocation,
  CarData,
  Stint,
  PitStop,
  Weather,
  RaceControlMessage,
  TeamRadio,
} from "@/types/f1";

interface Point {
  x: number;
  y: number;
}

interface RaceState {
  drivers: Map<number, Driver>;
  positions: Map<number, Position>;
  intervals: Map<number, Interval>;
  laps: Map<number, Lap[]>;
  locations: Map<number, CarLocation>;
  trackOutlinePoints: Array<{ x: number; y: number }>;
  carData: Map<number, CarData>;
  stints: Map<number, Stint[]>;
  pitStops: Map<number, PitStop[]>;
  weather: Weather | null;
  raceControlMessages: RaceControlMessage[];
  teamRadios: TeamRadio[];

  /** Rotated track outline from MultiViewer API */
  mvTrackPoints: Point[];
  mvTrackLoaded: boolean;
  /** All 20 drivers' computed positions on the track */
  driverTrackPositions: Map<number, Point>;

  updateDrivers: (drivers: Driver[]) => void;
  updatePositions: (positions: Position[]) => void;
  updateIntervals: (intervals: Interval[]) => void;
  updateLaps: (laps: Lap[]) => void;
  updateLocations: (locations: CarLocation[]) => void;
  updateCarData: (data: CarData[]) => void;
  updateStints: (stints: Stint[]) => void;
  updatePitStops: (stops: PitStop[]) => void;
  updateWeather: (weather: Weather) => void;
  addRaceControlMessage: (msg: RaceControlMessage) => void;
  setRaceControlMessages: (msgs: RaceControlMessage[]) => void;
  addTeamRadio: (radio: TeamRadio) => void;
  setTeamRadios: (radios: TeamRadio[]) => void;
  setMvTrack: (points: Point[]) => void;
  updateDriverTrackPositions: (positions: Map<number, Point>) => void;
  reset: () => void;
}

const initialState = {
  drivers: new Map<number, Driver>(),
  positions: new Map<number, Position>(),
  intervals: new Map<number, Interval>(),
  laps: new Map<number, Lap[]>(),
  locations: new Map<number, CarLocation>(),
  trackOutlinePoints: [] as Array<{ x: number; y: number }>,
  carData: new Map<number, CarData>(),
  stints: new Map<number, Stint[]>(),
  pitStops: new Map<number, PitStop[]>(),
  weather: null as Weather | null,
  raceControlMessages: [] as RaceControlMessage[],
  teamRadios: [] as TeamRadio[],
  mvTrackPoints: [] as Point[],
  mvTrackLoaded: false,
  driverTrackPositions: new Map<number, Point>(),
};

export const useRaceStore = create<RaceState>((set) => ({
  ...initialState,

  updateDrivers: (drivers) =>
    set((state) => {
      const map = new Map(state.drivers);
      for (const d of drivers) map.set(d.driver_number, d);
      return { drivers: map };
    }),

  updatePositions: (positions) =>
    set((state) => {
      const map = new Map(state.positions);
      for (const p of positions) map.set(p.driver_number, p);
      return { positions: map };
    }),

  updateIntervals: (intervals) =>
    set((state) => {
      const map = new Map(state.intervals);
      for (const i of intervals) map.set(i.driver_number, i);
      return { intervals: map };
    }),

  updateLaps: (laps) =>
    set((state) => {
      const map = new Map(state.laps);
      for (const lap of laps) {
        const existing = map.get(lap.driver_number) || [];
        const idx = existing.findIndex(
          (l) => l.lap_number === lap.lap_number,
        );
        if (idx >= 0) {
          existing[idx] = lap;
        } else {
          existing.push(lap);
        }
        map.set(lap.driver_number, [...existing]);
      }
      return { laps: map };
    }),

  updateLocations: (locations) =>
    set((state) => {
      const map = new Map(state.locations);
      // Build track outline from all non-zero points
      const outline: Array<{ x: number; y: number }> = [
        ...state.trackOutlinePoints,
      ];
      for (const loc of locations) {
        map.set(loc.driver_number, loc);
        if (loc.x !== 0 || loc.y !== 0) {
          outline.push({ x: loc.x, y: loc.y });
        }
      }
      return { locations: map, trackOutlinePoints: outline };
    }),

  updateCarData: (data) =>
    set((state) => {
      const map = new Map(state.carData);
      for (const d of data) map.set(d.driver_number, d);
      return { carData: map };
    }),

  updateStints: (stints) =>
    set((state) => {
      const map = new Map(state.stints);
      for (const s of stints) {
        const existing = map.get(s.driver_number) || [];
        const idx = existing.findIndex(
          (e) => e.stint_number === s.stint_number,
        );
        if (idx >= 0) {
          existing[idx] = s;
        } else {
          existing.push(s);
        }
        map.set(s.driver_number, [...existing]);
      }
      return { stints: map };
    }),

  updatePitStops: (stops) =>
    set((state) => {
      const map = new Map(state.pitStops);
      for (const s of stops) {
        const existing = map.get(s.driver_number) || [];
        const idx = existing.findIndex(
          (e) => e.lap_number === s.lap_number,
        );
        if (idx >= 0) {
          existing[idx] = s;
        } else {
          existing.push(s);
        }
        map.set(s.driver_number, [...existing]);
      }
      return { pitStops: map };
    }),

  updateWeather: (weather) => set({ weather }),

  addRaceControlMessage: (msg) =>
    set((state) => ({
      raceControlMessages: [...state.raceControlMessages, msg],
    })),

  setRaceControlMessages: (msgs) => set({ raceControlMessages: msgs }),

  addTeamRadio: (radio) =>
    set((state) => ({
      teamRadios: [...state.teamRadios, radio],
    })),

  setTeamRadios: (radios) => set({ teamRadios: radios }),

  setMvTrack: (points) =>
    set({ mvTrackPoints: points, mvTrackLoaded: true }),

  updateDriverTrackPositions: (positions) =>
    set({ driverTrackPositions: positions }),

  reset: () => set({ ...initialState }),
}));

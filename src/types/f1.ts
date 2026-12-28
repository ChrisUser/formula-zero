export interface MultiViewerTrackData {
  x: number[];
  y: number[];
  rotation: number;
  corners?: { number: number; letter?: string; angle: number; trackPosition: { x: number; y: number } }[];
}

export interface Driver {
  meeting_key: number;
  session_key: number;
  driver_number: number;
  broadcast_name: string;
  full_name: string;
  name_acronym: string;
  team_name: string;
  /** Hex color without # prefix */
  team_colour: string;
  headshot_url: string;
  first_name: string;
  last_name: string;
  country_code: string | null;
}

export interface CarLocation {
  driver_number: number;
  x: number;
  y: number;
  /** Track elevation */
  z: number;
  date: string;
}

export interface CarData {
  driver_number: number;
  speed: number;
  rpm: number;
  /** 0=neutral, 1-8=gear */
  n_gear: number;
  /** 0-100 percentage */
  throttle: number;
  /** 0-100 percentage */
  brake: number;
  /**
   * DRS state:
   * 0-1 = off
   * 8 = eligible
   * 10-14 = active/open
   * null from 2026, when active aero replaced DRS
   */
  drs: number | null;
  date: string;
}

export interface Position {
  driver_number: number;
  position: number;
  date: string;
}

export interface Interval {
  driver_number: number;
  /** Seconds, or text such as "+1 LAP" */
  gap_to_leader: number | string | null;
  interval: number | string | null;
  date: string;
}

export interface Lap {
  driver_number: number;
  lap_number: number;
  date_start: string;
  lap_duration: number | null;
  duration_sector_1: number | null;
  duration_sector_2: number | null;
  duration_sector_3: number | null;
  /** Speed trap 1 */
  i1_speed: number | null;
  /** Speed trap 2 */
  i2_speed: number | null;
  /** Finish line speed trap */
  st_speed: number | null;
  is_pit_out_lap: boolean;
  /**
   * Mini-sector status codes:
   * 0=unknown (gray), 2048=yellow, 2049=green, 2051=purple, 2064=red (pit/slow)
   */
  segments_sector_1: (number | null)[];
  segments_sector_2: (number | null)[];
  segments_sector_3: (number | null)[];
}

export interface Stint {
  driver_number: number;
  compound: "SOFT" | "MEDIUM" | "HARD" | "INTERMEDIATE" | "WET";
  lap_start: number;
  lap_end: number;
  stint_number: number;
  tyre_age_at_start: number;
}

export interface PitStop {
  driver_number: number;
  lap_number: number;
  /** Time in the pit lane, in seconds */
  lane_duration: number | null;
  /** Time stationary, in seconds (from the 2024 US GP onwards) */
  stop_duration: number | null;
  date: string;
}

export interface Weather {
  air_temperature: number;
  track_temperature: number;
  humidity: number;
  pressure: number;
  /** 0=dry, 1=rain */
  rainfall: number;
  /** Degrees (0-360) */
  wind_direction: number;
  /** Speed in m/s */
  wind_speed: number;
  date: string;
}

export interface RaceControlMessage {
  category: string;
  flag: string | null;
  message: string;
  scope: string | null;
  sector: number | null;
  driver_number: number | null;
  lap_number: number | null;
  date: string;
}

export interface TeamRadio {
  driver_number: number;
  recording_url: string;
  date: string;
}

export interface Session {
  session_key: number;
  session_name: string;
  session_type: string;
  date_start: string;
  date_end: string;
  circuit_key: number;
  circuit_short_name: string;
  country_name: string;
  year: number;
  meeting_key: number;
  is_cancelled?: boolean;
}

export interface Meeting {
  meeting_key: number;
  meeting_name: string;
  circuit_key: number;
  circuit_short_name: string;
  country_name: string;
  date_start: string;
  date_end: string;
  year: number;
  is_cancelled?: boolean;
}

export interface SessionResult {
  position: number | null;
  driver_number: number;
  number_of_laps: number | null;
  /** One value per qualifying segment in qualifying sessions */
  gap_to_leader?: number | string | null | (number | null)[];
  points?: number;
  dnf: boolean;
  dns: boolean;
  dsq: boolean;
}

export interface ChampionshipDriver {
  driver_number: number;
  position_start: number | null;
  position_current: number;
  points_start: number | null;
  points_current: number;
}

export interface ChampionshipTeam {
  team_name: string;
  position_start: number | null;
  position_current: number;
  points_start: number | null;
  points_current: number;
}

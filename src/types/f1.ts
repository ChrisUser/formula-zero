export type SessionKey = number | "latest";

export interface MultiViewerTrackData {
  x: number[];
  y: number[];
  rotation: number;
}

export type OpenF1Response<T> = T[];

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
   */
  drs: number;
  date: string;
}

export interface Position {
  driver_number: number;
  position: number;
  date: string;
}

export interface Interval {
  driver_number: number;
  gap_to_leader: number | null;
  interval: number | null;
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
  segments_sector_1: number[];
  segments_sector_2: number[];
  segments_sector_3: number[];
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
  /** Duration in seconds */
  pit_duration: number;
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
}

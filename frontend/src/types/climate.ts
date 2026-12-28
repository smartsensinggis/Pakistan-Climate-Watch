
export type ClimateVariable =
  | "temperature_2m_mean"
  | "temperature_2m_max"
  | "temperature_2m_min"
  | "precipitation_sum";

export type ClimateFrequency = "daily" | "monthly";

export type ClimateLocation = {
  name: string;
  latitude: number;
  longitude: number;
  country?: string | null;
  admin1?: string | null;
  timezone?: string | null;
  elevation?: number | null;
};

export type ClimateAnomalyPoint = {
  date: string;
  value: number;
  normal: number;
  anomaly: number;
  percent_anomaly?: number | null;
  rank?: number | null;
  percentile?: number | null;
  is_provisional?: boolean;
};

export type ClimateMonthlyNormal = {
  month: number;
  value: number;
  sample_years: number;
};

export type ClimateAnalysisRequest = {
  location_name: string;
  latitude: number;
  longitude: number;
  variable: ClimateVariable;
  frequency: ClimateFrequency;
  start_date: string;
  end_date: string;
  normal_start_year: number;
  normal_end_year: number;
};

export type ClimateAnalysisResponse = {
  location: ClimateLocation;
  variable: ClimateVariable;
  frequency: ClimateFrequency;
  unit: string;
  requested_start_date: string;
  requested_end_date: string;
  actual_start_date: string;
  actual_end_date: string;
  normal_start_year: number;
  normal_end_year: number;
  source: string;
  model: string;
  attribution: string;
  points: ClimateAnomalyPoint[];
  monthly_normals: ClimateMonthlyNormal[];
};

export type CurrentConditions = {
  location: ClimateLocation;
  valid_at: string;
  temperature_c?: number | null;
  precipitation_mm?: number | null;
  relative_humidity_percent?: number | null;
  wind_speed_kmh?: number | null;
  source: string;
  model: string;
  attribution: string;
};

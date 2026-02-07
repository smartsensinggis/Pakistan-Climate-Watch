export type VariableOption = {
  id: string;
  name: string;
  unit: string;
  source: string;
  frequency?: string[];
  category?: string;
  status?: string;
  data_path?: string | null;
};

export type ProvinceOption = {
  province_id: string;
  province_name: string;
};

export type DistrictOption = {
  district_id: string;
  district_name: string;
  province_id: string;
  // Phase 1 dual-ID: GAUL numeric code as string (may be null/undefined for unmapped districts).
  data_id?: string | null;
};

export type ExploreOptions = {
  variables: VariableOption[];
  indices: ClimateIndexOption[];
  provinces: ProvinceOption[];
  districts: DistrictOption[];
};

export type ClimateIndexOption = {
  id: string;
  name: string;
  unit?: string;
  description?: string;
  category?: string;
};

export type TimeSeriesPoint = {
  date: string;
  value: number;
};

export type ClimatologyPoint = {
  period_key: string; // MM-DD for daily, MM for monthly
  mean: number;
  std?: number | null;
  min?: number | null;
  max?: number | null;
};

export type MovingAveragePoint = {
  date: string;
  value: number;
};

export type TimeSeriesRequest = {
  district_id: string;
  // Optional Phase 1 dual-ID: use for legacy Parquet/GAUL-based queries while UI stays local.
  data_id?: string | null;
  variable_id: string;
  start_date?: string;
  end_date?: string;
  // Enhanced options
  include_climatology?: boolean;
  include_moving_average?: boolean;
  moving_average_window?: number; // 3-90, default 7
};

export type TimeSeriesResponse = {
  district_id: string;
  variable_id: string;
  points: TimeSeriesPoint[];
  // Enhanced response fields
  climatology?: ClimatologyPoint[] | null;
  moving_average?: MovingAveragePoint[] | null;
  moving_average_window?: number | null;
  baseline_period?: string | null;
};

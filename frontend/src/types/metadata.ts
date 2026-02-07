export type DatasetFreshness = {
  id: string;
  title: string;
  source: string;
  frequency: string;
  latest_date?: string;
  days_since_update?: number;
  row_count: number;
};

export type FreshnessResponse = {
  generated_at: string;
  datasets: DatasetFreshness[];
};


import { apiClient } from "./apiClient";
import { ENDPOINTS } from "../config/apiConfig";
import type {
  ExploreOptions,
  TimeSeriesPoint,
  TimeSeriesRequest,
  TimeSeriesResponse,
} from "../types/timeseries";

const toIsoDate = (value?: string) =>
  value ? value.split("T")[0] : undefined;

export async function fetchExploreOptions(): Promise<ExploreOptions> {
  const response = await apiClient.get(ENDPOINTS.explore.options);
  return response.data;
}

/**
 * Fetch time series data for a district/variable.
 * Returns just the points array for backward compatibility.
 */
export async function fetchTimeSeries(
  payload: TimeSeriesRequest,
): Promise<TimeSeriesPoint[]> {
  const response = await apiClient.post(ENDPOINTS.explore.timeseries, {
    ...payload,
    start_date: toIsoDate(payload.start_date),
    end_date: toIsoDate(payload.end_date),
  });
  return response.data.points ?? [];
}

/**
 * Fetch enhanced time series data with optional climatology and moving average.
 * Returns the full response object including climatology and moving average data.
 */
export async function fetchTimeSeriesEnhanced(
  payload: TimeSeriesRequest,
): Promise<TimeSeriesResponse> {
  const response = await apiClient.post(ENDPOINTS.explore.timeseries, {
    ...payload,
    start_date: toIsoDate(payload.start_date),
    end_date: toIsoDate(payload.end_date),
    include_climatology: payload.include_climatology ?? false,
    include_moving_average: payload.include_moving_average ?? false,
    moving_average_window: payload.moving_average_window ?? 7,
  });
  return response.data;
}

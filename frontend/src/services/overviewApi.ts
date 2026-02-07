import { apiClient } from "./apiClient";
import { ENDPOINTS } from "../config/apiConfig";

export type AlertBucket = {
  severity: "critical" | "high" | "watch";
  count: number;
  types: string[];
};

export type AlertsSummary = {
  critical: AlertBucket;
  high: AlertBucket;
  watch: AlertBucket;
  normal: number;
};

export type DistrictAlert = {
  district_id: string;
  name: string;
  alert_level: "critical" | "high" | "watch" | "normal";
  alert_type?: string;
  key_metric?: string;
};

export type ChangeMetric = {
  change: number;
  comparison: string;
  unit?: string;
};

export type BiggestChange = {
  district: string;
  variable: string;
  change: number;
  from_value: number;
  to_value: number;
};

export type ChangesSummary = {
  temperature: ChangeMetric;
  rainfall: ChangeMetric;
  alerts: ChangeMetric;
  biggest_change: BiggestChange;
  latest_temperature_date?: string;
  latest_rainfall_date?: string;
  alerts_reference_date?: string;
  temperature_month_mean?: number;
  rainfall_month_total?: number;
};

export type AIBrief = {
  narrative: string;
  generated_at: string;
  severity: string;
  primary_issue: string;
  affected_population: number;
  recommendations: string[];
};

type RequestConfig = {
  params?: {
    target_date?: string;
  };
};

const normalizeDate = (value?: string) =>
  value ? new Date(value).toISOString().split("T")[0] : undefined;

const buildConfig = (targetDate?: string): RequestConfig => {
  const normalized = normalizeDate(targetDate);
  return normalized ? { params: { target_date: normalized } } : {};
};

function handle404<T>(variableLabel: string, error: any, emptyPayload: T): T {
  if (error?.response?.status === 404) {
    return emptyPayload;
  }
  throw error;
}

export async function fetchAlertsSummary(targetDate?: string) {
  try {
    const response = await apiClient.get<AlertsSummary>(
      ENDPOINTS.overview.alertsSummary,
      buildConfig(targetDate),
    );
    return response.data;
  } catch (error: any) {
    return handle404<AlertsSummary>(
      "alerts",
      error,
      {
        critical: { severity: "critical", count: 0, types: [] },
        high: { severity: "high", count: 0, types: [] },
        watch: { severity: "watch", count: 0, types: [] },
        normal: 0,
      },
    );
  }
}

export async function fetchDistrictAlerts(targetDate?: string) {
  try {
    const response = await apiClient.get<{ districts: DistrictAlert[] }>(
      ENDPOINTS.overview.districtAlerts,
      buildConfig(targetDate),
    );
    return response.data;
  } catch (error: any) {
    return handle404<{ districts: DistrictAlert[] }>("district alerts", error, { districts: [] });
  }
}

export async function fetchChanges(targetDate?: string) {
  try {
    const response = await apiClient.get<ChangesSummary>(
      ENDPOINTS.overview.changes24h,
      buildConfig(targetDate),
    );
    return response.data;
  } catch (error: any) {
    return handle404<ChangesSummary>(
      "changes",
      error,
      {
        temperature: { change: 0, comparison: "yesterday" },
        rainfall: { change: 0, comparison: "yesterday" },
        alerts: { change: 0, comparison: "yesterday" },
        biggest_change: {
          district: "",
          variable: "",
          change: 0,
          from_value: 0,
          to_value: 0,
        },
      },
    );
  }
}

export async function fetchAIBrief(targetDate?: string) {
  try {
    const response = await apiClient.get<AIBrief>(
      ENDPOINTS.overview.aiBrief,
      buildConfig(targetDate),
    );
    return response.data;
  } catch (error: any) {
    return handle404<AIBrief | null>("ai brief", error, null);
  }
}


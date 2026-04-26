import { useEffect, useMemo, useState } from "react";
import { formatISO, subDays } from "date-fns";
import { fetchTimeSeries } from "../services/exploreApi";
import type { TimeSeriesPoint } from "../types/timeseries";

const iso = (date: Date) => formatISO(date, { representation: "date" });

export type DistrictOverviewVariable =
  | "temp_mean"
  | "precipitation"
  | "ndvi"
  | "vci"
  | "spi3"
  | "spi6"
  | "spi12"
  | "spei6"
  | "relative_humidity";

export type DistrictOverviewData = {
  series: Record<DistrictOverviewVariable, TimeSeriesPoint[]>;
  loading: boolean;
  error?: string;
  /** Variables that returned no data (404). Shown as info, not an error, when some data loaded. */
  missingVariables?: string[];
  perVariableError: Partial<Record<DistrictOverviewVariable, string>>;
  range: { start: string; end: string };
};

const DEFAULT_SERIES: Record<DistrictOverviewVariable, TimeSeriesPoint[]> = {
  temp_mean: [],
  precipitation: [],
  ndvi: [],
  vci: [],
  spi3: [],
  spi6: [],
  spi12: [],
  spei6: [],
  relative_humidity: [],
};

const sanitizeAndSort = (points: TimeSeriesPoint[] | undefined): TimeSeriesPoint[] => {
  if (!points?.length) return [];
  return points
    .filter((p) => Boolean(p?.date) && Number.isFinite(p?.value as number))
    .sort((a, b) => a.date.localeCompare(b.date));
};

export function useDistrictOverviewData(
  districtId: string | undefined,
  dataId?: string | null,
  latestByVariable?: Partial<Record<DistrictOverviewVariable, string>>,
): DistrictOverviewData {
  const [series, setSeries] = useState(DEFAULT_SERIES);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [missingVariables, setMissingVariables] = useState<string[]>([]);
  const [perVariableError, setPerVariableError] = useState<
    Partial<Record<DistrictOverviewVariable, string>>
  >({});

  const range = useMemo(() => {
    // This is a UI-only summary range; actual fetch ranges are variable-specific below.
    const end = new Date();
    const start = subDays(end, 1095); // 3 years
    return { start: iso(start), end: iso(end) };
  }, []);

  const getRangeFor = (variableId: DistrictOverviewVariable) => {
    const today = new Date();
    const latestRaw = latestByVariable?.[variableId];
    const latestDate = latestRaw ? new Date(latestRaw) : undefined;
    const end =
      latestDate && !Number.isNaN(latestDate.getTime()) && latestDate < today
        ? latestDate
        : today;
    const lookbackDays =
      variableId === "ndvi" || variableId === "vci" || variableId.startsWith("spi") || variableId.startsWith("spei")
        ? 1095
        : 365;
    const start = subDays(end, lookbackDays);
    return { start: iso(start), end: iso(end) };
  };

  useEffect(() => {
    let cancelled = false;
    if (!districtId) {
      setSeries(DEFAULT_SERIES);
      setError(undefined);
      setMissingVariables([]);
      setPerVariableError({});
      setLoading(false);
      return;
    }

    async function load(id: string, dataId?: string | null) {
      setLoading(true);
      setError(undefined);
      setPerVariableError({});

      const variables: DistrictOverviewVariable[] = [
        "temp_mean",
        "precipitation",
        "ndvi",
        "vci",
        "spi3",
        "spi6",
        "spi12",
        "spei6",
        "relative_humidity",
      ];

      const results = await Promise.allSettled(
        variables.map(async (variable_id) => {
          const variableRange = getRangeFor(variable_id);
          const points = await fetchTimeSeries({
            district_id: id,
            data_id: dataId ?? undefined,
            variable_id,
            start_date: variableRange.start,
            end_date: variableRange.end,
          });
          return { variable_id, points: sanitizeAndSort(points) };
        }),
      );

      if (cancelled) return;

      const nextSeries: Record<DistrictOverviewVariable, TimeSeriesPoint[]> = {
        temp_mean: [],
        precipitation: [],
        ndvi: [],
        vci: [],
        spi3: [],
        spi6: [],
        spi12: [],
        spei6: [],
        relative_humidity: [],
      };
      const nextErrors: Partial<Record<DistrictOverviewVariable, string>> = {};
      const hardFailed: string[] = [];
      const noData: string[] = [];

      let connectionError: string | undefined;
      results.forEach((result, index) => {
        const variableId = variables[index];
        if (!variableId) return;
        if (result.status === "fulfilled") {
          nextSeries[variableId] = result.value.points ?? [];
          return;
        }
        const reason: any = result.reason;
        const status = reason?.response?.status;
        const isNetworkError = reason?.code === "ERR_NETWORK" || reason?.message?.includes("Network Error");
        if (status === 404) {
          noData.push(variableId);
          return;
        }
        hardFailed.push(variableId);
        if (status === 503 || isNetworkError) {
          connectionError = reason?.response?.data?.detail ?? (isNetworkError ? "Cannot reach backend. Is the API running?" : "Backend temporarily unavailable.");
        }
        nextErrors[variableId] = "Failed to load data.";
      });

      setSeries(nextSeries);
      setPerVariableError(nextErrors);

      const succeededCount = Object.values(nextSeries).filter((arr) => arr.length > 0).length;
      if (succeededCount === 0) {
        setMissingVariables([]);
        if (hardFailed.length > 0) {
          setError(
            connectionError
              ? `Unable to load district climate data. ${connectionError}`
              : "Unable to load district climate data right now. Check the backend/API connection.",
          );
        } else if (noData.length > 0) {
          setError("No data available for this district in the last 12 months.");
        } else {
          setError("Unable to load district climate data right now.");
        }
      } else {
        setMissingVariables(noData);
        if (hardFailed.length > 0) {
          const parts = [
            hardFailed.length ? `failed: ${hardFailed.join(", ")}` : null,
            noData.length ? `no data: ${noData.join(", ")}` : null,
          ].filter(Boolean);
          setError(`Some feeds failed (${parts.join(" · ")}).`);
        } else {
          setError(undefined);
        }
      }

      setLoading(false);
    }

    load(districtId, dataId);
    return () => {
      cancelled = true;
    };
  }, [districtId, dataId, latestByVariable]);

  return { series, loading, error, missingVariables, perVariableError, range };
}


import { useEffect, useMemo, useState } from "react";
import { subDays, formatISO } from "date-fns";
import { fetchTimeSeries } from "../services/exploreApi";
import { fetchDistrictDetail } from "../services/regionApi";
import { useDashboardStore } from "../state/dashboardStore";
import { useDataFreshness } from "./useDataFreshness";
import { DEFAULT_VARIABLE_BY_GROUP, DEFAULT_VARIABLE_FALLBACK, } from "../constants/variables";
const toIsoDate = (value) => {
    if (!value)
        return undefined;
    if (typeof value === "string")
        return value;
    return formatISO(value, { representation: "date" });
};
export function useDashboardData() {
    const { selectedRegion, variableGroups, timeRange } = useDashboardStore((state) => ({
        selectedRegion: state.selectedRegion,
        variableGroups: state.variableGroups,
        timeRange: state.timeRange,
    }));
    const freshness = useDataFreshness();
    const [detail, setDetail] = useState();
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState();
    const [series, setSeries] = useState([]);
    const [seriesLoading, setSeriesLoading] = useState(false);
    const [seriesError, setSeriesError] = useState();
    const activeVariable = useMemo(() => {
        const primaryGroup = variableGroups[0];
        return DEFAULT_VARIABLE_BY_GROUP[primaryGroup] ?? DEFAULT_VARIABLE_FALLBACK;
    }, [variableGroups]);
    const datasetLatest = useMemo(() => {
        const datasetId = activeVariable === "precipitation"
            ? "rainfall"
            : activeVariable === "ndvi" || activeVariable === "vci"
                ? "ndvi"
                : activeVariable.startsWith("temp_")
                    ? "temperature"
                    : undefined;
        if (!datasetId)
            return undefined;
        return freshness.datasets.find((d) => d.id === datasetId)?.latest_date;
    }, [activeVariable, freshness.datasets]);
    const cappedTimeRange = useMemo(() => {
        // Keep UI selection, but cap the API "end" to the dataset latest date (if known).
        const requestedEnd = new Date(timeRange.end);
        const latest = datasetLatest ? new Date(datasetLatest) : undefined;
        if (!latest || Number.isNaN(latest.getTime())) {
            return timeRange;
        }
        const end = latest < requestedEnd ? datasetLatest : timeRange.end;
        if (!end)
            return timeRange;
        // If capping makes end < start (bad range), shift start to a safe window.
        const requestedStart = new Date(timeRange.start);
        const endDate = new Date(end);
        if (endDate < requestedStart) {
            const fallbackStart = formatISO(subDays(endDate, 30), { representation: "date" });
            return { ...timeRange, start: fallbackStart, end };
        }
        return { ...timeRange, end };
    }, [timeRange, datasetLatest]);
    useEffect(() => {
        let cancelled = false;
        if (!selectedRegion || selectedRegion.level !== "district") {
            setDetail(undefined);
            setDetailError(undefined);
            setDetailLoading(false);
            return;
        }
        setDetailLoading(true);
        setDetailError(undefined);
        fetchDistrictDetail(selectedRegion.code)
            .then((data) => {
            if (!cancelled)
                setDetail(data);
        })
            .catch((err) => {
            console.error(err);
            if (!cancelled)
                setDetailError("Failed to load district details.");
        })
            .finally(() => {
            if (!cancelled)
                setDetailLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, [selectedRegion]);
    useEffect(() => {
        let cancelled = false;
        if (!selectedRegion || selectedRegion.level !== "district") {
            setSeries([]);
            setSeriesError(undefined);
            setSeriesLoading(false);
            return;
        }
        setSeriesLoading(true);
        setSeriesError(undefined);
        const payload = {
            district_id: selectedRegion.code,
            data_id: selectedRegion.data_id,
            variable_id: activeVariable,
            start_date: toIsoDate(cappedTimeRange.start),
            end_date: toIsoDate(cappedTimeRange.end),
        };
        fetchTimeSeries(payload)
            .then((points) => {
            if (!cancelled)
                setSeries(points);
        })
            .catch((err) => {
            console.error(err);
            if (cancelled)
                return;
            // 404: no data for range — surface cleanly
            if (err.response?.status === 404) {
                setSeries([]);
                setSeriesError("No data available for this range.");
                return;
            }
            // Fallback to last 30 days to provide some data
            const today = toIsoDate(payload.end_date) ?? formatISO(new Date(), { representation: "date" });
            const fallbackStart = formatISO(subDays(new Date(), 30), {
                representation: "date",
            });
            setSeriesError("Failed to load full time series. Showing fallback.");
            fetchTimeSeries({
                district_id: payload.district_id,
                data_id: payload.data_id,
                variable_id: payload.variable_id,
                start_date: fallbackStart,
                end_date: today,
            })
                .then((points) => {
                if (!cancelled)
                    setSeries(points);
            })
                .catch((error) => {
                console.error(error);
                if (!cancelled)
                    setSeries([]);
            });
        })
            .finally(() => {
            if (!cancelled)
                setSeriesLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, [selectedRegion, activeVariable, cappedTimeRange]);
    return {
        activeVariable,
        datasetLatest,
        cappedTimeRange,
        detail,
        detailLoading,
        detailError,
        series,
        seriesLoading,
        seriesError,
    };
}

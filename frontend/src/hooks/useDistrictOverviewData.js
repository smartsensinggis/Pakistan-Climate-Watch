import { useEffect, useMemo, useState } from "react";
import { formatISO, subDays } from "date-fns";
import { fetchTimeSeries } from "../services/exploreApi";
const iso = (date) => formatISO(date, { representation: "date" });
const DEFAULT_SERIES = {
    temp_mean: [],
    precipitation: [],
    precipitation_anomaly: [],
    ndvi: [],
    vci: [],
    spi3: [],
    spi6: [],
    spi12: [],
    spei6: [],
};
const sanitizeAndSort = (points) => {
    if (!points?.length)
        return [];
    return points
        .filter((p) => Boolean(p?.date) && Number.isFinite(p?.value))
        .sort((a, b) => a.date.localeCompare(b.date));
};
export function useDistrictOverviewData(districtId, dataId, latestByVariable) {
    const [series, setSeries] = useState(DEFAULT_SERIES);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState();
    const [perVariableError, setPerVariableError] = useState({});
    const range = useMemo(() => {
        // This is a UI-only summary range; actual fetch ranges are variable-specific below.
        const end = new Date();
        const start = subDays(end, 1095); // 3 years
        return { start: iso(start), end: iso(end) };
    }, []);
    const getRangeFor = (variableId) => {
        const today = new Date();
        const latestRaw = latestByVariable?.[variableId];
        const latestDate = latestRaw ? new Date(latestRaw) : undefined;
        const end = latestDate && !Number.isNaN(latestDate.getTime()) && latestDate < today
            ? latestDate
            : today;
        const lookbackDays = variableId === "ndvi" || variableId === "vci" || variableId.startsWith("spi") || variableId.startsWith("spei")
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
            setPerVariableError({});
            setLoading(false);
            return;
        }
        async function load(id, dataId) {
            setLoading(true);
            setError(undefined);
            setPerVariableError({});
            const variables = [
                "temp_mean",
                "precipitation",
                "precipitation_anomaly",
                "ndvi",
                "vci",
                "spi3",
                "spi6",
                "spi12",
                "spei6",
            ];
            const results = await Promise.allSettled(variables.map(async (variable_id) => {
                const variableRange = getRangeFor(variable_id);
                const points = await fetchTimeSeries({
                    district_id: id,
                    data_id: dataId ?? undefined,
                    variable_id,
                    start_date: variableRange.start,
                    end_date: variableRange.end,
                });
                return { variable_id, points: sanitizeAndSort(points) };
            }));
            if (cancelled)
                return;
            const nextSeries = {
                temp_mean: [],
                precipitation: [],
                precipitation_anomaly: [],
                ndvi: [],
                vci: [],
                spi3: [],
                spi6: [],
                spi12: [],
                spei6: [],
            };
            const nextErrors = {};
            const hardFailed = [];
            const noData = [];
            results.forEach((result, index) => {
                const variableId = variables[index];
                if (!variableId)
                    return;
                if (result.status === "fulfilled") {
                    nextSeries[variableId] = result.value.points ?? [];
                    return;
                }
                const reason = result.reason;
                const status = reason?.response?.status;
                if (status === 404) {
                    // No data is expected sometimes; treat as empty, not fatal.
                    noData.push(variableId);
                    return;
                }
                hardFailed.push(variableId);
                nextErrors[variableId] = "Failed to load data.";
            });
            setSeries(nextSeries);
            setPerVariableError(nextErrors);
            const succeededCount = Object.values(nextSeries).filter((arr) => arr.length > 0).length;
            if (succeededCount === 0) {
                if (hardFailed.length > 0) {
                    setError("Unable to load district climate data right now. Check the backend/API connection.");
                }
                else if (noData.length > 0) {
                    setError("No data available for this district in the last 12 months.");
                }
                else {
                    setError("Unable to load district climate data right now.");
                }
            }
            else if (hardFailed.length > 0 || noData.length > 0) {
                const parts = [
                    hardFailed.length ? `failed: ${hardFailed.join(", ")}` : null,
                    noData.length ? `no data: ${noData.join(", ")}` : null,
                ].filter(Boolean);
                setError(`Some feeds are missing (${parts.join(" · ")}).`);
            }
            else {
                setError(undefined);
            }
            setLoading(false);
        }
        load(districtId, dataId);
        return () => {
            cancelled = true;
        };
    }, [districtId, dataId, latestByVariable]);
    return { series, loading, error, perVariableError, range };
}

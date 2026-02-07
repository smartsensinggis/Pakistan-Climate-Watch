import { useCallback, useEffect, useRef, useState } from "react";
import { fetchExploreOptions, fetchTimeSeries, } from "../services/exploreApi";
export function useExploreState() {
    const [options, setOptions] = useState();
    const [timeSeries, setTimeSeries] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState();
    const mountedRef = useRef(true);
    const latestRequestRef = useRef(0);
    const loadOptions = useCallback(async () => {
        const requestId = ++latestRequestRef.current;
        setLoading(true);
        setError(undefined);
        try {
            const data = await fetchExploreOptions();
            const hasStatus = data.variables?.some((item) => Boolean(item.status));
            const normalized = hasStatus
                ? { ...data, variables: data.variables.filter((item) => item.status === "production") }
                : data;
            if (mountedRef.current && requestId === latestRequestRef.current) {
                setOptions(normalized);
            }
        }
        catch (err) {
            console.error(err);
            if (mountedRef.current && requestId === latestRequestRef.current) {
                setError("Failed to load explore options.");
            }
        }
        finally {
            if (mountedRef.current && requestId === latestRequestRef.current) {
                setLoading(false);
            }
        }
    }, []);
    const loadTimeSeries = useCallback(async (payload) => {
        const requestId = ++latestRequestRef.current;
        setLoading(true);
        setError(undefined);
        try {
            const data = await fetchTimeSeries(payload);
            if (mountedRef.current && requestId === latestRequestRef.current) {
                setTimeSeries(data);
            }
        }
        catch (err) {
            console.error(err);
            if (mountedRef.current && requestId === latestRequestRef.current) {
                if (err?.response?.status === 404) {
                    setTimeSeries([]);
                    setError("No data available for this selection.");
                }
                else {
                    setError("Failed to load time series.");
                }
            }
        }
        finally {
            if (mountedRef.current && requestId === latestRequestRef.current) {
                setLoading(false);
            }
        }
    }, []);
    useEffect(() => {
        mountedRef.current = true;
        loadOptions();
        return () => {
            mountedRef.current = false;
        };
    }, [loadOptions]);
    return { options, loading, error, timeSeries, loadOptions, loadTimeSeries };
}

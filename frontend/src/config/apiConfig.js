const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api";
export const apiConfig = {
    baseURL: API_BASE_URL.replace(/\/+$/, ""),
};
export const ENDPOINTS = {
    explore: {
        options: "/explore/options",
        timeseries: "/explore/timeseries",
    },
    regions: {
        detail: (districtId) => `/regions/districts/${districtId}`,
        geojson: "/regions/districts/map",
        snapshots: (variableId) => `/regions/snapshots/${variableId}`,
    },
    metadata: {
        freshness: "/metadata/freshness",
    },
    overview: {
        alertsSummary: "/overview/alerts-summary",
        districtAlerts: "/overview/district-alerts",
        changes24h: "/overview/changes-24h",
        aiBrief: "/overview/ai-brief",
    },
};

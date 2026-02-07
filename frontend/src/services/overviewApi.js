import { apiClient } from "./apiClient";
import { ENDPOINTS } from "../config/apiConfig";
const normalizeDate = (value) => value ? new Date(value).toISOString().split("T")[0] : undefined;
const buildConfig = (targetDate) => {
    const normalized = normalizeDate(targetDate);
    return normalized ? { params: { target_date: normalized } } : {};
};
function handle404(variableLabel, error, emptyPayload) {
    if (error?.response?.status === 404) {
        return emptyPayload;
    }
    throw error;
}
export async function fetchAlertsSummary(targetDate) {
    try {
        const response = await apiClient.get(ENDPOINTS.overview.alertsSummary, buildConfig(targetDate));
        return response.data;
    }
    catch (error) {
        return handle404("alerts", error, {
            critical: { severity: "critical", count: 0, types: [] },
            high: { severity: "high", count: 0, types: [] },
            watch: { severity: "watch", count: 0, types: [] },
            normal: 0,
        });
    }
}
export async function fetchDistrictAlerts(targetDate) {
    try {
        const response = await apiClient.get(ENDPOINTS.overview.districtAlerts, buildConfig(targetDate));
        return response.data;
    }
    catch (error) {
        return handle404("district alerts", error, { districts: [] });
    }
}
export async function fetchChanges(targetDate) {
    try {
        const response = await apiClient.get(ENDPOINTS.overview.changes24h, buildConfig(targetDate));
        return response.data;
    }
    catch (error) {
        return handle404("changes", error, {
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
        });
    }
}
export async function fetchAIBrief(targetDate) {
    try {
        const response = await apiClient.get(ENDPOINTS.overview.aiBrief, buildConfig(targetDate));
        return response.data;
    }
    catch (error) {
        return handle404("ai brief", error, null);
    }
}

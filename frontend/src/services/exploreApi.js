import { apiClient } from "./apiClient";
import { ENDPOINTS } from "../config/apiConfig";
const toIsoDate = (value) => value ? value.split("T")[0] : undefined;
export async function fetchExploreOptions() {
    const response = await apiClient.get(ENDPOINTS.explore.options);
    return response.data;
}
export async function fetchTimeSeries(payload) {
    const response = await apiClient.post(ENDPOINTS.explore.timeseries, {
        ...payload,
        start_date: toIsoDate(payload.start_date),
        end_date: toIsoDate(payload.end_date),
    });
    return response.data.points ?? [];
}

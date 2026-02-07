import { apiClient } from "./apiClient";
import { ENDPOINTS } from "../config/apiConfig";
export async function fetchDistrictDetail(districtId) {
    const response = await apiClient.get(ENDPOINTS.regions.detail(districtId));
    return response.data;
}
export async function fetchDistrictGeoJSON() {
    const response = await apiClient.get(ENDPOINTS.regions.geojson);
    return response.data;
}
export async function fetchDistrictSnapshots(variableId, targetDate) {
    const normalizedDate = targetDate
        ? new Date(targetDate).toISOString().split("T")[0]
        : undefined;
    try {
        const response = await apiClient.get(ENDPOINTS.regions.snapshots(variableId), {
            params: normalizedDate ? { target_date: normalizedDate } : undefined,
        });
        return response.data;
    }
    catch (error) {
        if (error?.response?.status === 404) {
            return {
                variable_id: variableId,
                count: 0,
                snapshots: [],
                latest_date: undefined,
                message: error?.response?.data?.detail ?? "No data available for this date",
            };
        }
        throw error;
    }
}

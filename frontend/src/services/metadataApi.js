import { apiClient } from "./apiClient";
import { ENDPOINTS } from "../config/apiConfig";
export async function fetchFreshness() {
    const response = await apiClient.get(ENDPOINTS.metadata.freshness);
    return response.data;
}

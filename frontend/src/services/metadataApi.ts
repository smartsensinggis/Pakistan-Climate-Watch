import { apiClient } from "./apiClient";
import { ENDPOINTS } from "../config/apiConfig";
import type { FreshnessResponse } from "../types/metadata";

export async function fetchFreshness(): Promise<FreshnessResponse> {
  const response = await apiClient.get(ENDPOINTS.metadata.freshness);
  return response.data;
}


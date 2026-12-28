import { apiClient } from "./apiClient";
import type {
  ClimateAnalysisRequest,
  ClimateAnalysisResponse,
  ClimateLocation,
  CurrentConditions,
} from "../types/climate";

export async function searchClimateLocations(query: string): Promise<ClimateLocation[]> {
  const response = await apiClient.get("/climate/locations", {
    params: { query },
  });
  return response.data.results;
}

export async function fetchClimateAnomalies(
  payload: ClimateAnalysisRequest,
): Promise<ClimateAnalysisResponse> {
  const response = await apiClient.post("/climate/anomalies", payload);
  return response.data;
}

export async function fetchCurrentConditions(
  location: ClimateLocation,
): Promise<CurrentConditions> {
  const response = await apiClient.get("/climate/current", {
    params: {
      name: location.name,
      latitude: location.latitude,
      longitude: location.longitude,
    },
  });
  return response.data;
}

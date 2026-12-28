import { apiClient } from "./apiClient";
import { ENDPOINTS } from "../config/apiConfig";
import type {
  DemographicsData,
  DistrictDemographics,
  DistrictDetail,
  FeatureCollection,
  DistrictSnapshotResponse,
} from "../types/regions";

let districtGeoJSONRequest: Promise<FeatureCollection> | undefined;

export async function fetchDistrictDetail(
  districtId: string,
): Promise<DistrictDetail> {
  const response = await apiClient.get(ENDPOINTS.regions.detail(districtId));
  return response.data;
}

export async function fetchDistrictGeoJSON(): Promise<FeatureCollection> {
  if (!districtGeoJSONRequest) {
    districtGeoJSONRequest = apiClient
      .get<FeatureCollection>(ENDPOINTS.regions.geojson)
      .then((response) => response.data)
      .catch((error: unknown) => {
        districtGeoJSONRequest = undefined;
        throw error;
      });
  }
  return districtGeoJSONRequest;
}

export async function fetchDistrictSnapshots(
  variableId: string,
  targetDate?: string,
): Promise<DistrictSnapshotResponse> {
  const normalizedDate = targetDate
    ? new Date(targetDate).toISOString().split("T")[0]
    : undefined;

  try {
    const response = await apiClient.get(ENDPOINTS.regions.snapshots(variableId), {
      params: normalizedDate ? { target_date: normalizedDate } : undefined,
    });
    return response.data;
  } catch (error: any) {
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

/**
 * Fetch demographics data for all districts.
 * Data from Pakistan 2023 Census (PBS).
 */
export async function fetchDemographicsData(): Promise<DemographicsData> {
  const response = await apiClient.get(ENDPOINTS.regions.demographics);
  return response.data;
}

/**
 * Fetch demographics for a specific district.
 * Returns population, area, households, and density.
 */
export async function fetchDistrictDemographics(
  districtId: string,
): Promise<DistrictDemographics | null> {
  try {
    const response = await apiClient.get(ENDPOINTS.regions.districtDemographics(districtId));
    return response.data;
  } catch (error: any) {
    if (error?.response?.status === 404) {
      return null;
    }
    throw error;
  }
}


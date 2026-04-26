import type {
  Feature,
  FeatureCollection as GeoJSONFeatureCollection,
} from "geojson";

export type ClimateSnapshot = {
  variable_id: string;
  date?: string;
  value?: number;
};

export type DistrictDetail = {
  name: string;
  code: string;
  district_id: string;
  province_name: string;
  province_id: string;
  latest_values: ClimateSnapshot[];
};

export type GeoFeature = Feature;

export type FeatureCollection = GeoJSONFeatureCollection;

export type DistrictSnapshot = {
  district_id: string;
  date?: string;
  value?: number;
};

export type DistrictSnapshotResponse = {
  variable_id: string;
  count: number;
  snapshots: DistrictSnapshot[];
  latest_date?: string;
  requested_date?: string;
  resolved_date?: string;
  message?: string;
};

export type DistrictDemographics = {
  district_id: string;
  population: number;
  area_sqkm: number;
  households?: number;
  population_density?: number;
};

export type DemographicsData = {
  metadata: {
    source?: string;
    source_url?: string;
    census_portal?: string;
    last_updated?: string;
    notes?: string;
  };
  districts: Record<string, {
    population: number;
    area_sqkm: number;
    households?: number;
  }>;
};


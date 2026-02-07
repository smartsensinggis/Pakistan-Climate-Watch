import { useEffect, useState } from "react";
import type { FeatureCollection } from "../types/regions";
import { fetchDistrictGeoJSON } from "../services/regionApi";

export function useDistrictGeoJSON() {
  const [data, setData] = useState<FeatureCollection>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchDistrictGeoJSON()
      .then((collection) => {
        if (active) {
          setData(collection);
        }
      })
      .catch((err) => {
        console.error(err);
        if (active) {
          setError("Failed to load district boundaries.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return { data, loading, error };
}


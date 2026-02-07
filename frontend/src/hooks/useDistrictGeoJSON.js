import { useEffect, useState } from "react";
import { fetchDistrictGeoJSON } from "../services/regionApi";
export function useDistrictGeoJSON() {
    const [data, setData] = useState();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState();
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
            if (active)
                setLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);
    return { data, loading, error };
}

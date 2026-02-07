import { useEffect, useState } from "react";
import { fetchFreshness } from "../services/metadataApi";
export function useDataFreshness() {
    const [datasets, setDatasets] = useState([]);
    const [generatedAt, setGeneratedAt] = useState();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState();
    useEffect(() => {
        let active = true;
        fetchFreshness()
            .then((response) => {
            if (!active)
                return;
            setDatasets(response.datasets);
            setGeneratedAt(response.generated_at);
            setError(undefined);
        })
            .catch((err) => {
            console.error(err);
            if (active) {
                setError("Failed to load data freshness.");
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
    return { datasets, generatedAt, loading, error };
}

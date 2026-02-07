import { useEffect, useState } from "react";
import { fetchDistrictSnapshots } from "../services/regionApi";
export function useSnapshotLayer(variableId, targetDate) {
    const [data, setData] = useState();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState();
    useEffect(() => {
        if (!variableId)
            return;
        let active = true;
        setLoading(true);
        setError(undefined);
        fetchDistrictSnapshots(variableId, targetDate)
            .then((response) => {
            if (!active)
                return;
            setData(response);
            if (response.message) {
                setError(response.message);
            }
        })
            .catch((err) => {
            console.error(err);
            if (active)
                setError("Failed to load snapshot layer.");
        })
            .finally(() => {
            if (active)
                setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [variableId, targetDate]);
    return { data, loading, error };
}

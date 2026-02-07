import { useEffect, useMemo, useState } from "react";
import { useExploreState } from "../../hooks/useExploreState";
import { useDashboardStore } from "../../state/dashboardStore";
import { fetchDistrictSnapshots } from "../../services/regionApi";
import type { DistrictSnapshotResponse } from "../../types/regions";
import type { DistrictOption } from "../../types/timeseries";
import "./dashboard-modules.css";

type SummaryCounts = {
  severe: number;
  moderate: number;
  normal: number;
};

const classifySpi = (value?: number) => {
  if (value === undefined) return "normal";
  if (value < -2.0) return "severe";
  if (value < -1.0) return "moderate";
  return "normal";
};

export const AlertSummaryBar = () => {
  const explore = useExploreState();
  const { activeProvinceId } = useDashboardStore((state) => ({
    activeProvinceId: state.activeProvinceId,
  }));
  const [counts, setCounts] = useState<SummaryCounts>({
    severe: 0,
    moderate: 0,
    normal: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  const districtMap = useMemo(() => {
    const entries =
      (explore.options?.districts?.map((district) => [
        String(district.district_id),
        district,
      ] as const) ?? []) as Array<readonly [string, DistrictOption]>;
    return new Map<string, DistrictOption>(entries);
  }, [explore.options?.districts]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(undefined);
    fetchDistrictSnapshots("spi3")
      .then((response: DistrictSnapshotResponse) => {
        if (cancelled) return;
        const filtered = response.snapshots.filter((snapshot) => {
          if (!activeProvinceId) return true;
          const district = districtMap.get(snapshot.district_id);
          return district?.province_id === activeProvinceId;
        });
        const summary = filtered.reduce<SummaryCounts>(
          (acc, snapshot) => {
            const value =
              typeof snapshot.value === "number"
                ? snapshot.value
                : snapshot.value !== undefined
                  ? Number(snapshot.value)
                  : undefined;
            const classification = classifySpi(
              Number.isFinite(value as number) ? (value as number) : undefined,
            );
            if (classification === "severe") acc.severe += 1;
            else if (classification === "moderate") acc.moderate += 1;
            else acc.normal += 1;
            return acc;
          },
          { severe: 0, moderate: 0, normal: 0 },
        );
        setCounts(summary);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setError("Failed to load alert summary.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeProvinceId, districtMap]);

  return (
    <section className="module-card alert-summary">
      <header className="module-card__header">
        <h3>Alert Summary</h3>
        <p>SPI-3 severity counts from latest snapshots.</p>
      </header>
      {loading ? (
        <p>Loading alert summary…</p>
      ) : error ? (
        <p>{error}</p>
      ) : (
        <div className="alert-summary__grid">
          <div className="alert-summary__item alert-summary__item--severe">
            <p className="alert-summary__value">{counts.severe}</p>
            <p className="alert-summary__label">Severe drought</p>
          </div>
          <div className="alert-summary__item alert-summary__item--moderate">
            <p className="alert-summary__value">{counts.moderate}</p>
            <p className="alert-summary__label">Moderate drought</p>
          </div>
          <div className="alert-summary__item alert-summary__item--normal">
            <p className="alert-summary__value">{counts.normal}</p>
            <p className="alert-summary__label">Normal</p>
          </div>
        </div>
      )}
    </section>
  );
};

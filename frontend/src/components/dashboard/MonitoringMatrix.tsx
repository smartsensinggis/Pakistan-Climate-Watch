import { useEffect, useMemo, useState } from "react";
import type { DistrictDetail, DistrictSnapshotResponse } from "../../types/regions";
import type { DistrictOption, TimeSeriesPoint } from "../../types/timeseries";
import { useExploreState } from "../../hooks/useExploreState";
import { useDashboardStore } from "../../state/dashboardStore";
import { fetchDistrictSnapshots } from "../../services/regionApi";
import "./dashboard-modules.css";

type Props = {
  detail?: DistrictDetail;
  alertsOnly?: boolean;
  series?: TimeSeriesPoint[];
  activeVariable?: string;
};

type TableRow = {
  districtId: string;
  districtName: string;
  provinceId?: string;
  provinceName?: string;
  tempMean?: number;
  tempMax?: number;
  tempMin?: number;
  rainfall?: number;
  precipAnomaly?: number;
  ndvi?: number;
  vci?: number;
  spi3?: number;
  spi6?: number;
  spi12?: number;
  spei6?: number;
};

type ProblemType = "drought" | "heat" | "dry" | "veg" | "cold";
type ProblemStatus = "urgent" | "warning" | "normal";

const severityRank: Record<ProblemStatus, number> = {
  urgent: 3,
  warning: 2,
  normal: 1,
};

const toNumber = (value: unknown): number | undefined => {
  if (typeof value !== "number") return undefined;
  return Number.isFinite(value) ? value : undefined;
};

const droughtStatus = (spi3?: number): ProblemStatus => {
  if (spi3 === undefined) return "normal";
  if (spi3 <= -2.0) return "urgent";
  if (spi3 <= -1.0) return "warning";
  return "normal";
};

const dryStatus = (precipAnomaly?: number): ProblemStatus => {
  if (precipAnomaly === undefined) return "normal";
  // precipitation_anomaly is %; negative = deficit
  if (precipAnomaly <= -50) return "urgent";
  if (precipAnomaly <= -30) return "warning";
  return "normal";
};

const vegetationStatus = (vci?: number, ndvi?: number): ProblemStatus => {
  if (typeof vci === "number") {
    if (vci <= 20) return "urgent";
    if (vci <= 35) return "warning";
    return "normal";
  }
  if (typeof ndvi === "number") {
    if (ndvi <= 0.2) return "urgent";
    if (ndvi <= 0.3) return "warning";
    return "normal";
  }
  return "normal";
};

const heatStatus = (tempMax?: number): ProblemStatus => {
  if (tempMax === undefined) return "normal";
  if (tempMax >= 40) return "urgent";
  if (tempMax >= 38) return "warning";
  return "normal";
};

const coldStatus = (tempMin?: number): ProblemStatus => {
  if (tempMin === undefined) return "normal";
  if (tempMin <= 5) return "urgent";
  if (tempMin <= 10) return "warning";
  return "normal";
};

const statusForType = (type: ProblemType, row: TableRow): ProblemStatus => {
  if (type === "drought") return droughtStatus(row.spi3);
  if (type === "heat") return heatStatus(row.tempMax);
  if (type === "dry") return dryStatus(row.precipAnomaly);
  if (type === "veg") return vegetationStatus(row.vci, row.ndvi);
  return coldStatus(row.tempMin);
};

const needsAttentionAny = (row: TableRow): boolean => {
  const types: ProblemType[] = ["drought", "heat", "dry", "veg", "cold"];
  return types.some((t) => statusForType(t, row) !== "normal");
};

const labelForType = (type: ProblemType): string => {
  if (type === "drought") return "Drought";
  if (type === "heat") return "Heat";
  if (type === "dry") return "Dry Conditions";
  if (type === "veg") return "Vegetation";
  return "Cold";
};

const metricLabelForType = (type: ProblemType): string => {
  if (type === "drought") return "SPI-3";
  if (type === "heat") return "Temp Max (°C)";
  if (type === "dry") return "Deficit (%)";
  if (type === "veg") return "VCI (%)";
  return "Temp Min (°C)";
};

const descriptionForType = (type: ProblemType): string => {
  if (type === "drought") return "SPI-3 ≤ -1.0 (watch), ≤ -2.0 (urgent)";
  if (type === "heat") return "Temp Max ≥ 38°C (warning), ≥ 40°C (urgent)";
  if (type === "dry") return "Rainfall deficit (anomaly) ≤ -30% (warning), ≤ -50% (urgent)";
  if (type === "veg") return "VCI ≤ 35% (warning), ≤ 20% (urgent)";
  return "Temp Min ≤ 10°C (warning), ≤ 5°C (urgent)";
};

const formatStatus = (value?: number, thresholds?: [number, number]) => {
  if (value === undefined || !thresholds) return "n/a";
  if (value >= thresholds[1]) return "High";
  if (value >= thresholds[0]) return "Elevated";
  return "Normal";
};

type CardConfig = {
  id: string;
  label: string;
  value?: number;
  thresholds?: [number, number];
  unit: string;
  avg?: number;
  change?: number;
};

const summarizeSeries = (series?: TimeSeriesPoint[]) => {
  if (!series?.length) return undefined;
  const latest = series[series.length - 1].value;
  const recentWindow = series.slice(-7);
  const avg =
    recentWindow.reduce((acc, point) => acc + point.value, 0) /
    recentWindow.length;
  const prevWindow = series.slice(-14, -7);
  const prevAvg =
    prevWindow.length > 0
      ? prevWindow.reduce((acc, point) => acc + point.value, 0) /
        prevWindow.length
      : undefined;
  const change = prevAvg !== undefined ? avg - prevAvg : undefined;
  return { latest, avg, change };
};

export const MonitoringMatrix = ({
  detail,
  alertsOnly,
  series,
  activeVariable,
}: Props) => {
  const explore = useExploreState();
  const { selectedRegion, activeProvinceId, setSelectedRegion, setAlertsOnly } = useDashboardStore((state) => ({
    selectedRegion: state.selectedRegion,
    activeProvinceId: state.activeProvinceId,
    setSelectedRegion: state.setSelectedRegion,
    setAlertsOnly: state.setAlertsOnly,
  }));
  const latestValues = detail?.latest_values ?? [];
  const snapshotMap = new Map(
    latestValues.map((item) => [item.variable_id, item.value]),
  );

  const unitByVariable: Record<string, string> = {
    temp_mean: "°C",
    temp_min: "°C",
    temp_max: "°C",
    precipitation: "mm",
    precipitation_anomaly: "%",
    ndvi: "index",
    vci: "%",
    spi3: "index",
    spi6: "index",
    spi12: "index",
    spei6: "index",
  };

  const cards: CardConfig[] = [
    {
      id: "heat",
      label: "Heat Wave Risk",
      value: snapshotMap.get("temp_max"),
      thresholds: [38, 40] as [number, number],
      unit: "°C",
    },
    {
      id: "cool",
      label: "Cool Nights",
      value: snapshotMap.get("temp_min"),
      thresholds: [10, 15] as [number, number],
      unit: "°C",
    },
    {
      id: "rainfall",
      label: "Rainfall",
      value: snapshotMap.get("precipitation"),
      thresholds: [5, 20] as [number, number],
      unit: "mm",
    },
    {
      id: "precip-anomaly",
      label: "Precipitation Anomaly",
      value: snapshotMap.get("precipitation_anomaly"),
      unit: "%",
    },
    {
      id: "vci",
      label: "Vegetation Condition (VCI)",
      value: snapshotMap.get("vci"),
      unit: "%",
    },
  ].filter((card) => {
    if (!alertsOnly) return true;
    if (card.value === undefined || !card.thresholds) return false;
    return card.value >= card.thresholds[1];
  });

  const activeStats = summarizeSeries(series);
  if (activeStats) {
    cards.unshift({
      id: "active",
      label: `Active trend (${activeVariable ?? "variable"})`,
      value: activeStats.latest,
      unit: activeVariable ? unitByVariable[activeVariable] ?? "" : "",
      avg: activeStats.avg,
      change: activeStats.change,
    });
  }

  const [tableRows, setTableRows] = useState<TableRow[]>([]);
  const [allTableRows, setAllTableRows] = useState<TableRow[]>([]);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState<string>();
  const [activeType, setActiveType] = useState<ProblemType>("dry");
  const [showAllDistricts, setShowAllDistricts] = useState(false);
  const [snapshotDateByVar, setSnapshotDateByVar] = useState<Record<string, string>>({});

  const provinceNameById = useMemo(() => {
    const entries = explore.options?.provinces?.map((p) => [p.province_id, p.province_name] as const) ?? [];
    return new Map(entries);
  }, [explore.options?.provinces]);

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
    if (selectedRegion?.level === "district") return;
    setTableLoading(true);
    setTableError(undefined);
    const vars = [
      "temp_mean",
      "temp_max",
      "temp_min",
      "precipitation",
      "precipitation_anomaly",
      "ndvi",
      "vci",
      "spi3",
      "spi6",
      "spi12",
      "spei6",
    ];
    Promise.all(vars.map((v) => fetchDistrictSnapshots(v)))
      .then((responses: DistrictSnapshotResponse[]) => {
        if (cancelled) return;
        const byVar = new Map<string, Map<string, number>>();
        const nextDates: Record<string, string> = {};
        for (const resp of responses) {
          const m = new Map<string, number>();
          for (const s of resp.snapshots ?? []) {
            const v = toNumber(s.value);
            if (v === undefined) continue;
            m.set(String(s.district_id), v);
          }
          byVar.set(resp.variable_id, m);
          nextDates[resp.variable_id] =
            resp.resolved_date ?? resp.requested_date ?? resp.latest_date ?? "";
        }
        const districts = explore.options?.districts ?? [];
        const filtered = activeProvinceId
          ? districts.filter((district) => district.province_id === activeProvinceId)
          : districts;

        const rows: TableRow[] = filtered.map((district) => {
          const districtId = String(district.district_id);
          const row: TableRow = {
            districtId,
            districtName: district.district_name,
            provinceId: district.province_id,
            provinceName: provinceNameById.get(district.province_id) ?? "—",
            tempMean: byVar.get("temp_mean")?.get(districtId),
            tempMax: byVar.get("temp_max")?.get(districtId),
            tempMin: byVar.get("temp_min")?.get(districtId),
            rainfall: byVar.get("precipitation")?.get(districtId),
            precipAnomaly: byVar.get("precipitation_anomaly")?.get(districtId),
            ndvi: byVar.get("ndvi")?.get(districtId),
            vci: byVar.get("vci")?.get(districtId),
            spi3: byVar.get("spi3")?.get(districtId),
            spi6: byVar.get("spi6")?.get(districtId),
            spi12: byVar.get("spi12")?.get(districtId),
            spei6: byVar.get("spei6")?.get(districtId),
          };
          return row;
        });

        // Keep all rows; filtering/sorting happens per problem type for the ER view.
        setAllTableRows(rows);
        setTableRows(rows);
        setSnapshotDateByVar(nextDates);
      })
      .catch((error) => {
        console.error(error);
        if (!cancelled) setTableError("Failed to load monitoring table.");
      })
      .finally(() => {
        if (!cancelled) setTableLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [alertsOnly, explore.options?.districts, activeProvinceId, selectedRegion, provinceNameById]);

  if (selectedRegion?.level !== "district") {
    const types: ProblemType[] = ["drought", "heat", "dry", "veg", "cold"];

    const countsByType = useMemo(() => {
      const out: Record<ProblemType, number> = {
        drought: 0,
        heat: 0,
        dry: 0,
        veg: 0,
        cold: 0,
      };
      for (const row of allTableRows) {
        for (const t of types) {
          if (statusForType(t, row) !== "normal") out[t] += 1;
        }
      }
      return out;
    }, [allTableRows]);

    const needsAttentionCount = useMemo(() => {
      return allTableRows.filter(needsAttentionAny).length;
    }, [allTableRows]);

    const totalDistricts = allTableRows.length;
    const normalDistricts = Math.max(0, totalDistricts - needsAttentionCount);

    // Choose a default type based on largest count once data is loaded.
    useEffect(() => {
      if (!allTableRows.length) return;
      const best = [...types].sort((a, b) => (countsByType[b] ?? 0) - (countsByType[a] ?? 0))[0];
      if (best && (countsByType[best] ?? 0) > 0) {
        setActiveType(best);
      }
    }, [allTableRows.length]);

    const asOfVar =
      activeType === "drought"
        ? "spi3"
        : activeType === "heat"
          ? "temp_max"
          : activeType === "dry"
            ? "precipitation_anomaly"
            : activeType === "veg"
              ? "vci"
              : "temp_min";
    const asOfDate = snapshotDateByVar[asOfVar] || snapshotDateByVar.spi3 || "";

    const typeAlerts = useMemo(() => {
      const list = allTableRows
        .map((r) => ({ row: r, status: statusForType(activeType, r) }))
        .filter((x) => (showAllDistricts ? true : x.status !== "normal"));

      const metric = (r: TableRow): number => {
        if (activeType === "drought") return r.spi3 ?? 0;
        if (activeType === "heat") return r.tempMax ?? 0;
        if (activeType === "dry") return r.precipAnomaly ?? 0;
        if (activeType === "veg") return r.vci ?? (r.ndvi ?? 0);
        return r.tempMin ?? 0;
      };

      const metricSort = (a: number, b: number) => {
        if (activeType === "drought") return a - b; // more negative first
        if (activeType === "heat") return b - a; // higher first
        if (activeType === "dry") return a - b; // more negative first
        if (activeType === "veg") return a - b; // lower first
        return a - b; // colder first
      };

      return list.sort((a, b) => {
        const sd = severityRank[b.status] - severityRank[a.status];
        if (sd !== 0) return sd;
        return metricSort(metric(a.row), metric(b.row));
      });
    }, [activeType, allTableRows, showAllDistricts]);

    const badgeClass = (status: ProblemStatus) => {
      if (status === "urgent") {
        return "bg-rose-50 text-rose-800 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/20";
      }
      if (status === "warning") {
        return "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20";
      }
      return "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/20";
    };

    const statusLabel = (status: ProblemStatus) => (status === "urgent" ? "URGENT" : status === "warning" ? "WARNING" : "NORMAL");

    const metricValue = (row: TableRow): string => {
      if (activeType === "drought") return row.spi3 !== undefined ? row.spi3.toFixed(2) : "—";
      if (activeType === "heat") return row.tempMax !== undefined ? row.tempMax.toFixed(1) : "—";
      if (activeType === "dry") return row.precipAnomaly !== undefined ? `${row.precipAnomaly.toFixed(0)}%` : "—";
      if (activeType === "veg") return row.vci !== undefined ? `${row.vci.toFixed(0)}%` : row.ndvi !== undefined ? row.ndvi.toFixed(2) : "—";
      return row.tempMin !== undefined ? row.tempMin.toFixed(1) : "—";
    };

    return (
      <section className="module-card">
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Climate monitoring dashboard
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-gray-900 dark:text-white">Active issues</h3>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold text-gray-700 dark:text-slate-200">Updated</p>
            <p className="text-xs font-medium text-gray-500 dark:text-slate-400">{asOfDate || "—"}</p>
          </div>
        </header>

        {tableLoading ? (
          <p className="mt-4 text-sm text-gray-600 dark:text-slate-300">Loading monitoring…</p>
        ) : tableError ? (
          <p className="mt-4 text-sm text-rose-700 dark:text-rose-300">{tableError}</p>
        ) : needsAttentionCount === 0 && !showAllDistricts ? (
          <div className="mt-4 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/40 p-10 text-center dark:border-emerald-500/20 dark:bg-emerald-500/10">
            <p className="text-xl font-extrabold text-emerald-900 dark:text-emerald-100">ALL CLEAR</p>
            <p className="mt-2 text-sm font-medium text-emerald-900/80 dark:text-emerald-100/80">
              No districts require attention.
            </p>
            <p className="mt-1 text-sm text-emerald-900/70 dark:text-emerald-100/70">
              {totalDistricts}/{totalDistricts} districts showing normal conditions across all indicators.
            </p>
            <button
              type="button"
              onClick={() => setShowAllDistricts(true)}
              className="mt-6 h-10 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              View all districts anyway →
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 rounded-2xl border border-gray-200/70 bg-white/60 p-4 dark:border-slate-800/70 dark:bg-slate-950/30">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Current status
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-gray-200/70 bg-white/60 p-3 dark:border-slate-800/70 dark:bg-slate-950/25">
                  <p className="text-2xl font-extrabold tabular-nums text-gray-900 dark:text-white">{needsAttentionCount}</p>
                  <p className="text-xs font-semibold text-gray-600 dark:text-slate-300">districts need attention</p>
                </div>
                <div className="rounded-xl border border-gray-200/70 bg-white/60 p-3 dark:border-slate-800/70 dark:bg-slate-950/25">
                  <p className="text-2xl font-extrabold tabular-nums text-gray-900 dark:text-white">{normalDistricts}</p>
                  <p className="text-xs font-semibold text-gray-600 dark:text-slate-300">districts normal</p>
                </div>
                <div className="rounded-xl border border-gray-200/70 bg-white/60 p-3 dark:border-slate-800/70 dark:bg-slate-950/25">
                  <p className="text-2xl font-extrabold tabular-nums text-gray-900 dark:text-white">{totalDistricts}</p>
                  <p className="text-xs font-semibold text-gray-600 dark:text-slate-300">total districts monitored</p>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-gray-200/70 bg-white/50 p-4 dark:border-slate-800/70 dark:bg-slate-950/20">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Filter by problem type
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {types.map((t) => {
                  const count = countsByType[t] ?? 0;
                  const active = t === activeType;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setActiveType(t);
                        setShowAllDistricts(false);
                        setAlertsOnly(true);
                      }}
                      className={[
                        "h-9 rounded-xl border px-3 text-sm font-semibold transition-colors",
                        active
                          ? "border-primary-600 bg-primary-600 text-white"
                          : "border-gray-200 bg-white text-gray-800 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900",
                      ].join(" ")}
                    >
                      {labelForType(t)}{" "}
                      <span className={active ? "text-white/80" : "text-gray-500 dark:text-slate-400"}>
                        ({count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-gray-200/70 bg-white/50 p-4 dark:border-slate-800/70 dark:bg-slate-950/20">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    Districts with {labelForType(activeType).toLowerCase()} conditions ({countsByType[activeType] ?? 0})
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-gray-500 dark:text-slate-400">
                    {descriptionForType(activeType)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {!showAllDistricts ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAllDistricts(true);
                        setAlertsOnly(false);
                      }}
                      className="h-9 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-800 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
                    >
                      View all districts →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAllDistricts(false);
                        setAlertsOnly(true);
                      }}
                      className="h-9 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-800 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-900"
                    >
                      Hide normal districts ←
                    </button>
                  )}
                </div>
              </div>

              {!showAllDistricts && (countsByType[activeType] ?? 0) === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-gray-200 bg-white/60 p-8 text-center dark:border-slate-800 dark:bg-slate-950/25">
                  <p className="text-lg font-semibold text-gray-900 dark:text-white">No alerts for this type</p>
                  <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
                    All districts are normal for {labelForType(activeType).toLowerCase()} conditions.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllDistricts(true);
                      setAlertsOnly(false);
                    }}
                    className="mt-5 h-9 rounded-lg bg-gray-100 px-4 text-sm font-semibold text-gray-800 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    View all districts anyway →
                  </button>
                </div>
              ) : (
                <div className="mt-4 overflow-hidden rounded-2xl border border-gray-200/70 dark:border-slate-800/70">
                  <div className="grid grid-cols-4 gap-0 bg-gray-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:bg-slate-900/40 dark:text-slate-400">
                    <span className="truncate">District</span>
                    <span className="truncate">Province</span>
                    <span className="text-right">{metricLabelForType(activeType)}</span>
                    <span className="text-right">Status</span>
                  </div>
                  <div className="divide-y divide-gray-200/70 dark:divide-slate-800/70">
                    {typeAlerts.map(({ row, status }) => (
                      <button
                        key={row.districtId}
                        type="button"
                        onClick={() =>
                          setSelectedRegion({
                            level: "district",
                            code: row.districtId,
                            name: row.districtName,
                            data_id: districtMap.get(row.districtId)?.data_id ?? undefined,
                          })
                        }
                        className="grid w-full grid-cols-4 items-center gap-0 px-3 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-slate-900/40"
                      >
                        <span className="truncate font-semibold text-gray-900 dark:text-white">{row.districtName}</span>
                        <span className="truncate text-[13px] text-gray-600 dark:text-slate-300">{row.provinceName ?? "—"}</span>
                        <span className="text-right tabular-nums text-[13px] text-gray-800 dark:text-slate-100">
                          {metricValue(row)}
                        </span>
                        <span className="text-right">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeClass(status)}`}>
                            {statusLabel(status)}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </section>
    );
  }

  if (cards.length === 0) {
    return (
      <section className="module-card">
        <header className="module-card__header">
          <h3>Monitoring</h3>
          <p>No alerts for current filters.</p>
        </header>
      </section>
    );
  }

  return (
    <section className="module-card">
      <header className="module-card__header">
        <h3>Monitoring</h3>
        <p>Live indicators derived from latest snapshots.</p>
      </header>
      <div className="monitoring-matrix">
        {cards.map((card) => (
          <article key={card.id} className="monitoring-card">
            <p className="pulse-card__label">{card.label}</p>
            <p className="pulse-card__value">
              {typeof card.value === "number"
                ? `${card.value.toFixed(1)} ${card.unit}`.trim()
                : "--"}
            </p>
            {card.avg !== undefined && (
              <p className="pulse-card__label">
                7d avg: {card.avg.toFixed(2)} {card.unit}
              </p>
            )}
            {card.change !== undefined && (
              <p
                className={`monitoring-card__delta ${
                  card.change >= 0
                    ? "monitoring-card__delta--positive"
                    : "monitoring-card__delta--negative"
                }`}
              >
                Δ7d {card.change >= 0 ? "+" : ""}
                {card.change.toFixed(2)}
              </p>
            )}
            {!card.change && (
              <p className="pulse-card__label">
                Status: {formatStatus(card.value, card.thresholds)}
              </p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
};


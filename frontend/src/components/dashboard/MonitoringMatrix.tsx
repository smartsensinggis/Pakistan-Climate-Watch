import { useEffect, useMemo, useState } from "react";
import type { DistrictDetail, DistrictSnapshotResponse } from "../../types/regions";
import type { TimeSeriesPoint } from "../../types/timeseries";
import { useExploreState } from "../../hooks/useExploreState";
import { useDashboardStore } from "../../state/dashboardStore";
import { fetchDistrictSnapshots } from "../../services/regionApi";
import {
  MonitoringAlertMap,
  type MonitoringMapDistrict,
} from "./MonitoringAlertMap";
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
  tempMax?: number;
  tempMin?: number;
  ndvi?: number;
  vci?: number;
  spi3?: number;
};

type ProblemType = "drought" | "heat" | "veg" | "cold";
type ProblemStatus = "urgent" | "warning" | "normal" | "no-data";

const toNumber = (value: unknown): number | undefined => {
  if (typeof value !== "number") return undefined;
  return Number.isFinite(value) ? value : undefined;
};

const droughtStatus = (spi3?: number): ProblemStatus => {
  if (spi3 === undefined) return "no-data";
  if (spi3 <= -2.0) return "urgent";
  if (spi3 <= -1.0) return "warning";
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
  return "no-data";
};

const heatStatus = (tempMax?: number): ProblemStatus => {
  if (tempMax === undefined) return "no-data";
  if (tempMax >= 40) return "urgent";
  if (tempMax >= 38) return "warning";
  return "normal";
};

const coldStatus = (tempMin?: number): ProblemStatus => {
  if (tempMin === undefined) return "no-data";
  if (tempMin <= 5) return "urgent";
  if (tempMin <= 10) return "warning";
  return "normal";
};

const statusForType = (type: ProblemType, row: TableRow): ProblemStatus => {
  if (type === "drought") return droughtStatus(row.spi3);
  if (type === "heat") return heatStatus(row.tempMax);
  if (type === "veg") return vegetationStatus(row.vci, row.ndvi);
  return coldStatus(row.tempMin);
};

const needsAttentionAny = (row: TableRow): boolean => {
  const types: ProblemType[] = ["drought", "heat", "veg", "cold"];
  return types.some((type) => {
    const status = statusForType(type, row);
    return status === "urgent" || status === "warning";
  });
};

const labelForType = (type: ProblemType): string => {
  if (type === "drought") return "Drought";
  if (type === "heat") return "Heat";
  if (type === "veg") return "Vegetation";
  return "Cold";
};

const metricLabelForType = (type: ProblemType): string => {
  if (type === "drought") return "SPI-3";
  if (type === "heat") return "Temp Max (°C)";
  if (type === "veg") return "VCI (%)";
  return "Temp Min (°C)";
};

const metricForType = (type: ProblemType, row: TableRow): number | undefined => {
  if (type === "drought") return row.spi3;
  if (type === "heat") return row.tempMax;
  if (type === "veg") return row.vci ?? row.ndvi;
  return row.tempMin;
};

const descriptionForType = (type: ProblemType): string => {
  if (type === "drought") return "SPI-3 ≤ -1.0 (watch), ≤ -2.0 (urgent)";
  if (type === "heat") return "Temp Max ≥ 38°C (warning), ≥ 40°C (urgent)";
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
  const { selectedRegion, activeProvinceId, setAlertsOnly } = useDashboardStore((state) => ({
    selectedRegion: state.selectedRegion,
    activeProvinceId: state.activeProvinceId,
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

  const [allTableRows, setAllTableRows] = useState<TableRow[]>([]);
  const [tableLoading, setTableLoading] = useState(true);
  const [tableError, setTableError] = useState<string>();
  const [tableReloadKey, setTableReloadKey] = useState(0);
  const [activeType, setActiveType] = useState<ProblemType>("drought");
  const [snapshotDateByVar, setSnapshotDateByVar] = useState<Record<string, string>>({});

  const provinceNameById = useMemo(() => {
    const entries = explore.options?.provinces?.map((p) => [p.province_id, p.province_name] as const) ?? [];
    return new Map(entries);
  }, [explore.options?.provinces]);

  useEffect(() => {
    let cancelled = false;
    if (selectedRegion?.level === "district") return;
    const districts = explore.options?.districts;
    if (!districts) {
      if (explore.error) {
        setTableError("Failed to load district options for monitoring.");
        setTableLoading(false);
      } else {
        setTableLoading(true);
      }
      return;
    }

    setTableLoading(true);
    setTableError(undefined);
    const vars = [
      "temp_max",
      "temp_min",
      "ndvi",
      "vci",
      "spi3",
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
            tempMax: byVar.get("temp_max")?.get(districtId),
            tempMin: byVar.get("temp_min")?.get(districtId),
            ndvi: byVar.get("ndvi")?.get(districtId),
            vci: byVar.get("vci")?.get(districtId),
            spi3: byVar.get("spi3")?.get(districtId),
          };
          return row;
        });

        // Keep all rows; filtering/sorting happens per problem type for the ER view.
        setAllTableRows(rows);
        setSnapshotDateByVar(nextDates);
      })
      .catch((error) => {
        console.error(error);
        if (!cancelled) setTableError("Failed to load monitoring data.");
      })
      .finally(() => {
        if (!cancelled) setTableLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    explore.options?.districts,
    explore.error,
    activeProvinceId,
    selectedRegion?.level,
    provinceNameById,
    tableReloadKey,
  ]);

  const types: ProblemType[] = ["drought", "heat", "veg", "cold"];

  const countsByType = useMemo(() => {
    const out: Record<ProblemType, number> = {
      drought: 0,
      heat: 0,
      veg: 0,
      cold: 0,
    };
    for (const row of allTableRows) {
      for (const t of types) {
        const status = statusForType(t, row);
        if (status === "urgent" || status === "warning") out[t] += 1;
      }
    }
    return out;
  }, [allTableRows]);

  const needsAttentionCount = useMemo(() => {
    return allTableRows.filter(needsAttentionAny).length;
  }, [allTableRows]);

  const totalDistricts = allTableRows.length;
  const normalDistricts = allTableRows.filter((row) =>
    types.every((type) => statusForType(type, row) === "normal"),
  ).length;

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
        : activeType === "veg"
          ? "vci"
          : "temp_min";
  const asOfDate = snapshotDateByVar[asOfVar] || snapshotDateByVar.spi3 || "";
  const mapDistricts = useMemo<MonitoringMapDistrict[]>(
    () =>
      allTableRows.map((row) => {
        const value = metricForType(activeType, row);
        const metricLabel =
          activeType === "veg" && row.vci === undefined && row.ndvi !== undefined
            ? "NDVI"
            : metricLabelForType(activeType);
        const precision = activeType === "heat" || activeType === "cold" ? 1 : 2;
        return {
          districtId: row.districtId,
          districtName: row.districtName,
          provinceName: row.provinceName,
          status: statusForType(activeType, row),
          metricText: value === undefined ? "No data" : `${metricLabel}: ${value.toFixed(precision)}`,
        };
      }),
    [activeType, allTableRows],
  );

  if (selectedRegion?.level !== "district") {
    return (
      <section className="module-card monitoring-overview">
        <header className="monitoring-overview__header flex items-start justify-between gap-4 mb-6">
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-1">
              Climate monitoring dashboard
            </p>
            <h3 className="text-2xl font-extrabold text-gray-900 dark:text-white">Active issues</h3>
          </div>
          <div className="monitoring-overview__updated text-right flex-shrink-0">
            <p className="text-xs font-semibold text-gray-700 dark:text-slate-200 mb-1">Updated</p>
            <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{asOfDate || "—"}</p>
          </div>
        </header>

        {tableLoading ? (
          <p className="mt-4 text-sm text-gray-600 dark:text-slate-300">Loading monitoring…</p>
        ) : tableError ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-sm text-rose-700 dark:text-rose-300">{tableError}</p>
            <button
              type="button"
              onClick={() => {
                setTableError(undefined);
                setTableReloadKey((key) => key + 1);
                if (!explore.options?.districts) void explore.loadOptions();
              }}
              className="h-9 rounded-xl border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-800 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-slate-950 dark:text-rose-200 dark:hover:bg-rose-500/10"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 rounded-2xl border border-gray-200/70 bg-white/60 p-4 dark:border-slate-800/70 dark:bg-slate-950/30">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-3">
                Current status
              </p>
              <div className="monitoring-summary-grid grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-gray-200/70 bg-white/60 p-4 dark:border-slate-800/70 dark:bg-slate-950/25">
                  <p className="text-3xl font-extrabold tabular-nums text-gray-900 dark:text-white mb-2">{needsAttentionCount}</p>
                  <p className="text-xs font-semibold text-gray-600 dark:text-slate-300 leading-tight">districts need<br />attention</p>
                </div>
                <div className="rounded-xl border border-gray-200/70 bg-white/60 p-4 dark:border-slate-800/70 dark:bg-slate-950/25">
                  <p className="text-3xl font-extrabold tabular-nums text-gray-900 dark:text-white mb-2">{normalDistricts}</p>
                  <p className="text-xs font-semibold text-gray-600 dark:text-slate-300 leading-tight">districts<br />normal</p>
                </div>
                <div className="rounded-xl border border-gray-200/70 bg-white/60 p-4 dark:border-slate-800/70 dark:bg-slate-950/25">
                  <p className="text-3xl font-extrabold tabular-nums text-gray-900 dark:text-white mb-2">{totalDistricts}</p>
                  <p className="text-xs font-semibold text-gray-600 dark:text-slate-300 leading-tight">total districts<br />monitored</p>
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
                        setAlertsOnly(true);
                      }}
                      className={[
                        "monitoring-type-filter h-9 rounded-xl border px-3 text-sm font-semibold transition-colors",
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
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                {descriptionForType(activeType)}
              </p>
              <MonitoringAlertMap
                districts={mapDistricts}
                problemType={labelForType(activeType)}
              />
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


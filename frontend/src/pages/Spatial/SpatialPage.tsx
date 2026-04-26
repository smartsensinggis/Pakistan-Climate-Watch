import { useEffect, useMemo, useRef, useState } from "react";
import { format, subMonths } from "date-fns";
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Check, ChevronDown, MapPin, X, Users, Download } from "lucide-react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { ChartXAxisTick } from "../../components/charts/ChartXAxisTick";
import { DashboardShell } from "../../layout/DashboardShell";
import { useExploreState } from "../../hooks/useExploreState";
import { useSnapshotLayer } from "../../hooks/useSnapshotLayer";
import { useDashboardStore } from "../../state/dashboardStore";
import { fetchTimeSeries } from "../../services/exploreApi";
import type { TimeSeriesPoint } from "../../types/timeseries";
import type { ClimateIndexOption, VariableOption } from "../../types/timeseries";
import { SpatialModule } from "../../components/dashboard/SpatialModule";
import "./SpatialPage.css";

const VARIABLE_FALLBACK = "spi3";

type SpatialOption = {
  id: string;
  name: string;
  unit?: string;
  source?: string;
  kind: "variable" | "index";
};

type RangePreset = "6m" | "1y" | "2y" | "all";
type SelectOption = { value: string; label: string };

const toIsoDate = (value?: string) => {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString().split("T")[0];
};

const CommandSelect = ({
  value,
  options,
  placeholder,
  disabled,
  onChange,
  buttonClassName,
  menuAlign = "left",
}: {
  value: string;
  options: SelectOption[];
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  buttonClassName?: string;
  menuAlign?: "left" | "right";
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={[
          "inline-flex h-8 items-center gap-2 rounded-xl bg-transparent px-2 text-left text-sm font-semibold text-gray-900",
          "hover:bg-slate-100/70 disabled:opacity-60 disabled:hover:bg-transparent",
          "dark:text-white dark:hover:bg-slate-800/60",
          buttonClassName ?? "",
        ].join(" ")}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="min-w-0 flex-1 truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-300" />
      </button>

      {open ? (
        <div
          role="listbox"
          className={[
            "absolute z-50 mt-2 w-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl",
            "dark:border-slate-800 dark:bg-slate-950",
            menuAlign === "right" ? "right-0" : "left-0",
          ].join(" ")}
        >
          <div className="max-h-64 overflow-auto py-1">
            {options.length === 0 ? (
              <div className="px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {disabled ? "Disabled" : "No options"}
              </div>
            ) : (
              options.map((opt) => {
                const active = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={[
                      "flex w-full items-center justify-between gap-3 px-3 py-2 text-sm",
                      active
                        ? "bg-primary-600 text-white"
                        : "text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900",
                    ].join(" ")}
                  >
                    <span className="truncate">{opt.label}</span>
                    {active ? <Check className="h-4 w-4" /> : <span className="h-4 w-4" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export const SpatialPage = () => {
  const explore = useExploreState();
  const [variableId, setVariableId] = useState(VARIABLE_FALLBACK);
  const [targetDate, setTargetDate] = useState("");
  const [dateMode, setDateMode] = useState<"auto" | "manual">("auto");
  const [provinceFilter, setProvinceFilter] = useState<string>("");
  const [districtFilter, setDistrictFilter] = useState<string>("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalVariableId, setModalVariableId] = useState(VARIABLE_FALLBACK);
  const [rangePreset, setRangePreset] = useState<RangePreset>("1y");
  const [series, setSeries] = useState<TimeSeriesPoint[]>([]);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [seriesError, setSeriesError] = useState<string>();
  const [showDensityLayer, setShowDensityLayer] = useState(false);
  const mapInstanceRef = useRef<MapLibreMap | null>(null);

  const { selectedRegion, setSelectedRegion, setActiveProvince } = useDashboardStore((state) => ({
    selectedRegion: state.selectedRegion,
    setSelectedRegion: state.setSelectedRegion,
    setActiveProvince: state.setActiveProvince,
  }));

  useEffect(() => {
    setSelectedRegion(undefined);
    setActiveProvince(undefined, undefined);
    setProvinceFilter("");
    setDistrictFilter("");
  }, [setSelectedRegion, setActiveProvince]);

  const downloadMap = () => {
    if (!mapInstanceRef.current) {
      alert("Map not ready. Please wait for the map to load.");
      return;
    }
    
    try {
      const regionLabel = selectedRegion?.name ?? "pakistan";
      const safeName = regionLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const filename = `climate-${safeName}-${variableId}-${normalizedDate || "latest"}.png`;

      const canvas = mapInstanceRef.current.getCanvas();
      const dataURL = canvas.toDataURL("image/png");
      
      const link = document.createElement("a");
      link.href = dataURL;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error("Failed to download map:", error);
      alert("Failed to download map. Please try again.");
    }
  };

  const variableOptions = explore.options?.variables ?? [];
  const indexOptions = explore.options?.indices ?? [];

  const spatialOptions: SpatialOption[] = useMemo(() => {
    const vars = variableOptions.map((item) => ({
      id: item.id,
      name: item.name,
      unit: item.unit,
      source: item.source,
      kind: "variable" as const,
    }));
    const indices = indexOptions.map((item: ClimateIndexOption) => ({
      id: item.id,
      name: item.name,
      unit: item.unit ?? "index",
      source: "Derived",
      kind: "index" as const,
    }));

    const unique = new Map<string, SpatialOption>();
    [...indices, ...vars].forEach((option) => {
      unique.set(option.id, option);
    });

    return Array.from(unique.values());
  }, [variableOptions, indexOptions]);

  const variableMeta: SpatialOption | undefined = spatialOptions.find(
    (item) => item.id === variableId,
  );
  const modalVariableMeta: SpatialOption | undefined = spatialOptions.find(
    (item) => item.id === modalVariableId,
  );

  const normalizedDate = toIsoDate(targetDate);
  const requestedDate = dateMode === "manual" ? normalizedDate : undefined;
  const snapshotLayer = useSnapshotLayer(variableId, requestedDate);

  useEffect(() => {
    if (!spatialOptions.length) return;
    const exists = spatialOptions.some((item) => item.id === variableId);
    if (!exists) {
      setVariableId(spatialOptions[0].id);
    }
  }, [spatialOptions, variableId]);

  useEffect(() => {
    if (!spatialOptions.length) return;
    const exists = spatialOptions.some((item) => item.id === modalVariableId);
    if (!exists) {
      setModalVariableId(spatialOptions[0].id);
    }
  }, [spatialOptions, modalVariableId]);

  const handleProvinceChange = (value: string) => {
    setProvinceFilter(value);
    setDistrictFilter("");
    if (!value) {
      setActiveProvince(undefined, undefined);
      setSelectedRegion(undefined);
      return;
    }
    const province = explore.options?.provinces.find((item) => item.province_id === value);
    setActiveProvince(value, province?.province_name);
    setSelectedRegion({
      level: "province",
      code: value,
      name: province?.province_name ?? value,
    });
  };

  const handleDistrictChange = (value: string) => {
    setDistrictFilter(value);
    if (!value) {
      if (provinceFilter) {
        const province = explore.options?.provinces.find(
          (item) => item.province_id === provinceFilter,
        );
        setSelectedRegion({
          level: "province",
          code: provinceFilter,
          name: province?.province_name ?? provinceFilter,
        });
      } else {
        setSelectedRegion(undefined);
      }
      return;
    }

    const district = explore.options?.districts.find(
      (item) => String(item.district_id) === value,
    );
    if (district) {
      setActiveProvince(String(district.province_id), undefined);
      setSelectedRegion({
        level: "district",
        code: String(district.district_id),
        name: district.district_name,
        data_id: district.data_id ? String(district.data_id) : undefined,
      });
    }
  };

  const provinceOptions = explore.options?.provinces ?? [];
  const districtOptions = (explore.options?.districts ?? []).filter((district) =>
    provinceFilter ? String(district.province_id) === provinceFilter : true,
  );
  const provinceSelectOptions: SelectOption[] = useMemo(() => {
    return provinceOptions.map((p) => ({
      value: String(p.province_id),
      label: p.province_name,
    }));
  }, [provinceOptions]);
  const districtSelectOptions: SelectOption[] = useMemo(() => {
    return districtOptions.map((d) => ({
      value: String(d.district_id),
      label: d.district_name,
    }));
  }, [districtOptions]);

  const latestAvailableDate =
    snapshotLayer.data?.resolved_date || snapshotLayer.data?.latest_date;

  useEffect(() => {
    if (dateMode !== "auto") return;
    if (latestAvailableDate) {
      setTargetDate(latestAvailableDate);
    }
  }, [latestAvailableDate, dateMode]);

  // Sync dropdown filters when a district/province is selected via map click
  useEffect(() => {
    if (!selectedRegion) return;
    if (selectedRegion.level === "district") {
      setModalVariableId(variableId);
      const district = explore.options?.districts.find(
        (d) => String(d.district_id) === selectedRegion.code,
      );
      if (district) {
        setProvinceFilter(String(district.province_id));
        setDistrictFilter(String(district.district_id));
      }
    } else if (selectedRegion.level === "province") {
      if (provinceFilter !== selectedRegion.code) {
        setProvinceFilter(selectedRegion.code);
        setDistrictFilter("");
      }
    }
  }, [selectedRegion, variableId]);

  const resolveRange = (preset: RangePreset) => {
    if (preset === "all") {
      return { start: undefined, end: undefined };
    }
    const end = latestAvailableDate ? new Date(latestAvailableDate) : new Date();
    if (Number.isNaN(end.getTime())) {
      return { start: undefined, end: undefined };
    }
    const months = preset === "6m" ? 6 : preset === "1y" ? 12 : 24;
    const start = subMonths(end, months);
    return {
      start: start.toISOString().split("T")[0],
      end: end.toISOString().split("T")[0],
    };
  };

  useEffect(() => {
    if (!modalOpen || selectedRegion?.level !== "district") return;
    let active = true;
    const range = resolveRange(rangePreset);
    setSeriesLoading(true);
    setSeriesError(undefined);
    fetchTimeSeries({
      district_id: selectedRegion.code,
      data_id: selectedRegion.data_id ?? undefined,
      variable_id: modalVariableId,
      start_date: range.start,
      end_date: range.end,
    })
      .then((points) => {
        if (!active) return;
        setSeries(points);
      })
      .catch((err) => {
        console.error(err);
        if (active) setSeriesError("Failed to load time series.");
      })
      .finally(() => {
        if (active) setSeriesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [modalOpen, selectedRegion, modalVariableId, rangePreset, latestAvailableDate]);

  const sortedSeries = useMemo(() => {
    if (!series.length) return [];
    return [...series].sort((a, b) => a.date.localeCompare(b.date));
  }, [series]);

  const currentPoint = sortedSeries[sortedSeries.length - 1];
  const averageValue = useMemo(() => {
    if (!sortedSeries.length) return undefined;
    const sum = sortedSeries.reduce((acc, p) => acc + p.value, 0);
    return sum / sortedSeries.length;
  }, [sortedSeries]);

  /**
   * Generate context-aware trend label based on variable type.
   * - For drought indices (SPI/SPEI): higher is better (recovering from drought)
   * - For vegetation (NDVI/VCI): higher is better (healthier vegetation)
   * - For temperature: direction shown without value judgment (depends on season)
   */
  const trendLabel = useMemo(() => {
    if (sortedSeries.length < 2) return "—";
    const first = sortedSeries[0].value;
    const last = sortedSeries[sortedSeries.length - 1].value;
    const diff = last - first;
    
    if (Math.abs(diff) < 0.01) return "→ Steady";
    
    const varId = modalVariableId.toLowerCase();
    const isIncreasing = diff > 0;
    const arrow = isIncreasing ? "↑" : "↓";
    
    // Drought indices: higher is better (recovering from drought)
    if (varId.startsWith("spi") || varId.startsWith("spei")) {
      return isIncreasing ? "↑ Improving" : "↓ Worsening";
    }
    
    // Vegetation: higher is better
    if (varId.includes("ndvi") || varId.includes("vci")) {
      return isIncreasing ? "↑ Improving" : "↓ Declining";
    }
    
    // Temperature: show direction without judgment (context-dependent)
    if (varId.includes("temp")) {
      return `${arrow} ${isIncreasing ? "Warming" : "Cooling"}`;
    }
    
    // Default: just show direction
    return `${arrow} ${isIncreasing ? "Increasing" : "Decreasing"}`;
  }, [sortedSeries, modalVariableId]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  const quickSwitch = (id: string) => {
    setModalVariableId(id);
  };

  const rangeButtons: { id: RangePreset; label: string }[] = [
    { id: "6m", label: "6 months" },
    { id: "1y", label: "1 year" },
    { id: "2y", label: "2 years" },
    { id: "all", label: "All time" },
  ];

  const controlsBar = (
    <section className="-mx-4 border-b border-gray-200/70 bg-white/70 px-4 py-2 dark:border-slate-800/70 dark:bg-slate-950/40">
      <header className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-2xl border border-gray-300/70 bg-white/80 px-2 py-1 shadow-sm dark:border-slate-700/70 dark:bg-slate-950/35">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <MapPin className="h-4 w-4" />
            </span>

            <div className="flex items-center">
              <CommandSelect
                value={provinceFilter}
                options={provinceSelectOptions}
                placeholder={explore.loading ? "Loading provinces…" : "Select province…"}
                disabled={!provinceSelectOptions.length}
                onChange={(val) => handleProvinceChange(val)}
                buttonClassName="w-[170px] sm:w-[200px]"
              />

              <div className="mx-2 h-6 w-px bg-gray-200/70 dark:bg-slate-800/70" />

              <CommandSelect
                value={districtFilter}
                options={districtSelectOptions}
                placeholder={
                  !provinceFilter
                    ? "Select district…"
                    : explore.loading
                      ? "Loading districts…"
                      : "Select district…"
                }
                disabled={!provinceFilter || !districtSelectOptions.length}
                onChange={(val) => handleDistrictChange(val)}
                buttonClassName="w-[200px] sm:w-[240px]"
                menuAlign="right"
              />
            </div>

            {provinceFilter || districtFilter ? (
              <button
                type="button"
                onClick={() => {
                  setProvinceFilter("");
                  setDistrictFilter("");
                  setSelectedRegion(undefined);
                  setActiveProvince(undefined, undefined);
                }}
                className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-white"
                title="Clear location"
                aria-label="Clear location"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <div className="ml-2">
            <label className="sr-only" htmlFor="spatial-variable">
              Variable
            </label>
            <select
              id="spatial-variable"
              className="h-9 rounded-xl border border-gray-300/70 bg-white/80 px-3 text-sm font-semibold text-gray-900 shadow-sm dark:border-slate-700/70 dark:bg-slate-950/35 dark:text-white"
              value={variableId}
              onChange={(event) => setVariableId(event.target.value)}
              disabled={!spatialOptions.length}
            >
              {spatialOptions.map((variable) => (
                <option key={variable.id} value={variable.id}>
                  {variable.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 md:justify-end">
          <button
            type="button"
            onClick={downloadMap}
            title="Download map as PNG"
            className="inline-flex items-center gap-2 rounded-full bg-primary-600 px-3 py-1 text-xs font-semibold text-white hover:bg-primary-700 transition-colors shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Map</span>
          </button>
          <button
            type="button"
            onClick={() => setShowDensityLayer((v) => !v)}
            title={showDensityLayer ? "Hide population density layer" : "Show population density layer"}
            className={[
              "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
              showDensityLayer
                ? "bg-amber-500 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-700/60",
            ].join(" ")}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Density</span>
          </button>
          <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
            <span className="text-slate-500 dark:text-slate-300">Date</span>
            <input
              id="spatial-date"
              type="date"
              value={targetDate}
              onChange={(event) => {
                const value = event.target.value;
                setTargetDate(value);
                setDateMode(value ? "manual" : "auto");
              }}
              className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none dark:text-white"
            />
          </span>
        </div>
      </header>
    </section>
  );

  const workspace = (
    <section className="spatial-stage">
      {controlsBar}
      <div className="spatial-map-shell">
        <SpatialModule
          variableId={variableId}
          variableName={variableMeta?.name ?? "Variable"}
          variableUnit={variableMeta?.unit}
          targetDate={normalizedDate}
          fullBleed
          showHeader={false}
          onOpenModal={() => setModalOpen(true)}
          snapshots={snapshotLayer.data}
          snapshotsLoading={snapshotLayer.loading}
          snapshotsError={snapshotLayer.error}
          showDensityLayer={showDensityLayer}
          onMapReady={(map) => { mapInstanceRef.current = map; }}
        />
        {/* Inspector removed for cleaner full-screen map; modal handles details */}
        {modalOpen && selectedRegion?.level === "district" && (
          <div className="spatial-modal__backdrop" onClick={() => setModalOpen(false)}>
            <div
              className="spatial-modal"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
            >
              <header className="spatial-modal__header">
                <div>
                  <h3>{selectedRegion.name}</h3>
                  <p>{(() => {
                    const district = explore.options?.districts.find(
                      (d) => String(d.district_id) === selectedRegion.code,
                    );
                    const province = district
                      ? explore.options?.provinces.find(
                          (p) => String(p.province_id) === String(district.province_id),
                        )
                      : undefined;
                    return province?.province_name ?? "District";
                  })()}</p>
                </div>
                <button type="button" onClick={() => setModalOpen(false)}>
                  ×
                </button>
              </header>

              <div className="spatial-modal__controls">
                <label>
                  Variable
                  <select
                    value={modalVariableId}
                    onChange={(event) => setModalVariableId(event.target.value)}
                  >
                    {spatialOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="spatial-modal__range">
                  {rangeButtons.map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      className={btn.id === rangePreset ? "is-active" : ""}
                      onClick={() => setRangePreset(btn.id)}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="spatial-modal__chart">
                {seriesLoading ? (
                  <p>Loading time series…</p>
                ) : seriesError ? (
                  <p>{seriesError}</p>
                ) : sortedSeries.length === 0 ? (
                  <p>No data available.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={sortedSeries} margin={{ bottom: 52 }}>
                      <XAxis dataKey="date" tick={<ChartXAxisTick mode="monthYear" />} interval="preserveStartEnd" tickMargin={4} />
                      <YAxis />
                      <Tooltip
                        labelFormatter={(label) => format(new Date(label as string), "MMM d, yyyy")}
                        formatter={(value: any) => [
                          `${Number(value).toFixed(2)}${modalVariableMeta?.unit ? ` ${modalVariableMeta.unit}` : ""}`,
                          modalVariableMeta?.name ?? "Value",
                        ]}
                      />
                      <Line type="monotone" dataKey="value" stroke="#6366f1" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="spatial-modal__stats">
                <div>
                  <p>Current</p>
                  <strong>
                    {currentPoint
                      ? `${currentPoint.value.toFixed(2)}${modalVariableMeta?.unit ? ` ${modalVariableMeta.unit}` : ""}`
                      : "—"}
                  </strong>
                </div>
                <div>
                  <p>Average</p>
                  <strong>
                    {averageValue !== undefined
                      ? `${averageValue.toFixed(2)}${modalVariableMeta?.unit ? ` ${modalVariableMeta.unit}` : ""}`
                      : "—"}
                  </strong>
                </div>
                <div>
                  <p>Trend</p>
                  <strong>{trendLabel}</strong>
                </div>
              </div>

              <div className="spatial-modal__quick">
                <span>Quick switch:</span>
                {[
                  { id: "temp_mean", label: "Temperature" },
                  { id: "precipitation", label: "Rainfall" },
                  { id: "vci", label: "VCI" },
                ]
                  .filter((item) => spatialOptions.some((opt) => opt.id === item.id))
                  .map((item) => (
                    <button key={item.id} type="button" onClick={() => quickSwitch(item.id)}>
                      {item.label}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );

  return <DashboardShell pageTitle="Spatial" workspace={workspace} />;
};

export default SpatialPage;


import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { differenceInCalendarDays, format, startOfMonth, subDays } from "date-fns";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  Database,
  Droplet,
  Leaf,
  Map as MapIcon,
  MapPin,
  ThermometerSun,
  TrendingUp,
  X,
} from "lucide-react";
import { ChartXAxisTick } from "../../components/charts/ChartXAxisTick";
import { DashboardShell } from "../../layout/DashboardShell";
import { useExploreState } from "../../hooks/useExploreState";
import { useDistrictOverviewData } from "../../hooks/useDistrictOverviewData";
import { useDataFreshness } from "../../hooks/useDataFreshness";
import { apiConfig } from "../../config/apiConfig";
import type { DistrictOption, ProvinceOption, TimeSeriesPoint } from "../../types/timeseries";

const safeDate = (value?: string) => {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  return d;
};

const formatLabelDate = (value?: string) => {
  const d = safeDate(value);
  return d ? format(d, "MMM d, yyyy") : "—";
};

const daysAgoLabel = (value?: string) => {
  const d = safeDate(value);
  if (!d) return "";
  const diff = differenceInCalendarDays(new Date(), d);
  if (diff === 0) return "today";
  if (diff === 1) return "1 day ago";
  return `${diff} days ago`;
};

const observationLabel = (value?: string) => {
  if (!value) return "Last obs: —";
  const age = daysAgoLabel(value);
  const dateLabel = formatLabelDate(value);
  return age ? `Last obs: ${dateLabel} · ${age}` : `Last obs: ${dateLabel}`;
};

const latestPoint = (points: TimeSeriesPoint[]) => {
  if (!points?.length) return undefined;
  // dates are ISO YYYY-MM-DD, lexicographic max works
  return points.reduce((max, item) => (item.date > max.date ? item : max), points[0]);
};

const lastNPoints = (points: TimeSeriesPoint[], n: number) => {
  if (!points?.length) return [];
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.slice(Math.max(0, sorted.length - n));
};

const windowByDays = (points: TimeSeriesPoint[], days: number) => {
  if (!points?.length) return [];
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted[sorted.length - 1];
  const end = safeDate(last?.date) ?? new Date();
  const start = subDays(end, Math.max(0, days - 1));
  return sorted.filter((p) => {
    const d = safeDate(p.date);
    return d ? d >= start && d <= end : false;
  });
};

const monthlyAggregate = (
  points: TimeSeriesPoint[],
  reducer: "sum" | "avg",
): TimeSeriesPoint[] => {
  if (!points?.length) return [];
  const map = new Map<string, { sum: number; count: number }>();
  for (const p of points) {
    const d = safeDate(p.date);
    if (!d || typeof p.value !== "number" || !Number.isFinite(p.value)) continue;
    const key = format(startOfMonth(d), "yyyy-MM-01");
    const prev = map.get(key) ?? { sum: 0, count: 0 };
    map.set(key, { sum: prev.sum + p.value, count: prev.count + 1 });
  }
  const out: TimeSeriesPoint[] = [];
  for (const [date, agg] of map.entries()) {
    if (!agg.count) continue;
    out.push({
      date,
      value: reducer === "sum" ? agg.sum : agg.sum / agg.count,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
};

/**
 * Aggregate daily points into weekly bins for cleaner visualization.
 * Each week starts on Monday and shows sum or average of daily values.
 */
const weeklyAggregate = (
  points: TimeSeriesPoint[],
  reducer: "sum" | "avg",
): TimeSeriesPoint[] => {
  if (!points?.length) return [];
  
  const map = new Map<string, { sum: number; count: number; firstDate: Date }>();
  
  for (const p of points) {
    const d = safeDate(p.date);
    if (!d || typeof p.value !== "number" || !Number.isFinite(p.value)) continue;
    
    // Get Monday of the week containing this date
    const dayOfWeek = d.getDay(); // 0=Sunday, 1=Monday, ..., 6=Saturday
    const daysFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Sunday counts as 6 days from Monday
    const monday = new Date(d);
    monday.setDate(d.getDate() - daysFromMonday);
    
    const key = format(monday, "yyyy-MM-dd");
    const prev = map.get(key) ?? { sum: 0, count: 0, firstDate: monday };
    map.set(key, { sum: prev.sum + p.value, count: prev.count + 1, firstDate: monday });
  }
  
  const out: TimeSeriesPoint[] = [];
  for (const [date, agg] of map.entries()) {
    if (!agg.count) continue;
    out.push({
      date,
      value: reducer === "sum" ? agg.sum : agg.sum / agg.count,
    });
  }
  
  return out.sort((a, b) => a.date.localeCompare(b.date));
};

const DisabledLink = ({
  to,
  children,
}: {
  to: string;
  children: React.ReactNode;
}) => (
  <a
    href={to}
    onClick={(e) => e.preventDefault()}
    aria-disabled="true"
    className="text-gray-400 dark:text-slate-500 cursor-not-allowed"
    title="Coming soon"
  >
    {children}
  </a>
);

const QuickActionCard = ({
  title,
  description,
  icon: Icon,
  to,
  disabled,
}: {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  to: string;
  disabled?: boolean;
}) => {
  const base =
    "group relative rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition-colors dark:border-slate-800 dark:bg-slate-950/40";

  const content = (
    <div className={base}>
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <Icon className="h-4 w-4" />
        </span>
        <span className="text-xs font-semibold text-slate-400 group-hover:text-slate-500 dark:text-slate-500 dark:group-hover:text-slate-400">
          {disabled ? "Coming soon" : "Open"}
        </span>
      </div>

      <div className="mt-3">
        <p className="font-display text-sm font-semibold tracking-tight text-gray-900 dark:text-slate-50">
          {title}
        </p>
        <p className="mt-1 ui-subtle">{description}</p>
      </div>
    </div>
  );

  if (disabled) {
    return (
      <DisabledLink to={to}>
        <div className="opacity-75">{content}</div>
      </DisabledLink>
    );
  }

  return (
    <Link to={to} className="block">
      <div className="hover:shadow-card-hover">{content}</div>
    </Link>
  );
};

export const OverviewPage = () => {
  const explore = useExploreState();
  const freshness = useDataFreshness();
  const [provinceId, setProvinceId] = useState<string>("");
  const [districtId, setDistrictId] = useState<string>("");
  const [trendMode, setTrendMode] = useState<"30d" | "12m">("30d");
  const [chartTab, setChartTab] = useState<"temperature" | "rainfall" | "humidity">("temperature");
  const [indicesTab, setIndicesTab] = useState<"drought" | "vegetation">("drought");

  const provinceOptions: ProvinceOption[] = explore.options?.provinces ?? [];
  const districtOptionsAll: DistrictOption[] = explore.options?.districts ?? [];

  const districtOptions = useMemo(() => {
    return districtOptionsAll.filter((d) =>
      provinceId ? String(d.province_id) === String(provinceId) : true,
    );
  }, [districtOptionsAll, provinceId]);

  const provinceName = useMemo(() => {
    return provinceOptions.find((p) => String(p.province_id) === String(provinceId))?.province_name;
  }, [provinceId, provinceOptions]);

  const district = useMemo(() => {
    return districtOptionsAll.find((d) => String(d.district_id) === String(districtId));
  }, [districtId, districtOptionsAll]);

  const districtName = district?.district_name ?? "—";
  const districtLabel = provinceName
    ? `${districtName}, ${provinceName}`
    : districtName !== "—"
      ? districtName
      : "Lahore, Punjab";

  type SelectOption = { value: string; label: string };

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

  const latestByVariable = useMemo(() => {
    const temperature = freshness.datasets.find((d) => d.id === "temperature")?.latest_date;
    const rainfall = freshness.datasets.find((d) => d.id === "rainfall")?.latest_date;
    const ndvi = freshness.datasets.find((d) => d.id === "ndvi")?.latest_date;
    return {
      temp_mean: temperature,
      precipitation: rainfall,
      ndvi,
      vci: ndvi,
      relative_humidity: freshness.datasets.find((d) => d.id === "humidity")?.latest_date || temperature,
    };
  }, [freshness.datasets]);

  // Initialize default province based on Lahore.
  useEffect(() => {
    if (!explore.options) return;
    const defaultDistrict =
      districtOptionsAll.find((d) => d.district_name.toLowerCase().includes("lahore")) ??
      districtOptionsAll[0];
    if (!defaultDistrict) return;
    setDistrictId(String(defaultDistrict.district_id));
    setProvinceId(String(defaultDistrict.province_id));
  }, [explore.options, districtOptionsAll]);

  const handleProvinceChange = (value: string) => {
    setProvinceId(value);
    const nextDistrict = districtOptionsAll.find((d) => String(d.province_id) === String(value));
    setDistrictId(nextDistrict ? String(nextDistrict.district_id) : "");
  };

  const overviewData = useDistrictOverviewData(
    districtId || undefined,
    district?.data_id,
    latestByVariable,
  );
  const { series, loading, error, missingVariables } = overviewData;

  const tempLatest = latestPoint(series.temp_mean);
  const rainLatest = latestPoint(series.precipitation);
  const ndviLatest = latestPoint(series.ndvi);
  const vciLatest = latestPoint(series.vci);
  const spi3Latest = latestPoint(series.spi3);
  const spi6Latest = latestPoint(series.spi6);
  const spi12Latest = latestPoint(series.spi12);
  const spei6Latest = latestPoint(series.spei6);
  const humidityLatest = latestPoint(series.relative_humidity);

  const vegetationDatasetLatest = latestByVariable.ndvi;

  const vciPercent =
    typeof vciLatest?.value === "number"
      ? Math.max(0, Math.min(100, vciLatest.value))
      : undefined;

  // Trend mode:
  // - 30d: show last 30 daily points (clean, detailed)
  // - 12m: show last 365 daily points, but visualize smartly:
  //   * Temperature: daily line chart (365 points, smooth trend)
  //   * Rainfall: weekly bars (~52 bars, cleaner than 365 daily bars)
  const tempChart =
    trendMode === "12m"
      ? windowByDays(series.temp_mean, 365)  // All daily data for 12 months
      : windowByDays(series.temp_mean, 30);
  const rainChart =
    trendMode === "12m"
      ? weeklyAggregate(windowByDays(series.precipitation, 365), "sum")  // Weekly totals
      : windowByDays(series.precipitation, 30);  // Daily values
  const humidityChart =
    trendMode === "12m"
      ? windowByDays(series.relative_humidity, 365)
      : windowByDays(series.relative_humidity, 30);

  const activeTrendCount = chartTab === "temperature" ? tempChart.length : chartTab === "rainfall" ? rainChart.length : humidityChart.length;

  const trendLabel = trendMode === "12m" ? "12 months (daily)" : "30 days";

  const TabBar = ({
    items,
    value,
    onChange,
  }: {
    items: { value: string; label: string }[];
    value: string;
    onChange: (value: any) => void;
  }) => (
    <div className="flex items-center gap-1 border-b border-gray-200/70 dark:border-slate-800/70">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            className={[
              "relative -mb-px px-3 py-2 text-xs font-semibold transition-colors",
              active
                ? "text-gray-900 dark:text-white"
                : "text-gray-500 hover:text-gray-900 dark:text-slate-400 dark:hover:text-white",
            ].join(" ")}
          >
            {item.label}
            {active ? (
              <span className="absolute left-2 right-2 -bottom-px h-0.5 rounded-full bg-primary-600" />
            ) : null}
          </button>
        );
      })}
    </div>
  );

  const indexTone = (value: number | undefined) => {
    if (typeof value !== "number" || !Number.isFinite(value)) return "neutral";
    if (value <= -1.5) return "severe_dry";
    if (value < -0.5) return "dry";
    if (value >= 1.5) return "severe_wet";
    if (value > 0.5) return "wet";
    return "neutral";
  };

  const indexValueClass = (value: number | undefined) => {
    const tone = indexTone(value);
    if (tone === "severe_dry") return "text-rose-700 dark:text-rose-300";
    if (tone === "dry") return "text-amber-700 dark:text-amber-300";
    if (tone === "severe_wet") return "text-sky-700 dark:text-sky-300";
    if (tone === "wet") return "text-emerald-700 dark:text-emerald-300";
    return "text-gray-900 dark:text-slate-50";
  };

  const indexPillClass = (value: number | undefined) => {
    const tone = indexTone(value);
    if (tone === "severe_dry")
      return "bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/20";
    if (tone === "dry")
      return "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20";
    if (tone === "severe_wet")
      return "bg-sky-50 text-sky-800 ring-1 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/20";
    if (tone === "wet")
      return "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/20";
    return "bg-gray-50 text-gray-700 ring-1 ring-gray-200 dark:bg-slate-800/60 dark:text-slate-200 dark:ring-slate-700/70";
  };

  const vegetationTone = (value: number | undefined, kind: "vci" | "ndvi") => {
    if (typeof value !== "number" || !Number.isFinite(value)) return "neutral";
    if (kind === "vci") {
      if (value <= 20) return "severe_dry";
      if (value <= 35) return "dry";
      if (value >= 80) return "severe_wet";
      if (value >= 60) return "wet";
      return "neutral";
    }
    // NDVI thresholds (unitless)
    if (value <= 0.2) return "severe_dry";
    if (value <= 0.3) return "dry";
    if (value >= 0.75) return "severe_wet";
    if (value >= 0.6) return "wet";
    return "neutral";
  };

  const vegetationPillClass = (tone: string) => {
    if (tone === "severe_dry")
      return "bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/20";
    if (tone === "dry")
      return "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20";
    if (tone === "severe_wet")
      return "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/20";
    if (tone === "wet")
      return "bg-sky-50 text-sky-800 ring-1 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/20";
    return "bg-gray-50 text-gray-700 ring-1 ring-gray-200 dark:bg-slate-800/60 dark:text-slate-200 dark:ring-slate-700/70";
  };

  const vegetationValueClass = (tone: string) => {
    if (tone === "severe_dry") return "text-rose-700 dark:text-rose-300";
    if (tone === "dry") return "text-amber-700 dark:text-amber-300";
    if (tone === "severe_wet") return "text-emerald-700 dark:text-emerald-300";
    if (tone === "wet") return "text-sky-700 dark:text-sky-300";
    return "text-gray-900 dark:text-slate-50";
  };

  const vegetationStatusLabel = (tone: string) => {
    if (tone === "severe_dry") return "Severe stress";
    if (tone === "dry") return "Stressed";
    if (tone === "severe_wet") return "Very healthy";
    if (tone === "wet") return "Healthy";
    return "Normal";
  };

  // X-axis tick format:
  // - 30d: dayMonth (e.g., "Jan 15")
  // - 12m: monthYear (e.g., "Jan 2024") - shows fewer ticks for 365 daily points
  const chartTickMode = trendMode === "12m" ? "monthYear" : "dayMonth";
  
  // Smart X-axis interval based on data count:
  // - 30 days: show ~6 ticks (every 5 days)
  // - 365 days (temp): show ~12 ticks (every ~30 days)
  // - ~52 weeks (rain): show ~12 ticks (every ~4 weeks)
  const getXAxisInterval = (dataLength: number) => {
    if (dataLength <= 30) return Math.floor(dataLength / 6) || 0; // ~6 ticks
    if (dataLength <= 60) return Math.floor(dataLength / 8) || 0; // ~8 ticks
    return Math.floor(dataLength / 12) || 0; // ~12 ticks for longer series
  };
  
  const tempXInterval = getXAxisInterval(tempChart.length);
  const rainXInterval = getXAxisInterval(rainChart.length);
  // Anomaly Y-domain: always include 0 so ref line is at zero; negative below, positive above.
  return (
    <DashboardShell pageTitle="Overview">
      <div className="mx-auto w-full max-w-7xl space-y-4">
        {/* LOCATION BAR (non-sticky, compact) */}
        <section className="-mx-4 border-b border-gray-200/70 bg-white/70 px-4 py-2 dark:border-slate-800/70 dark:bg-slate-950/40">
          <header className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            {/* Smart command bar */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-2xl border border-gray-300/70 bg-white/80 px-2 py-1 shadow-sm dark:border-slate-700/70 dark:bg-slate-950/35">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <MapPin className="h-4 w-4" />
                </span>

                <div className="flex items-center">
                  <CommandSelect
                    value={provinceId}
                    options={provinceSelectOptions}
                    placeholder={explore.loading ? "Loading provinces…" : "Select province…"}
                    disabled={!provinceSelectOptions.length}
                    onChange={(val) => handleProvinceChange(val)}
                    buttonClassName="w-[170px] sm:w-[200px]"
                  />

                  <div className="mx-2 h-6 w-px bg-gray-200/70 dark:bg-slate-800/70" />

                  <CommandSelect
                    value={districtId}
                    options={districtSelectOptions}
                    placeholder={!provinceId ? "Select district…" : explore.loading ? "Loading districts…" : "Select district…"}
                    disabled={!provinceId || !districtSelectOptions.length}
                    onChange={(val) => setDistrictId(val)}
                    buttonClassName="w-[200px] sm:w-[240px]"
                    menuAlign="right"
                  />
                </div>

                {provinceId || districtId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProvinceId("");
                      setDistrictId("");
                    }}
                    className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-white"
                    title="Clear location"
                    aria-label="Clear location"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* Status pills */}
            <div className="flex flex-wrap items-center gap-2 md:justify-end">
              <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                <span className="text-slate-500 dark:text-slate-300">Showing</span>
                <span className="text-slate-900 dark:text-white">{districtLabel}</span>
              </span>

              <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                <span className="text-slate-500 dark:text-slate-300">Last sync</span>
                <span className="text-slate-900 dark:text-white">
                  {freshness.generatedAt ? formatLabelDate(freshness.generatedAt) : freshness.loading ? "Loading…" : "—"}
                </span>
              </span>

              {error && (
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-100"
                  title={error}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Notice
                </span>
              )}
              {!error && missingVariables && missingVariables.length > 0 && (
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400"
                  title={`No data yet for: ${missingVariables.join(", ")}. Run the vegetation and drought-indices pipelines to add them.`}
                >
                  {missingVariables.length} variable{missingVariables.length === 1 ? "" : "s"} not available yet
                </span>
              )}
            </div>
          </header>

          {explore.error && (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-100">
              <p className="font-semibold">Locations failed to load.</p>
              <p className="mt-1 text-xs">
                Make sure the backend is running and reachable at{" "}
                <span className="font-mono">{apiConfig.baseURL}</span>.
              </p>
              <button
                type="button"
                onClick={() => explore.loadOptions()}
                className="mt-2 inline-flex h-9 items-center justify-center rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Retry
              </button>
            </div>
          )}
        </section>

        {/* KPI CARDS */}
        <section className="-mx-4 px-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              {
                key: "temp",
                title: "Temperature",
                icon: ThermometerSun,
                iconClass:
                  "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300",
                value:
                  typeof tempLatest?.value === "number" ? tempLatest.value.toFixed(1) : "—",
                unit: "°C",
                kind: "daily" as const,
                date: tempLatest?.date,
                chart: lastNPoints(series.temp_mean, 12),
                stroke: "#ef4444",
              },
              {
                key: "rain",
                title: "Rainfall",
                icon: Droplet,
                iconClass:
                  "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300",
                value:
                  typeof rainLatest?.value === "number" ? rainLatest.value.toFixed(1) : "—",
                unit: "mm",
                kind: "daily" as const,
                date: rainLatest?.date,
                chart: lastNPoints(series.precipitation, 12),
                stroke: "#3b82f6",
              },
              {
                key: "humidity",
                title: "Humidity",
                icon: Droplet,
                iconClass:
                  "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/10 dark:text-cyan-300",
                value:
                  typeof humidityLatest?.value === "number" ? humidityLatest.value.toFixed(1) : "—",
                unit: "%",
                kind: "daily" as const,
                date: humidityLatest?.date,
                chart: lastNPoints(series.relative_humidity, 12),
                stroke: "#06b6d4",
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.key}
                  className="relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-4 shadow-[0_1px_0_rgba(15,23,42,0.04)] dark:border-slate-800/70 dark:bg-slate-950/40"
                >
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary-500/[0.06] via-transparent to-transparent dark:from-primary-500/[0.10]" />

                  <div className="relative flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-2xl ${kpi.iconClass}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <p className="text-[12px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
                          {kpi.title}
                        </p>
                      </div>

                      <div className="mt-3 grid grid-cols-[1fr_auto] items-end gap-3">
                        <p className="flex items-end gap-1 tabular-nums">
                          <span className="text-[30px] font-extrabold leading-none tracking-tight text-slate-900 dark:text-white">
                            {kpi.value}
                          </span>
                          {kpi.unit ? (
                            <span className="pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                              {kpi.unit}
                            </span>
                          ) : null}
                        </p>

                        <div className="flex flex-col items-end gap-2">
                          <div className="h-9 w-20">
                            {kpi.chart.length === 0 ? (
                              <div className="h-full w-full rounded-lg border border-dashed border-slate-200 dark:border-slate-800" />
                            ) : (
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={kpi.chart}>
                                  <Line type="monotone" dataKey="value" stroke={kpi.stroke} strokeWidth={2} dot={false} />
                                </LineChart>
                              </ResponsiveContainer>
                            )}
                          </div>
                        </div>
                      </div>

                      <p className="mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {(kpi as any).comingSoon ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-cyan-50 px-2 py-0.5 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
                            <Database className="h-3 w-3" />
                            Data integration in progress
                          </span>
                        ) : kpi.date ? (
                          observationLabel(kpi.date)
                        ) : loading ? (
                          "Loading…"
                        ) : (
                          "No observations"
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 60/40 GRID */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          {/* LEFT: TRENDS */}
          <section className="rounded-3xl border border-gray-200/70 bg-white/70 p-4 shadow-card backdrop-blur-sm dark:border-slate-800/70 dark:bg-slate-900/45">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="ui-kicker">Climate trends</p>
                <p className="ui-subtle mt-1">
                  Last {trendLabel} · showing {activeTrendCount}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setTrendMode("30d")}
                  className={
                    trendMode === "30d"
                      ? "h-8 rounded-lg bg-primary-600 px-3 font-semibold text-white"
                      : "h-8 rounded-lg border border-gray-200 bg-white px-3 font-semibold text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900"
                  }
                >
                  30 days
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMode("12m")}
                  className={
                    trendMode === "12m"
                      ? "h-8 rounded-lg bg-primary-600 px-3 font-semibold text-white"
                      : "h-8 rounded-lg border border-gray-200 bg-white px-3 font-semibold text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900"
                  }
                >
                  12 months
                </button>
              </div>
            </header>

            <div className="mt-4 overflow-hidden rounded-2xl border border-gray-200/70 bg-white/50 dark:border-slate-800/70 dark:bg-slate-950/35">
              <div className="px-4 pt-3">
                <TabBar
                  items={[
                    { value: "temperature", label: "Temperature" },
                    { value: "rainfall", label: "Rainfall" },
                    { value: "humidity", label: "Humidity" },
                  ]}
                  value={chartTab}
                  onChange={(v) => setChartTab(v as "temperature" | "rainfall" | "humidity")}
                />
              </div>

              <div className="p-4">
                {chartTab === "temperature" ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300">
                        <ThermometerSun className="h-4 w-4" />
                      </span>
                      <p className="ui-metric-title">Temperature</p>
                    </div>
                    <div className="mt-3 h-64">
                      {tempChart.length === 0 ? (
                        <p className="text-sm text-gray-600 dark:text-slate-300">
                          {loading ? "Loading temperature…" : "No temperature data available."}
                        </p>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={tempChart} margin={{ bottom: 52 }}>
                            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                            <XAxis 
                              dataKey="date" 
                              tick={<ChartXAxisTick mode={chartTickMode} />} 
                              interval={tempXInterval} 
                              tickMargin={4} 
                            />
                            <YAxis />
                            <Tooltip
                              labelFormatter={(label) => formatLabelDate(String(label))}
                              formatter={(value: any) => [`${Number(value).toFixed(1)} °C`, "Temp"]}
                            />
                            <Line type="monotone" dataKey="value" stroke="#b91c1c" strokeWidth={2} dot={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </>
                ) : null}

                {chartTab === "rainfall" ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
                        <Droplet className="h-4 w-4" />
                      </span>
                      <p className="ui-metric-title">Rainfall</p>
                    </div>
                    <div className="mt-3 h-64">
                      {rainChart.length === 0 ? (
                        <p className="text-sm text-gray-600 dark:text-slate-300">
                          {loading ? "Loading rainfall…" : "No rainfall data available."}
                        </p>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={rainChart} margin={{ bottom: 52 }}>
                            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                            <XAxis 
                              dataKey="date" 
                              tick={<ChartXAxisTick mode={chartTickMode} />} 
                              interval={rainXInterval} 
                              tickMargin={4} 
                            />
                            <YAxis />
                            <Tooltip
                              labelFormatter={(label) => formatLabelDate(String(label))}
                              formatter={(value: any) => [`${Number(value).toFixed(1)} mm`, trendMode === "12m" ? "Weekly" : "Daily"]}
                            />
                            <Bar dataKey="value" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </>
                ) : null}

                {chartTab === "humidity" ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-cyan-50 text-cyan-600 dark:bg-cyan-500/10 dark:text-cyan-300">
                        <Droplet className="h-4 w-4" />
                      </span>
                      <p className="ui-metric-title">Relative Humidity</p>
                    </div>
                    <div className="mt-3 h-64">
                      {humidityChart.length === 0 ? (
                        <p className="text-sm text-gray-600 dark:text-slate-300">
                          {loading ? "Loading humidity…" : "No humidity data available."}
                        </p>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={humidityChart} margin={{ bottom: 52 }}>
                            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                            <XAxis 
                              dataKey="date" 
                              tick={<ChartXAxisTick mode={chartTickMode} />} 
                              interval={getXAxisInterval(humidityChart.length)} 
                              tickMargin={4} 
                            />
                            <YAxis domain={['auto', 'auto']} />
                            <Tooltip
                              labelFormatter={(label) => formatLabelDate(String(label))}
                              formatter={(value: any) => [`${Number(value).toFixed(1)} %`, "Humidity"]}
                            />
                            <Line type="monotone" dataKey="value" stroke="#06b6d4" strokeWidth={2} dot={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </>
                ) : null}

              </div>
            </div>

            <p className="mt-3 ui-subtle">
              Note: Vegetation updates every ~8–16 days. Use Explore later for long-term vegetation trends.
            </p>
          </section>

          {/* RIGHT: SIGNALS */}
          <aside className="space-y-4">
            <section className="rounded-3xl border border-gray-200/70 bg-white/70 p-4 shadow-card backdrop-blur-sm dark:border-slate-800/70 dark:bg-slate-900/45">
              <header>
                <p className="ui-kicker">Signals</p>
                <p className="ui-subtle mt-1">Compact drought + vegetation indicators.</p>
              </header>

              <div className="mt-4 overflow-hidden rounded-2xl border border-gray-200/70 bg-white/50 dark:border-slate-800/70 dark:bg-slate-950/35">
                <div className="px-3 pt-3">
                  <TabBar
                    items={[
                      { value: "drought", label: "Drought" },
                      { value: "vegetation", label: "Vegetation" },
                    ]}
                    value={indicesTab}
                    onChange={setIndicesTab}
                  />
                </div>

                {indicesTab === "drought" ? (
                  <>
                    <div className="px-3 pt-3">
                      <p className="text-xs font-semibold text-gray-700 dark:text-slate-100">Drought indices</p>
                      <p className="mt-1 text-[11px] font-medium text-gray-500 dark:text-slate-400">
                        SPI/SPEI (negative = drier)
                      </p>
                    </div>
                    <div className="divide-y divide-gray-200/70 dark:divide-slate-800/70">
                      {[
                        { key: "SPI-3", latest: spi3Latest },
                        { key: "SPI-6", latest: spi6Latest },
                        { key: "SPI-12", latest: spi12Latest },
                        { key: "SPEI-6", latest: spei6Latest },
                      ].map((row) => {
                        const v = typeof row.latest?.value === "number" ? row.latest.value : undefined;
                        return (
                          <div key={row.key} className="px-3 py-2">
                            <div className="flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-gray-800 dark:text-slate-100">
                                  {row.key}
                                </p>
                                <p className="mt-0.5 text-[11px] font-medium text-gray-500 dark:text-slate-400">
                                  {formatLabelDate(row.latest?.date)}{" "}
                                  {daysAgoLabel(row.latest?.date) ? `· ${daysAgoLabel(row.latest?.date)}` : ""}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${indexPillClass(v)}`}
                                >
                                  {typeof v === "number" ? (v < 0 ? "Dry" : v > 0 ? "Wet" : "Neutral") : "No data"}
                                </span>
                                <span className={`tabular-nums text-sm font-extrabold ${indexValueClass(v)}`}>
                                  {typeof v === "number" ? v.toFixed(2) : "—"}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : null}

                {indicesTab === "vegetation" ? (
                  <>
                    <div className="px-3 pt-3">
                      <p className="text-xs font-semibold text-gray-700 dark:text-slate-100">Vegetation</p>
                      <p className="mt-1 text-[11px] font-medium text-gray-500 dark:text-slate-400">
                        VCI/NDVI (lower = stress)
                      </p>
                    </div>
                    <div className="divide-y divide-gray-200/70 dark:divide-slate-800/70">
                      {[
                        {
                          key: "VCI",
                          value: typeof vciPercent === "number" ? vciPercent : undefined,
                          date: vciLatest?.date,
                          kind: "vci" as const,
                          format: (val: number) => `${val.toFixed(0)}%`,
                        },
                        {
                          key: "NDVI",
                          value: typeof ndviLatest?.value === "number" ? ndviLatest.value : undefined,
                          date: ndviLatest?.date,
                          kind: "ndvi" as const,
                          format: (val: number) => val.toFixed(2),
                        },
                      ].map((row) => {
                        const tone = vegetationTone(row.value, row.kind);
                        return (
                          <div key={row.key} className="px-3 py-2">
                            <div className="flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-gray-800 dark:text-slate-100">
                                  {row.key}
                                </p>
                                <p className="mt-0.5 text-[11px] font-medium text-gray-500 dark:text-slate-400">
                                  {formatLabelDate(row.date)}{" "}
                                  {daysAgoLabel(row.date) ? `· ${daysAgoLabel(row.date)}` : ""}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${vegetationPillClass(tone)}`}
                                >
                                  {row.value !== undefined ? vegetationStatusLabel(tone) : "No data"}
                                </span>
                                <span className={`tabular-nums text-sm font-extrabold ${vegetationValueClass(tone)}`}>
                                  {row.value !== undefined ? row.format(row.value) : "—"}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {vegetationDatasetLatest ? (
                      <p className="px-3 pb-3 pt-2 text-[11px] font-medium text-gray-500 dark:text-slate-400">
                        MODIS updated:{" "}
                        <span className="font-semibold text-gray-700 dark:text-slate-100">
                          {formatLabelDate(vegetationDatasetLatest)}
                        </span>
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
            </section>
          </aside>
        </div>

        {/* NEXT ACTIONS */}
        <section className="rounded-3xl border border-gray-200/70 bg-white/70 p-4 shadow-card backdrop-blur-sm dark:border-slate-800/70 dark:bg-slate-900/45">
          <header>
            <p className="ui-kicker">Next actions</p>
            <p className="ui-subtle mt-1">Jump to maps, analysis, or dataset pages.</p>
          </header>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <QuickActionCard title="Spatial" description="View districts on the map." icon={MapIcon} to="/spatial" />
            <QuickActionCard
              title="Monitoring"
              description="Track live alerts and trends."
              icon={BarChart3}
              to="/monitoring"
            />
            <QuickActionCard
              title="Analytics"
              description="Compare districts and trends."
              icon={TrendingUp}
              to="/analytics"
            />
            <QuickActionCard
              title="Data"
              description="Check dataset status and freshness."
              icon={Database}
              to="/dashboard"
              disabled
            />
          </div>
        </section>
      </div>
    </DashboardShell>
  );
};

export default OverviewPage;


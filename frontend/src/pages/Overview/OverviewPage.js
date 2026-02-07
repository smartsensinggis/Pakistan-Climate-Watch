import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { differenceInCalendarDays, format, startOfMonth, subDays } from "date-fns";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, } from "recharts";
import { AlertTriangle, BarChart3, Check, ChevronDown, Database, Droplet, Map as MapIcon, MapPin, ThermometerSun, TrendingUp, Wind, X, } from "lucide-react";
import { DashboardShell } from "../../layout/DashboardShell";
import { useExploreState } from "../../hooks/useExploreState";
import { useDistrictOverviewData } from "../../hooks/useDistrictOverviewData";
import { useDataFreshness } from "../../hooks/useDataFreshness";
import { apiConfig } from "../../config/apiConfig";
const safeDate = (value) => {
    if (!value)
        return undefined;
    const d = new Date(value);
    if (Number.isNaN(d.getTime()))
        return undefined;
    return d;
};
const formatLabelDate = (value) => {
    const d = safeDate(value);
    return d ? format(d, "MMM d, yyyy") : "—";
};
const daysAgoLabel = (value) => {
    const d = safeDate(value);
    if (!d)
        return "";
    const diff = differenceInCalendarDays(new Date(), d);
    if (diff === 0)
        return "today";
    if (diff === 1)
        return "1 day ago";
    return `${diff} days ago`;
};
const observationLabel = (value) => {
    if (!value)
        return "Last obs: —";
    const age = daysAgoLabel(value);
    const dateLabel = formatLabelDate(value);
    return age ? `Last obs: ${dateLabel} · ${age}` : `Last obs: ${dateLabel}`;
};
const latestPoint = (points) => {
    if (!points?.length)
        return undefined;
    // dates are ISO YYYY-MM-DD, lexicographic max works
    return points.reduce((max, item) => (item.date > max.date ? item : max), points[0]);
};
const lastNPoints = (points, n) => {
    if (!points?.length)
        return [];
    const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.slice(Math.max(0, sorted.length - n));
};
const windowByDays = (points, days) => {
    if (!points?.length)
        return [];
    const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
    const last = sorted[sorted.length - 1];
    const end = safeDate(last?.date) ?? new Date();
    const start = subDays(end, Math.max(0, days - 1));
    return sorted.filter((p) => {
        const d = safeDate(p.date);
        return d ? d >= start && d <= end : false;
    });
};
const monthlyAggregate = (points, reducer) => {
    if (!points?.length)
        return [];
    const map = new Map();
    for (const p of points) {
        const d = safeDate(p.date);
        if (!d || typeof p.value !== "number" || !Number.isFinite(p.value))
            continue;
        const key = format(startOfMonth(d), "yyyy-MM-01");
        const prev = map.get(key) ?? { sum: 0, count: 0 };
        map.set(key, { sum: prev.sum + p.value, count: prev.count + 1 });
    }
    const out = [];
    for (const [date, agg] of map.entries()) {
        if (!agg.count)
            continue;
        out.push({
            date,
            value: reducer === "sum" ? agg.sum : agg.sum / agg.count,
        });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
};
const DisabledLink = ({ to, children, }) => (_jsx("a", { href: to, onClick: (e) => e.preventDefault(), "aria-disabled": "true", className: "text-gray-400 dark:text-slate-500 cursor-not-allowed", title: "Coming soon", children: children }));
const QuickActionCard = ({ title, description, icon: Icon, to, disabled, }) => {
    const base = "group relative rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition-colors dark:border-slate-800 dark:bg-slate-950/40";
    const content = (_jsxs("div", { className: base, children: [_jsxs("div", { className: "flex items-start justify-between gap-3", children: [_jsx("span", { className: "inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: _jsx(Icon, { className: "h-4 w-4" }) }), _jsx("span", { className: "text-xs font-semibold text-slate-400 group-hover:text-slate-500 dark:text-slate-500 dark:group-hover:text-slate-400", children: disabled ? "Coming soon" : "Open" })] }), _jsxs("div", { className: "mt-3", children: [_jsx("p", { className: "font-display text-sm font-semibold tracking-tight text-gray-900 dark:text-slate-50", children: title }), _jsx("p", { className: "mt-1 ui-subtle", children: description })] })] }));
    if (disabled) {
        return (_jsx(DisabledLink, { to: to, children: _jsx("div", { className: "opacity-75", children: content }) }));
    }
    return (_jsx(Link, { to: to, className: "block", children: _jsx("div", { className: "hover:shadow-card-hover", children: content }) }));
};
export const OverviewPage = () => {
    const explore = useExploreState();
    const freshness = useDataFreshness();
    const [provinceId, setProvinceId] = useState("");
    const [districtId, setDistrictId] = useState("");
    const [trendMode, setTrendMode] = useState("30d");
    const [chartTab, setChartTab] = useState("temperature");
    const [indicesTab, setIndicesTab] = useState("drought");
    const provinceOptions = explore.options?.provinces ?? [];
    const districtOptionsAll = explore.options?.districts ?? [];
    const districtOptions = useMemo(() => {
        return districtOptionsAll.filter((d) => provinceId ? String(d.province_id) === String(provinceId) : true);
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
    const provinceSelectOptions = useMemo(() => {
        return provinceOptions.map((p) => ({
            value: String(p.province_id),
            label: p.province_name,
        }));
    }, [provinceOptions]);
    const districtSelectOptions = useMemo(() => {
        return districtOptions.map((d) => ({
            value: String(d.district_id),
            label: d.district_name,
        }));
    }, [districtOptions]);
    const CommandSelect = ({ value, options, placeholder, disabled, onChange, buttonClassName, menuAlign = "left", }) => {
        const [open, setOpen] = useState(false);
        const rootRef = useRef(null);
        const selected = options.find((o) => o.value === value);
        useEffect(() => {
            if (!open)
                return;
            const onDocMouseDown = (e) => {
                if (!rootRef.current)
                    return;
                if (!rootRef.current.contains(e.target)) {
                    setOpen(false);
                }
            };
            const onKeyDown = (e) => {
                if (e.key === "Escape")
                    setOpen(false);
            };
            document.addEventListener("mousedown", onDocMouseDown);
            document.addEventListener("keydown", onKeyDown);
            return () => {
                document.removeEventListener("mousedown", onDocMouseDown);
                document.removeEventListener("keydown", onKeyDown);
            };
        }, [open]);
        return (_jsxs("div", { ref: rootRef, className: "relative", children: [_jsxs("button", { type: "button", disabled: disabled, onClick: () => setOpen((v) => !v), className: [
                        "inline-flex h-8 items-center gap-2 rounded-xl bg-transparent px-2 text-left text-sm font-semibold text-gray-900",
                        "hover:bg-slate-100/70 disabled:opacity-60 disabled:hover:bg-transparent",
                        "dark:text-white dark:hover:bg-slate-800/60",
                        buttonClassName ?? "",
                    ].join(" "), "aria-haspopup": "listbox", "aria-expanded": open, children: [_jsx("span", { className: "min-w-0 flex-1 truncate", children: selected?.label ?? placeholder }), _jsx(ChevronDown, { className: "h-4 w-4 text-slate-500 dark:text-slate-300" })] }), open ? (_jsx("div", { role: "listbox", className: [
                        "absolute z-50 mt-2 w-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl",
                        "dark:border-slate-800 dark:bg-slate-950",
                        menuAlign === "right" ? "right-0" : "left-0",
                    ].join(" "), children: _jsx("div", { className: "max-h-64 overflow-auto py-1", children: options.length === 0 ? (_jsx("div", { className: "px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400", children: disabled ? "Disabled" : "No options" })) : (options.map((opt) => {
                            const active = opt.value === value;
                            return (_jsxs("button", { type: "button", onClick: () => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }, className: [
                                    "flex w-full items-center justify-between gap-3 px-3 py-2 text-sm",
                                    active
                                        ? "bg-primary-600 text-white"
                                        : "text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-900",
                                ].join(" "), children: [_jsx("span", { className: "truncate", children: opt.label }), active ? _jsx(Check, { className: "h-4 w-4" }) : _jsx("span", { className: "h-4 w-4" })] }, opt.value));
                        })) }) })) : null] }));
    };
    const latestByVariable = useMemo(() => {
        const temperature = freshness.datasets.find((d) => d.id === "temperature")?.latest_date;
        const rainfall = freshness.datasets.find((d) => d.id === "rainfall")?.latest_date;
        const ndvi = freshness.datasets.find((d) => d.id === "ndvi")?.latest_date;
        return {
            temp_mean: temperature,
            precipitation: rainfall,
            precipitation_anomaly: rainfall,
            ndvi,
            vci: ndvi,
        };
    }, [freshness.datasets]);
    // Initialize default province based on Lahore.
    useEffect(() => {
        if (!explore.options)
            return;
        const defaultDistrict = districtOptionsAll.find((d) => d.district_name.toLowerCase().includes("lahore")) ??
            districtOptionsAll[0];
        if (!defaultDistrict)
            return;
        setDistrictId(String(defaultDistrict.district_id));
        setProvinceId(String(defaultDistrict.province_id));
    }, [explore.options, districtOptionsAll]);
    const handleProvinceChange = (value) => {
        setProvinceId(value);
        const nextDistrict = districtOptionsAll.find((d) => String(d.province_id) === String(value));
        setDistrictId(nextDistrict ? String(nextDistrict.district_id) : "");
    };
    const overviewData = useDistrictOverviewData(districtId || undefined, district?.data_id, latestByVariable);
    const { series, loading, error } = overviewData;
    const tempLatest = latestPoint(series.temp_mean);
    const rainLatest = latestPoint(series.precipitation);
    const precipAnomalyLatest = latestPoint(series.precipitation_anomaly);
    const ndviLatest = latestPoint(series.ndvi);
    const vciLatest = latestPoint(series.vci);
    const spi3Latest = latestPoint(series.spi3);
    const spi6Latest = latestPoint(series.spi6);
    const spi12Latest = latestPoint(series.spi12);
    const spei6Latest = latestPoint(series.spei6);
    const vegetationDatasetLatest = latestByVariable.ndvi;
    const vciPercent = typeof vciLatest?.value === "number"
        ? Math.max(0, Math.min(100, vciLatest.value))
        : undefined;
    // Trend mode:
    // - 30d: show recent raw points (whatever frequency exists)
    // - 12m: show monthly aggregates for all 3 charts (consistent comparison)
    const tempChart = trendMode === "12m"
        ? lastNPoints(monthlyAggregate(series.temp_mean, "avg"), 12)
        : windowByDays(series.temp_mean, 30);
    const rainChart = trendMode === "12m"
        ? lastNPoints(monthlyAggregate(series.precipitation, "sum"), 12)
        : windowByDays(series.precipitation, 30);
    const activeTrendCount = chartTab === "temperature" ? tempChart.length : rainChart.length;
    const trendLabel = trendMode === "12m" ? "12 months" : "30 days";
    const TabBar = ({ items, value, onChange, }) => (_jsx("div", { className: "flex items-center gap-1 border-b border-gray-200/70 dark:border-slate-800/70", children: items.map((item) => {
            const active = item.value === value;
            return (_jsxs("button", { type: "button", onClick: () => onChange(item.value), className: [
                    "relative -mb-px px-3 py-2 text-xs font-semibold transition-colors",
                    active
                        ? "text-gray-900 dark:text-white"
                        : "text-gray-500 hover:text-gray-900 dark:text-slate-400 dark:hover:text-white",
                ].join(" "), children: [item.label, active ? (_jsx("span", { className: "absolute left-2 right-2 -bottom-px h-0.5 rounded-full bg-primary-600" })) : null] }, item.value));
        }) }));
    const indexTone = (value) => {
        if (typeof value !== "number" || !Number.isFinite(value))
            return "neutral";
        if (value <= -1.5)
            return "severe_dry";
        if (value < -0.5)
            return "dry";
        if (value >= 1.5)
            return "severe_wet";
        if (value > 0.5)
            return "wet";
        return "neutral";
    };
    const indexValueClass = (value) => {
        const tone = indexTone(value);
        if (tone === "severe_dry")
            return "text-rose-700 dark:text-rose-300";
        if (tone === "dry")
            return "text-amber-700 dark:text-amber-300";
        if (tone === "severe_wet")
            return "text-sky-700 dark:text-sky-300";
        if (tone === "wet")
            return "text-emerald-700 dark:text-emerald-300";
        return "text-gray-900 dark:text-slate-50";
    };
    const indexPillClass = (value) => {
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
    const chartTick = (value) => {
        const d = safeDate(value);
        if (!d)
            return value;
        return trendMode === "12m" ? format(d, "MMM yy") : format(d, "MMM d");
    };
    const ageDays = (value) => {
        const d = safeDate(value);
        if (!d)
            return undefined;
        return differenceInCalendarDays(new Date(), d);
    };
    const kpiChip = (kind, date) => {
        const days = ageDays(date);
        if (typeof days !== "number") {
            return {
                label: loading ? "Loading" : "Missing",
                className: "bg-gray-50 text-gray-700 ring-1 ring-gray-200 dark:bg-slate-800/60 dark:text-slate-200 dark:ring-slate-700/70",
            };
        }
        const freshMax = kind === "daily" ? 2 : kind === "veg" ? 20 : 31;
        const staleMax = kind === "daily" ? 7 : kind === "veg" ? 45 : 93;
        if (days <= freshMax) {
            return {
                label: "Fresh",
                className: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/20",
            };
        }
        if (days <= staleMax) {
            return {
                label: "Stale",
                className: "bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/20",
            };
        }
        return {
            label: "Old",
            className: "bg-rose-50 text-rose-800 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/20",
        };
    };
    return (_jsx(DashboardShell, { pageTitle: "Overview", children: _jsxs("div", { className: "mx-auto w-full max-w-7xl space-y-4", children: [_jsxs("section", { className: "-mx-4 border-b border-gray-200/70 bg-white/70 px-4 py-2 dark:border-slate-800/70 dark:bg-slate-950/40", children: [_jsxs("header", { className: "flex flex-col gap-2 md:flex-row md:items-center md:justify-between", children: [_jsx("div", { className: "flex items-center gap-2", children: _jsxs("div", { className: "flex items-center gap-2 rounded-2xl border border-gray-300/70 bg-white/80 px-2 py-1 shadow-sm dark:border-slate-700/70 dark:bg-slate-950/35", children: [_jsx("span", { className: "inline-flex h-7 w-7 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200", children: _jsx(MapPin, { className: "h-4 w-4" }) }), _jsxs("div", { className: "flex items-center", children: [_jsx(CommandSelect, { value: provinceId, options: provinceSelectOptions, placeholder: explore.loading ? "Loading provinces…" : "Select province…", disabled: !provinceSelectOptions.length, onChange: (val) => handleProvinceChange(val), buttonClassName: "w-[170px] sm:w-[200px]" }), _jsx("div", { className: "mx-2 h-6 w-px bg-gray-200/70 dark:bg-slate-800/70" }), _jsx(CommandSelect, { value: districtId, options: districtSelectOptions, placeholder: !provinceId ? "Select district…" : explore.loading ? "Loading districts…" : "Select district…", disabled: !provinceId || !districtSelectOptions.length, onChange: (val) => setDistrictId(val), buttonClassName: "w-[200px] sm:w-[240px]", menuAlign: "right" })] }), provinceId || districtId ? (_jsx("button", { type: "button", onClick: () => {
                                                    setProvinceId("");
                                                    setDistrictId("");
                                                }, className: "ml-1 inline-flex h-7 w-7 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-white", title: "Clear location", "aria-label": "Clear location", children: _jsx(X, { className: "h-4 w-4" }) })) : null] }) }), _jsxs("div", { className: "flex flex-wrap items-center gap-2 md:justify-end", children: [_jsxs("span", { className: "inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800/60 dark:text-slate-200", children: [_jsx("span", { className: "text-slate-500 dark:text-slate-300", children: "Showing" }), _jsx("span", { className: "text-slate-900 dark:text-white", children: districtLabel })] }), _jsxs("span", { className: "inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800/60 dark:text-slate-200", children: [_jsx("span", { className: "text-slate-500 dark:text-slate-300", children: "Last sync" }), _jsx("span", { className: "text-slate-900 dark:text-white", children: freshness.generatedAt ? formatLabelDate(freshness.generatedAt) : freshness.loading ? "Loading…" : "—" })] }), error && (_jsxs("span", { className: "inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-100", title: error, children: [_jsx(AlertTriangle, { className: "h-3.5 w-3.5" }), "Notice"] }))] })] }), explore.error && (_jsxs("div", { className: "mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-100", children: [_jsx("p", { className: "font-semibold", children: "Locations failed to load." }), _jsxs("p", { className: "mt-1 text-xs", children: ["Make sure the backend is running and reachable at", " ", _jsx("span", { className: "font-mono", children: apiConfig.baseURL }), "."] }), _jsx("button", { type: "button", onClick: () => explore.loadOptions(), className: "mt-2 inline-flex h-9 items-center justify-center rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700", children: "Retry" })] }))] }), _jsx("section", { className: "-mx-4 px-4", children: _jsx("div", { className: "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3", children: [
                            {
                                key: "temp",
                                title: "Temperature",
                                icon: ThermometerSun,
                                iconClass: "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300",
                                value: typeof tempLatest?.value === "number" ? tempLatest.value.toFixed(1) : "—",
                                unit: "°C",
                                kind: "daily",
                                date: tempLatest?.date,
                                chart: lastNPoints(series.temp_mean, 12),
                                stroke: "#ef4444",
                            },
                            {
                                key: "rain",
                                title: "Rainfall",
                                icon: Droplet,
                                iconClass: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300",
                                value: typeof rainLatest?.value === "number" ? rainLatest.value.toFixed(1) : "—",
                                unit: "mm",
                                kind: "daily",
                                date: rainLatest?.date,
                                chart: lastNPoints(series.precipitation, 12),
                                stroke: "#3b82f6",
                            },
                            {
                                key: "anom",
                                title: "Precip anomaly",
                                icon: Wind,
                                iconClass: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300",
                                value: typeof precipAnomalyLatest?.value === "number"
                                    ? precipAnomalyLatest.value.toFixed(1)
                                    : "—",
                                unit: "%",
                                kind: "daily",
                                date: precipAnomalyLatest?.date,
                                chart: lastNPoints(series.precipitation_anomaly, 12),
                                stroke: "#6366f1",
                            },
                        ].map((kpi) => {
                            const Icon = kpi.icon;
                            const chip = kpiChip(kpi.kind, kpi.date);
                            return (_jsxs("div", { className: "relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-4 shadow-[0_1px_0_rgba(15,23,42,0.04)] dark:border-slate-800/70 dark:bg-slate-950/40", children: [_jsx("div", { className: "pointer-events-none absolute inset-0 bg-gradient-to-br from-primary-500/[0.06] via-transparent to-transparent dark:from-primary-500/[0.10]" }), _jsx("div", { className: "relative flex items-start justify-between gap-3", children: _jsxs("div", { className: "min-w-0", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: `inline-flex h-8 w-8 items-center justify-center rounded-2xl ${kpi.iconClass}`, children: _jsx(Icon, { className: "h-4 w-4" }) }), _jsx("p", { className: "text-[12px] font-semibold tracking-tight text-slate-800 dark:text-slate-100", children: kpi.title })] }), _jsxs("div", { className: "mt-3 grid grid-cols-[1fr_auto] items-end gap-3", children: [_jsxs("p", { className: "flex items-end gap-1 tabular-nums", children: [_jsx("span", { className: "text-[30px] font-extrabold leading-none tracking-tight text-slate-900 dark:text-white", children: kpi.value }), kpi.unit ? (_jsx("span", { className: "pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-300", children: kpi.unit })) : null] }), _jsxs("div", { className: "flex flex-col items-end gap-2", children: [_jsx("span", { className: `inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${chip.className}`, children: chip.label }), _jsx("div", { className: "h-9 w-20", children: kpi.chart.length === 0 ? (_jsx("div", { className: "h-full w-full rounded-lg border border-dashed border-slate-200 dark:border-slate-800" })) : (_jsx(ResponsiveContainer, { width: "100%", height: "100%", children: _jsx(LineChart, { data: kpi.chart, children: _jsx(Line, { type: "monotone", dataKey: "value", stroke: kpi.stroke, strokeWidth: 2, dot: false }) }) })) })] })] }), _jsx("p", { className: "mt-2 text-[11px] font-medium text-slate-500 dark:text-slate-400", children: kpi.date ? observationLabel(kpi.date) : loading ? "Loading…" : "No observations" })] }) })] }, kpi.key));
                        }) }) }), _jsxs("div", { className: "grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]", children: [_jsxs("section", { className: "rounded-3xl border border-gray-200/70 bg-white/70 p-4 shadow-card backdrop-blur-sm dark:border-slate-800/70 dark:bg-slate-900/45", children: [_jsxs("header", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsxs("div", { children: [_jsx("p", { className: "ui-kicker", children: "Climate trends" }), _jsxs("p", { className: "ui-subtle mt-1", children: ["Last ", trendLabel, " \u00B7 showing ", activeTrendCount] })] }), _jsxs("div", { className: "flex items-center gap-2 text-xs", children: [_jsx("button", { type: "button", onClick: () => setTrendMode("30d"), className: trendMode === "30d"
                                                        ? "h-8 rounded-lg bg-primary-600 px-3 font-semibold text-white"
                                                        : "h-8 rounded-lg border border-gray-200 bg-white px-3 font-semibold text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900", children: "30 days" }), _jsx("button", { type: "button", onClick: () => setTrendMode("12m"), className: trendMode === "12m"
                                                        ? "h-8 rounded-lg bg-primary-600 px-3 font-semibold text-white"
                                                        : "h-8 rounded-lg border border-gray-200 bg-white px-3 font-semibold text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900", children: "12 months" })] })] }), _jsxs("div", { className: "mt-4 overflow-hidden rounded-2xl border border-gray-200/70 bg-white/50 dark:border-slate-800/70 dark:bg-slate-950/35", children: [_jsx("div", { className: "px-4 pt-3", children: _jsx(TabBar, { items: [
                                                    { value: "temperature", label: "Temperature" },
                                                    { value: "rainfall", label: "Rainfall" },
                                                ], value: chartTab, onChange: setChartTab }) }), _jsxs("div", { className: "p-4", children: [chartTab === "temperature" ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: "inline-flex h-7 w-7 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300", children: _jsx(ThermometerSun, { className: "h-4 w-4" }) }), _jsx("p", { className: "ui-metric-title", children: "Temperature" })] }), _jsx("div", { className: "mt-3 h-64", children: tempChart.length === 0 ? (_jsx("p", { className: "text-sm text-gray-600 dark:text-slate-300", children: loading ? "Loading temperature…" : "No temperature data available." })) : (_jsx(ResponsiveContainer, { width: "100%", height: "100%", children: _jsxs(LineChart, { data: tempChart, children: [_jsx(CartesianGrid, { strokeDasharray: "3 3", strokeOpacity: 0.2 }), _jsx(XAxis, { dataKey: "date", tickFormatter: chartTick }), _jsx(YAxis, {}), _jsx(Tooltip, { labelFormatter: (label) => formatLabelDate(String(label)), formatter: (value) => [`${Number(value).toFixed(1)} °C`, "Temp"] }), _jsx(Line, { type: "monotone", dataKey: "value", stroke: "#ef4444", strokeWidth: 2, dot: false })] }) })) })] })) : null, chartTab === "rainfall" ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: "inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300", children: _jsx(Droplet, { className: "h-4 w-4" }) }), _jsx("p", { className: "ui-metric-title", children: "Rainfall" })] }), _jsx("div", { className: "mt-3 h-64", children: rainChart.length === 0 ? (_jsx("p", { className: "text-sm text-gray-600 dark:text-slate-300", children: loading ? "Loading rainfall…" : "No rainfall data available." })) : (_jsx(ResponsiveContainer, { width: "100%", height: "100%", children: _jsxs(BarChart, { data: rainChart, children: [_jsx(CartesianGrid, { strokeDasharray: "3 3", strokeOpacity: 0.2 }), _jsx(XAxis, { dataKey: "date", tickFormatter: chartTick }), _jsx(YAxis, {}), _jsx(Tooltip, { labelFormatter: (label) => formatLabelDate(String(label)), formatter: (value) => [`${Number(value).toFixed(1)} mm`, "Rain"] }), _jsx(Bar, { dataKey: "value", fill: "#3b82f6", radius: [6, 6, 0, 0] })] }) })) })] })) : null] })] }), _jsx("p", { className: "mt-3 ui-subtle", children: "Note: Vegetation updates every ~8\u201316 days. Use Explore later for long-term vegetation trends." })] }), _jsx("aside", { className: "space-y-4", children: _jsxs("section", { className: "rounded-3xl border border-gray-200/70 bg-white/70 p-4 shadow-card backdrop-blur-sm dark:border-slate-800/70 dark:bg-slate-900/45", children: [_jsxs("header", { children: [_jsx("p", { className: "ui-kicker", children: "Signals" }), _jsx("p", { className: "ui-subtle mt-1", children: "Compact drought + vegetation indicators." })] }), _jsxs("div", { className: "mt-4 overflow-hidden rounded-2xl border border-gray-200/70 bg-white/50 dark:border-slate-800/70 dark:bg-slate-950/35", children: [_jsx("div", { className: "px-3 pt-3", children: _jsx(TabBar, { items: [
                                                        { value: "drought", label: "Drought" },
                                                        { value: "vegetation", label: "Vegetation" },
                                                    ], value: indicesTab, onChange: setIndicesTab }) }), indicesTab === "drought" ? (_jsxs(_Fragment, { children: [_jsxs("div", { className: "px-3 pt-3", children: [_jsx("p", { className: "text-xs font-semibold text-gray-700 dark:text-slate-100", children: "Drought indices" }), _jsx("p", { className: "mt-1 text-[11px] font-medium text-gray-500 dark:text-slate-400", children: "SPI/SPEI (negative = drier)" })] }), _jsx("div", { className: "divide-y divide-gray-200/70 dark:divide-slate-800/70", children: [
                                                            { key: "SPI-3", latest: spi3Latest },
                                                            { key: "SPI-6", latest: spi6Latest },
                                                            { key: "SPI-12", latest: spi12Latest },
                                                            { key: "SPEI-6", latest: spei6Latest },
                                                        ].map((row) => {
                                                            const v = typeof row.latest?.value === "number" ? row.latest.value : undefined;
                                                            return (_jsx("div", { className: "px-3 py-2", children: _jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsxs("div", { className: "min-w-0", children: [_jsx("p", { className: "text-xs font-semibold text-gray-800 dark:text-slate-100", children: row.key }), _jsxs("p", { className: "mt-0.5 text-[11px] font-medium text-gray-500 dark:text-slate-400", children: [formatLabelDate(row.latest?.date), " ", daysAgoLabel(row.latest?.date) ? `· ${daysAgoLabel(row.latest?.date)}` : ""] })] }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: `inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${indexPillClass(v)}`, children: typeof v === "number" ? (v < 0 ? "Dry" : v > 0 ? "Wet" : "Neutral") : "No data" }), _jsx("span", { className: `tabular-nums text-sm font-extrabold ${indexValueClass(v)}`, children: typeof v === "number" ? v.toFixed(2) : "—" })] })] }) }, row.key));
                                                        }) })] })) : null, indicesTab === "vegetation" ? (_jsxs("div", { className: "p-3", children: [_jsx("p", { className: "text-xs font-semibold text-gray-700 dark:text-slate-100", children: "Vegetation" }), _jsxs("div", { className: "mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-1", children: [_jsxs("div", { className: "flex items-center justify-between gap-3 rounded-xl border border-gray-200/70 bg-white/60 px-3 py-2 dark:border-slate-800/70 dark:bg-slate-950/25", children: [_jsxs("div", { children: [_jsx("p", { className: "text-xs font-semibold text-gray-800 dark:text-slate-100", children: "VCI" }), _jsx("p", { className: "mt-0.5 text-[11px] font-medium text-gray-500 dark:text-slate-400", children: observationLabel(vciLatest?.date) })] }), _jsx("span", { className: "tabular-nums text-lg font-extrabold text-gray-900 dark:text-white", children: typeof vciPercent === "number" ? `${vciPercent.toFixed(0)}%` : "—" })] }), _jsxs("div", { className: "flex items-center justify-between gap-3 rounded-xl border border-gray-200/70 bg-white/60 px-3 py-2 dark:border-slate-800/70 dark:bg-slate-950/25", children: [_jsxs("div", { children: [_jsx("p", { className: "text-xs font-semibold text-gray-800 dark:text-slate-100", children: "NDVI" }), _jsx("p", { className: "mt-0.5 text-[11px] font-medium text-gray-500 dark:text-slate-400", children: observationLabel(ndviLatest?.date) })] }), _jsx("span", { className: "tabular-nums text-lg font-extrabold text-gray-900 dark:text-white", children: typeof ndviLatest?.value === "number" ? ndviLatest.value.toFixed(2) : "—" })] })] }), vegetationDatasetLatest ? (_jsxs("p", { className: "mt-2 text-[11px] font-medium text-gray-500 dark:text-slate-400", children: ["MODIS updated:", " ", _jsx("span", { className: "font-semibold text-gray-700 dark:text-slate-100", children: formatLabelDate(vegetationDatasetLatest) })] })) : null] })) : null] })] }) })] }), _jsxs("section", { className: "rounded-3xl border border-gray-200/70 bg-white/70 p-4 shadow-card backdrop-blur-sm dark:border-slate-800/70 dark:bg-slate-900/45", children: [_jsxs("header", { children: [_jsx("p", { className: "ui-kicker", children: "Next actions" }), _jsx("p", { className: "ui-subtle mt-1", children: "Jump to maps, analysis, or dataset pages." })] }), _jsxs("div", { className: "mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4", children: [_jsx(QuickActionCard, { title: "Spatial", description: "View districts on the map.", icon: MapIcon, to: "/spatial" }), _jsx(QuickActionCard, { title: "Explore", description: "Browse long-term historical series.", icon: BarChart3, to: "/dashboard", disabled: true }), _jsx(QuickActionCard, { title: "Analytics", description: "Compare districts and trends.", icon: TrendingUp, to: "/dashboard", disabled: true }), _jsx(QuickActionCard, { title: "Data", description: "Check dataset status and freshness.", icon: Database, to: "/dashboard", disabled: true })] })] })] }) }));
};
export default OverviewPage;

import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import "./dashboard-modules.css";
const formatStatus = (value, thresholds) => {
    if (value === undefined || !thresholds)
        return "n/a";
    if (value >= thresholds[1])
        return "High";
    if (value >= thresholds[0])
        return "Elevated";
    return "Normal";
};
const summarizeSeries = (series) => {
    if (!series?.length)
        return undefined;
    const latest = series[series.length - 1].value;
    const recentWindow = series.slice(-7);
    const avg = recentWindow.reduce((acc, point) => acc + point.value, 0) /
        recentWindow.length;
    const prevWindow = series.slice(-14, -7);
    const prevAvg = prevWindow.length > 0
        ? prevWindow.reduce((acc, point) => acc + point.value, 0) /
            prevWindow.length
        : undefined;
    const change = prevAvg !== undefined ? avg - prevAvg : undefined;
    return { latest, avg, change };
};
export const MonitoringMatrix = ({ detail, alertsOnly, series, activeVariable, }) => {
    const latestValues = detail?.latest_values ?? [];
    const snapshotMap = new Map(latestValues.map((item) => [item.variable_id, item.value]));
    const cards = [
        {
            id: "heat",
            label: "Heat Wave Risk",
            value: snapshotMap.get("temp_max"),
            thresholds: [38, 40],
            unit: "°C",
        },
        {
            id: "cool",
            label: "Cool Nights",
            value: snapshotMap.get("temp_min"),
            thresholds: [10, 15],
            unit: "°C",
        },
        {
            id: "rainfall",
            label: "Rainfall",
            value: snapshotMap.get("precipitation"),
            thresholds: [5, 20],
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
        if (!alertsOnly)
            return true;
        if (card.value === undefined || !card.thresholds)
            return false;
        return card.value >= card.thresholds[1];
    });
    const activeStats = summarizeSeries(series);
    if (activeStats) {
        cards.unshift({
            id: "active",
            label: `Active trend (${activeVariable ?? "variable"})`,
            value: activeStats.latest,
            unit: "",
            avg: activeStats.avg,
            change: activeStats.change,
        });
    }
    if (cards.length === 0) {
        return (_jsx("section", { className: "module-card", children: _jsxs("header", { className: "module-card__header", children: [_jsx("h3", { children: "Monitoring" }), _jsx("p", { children: "No alerts for current filters." })] }) }));
    }
    return (_jsxs("section", { className: "module-card", children: [_jsxs("header", { className: "module-card__header", children: [_jsx("h3", { children: "Monitoring" }), _jsx("p", { children: "Live indicators derived from latest snapshots." })] }), _jsx("div", { className: "monitoring-matrix", children: cards.map((card) => (_jsxs("article", { className: "monitoring-card", children: [_jsx("p", { className: "pulse-card__label", children: card.label }), _jsx("p", { className: "pulse-card__value", children: typeof card.value === "number"
                                ? `${card.value.toFixed(1)} ${card.unit}`.trim()
                                : "--" }), card.avg !== undefined && (_jsxs("p", { className: "pulse-card__label", children: ["7d avg: ", card.avg.toFixed(2), " ", card.unit] })), card.change !== undefined && (_jsxs("p", { className: `monitoring-card__delta ${card.change >= 0
                                ? "monitoring-card__delta--positive"
                                : "monitoring-card__delta--negative"}`, children: ["\u03947d ", card.change >= 0 ? "+" : "", card.change.toFixed(2)] })), !card.change && (_jsxs("p", { className: "pulse-card__label", children: ["Status: ", formatStatus(card.value, card.thresholds)] }))] }, card.id))) })] }));
};

import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { format } from "date-fns";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, } from "recharts";
import "./dashboard-modules.css";
const formatDate = (value) => {
    try {
        return format(new Date(value), "MMM d");
    }
    catch {
        return value;
    }
};
const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload?.length)
        return null;
    const point = payload[0].payload;
    return (_jsxs("div", { className: "trend-chart__tooltip", children: [_jsx("strong", { children: formatDate(point.date) }), _jsx("p", { children: point.value.toFixed(2) })] }));
};
const rollingAverage = (series, window = 7) => {
    if (series.length < window)
        return undefined;
    const slice = series.slice(-window);
    const sum = slice.reduce((acc, point) => acc + point.value, 0);
    return sum / window;
};
export const TrendDeck = ({ series, loading, error, datasetLatest }) => {
    const limited = series.slice(-120);
    const chartData = limited.map((point) => ({
        date: point.date,
        value: point.value,
    }));
    const delta = limited.length >= 2
        ? limited[limited.length - 1].value - limited[0].value
        : 0;
    const avg7 = rollingAverage(limited);
    return (_jsxs("section", { className: "module-card trend-deck", children: [_jsxs("header", { className: "module-card__header", children: [_jsx("h3", { children: "Trend Deck" }), _jsxs("p", { children: ["Latest 120 data points, delta & rolling averages.", datasetLatest ? ` • Dataset latest: ${datasetLatest}` : ""] })] }), loading ? (_jsx("p", { children: "Loading time series\u2026" })) : error ? (_jsx("p", { children: error })) : chartData.length === 0 ? (_jsx("p", { children: "No data available for this selection." })) : (_jsxs("div", { className: "trend-chart", children: [_jsx(ResponsiveContainer, { width: "100%", height: 220, children: _jsxs(AreaChart, { data: chartData, margin: { left: 0, right: 0, top: 10 }, children: [_jsx("defs", { children: _jsxs("linearGradient", { id: "colorValue", x1: "0", y1: "0", x2: "0", y2: "1", children: [_jsx("stop", { offset: "5%", stopColor: "#38d7c1", stopOpacity: 0.5 }), _jsx("stop", { offset: "95%", stopColor: "#38d7c1", stopOpacity: 0 })] }) }), _jsx(XAxis, { dataKey: "date", tickFormatter: (value) => formatDate(value), minTickGap: 32 }), _jsx(YAxis, { width: 50, tickLine: false, axisLine: false, fontSize: 12 }), _jsx(Tooltip, { content: _jsx(CustomTooltip, {}) }), _jsx(Area, { type: "monotone", dataKey: "value", stroke: "#38d7c1", strokeWidth: 2, fillOpacity: 1, fill: "url(#colorValue)", isAnimationActive: false })] }) }), _jsxs("div", { className: "trend-chart__meta", children: [_jsxs("span", { children: [formatDate(chartData[0].date), " \u2192", " ", formatDate(chartData[chartData.length - 1].date)] }), _jsxs("span", { children: ["\u0394 ", delta.toFixed(2)] }), avg7 !== undefined && _jsxs("span", { children: ["7d avg ", avg7.toFixed(2)] })] })] }))] }));
};

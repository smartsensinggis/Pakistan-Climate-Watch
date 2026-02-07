import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useDataFreshness } from "../../hooks/useDataFreshness";
import "./dashboard-modules.css";
const statusLabel = (days) => {
    if (days === undefined)
        return "Unknown";
    if (days <= 2)
        return "Fresh";
    if (days <= 7)
        return "Stale";
    return "Outdated";
};
const statusClass = (days) => {
    if (days === undefined)
        return "";
    if (days <= 2)
        return "freshness-chip freshness-chip--fresh";
    if (days <= 7)
        return "freshness-chip freshness-chip--warn";
    return "freshness-chip freshness-chip--stale";
};
export const DataFreshnessWidget = () => {
    const { datasets, generatedAt, loading, error } = useDataFreshness();
    return (_jsxs("section", { className: "module-card freshness-widget", children: [_jsxs("header", { className: "module-card__header", children: [_jsx("h3", { children: "Data Freshness" }), _jsx("p", { children: generatedAt
                            ? `Refreshed ${new Date(generatedAt).toLocaleString()}`
                            : "Live pipeline status" })] }), loading ? (_jsx("p", { children: "Checking latest updates\u2026" })) : error ? (_jsx("p", { children: error })) : (_jsx("div", { className: "freshness-widget__grid", children: datasets.map((dataset) => (_jsxs("article", { className: "freshness-card", children: [_jsxs("div", { children: [_jsx("p", { className: "freshness-card__title", children: dataset.title }), _jsxs("p", { className: "freshness-card__meta", children: [dataset.source, " \u2022 ", dataset.frequency] })] }), _jsxs("div", { className: "freshness-card__status", children: [_jsx("span", { className: statusClass(dataset.days_since_update), children: statusLabel(dataset.days_since_update) }), _jsxs("p", { className: "freshness-card__meta", children: ["Latest:", " ", dataset.latest_date
                                            ? dataset.latest_date
                                            : "no records yet"] })] })] }, dataset.id))) }))] }));
};

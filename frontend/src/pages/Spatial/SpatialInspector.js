import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo } from "react";
import { useDashboardData } from "../../hooks/useDashboardData";
import { useDashboardStore } from "../../state/dashboardStore";
const SpatialInspector = ({ variable, onViewSeries, collapsed, onToggle }) => {
    const { selectedRegion } = useDashboardStore((state) => ({
        selectedRegion: state.selectedRegion,
    }));
    const { detail, detailLoading } = useDashboardData();
    const valueForVariable = useMemo(() => {
        if (!detail || !variable)
            return undefined;
        const snapshot = detail.latest_values.find((item) => item.variable_id === variable.id);
        return snapshot?.value;
    }, [detail, variable]);
    return (_jsxs("aside", { className: `spatial-inspector-overlay ${collapsed ? "spatial-inspector-overlay--collapsed" : ""}`, children: [_jsx("button", { type: "button", className: "spatial-inspector__toggle", onClick: onToggle, "aria-label": collapsed ? "Expand inspector" : "Collapse inspector", children: collapsed ? "Show" : "Hide" }), _jsxs("div", { className: "spatial-inspector__body", children: [_jsxs("header", { className: "spatial-inspector__header", children: [_jsx("p", { className: "spatial-inspector__label", children: "Selected region" }), _jsx("h3", { children: selectedRegion?.name ?? "None selected" })] }), !selectedRegion ? (_jsx("p", { className: "spatial-inspector__empty", children: "Tap a district to inspect its latest values." })) : detailLoading ? (_jsx("p", { className: "spatial-inspector__meta", children: "Loading details\u2026" })) : (_jsxs(_Fragment, { children: [_jsxs("dl", { className: "spatial-inspector__list", children: [_jsxs("div", { children: [_jsx("dt", { children: "Level" }), _jsx("dd", { children: selectedRegion.level })] }), _jsxs("div", { children: [_jsx("dt", { children: "Code" }), _jsx("dd", { children: selectedRegion.code })] }), _jsxs("div", { children: [_jsx("dt", { children: "Metric" }), _jsxs("dd", { children: [variable?.name ?? "—", " ", valueForVariable !== undefined ? valueForVariable.toFixed(2) : "—", variable?.unit ? ` ${variable.unit}` : ""] })] })] }), _jsx("button", { type: "button", className: "button-secondary", onClick: onViewSeries, children: "View time-series graph" })] }))] })] }));
};
export default SpatialInspector;

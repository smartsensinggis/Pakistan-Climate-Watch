import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useDashboardStore } from "../../state/dashboardStore";
import "./dashboard-modules.css";
export const InspectorPanel = ({ detail, activeVariable }) => {
    const { selectedRegion, timeRange, activeProvinceName } = useDashboardStore();
    const provinceLabel = detail?.province_name ||
        (selectedRegion?.level === "province"
            ? selectedRegion.name
            : selectedRegion?.level === "district"
                ? activeProvinceName ?? "—"
                : "Pakistan");
    const districtLabel = detail?.district_id ||
        (selectedRegion?.level === "district" ? selectedRegion.code : "—");
    return (_jsxs("aside", { className: "inspector-panel", children: [_jsxs("div", { children: [_jsx("p", { className: "pulse-card__label", children: "Selected region" }), _jsx("h2", { className: "inspector-panel__title", children: selectedRegion?.name ?? "Pakistan" }), _jsxs("p", { className: "pulse-card__label", children: [timeRange.start, " \u2192 ", timeRange.end] })] }), _jsxs("ul", { className: "inspector-panel__list", children: [_jsxs("li", { children: [_jsx("strong", { children: "Province:" }), " ", provinceLabel ?? "—"] }), _jsxs("li", { children: [_jsx("strong", { children: "District ID:" }), " ", districtLabel] }), _jsxs("li", { children: [_jsx("strong", { children: "Variable:" }), " ", activeVariable] })] }), _jsxs("div", { className: "inspector-panel__cta", children: [_jsx("button", { type: "button", className: "button-primary", children: "Download Parquet" }), _jsx("button", { type: "button", className: "button-secondary", children: "Copy API Call" })] })] }));
};

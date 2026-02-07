import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useDashboardStore } from "../../state/dashboardStore";
import "./dashboard-modules.css";
const DESCRIPTIONS = {
    temp_mean: "Mean Temp (°C)",
    temp_max: "Max Temp (°C)",
    temp_min: "Min Temp (°C)",
    precipitation: "Daily Rain (mm)",
    ndvi: "NDVI",
};
export const PulseRail = ({ detail, loading }) => {
    const { selectedRegion } = useDashboardStore();
    const snapshotMap = new Map(detail?.latest_values.map((item) => [item.variable_id, item]));
    const cards = ["temp_mean", "precipitation", "ndvi"].map((variableId) => ({
        id: variableId,
        label: DESCRIPTIONS[variableId] ?? variableId,
        value: snapshotMap.get(variableId)?.value,
        date: snapshotMap.get(variableId)?.date,
    }));
    const isDistrictSelected = selectedRegion?.level === "district";
    return (_jsxs("aside", { className: "pulse-rail", children: [!isDistrictSelected && (_jsxs("article", { className: "pulse-card", children: [_jsx("p", { className: "pulse-card__label", children: "Select a district" }), _jsx("p", { className: "pulse-card__value", children: "\u2014" }), _jsx("p", { className: "pulse-card__label", children: "Choose a district to view live values." })] })), isDistrictSelected &&
                cards.map((card) => (_jsxs("article", { className: "pulse-card", children: [_jsx("p", { className: "pulse-card__label", children: card.label }), _jsx("p", { className: "pulse-card__value", children: loading
                                ? "…"
                                : card.value !== undefined
                                    ? card.value.toFixed(1)
                                    : "—" }), _jsx("p", { className: "pulse-card__label", children: card.value !== undefined
                                ? card.date
                                    ? `Updated ${card.date}`
                                    : "Latest value"
                                : "No data for this time period" })] }, card.id)))] }));
};

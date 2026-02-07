import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useDashboardStore } from "../../state/dashboardStore";
import "../../styles/globals.css";
import "./dashboard-modules.css";
const TIME_PRESETS = [
    { id: "last_7d", label: "Last 7d" },
    { id: "last_30d", label: "Last 30d" },
    { id: "season", label: "Monsoon" },
    { id: "custom", label: "Custom" },
];
const VARIABLE_GROUPS = [
    { id: "temperature", label: "Temperature" },
    { id: "rainfall", label: "Rainfall" },
    { id: "vegetation", label: "Vegetation" },
    { id: "flood", label: "Flood" },
    { id: "indices", label: "Indices" },
];
export const GlobalFilterRail = ({ districts, provinces, loading, }) => {
    const { timeRange, variableGroups, selectedRegion, activeProvinceId, activeProvinceName, alertsOnly, setTimePreset, setSelectedRegion, setActiveProvince, setVariableGroups, setAlertsOnly, setCustomRange, } = useDashboardStore();
    const [customStart, setCustomStart] = useState(timeRange.start);
    const [customEnd, setCustomEnd] = useState(timeRange.end);
    useEffect(() => {
        setCustomStart(timeRange.start);
        setCustomEnd(timeRange.end);
    }, [timeRange.start, timeRange.end]);
    const isCustom = timeRange.preset === "custom";
    const customInvalid = !customStart || !customEnd || new Date(customStart) > new Date(customEnd);
    const handleRegionChange = (event) => {
        const value = event.target.value;
        if (!value) {
            setActiveProvince(undefined, undefined);
            setSelectedRegion({
                level: "national",
                code: "pk",
                name: "Pakistan",
            });
            return;
        }
        const province = provinces?.find((item) => String(item.province_id) === value);
        if (province) {
            setActiveProvince(String(province.province_id), province.province_name);
            setSelectedRegion({
                level: "province",
                code: String(province.province_id),
                name: province.province_name,
            });
        }
    };
    const handleDistrictChange = (event) => {
        const value = event.target.value;
        if (!activeProvinceId)
            return;
        if (!value) {
            const province = provinces?.find((item) => String(item.province_id) === activeProvinceId);
            if (province) {
                setActiveProvince(String(province.province_id), province.province_name);
                setSelectedRegion({
                    level: "province",
                    code: String(province.province_id),
                    name: province.province_name,
                });
            }
            return;
        }
        const district = districts?.find((item) => String(item.district_id) === value &&
            String(item.province_id) === activeProvinceId);
        if (district) {
            const province = provinces?.find((item) => String(item.province_id) === String(district.province_id));
            setActiveProvince(String(district.province_id), province?.province_name ?? undefined);
            setSelectedRegion({
                level: "district",
                code: String(district.district_id),
                name: district.district_name,
                data_id: district.data_id ? String(district.data_id) : undefined,
            });
        }
    };
    useEffect(() => {
        if (selectedRegion?.level === "district" &&
            (!activeProvinceId || !activeProvinceName) &&
            districts) {
            const match = districts.find((district) => String(district.district_id) === selectedRegion.code);
            if (match) {
                const province = provinces?.find((item) => String(item.province_id) === String(match.province_id));
                setActiveProvince(String(match.province_id), province?.province_name ?? undefined);
            }
        }
    }, [
        selectedRegion,
        activeProvinceId,
        activeProvinceName,
        districts,
        provinces,
        setActiveProvince,
    ]);
    const handleVariableToggle = (groupId) => {
        if (variableGroups[0] === groupId)
            return;
        setVariableGroups([groupId]);
    };
    return (_jsxs("section", { className: "dashboard-filters", children: [_jsxs("div", { className: "dashboard-filters__group", children: [_jsx("span", { className: "dashboard-filters__label", children: "Time" }), TIME_PRESETS.map((preset) => (_jsx("button", { type: "button", className: `chip ${timeRange.preset === preset.id ? "chip--active" : ""}`, onClick: () => setTimePreset(preset.id), children: preset.label }, preset.id)))] }), _jsxs("div", { className: "dashboard-filters__group", children: [_jsx("span", { className: "dashboard-filters__label", children: "Focus" }), VARIABLE_GROUPS.map((group) => (_jsx("button", { type: "button", className: `chip ${variableGroups.includes(group.id) ? "chip--active" : ""}`, onClick: () => handleVariableToggle(group.id), children: group.label }, group.id)))] }), _jsxs("div", { className: "dashboard-filters__group dashboard-filters__group--grow", children: [_jsx("label", { className: "dashboard-filters__label", htmlFor: "province-select", children: "Province" }), _jsxs("select", { id: "province-select", value: activeProvinceId ?? "", onChange: handleRegionChange, disabled: loading, children: [_jsx("option", { value: "", children: "Pakistan (All)" }), provinces?.map((province) => (_jsx("option", { value: province.province_id, children: province.province_name }, province.province_id)))] })] }), _jsxs("div", { className: "dashboard-filters__group", children: [_jsx("label", { className: "dashboard-filters__label", htmlFor: "district-select", children: "District" }), _jsxs("select", { id: "district-select", value: selectedRegion?.level === "district"
                            ? selectedRegion.code
                            : "", onChange: handleDistrictChange, disabled: !activeProvinceId || loading, children: [_jsx("option", { value: "", children: "Entire province" }), districts
                                ?.filter((district) => String(district.province_id) === (activeProvinceId ?? ""))
                                .map((district) => (_jsx("option", { value: district.district_id, children: district.district_name }, district.district_id)))] })] }), _jsxs("div", { className: "dashboard-filters__group", children: [_jsx("span", { className: "dashboard-filters__label", children: "Alerts" }), _jsx("button", { type: "button", className: `chip ${alertsOnly ? "chip--active" : ""}`, onClick: () => setAlertsOnly(!alertsOnly), children: alertsOnly ? "Watchlist" : "All data" })] }), isCustom && (_jsxs("div", { className: "dashboard-filters__custom", children: [_jsxs("div", { className: "dashboard-filters__custom-input", children: [_jsx("label", { htmlFor: "custom-start", children: "From" }), _jsx("input", { id: "custom-start", type: "date", value: customStart, onChange: (event) => setCustomStart(event.target.value) })] }), _jsxs("div", { className: "dashboard-filters__custom-input", children: [_jsx("label", { htmlFor: "custom-end", children: "To" }), _jsx("input", { id: "custom-end", type: "date", value: customEnd, min: customStart, onChange: (event) => setCustomEnd(event.target.value) })] }), _jsx("button", { type: "button", className: "button-primary", disabled: customInvalid, onClick: () => {
                            if (!customInvalid) {
                                setCustomRange(customStart, customEnd);
                            }
                        }, children: "Apply" })] }))] }));
};

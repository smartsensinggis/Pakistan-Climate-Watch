import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardShell } from "../../layout/DashboardShell";
import { useExploreState } from "../../hooks/useExploreState";
import { useSnapshotLayer } from "../../hooks/useSnapshotLayer";
import { useDashboardStore } from "../../state/dashboardStore";
import { SpatialModule } from "../../components/dashboard/SpatialModule";
import SpatialInspector from "./SpatialInspector";
import "./SpatialPage.css";
const VARIABLE_FALLBACK = "temp_mean";
const formatDate = (value) => {
    if (!value)
        return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime()))
        return value;
    return date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
};
export const SpatialPage = () => {
    const navigate = useNavigate();
    const explore = useExploreState();
    const [variableId, setVariableId] = useState(VARIABLE_FALLBACK);
    const [targetDate, setTargetDate] = useState("");
    const [provinceFilter, setProvinceFilter] = useState("");
    const [districtFilter, setDistrictFilter] = useState("");
    const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
    const { setSelectedRegion, setActiveProvince } = useDashboardStore((state) => ({
        setSelectedRegion: state.setSelectedRegion,
        setActiveProvince: state.setActiveProvince,
    }));
    const variableMeta = explore.options?.variables.find((item) => item.id === variableId);
    const normalizedDate = targetDate ? new Date(targetDate).toISOString().split("T")[0] : undefined;
    const snapshotLayer = useSnapshotLayer(variableId, normalizedDate);
    useEffect(() => {
        if (!explore.options?.variables?.length)
            return;
        const exists = explore.options.variables.some((item) => item.id === variableId);
        if (!exists) {
            setVariableId(explore.options.variables[0].id);
        }
    }, [explore.options, variableId]);
    const handleProvinceChange = (value) => {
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
    const handleDistrictChange = (value) => {
        setDistrictFilter(value);
        if (!value) {
            if (provinceFilter) {
                const province = explore.options?.provinces.find((item) => item.province_id === provinceFilter);
                setSelectedRegion({
                    level: "province",
                    code: provinceFilter,
                    name: province?.province_name ?? provinceFilter,
                });
            }
            else {
                setSelectedRegion(undefined);
            }
            return;
        }
        const district = explore.options?.districts.find((item) => String(item.district_id) === value);
        if (district) {
            setActiveProvince(String(district.province_id), undefined);
            setSelectedRegion({
                level: "district",
                code: String(district.district_id),
                name: district.district_name,
            });
        }
    };
    const provinceOptions = explore.options?.provinces ?? [];
    const districtOptions = (explore.options?.districts ?? []).filter((district) => provinceFilter ? String(district.province_id) === provinceFilter : true);
    const controlsBar = (_jsxs("div", { className: "spatial-toolbar", children: [explore.error && (_jsxs("p", { className: "spatial-toolbar__status spatial-toolbar__status--error", children: [explore.error, " ", _jsx("button", { type: "button", onClick: explore.loadOptions, children: "Retry" })] })), _jsxs("div", { className: "spatial-toolbar__group", children: [_jsx("label", { htmlFor: "spatial-date", children: "Reference date" }), _jsxs("div", { className: "spatial-toolbar__inputs", children: [_jsx("input", { id: "spatial-date", type: "date", value: targetDate, onChange: (event) => setTargetDate(event.target.value) }), targetDate && (_jsx("button", { type: "button", onClick: () => setTargetDate(""), children: "Live data" }))] }), _jsx("p", { className: "spatial-toolbar__status", children: targetDate
                            ? `Showing ${formatDate(targetDate)}`
                            : snapshotLayer.data?.latest_date
                                ? `Latest ingest ${formatDate(snapshotLayer.data.latest_date)}`
                                : "No live data yet" }), explore.error && (_jsx("p", { className: "spatial-toolbar__status", style: { color: "#b91c1c" }, children: explore.error }))] }), _jsxs("div", { className: "spatial-toolbar__group spatial-toolbar__group--region", children: [_jsxs("label", { children: ["Variable", _jsx("select", { value: variableId, onChange: (event) => setVariableId(event.target.value), disabled: !explore.options, children: explore.options?.variables.map((variable) => (_jsx("option", { value: variable.id, children: variable.name }, variable.id))) })] }), _jsxs("label", { children: ["Select region", _jsxs("select", { value: provinceFilter, onChange: (event) => handleProvinceChange(event.target.value), children: [_jsx("option", { value: "", children: "Pakistan (All)" }), provinceOptions.map((province) => (_jsx("option", { value: province.province_id, children: province.province_name }, province.province_id)))] })] }), _jsxs("label", { className: "spatial-toolbar__district", "data-disabled": !provinceFilter, children: ["District", _jsxs("select", { value: districtFilter, onChange: (event) => handleDistrictChange(event.target.value), disabled: !provinceFilter || !districtOptions.length, children: [_jsx("option", { value: "", children: "Entire province" }), districtOptions.map((district) => (_jsx("option", { value: district.district_id, children: district.district_name }, district.district_id)))] })] })] })] }));
    const workspace = (_jsxs("section", { className: "spatial-stage", children: [controlsBar, _jsxs("div", { className: "spatial-map-shell", children: [_jsx(SpatialModule, { variableId: variableId, variableName: variableMeta?.name ?? "Variable", fullBleed: true, snapshots: snapshotLayer.data, snapshotsLoading: snapshotLayer.loading, snapshotsError: snapshotLayer.error }), _jsx(SpatialInspector, { variable: variableMeta, collapsed: inspectorCollapsed, onToggle: () => setInspectorCollapsed((value) => !value), onViewSeries: () => {
                            if (districtFilter) {
                                navigate(`/explore?district=${districtFilter}&variable=${variableId}`);
                            }
                        } })] })] }));
    return _jsx(DashboardShell, { pageTitle: "Spatial", workspace: workspace });
};
export default SpatialPage;

import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { DashboardShell } from "../../layout/DashboardShell";
import { GlobalFilterRail } from "../../components/dashboard/GlobalFilterRail";
import { PulseRail } from "../../components/dashboard/PulseRail";
import { SpatialModule } from "../../components/dashboard/SpatialModule";
import { TrendDeck } from "../../components/dashboard/TrendDeck";
import { MonitoringMatrix } from "../../components/dashboard/MonitoringMatrix";
import { InspectorPanel } from "../../components/dashboard/InspectorPanel";
import { DataDrawer } from "../../components/dashboard/DataDrawer";
import { DataFreshnessWidget } from "../../components/dashboard/DataFreshnessWidget";
import { useExploreState } from "../../hooks/useExploreState";
import { useDashboardData } from "../../hooks/useDashboardData";
import { useDashboardStore } from "../../state/dashboardStore";
import "../../components/dashboard/dashboard-modules.css";
export const DashboardPage = () => {
    const explore = useExploreState();
    const { activeVariable, datasetLatest, detail, detailLoading, series, seriesLoading, seriesError, } = useDashboardData();
    const { alertsOnly, selectedRegion, focusModule, setFocusModule } = useDashboardStore((state) => ({
        alertsOnly: state.alertsOnly,
        selectedRegion: state.selectedRegion,
        focusModule: state.focusModule,
        setFocusModule: state.setFocusModule,
    }));
    const filterRail = (_jsx(GlobalFilterRail, { districts: explore.options?.districts, provinces: explore.options?.provinces, loading: explore.loading && !explore.options }));
    const activeVariableMeta = explore.options?.variables.find((item) => item.id === activeVariable);
    const workspace = (_jsxs("section", { className: "workspace-grid", children: [_jsx(PulseRail, { detail: detail, loading: detailLoading || (explore.loading && !explore.options) }), _jsxs("div", { className: "workspace-grid__canvas", children: [_jsx(DataFreshnessWidget, {}), _jsx(SpatialModule, { variableId: activeVariable, variableName: activeVariableMeta?.name ?? "Spatial intelligence" }), _jsx(TrendDeck, { series: series, loading: seriesLoading, error: seriesError, datasetLatest: datasetLatest }), _jsx(MonitoringMatrix, { detail: detail, alertsOnly: alertsOnly, series: series, activeVariable: activeVariable })] }), _jsx(InspectorPanel, { detail: detail, activeVariable: activeVariable })] }));
    return (_jsxs(_Fragment, { children: [_jsx(DashboardShell, { pageTitle: "Monitoring", filterRail: filterRail, workspace: workspace }), _jsx(DataDrawer, { open: focusModule === "data", onClose: () => setFocusModule(null), variables: explore.options?.variables, indices: explore.options?.indices, selectedRegion: detail })] }));
};

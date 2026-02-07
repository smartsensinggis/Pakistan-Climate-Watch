import { useMemo } from "react";
import { useDashboardData } from "../../hooks/useDashboardData";
import { useDashboardStore } from "../../state/dashboardStore";
import type { VariableOption } from "../../types/timeseries";

type Props = {
  variable?: VariableOption & { name?: string; unit?: string };
  snapshotValue?: number;
  snapshotDate?: string;
  onViewSeries: () => void;
  collapsed: boolean;
  onToggle: () => void;
};

const SpatialInspector = ({
  variable,
  snapshotValue,
  snapshotDate,
  onViewSeries,
  collapsed,
  onToggle,
}: Props) => {
  const { selectedRegion } = useDashboardStore((state) => ({
    selectedRegion: state.selectedRegion,
  }));
  const { detail, detailLoading } = useDashboardData();

  const valueForVariable = useMemo(() => {
    if (!detail || !variable) return undefined;
    const snapshot = detail.latest_values.find((item) => item.variable_id === variable.id);
    return snapshot?.value;
  }, [detail, variable]);

  const displayValue =
    typeof snapshotValue === "number"
      ? snapshotValue
      : typeof valueForVariable === "number"
        ? valueForVariable
        : undefined;
  const displayDate = snapshotDate ?? undefined;
  const isDistrict = selectedRegion?.level === "district";
  const formattedDate = displayDate ? new Date(displayDate).toLocaleDateString() : "—";
  const metricLabel = variable?.name ?? "—";
  const metricUnit = variable?.unit ? ` ${variable.unit}` : "";

  return (
    <aside
      className={`spatial-inspector-overlay ${collapsed ? "spatial-inspector-overlay--collapsed" : ""}`}
    >
      <button
        type="button"
        className="spatial-inspector__toggle"
        onClick={onToggle}
        aria-label={collapsed ? "Expand inspector" : "Collapse inspector"}
      >
        {collapsed ? "Show" : "Hide"}
      </button>
      <div className="spatial-inspector__body">
        <header className="spatial-inspector__header">
          <p className="spatial-inspector__label">Selected region</p>
          <h3>{selectedRegion?.name ?? "None selected"}</h3>
        </header>
        {!selectedRegion ? (
          <p className="spatial-inspector__empty">
            Tap a district to inspect its latest values.
          </p>
        ) : detailLoading ? (
          <p className="spatial-inspector__meta">Loading details…</p>
        ) : (
          <>
            <dl className="spatial-inspector__list">
              <div>
                <dt>Level</dt>
                <dd>{selectedRegion.level}</dd>
              </div>
              <div>
                <dt>Code</dt>
                <dd>{selectedRegion.code}</dd>
              </div>
              <div>
                <dt>Metric</dt>
                <dd>
                  {metricLabel}
                </dd>
              </div>
              <div>
                <dt>Value</dt>
                <dd>
                  {isDistrict && displayValue !== undefined
                    ? `${displayValue.toFixed(2)}${metricUnit}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Observation</dt>
                <dd>{isDistrict ? formattedDate : "—"}</dd>
              </div>
            </dl>
            <button
              type="button"
              className="button-secondary"
              onClick={onViewSeries}
              disabled={!isDistrict}
              title={!isDistrict ? "Select a district to view time-series" : undefined}
            >
              View time-series graph
            </button>
          </>
        )}
      </div>
    </aside>
  );
};

export default SpatialInspector;


import type { DistrictDetail } from "../../types/regions";
import { useDashboardStore } from "../../state/dashboardStore";
import "./dashboard-modules.css";

type Props = {
  detail?: DistrictDetail;
  activeVariable?: string;
};

export const InspectorPanel = ({ detail, activeVariable }: Props) => {
  const { selectedRegion, timeRange, activeProvinceName } =
    useDashboardStore();

  const provinceLabel =
    detail?.province_name ||
    (selectedRegion?.level === "province"
      ? selectedRegion.name
      : selectedRegion?.level === "district"
        ? activeProvinceName ?? "—"
        : "Pakistan");

  const districtLabel =
    detail?.district_id ||
    (selectedRegion?.level === "district" ? selectedRegion.code : "—");

  return (
    <aside className="inspector-panel">
      <div>
        <p className="pulse-card__label">Selected region</p>
        <h2 className="inspector-panel__title">
          {selectedRegion?.name ?? "Pakistan"}
        </h2>
        <p className="pulse-card__label">
          {timeRange.start} → {timeRange.end}
        </p>
      </div>

      <ul className="inspector-panel__list">
        <li>
          <strong>Province:</strong> {provinceLabel ?? "—"}
        </li>
        <li>
          <strong>District ID:</strong> {districtLabel}
        </li>
        <li>
          <strong>Variable:</strong> {activeVariable}
        </li>
      </ul>

      <div className="inspector-panel__cta">
        <button type="button" className="button-primary">
          Download Parquet
        </button>
        <button type="button" className="button-secondary">
          Copy API Call
        </button>
      </div>
    </aside>
  );
};


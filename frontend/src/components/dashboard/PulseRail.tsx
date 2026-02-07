import type { DistrictDetail } from "../../types/regions";
import { useDashboardStore } from "../../state/dashboardStore";
import "./dashboard-modules.css";

type Props = {
  detail?: DistrictDetail;
  loading?: boolean;
};

const DESCRIPTIONS: Record<string, string> = {
  temp_mean: "Mean Temp (°C)",
  temp_max: "Max Temp (°C)",
  temp_min: "Min Temp (°C)",
  precipitation: "Daily Rain (mm)",
  ndvi: "NDVI",
};

export const PulseRail = ({ detail, loading }: Props) => {
  const { selectedRegion } = useDashboardStore();

  const snapshotMap = new Map(
    detail?.latest_values.map((item) => [item.variable_id, item]),
  );

  const cards = ["temp_mean", "precipitation", "ndvi"].map((variableId) => ({
    id: variableId,
    label: DESCRIPTIONS[variableId] ?? variableId,
    value: snapshotMap.get(variableId)?.value,
    date: snapshotMap.get(variableId)?.date,
  }));

  const isDistrictSelected = selectedRegion?.level === "district";

  return (
    <aside className="pulse-rail">
      {!isDistrictSelected && (
        <article className="pulse-card">
          <p className="pulse-card__label">Select a district</p>
          <p className="pulse-card__value">—</p>
          <p className="pulse-card__label">
            Choose a district to view live values.
          </p>
        </article>
      )}
      {isDistrictSelected &&
        cards.map((card) => (
          <article key={card.id} className="pulse-card">
            <p className="pulse-card__label">{card.label}</p>
            <p className="pulse-card__value">
              {loading
                ? "…"
                : card.value !== undefined
                  ? card.value.toFixed(1)
                  : "—"}
            </p>
            <p className="pulse-card__label">
              {card.value !== undefined
                ? card.date
                  ? `Updated ${card.date}`
                  : "Latest value"
                : "No data for this time period"}
            </p>
          </article>
        ))}
    </aside>
  );
};


import { ChangeEvent, useEffect, useState } from "react";
import { useDashboardStore, TimePreset } from "../../state/dashboardStore";
import type {
  DistrictOption,
  ProvinceOption,
} from "../../types/timeseries";
import "../../styles/globals.css";
import "./dashboard-modules.css";

const TIME_PRESETS: { id: TimePreset; label: string }[] = [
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

type Props = {
  districts?: DistrictOption[];
  provinces?: ProvinceOption[];
  loading?: boolean;
};

export const GlobalFilterRail = ({
  districts,
  provinces,
  loading,
}: Props) => {
  const {
    timeRange,
    variableGroups,
    selectedRegion,
    activeProvinceId,
    activeProvinceName,
    alertsOnly,
    setTimePreset,
    setSelectedRegion,
    setActiveProvince,
    setVariableGroups,
    setAlertsOnly,
    setCustomRange,
  } = useDashboardStore();

  const [customStart, setCustomStart] = useState(timeRange.start);
  const [customEnd, setCustomEnd] = useState(timeRange.end);

  useEffect(() => {
    setCustomStart(timeRange.start);
    setCustomEnd(timeRange.end);
  }, [timeRange.start, timeRange.end]);

  const isCustom = timeRange.preset === "custom";
  const customInvalid =
    !customStart || !customEnd || new Date(customStart) > new Date(customEnd);

  const handleRegionChange = (event: ChangeEvent<HTMLSelectElement>) => {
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

    const province = provinces?.find(
      (item) => String(item.province_id) === value,
    );
    if (province) {
      setActiveProvince(String(province.province_id), province.province_name);
      setSelectedRegion({
        level: "province",
        code: String(province.province_id),
        name: province.province_name,
      });
    }
  };

  const handleDistrictChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const value = event.target.value;
    if (!activeProvinceId) return;

    if (!value) {
      const province = provinces?.find(
        (item) => String(item.province_id) === activeProvinceId,
      );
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

    const district = districts?.find(
      (item) =>
        String(item.district_id) === value &&
        String(item.province_id) === activeProvinceId,
    );
    if (district) {
      const province = provinces?.find(
        (item) => String(item.province_id) === String(district.province_id),
      );
      setActiveProvince(
        String(district.province_id),
        province?.province_name ?? undefined,
      );
      setSelectedRegion({
        level: "district",
        code: String(district.district_id),
        name: district.district_name,
        data_id: district.data_id ? String(district.data_id) : undefined,
      });
    }
  };

  useEffect(() => {
    if (
      selectedRegion?.level === "district" &&
      (!activeProvinceId || !activeProvinceName) &&
      districts
    ) {
      const match = districts.find(
        (district) => String(district.district_id) === selectedRegion.code,
      );
      if (match) {
        const province = provinces?.find(
          (item) => String(item.province_id) === String(match.province_id),
        );
        setActiveProvince(
          String(match.province_id),
          province?.province_name ?? undefined,
        );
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

  const handleVariableToggle = (groupId: string) => {
    if (variableGroups[0] === groupId) return;
    setVariableGroups([groupId]);
  };

  return (
    <section className="dashboard-filters">
      <div className="dashboard-filters__group">
        <span className="dashboard-filters__label">Time</span>
        {TIME_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`chip ${
              timeRange.preset === preset.id ? "chip--active" : ""
            }`}
            onClick={() => setTimePreset(preset.id)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="dashboard-filters__group">
        <span className="dashboard-filters__label">Focus</span>
        {VARIABLE_GROUPS.map((group) => (
          <button
            key={group.id}
            type="button"
            className={`chip ${
              variableGroups.includes(group.id) ? "chip--active" : ""
            }`}
            onClick={() => handleVariableToggle(group.id)}
          >
            {group.label}
          </button>
        ))}
      </div>

      <div className="dashboard-filters__group dashboard-filters__group--grow">
        <label className="dashboard-filters__label" htmlFor="province-select">
          Province
        </label>
        <select
          id="province-select"
          value={activeProvinceId ?? ""}
          onChange={handleRegionChange}
          disabled={loading}
        >
          <option value="">Pakistan (All)</option>
          {provinces?.map((province) => (
            <option key={province.province_id} value={province.province_id}>
              {province.province_name}
            </option>
          ))}
        </select>
      </div>

      <div className="dashboard-filters__group">
        <label className="dashboard-filters__label" htmlFor="district-select">
          District
        </label>
        <select
          id="district-select"
          value={
            selectedRegion?.level === "district"
              ? selectedRegion.code
              : ""
          }
          onChange={handleDistrictChange}
          disabled={!activeProvinceId || loading}
        >
          <option value="">Entire province</option>
          {districts
            ?.filter(
              (district) =>
                String(district.province_id) === (activeProvinceId ?? ""),
            )
            .map((district) => (
              <option key={district.district_id} value={district.district_id}>
                {district.district_name}
              </option>
            ))}
        </select>
      </div>

      <div className="dashboard-filters__group">
        <span className="dashboard-filters__label">Alerts</span>
        <button
          type="button"
          className={`chip ${alertsOnly ? "chip--active" : ""}`}
          onClick={() => setAlertsOnly(!alertsOnly)}
        >
          {alertsOnly ? "Watchlist" : "All data"}
        </button>
      </div>

      {isCustom && (
        <div className="dashboard-filters__custom">
          <div className="dashboard-filters__custom-input">
            <label htmlFor="custom-start">From</label>
            <input
              id="custom-start"
              type="date"
              value={customStart}
              onChange={(event) => setCustomStart(event.target.value)}
            />
          </div>
          <div className="dashboard-filters__custom-input">
            <label htmlFor="custom-end">To</label>
            <input
              id="custom-end"
              type="date"
              value={customEnd}
              min={customStart}
              onChange={(event) => setCustomEnd(event.target.value)}
            />
          </div>
          <button
            type="button"
            className="button-primary"
            disabled={customInvalid}
            onClick={() => {
              if (!customInvalid) {
                setCustomRange(customStart, customEnd);
              }
            }}
          >
            Apply
          </button>
        </div>
      )}
    </section>
  );
};


import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { differenceInCalendarDays, formatISO, subDays } from "date-fns";
import { useExploreState } from "../../hooks/useExploreState";
import { useDataFreshness } from "../../hooks/useDataFreshness";
import type { DistrictOption, VariableOption } from "../../types/timeseries";
import "./ExplorePage.css";

const DEFAULT_VARIABLE = "temp_mean";

const safeDate = (value?: string) => {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return undefined;
  return d;
};

const datasetIdForVariable = (variableId: string) => {
  if (!variableId) return undefined;
  if (variableId === "precipitation") return "rainfall";
  if (variableId === "ndvi" || variableId === "vci") return "ndvi";
  if (variableId.startsWith("temp_")) return "temperature";
  return undefined;
};

const iso = (date: Date) => formatISO(date, { representation: "date" });

export const ExplorePage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { options, timeSeries, loading, error, loadTimeSeries } =
    useExploreState();
  const freshness = useDataFreshness();
  const [districtId, setDistrictId] = useState(
    searchParams.get("district") ?? "",
  );
  const [variableId, setVariableId] = useState(
    searchParams.get("variable") ?? DEFAULT_VARIABLE,
  );

  const selectedDistrict = useMemo(() => {
    return options?.districts.find((d) => String(d.district_id) === String(districtId));
  }, [options, districtId]);

  const datasetLatest = useMemo(() => {
    const datasetId = datasetIdForVariable(variableId);
    if (!datasetId) return undefined;
    return freshness.datasets.find((d) => d.id === datasetId)?.latest_date;
  }, [freshness.datasets, variableId]);

  const { start_date, end_date } = useMemo(() => {
    const today = new Date();
    const latest = safeDate(datasetLatest);
    const end = latest && latest < today ? latest : today;
    const lookbackDays = variableId === "ndvi" || variableId === "vci" ? 1095 : 365;
    const start = subDays(end, lookbackDays);
    return { start_date: iso(start), end_date: iso(end) };
  }, [datasetLatest, variableId]);

  const latestLabel = useMemo(() => {
    const d = safeDate(datasetLatest);
    if (!d) return undefined;
    const diff = differenceInCalendarDays(new Date(), d);
    const ago = diff === 0 ? "today" : diff === 1 ? "1 day ago" : `${diff} days ago`;
    return `${datasetLatest} (${ago})`;
  }, [datasetLatest]);

  useEffect(() => {
    if (options) {
      const resolvedDistrictId =
        districtId ||
        options.districts.find((d) => d.district_name.toLowerCase().includes("lahore"))
          ?.district_id ||
        options.districts[0]?.district_id ||
        "";
      if (!districtId && resolvedDistrictId) {
        setDistrictId(String(resolvedDistrictId));
      }
      const district = options.districts.find(
        (d) => String(d.district_id) === String(resolvedDistrictId),
      );
      loadTimeSeries({
        district_id: String(resolvedDistrictId),
        data_id: district?.data_id ?? undefined,
        variable_id: variableId,
        start_date,
        end_date,
      });
    }
  }, [options, districtId, variableId, loadTimeSeries, start_date, end_date]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSearchParams({
      district: districtId,
      variable: variableId,
    });
    const district = options?.districts.find(
      (d) => String(d.district_id) === String(districtId),
    );
    loadTimeSeries({
      district_id: districtId,
      data_id: district?.data_id ?? undefined,
      variable_id: variableId,
      start_date,
      end_date,
    });
  };

  const renderOptions = (
    list: DistrictOption[] | VariableOption[],
    valueKey: string,
    labelKey: string,
  ) =>
    list.map((item) => (
      <option key={(item as any)[valueKey]} value={(item as any)[valueKey]}>
        {(item as any)[labelKey]}
      </option>
    ));

  return (
    <section className="explore">
      <header>
        <h1>Explore District Climate Data</h1>
        <p>
          Select a district and variable to request daily time-series data from
          the FastAPI backend.
        </p>
      </header>

      <form className="explore__form" onSubmit={handleSubmit}>
        <label>
          District
          <select
            value={districtId}
            onChange={(e) => setDistrictId(e.target.value)}
            disabled={!options}
          >
            {options &&
              renderOptions(options.districts, "district_id", "district_name")}
          </select>
        </label>

        <label>
          Variable
          <select
            value={variableId}
            onChange={(e) => setVariableId(e.target.value)}
            disabled={!options}
          >
            {options && renderOptions(options.variables, "id", "name")}
          </select>
        </label>

        <button type="submit" disabled={loading}>
          {loading ? "Loading..." : "Fetch series"}
        </button>
      </form>

      {latestLabel && (
        <p className="explore__hint">
          Dataset latest: <strong>{latestLabel}</strong> · Query range: {start_date} → {end_date}
        </p>
      )}

      {error && <p className="explore__error">{error}</p>}

      <div className="explore__results">
        {timeSeries.length === 0 && !loading ? (
          <p>No data yet. Run a query to visualize the series.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {timeSeries.slice(0, 30).map((point) => (
                <tr key={point.date}>
                  <td>{point.date}</td>
                  <td>{point.value.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
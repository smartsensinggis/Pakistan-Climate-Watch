import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { differenceInCalendarDays, formatISO, subDays } from "date-fns";
import { useExploreState } from "../../hooks/useExploreState";
import { useDataFreshness } from "../../hooks/useDataFreshness";
import "./ExplorePage.css";
const DEFAULT_VARIABLE = "temp_mean";
const safeDate = (value) => {
    if (!value)
        return undefined;
    const d = new Date(value);
    if (Number.isNaN(d.getTime()))
        return undefined;
    return d;
};
const datasetIdForVariable = (variableId) => {
    if (!variableId)
        return undefined;
    if (variableId === "precipitation")
        return "rainfall";
    if (variableId === "ndvi" || variableId === "vci")
        return "ndvi";
    if (variableId.startsWith("temp_"))
        return "temperature";
    return undefined;
};
const iso = (date) => formatISO(date, { representation: "date" });
export const ExplorePage = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const { options, timeSeries, loading, error, loadTimeSeries } = useExploreState();
    const freshness = useDataFreshness();
    const [districtId, setDistrictId] = useState(searchParams.get("district") ?? "");
    const [variableId, setVariableId] = useState(searchParams.get("variable") ?? DEFAULT_VARIABLE);
    const selectedDistrict = useMemo(() => {
        return options?.districts.find((d) => String(d.district_id) === String(districtId));
    }, [options, districtId]);
    const datasetLatest = useMemo(() => {
        const datasetId = datasetIdForVariable(variableId);
        if (!datasetId)
            return undefined;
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
        if (!d)
            return undefined;
        const diff = differenceInCalendarDays(new Date(), d);
        const ago = diff === 0 ? "today" : diff === 1 ? "1 day ago" : `${diff} days ago`;
        return `${datasetLatest} (${ago})`;
    }, [datasetLatest]);
    useEffect(() => {
        if (options) {
            const resolvedDistrictId = districtId ||
                options.districts.find((d) => d.district_name.toLowerCase().includes("lahore"))
                    ?.district_id ||
                options.districts[0]?.district_id ||
                "";
            if (!districtId && resolvedDistrictId) {
                setDistrictId(String(resolvedDistrictId));
            }
            const district = options.districts.find((d) => String(d.district_id) === String(resolvedDistrictId));
            loadTimeSeries({
                district_id: String(resolvedDistrictId),
                data_id: district?.data_id ?? undefined,
                variable_id: variableId,
                start_date,
                end_date,
            });
        }
    }, [options, districtId, variableId, loadTimeSeries, start_date, end_date]);
    const handleSubmit = (event) => {
        event.preventDefault();
        setSearchParams({
            district: districtId,
            variable: variableId,
        });
        const district = options?.districts.find((d) => String(d.district_id) === String(districtId));
        loadTimeSeries({
            district_id: districtId,
            data_id: district?.data_id ?? undefined,
            variable_id: variableId,
            start_date,
            end_date,
        });
    };
    const renderOptions = (list, valueKey, labelKey) => list.map((item) => (_jsx("option", { value: item[valueKey], children: item[labelKey] }, item[valueKey])));
    return (_jsxs("section", { className: "explore", children: [_jsxs("header", { children: [_jsx("h1", { children: "Explore District Climate Data" }), _jsx("p", { children: "Select a district and variable to request daily time-series data from the FastAPI backend." })] }), _jsxs("form", { className: "explore__form", onSubmit: handleSubmit, children: [_jsxs("label", { children: ["District", _jsx("select", { value: districtId, onChange: (e) => setDistrictId(e.target.value), disabled: !options, children: options &&
                                    renderOptions(options.districts, "district_id", "district_name") })] }), _jsxs("label", { children: ["Variable", _jsx("select", { value: variableId, onChange: (e) => setVariableId(e.target.value), disabled: !options, children: options && renderOptions(options.variables, "id", "name") })] }), _jsx("button", { type: "submit", disabled: loading, children: loading ? "Loading..." : "Fetch series" })] }), latestLabel && (_jsxs("p", { className: "explore__hint", children: ["Dataset latest: ", _jsx("strong", { children: latestLabel }), " \u00B7 Query range: ", start_date, " \u2192 ", end_date] })), error && _jsx("p", { className: "explore__error", children: error }), _jsx("div", { className: "explore__results", children: timeSeries.length === 0 && !loading ? (_jsx("p", { children: "No data yet. Run a query to visualize the series." })) : (_jsxs("table", { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Date" }), _jsx("th", { children: "Value" })] }) }), _jsx("tbody", { children: timeSeries.slice(0, 30).map((point) => (_jsxs("tr", { children: [_jsx("td", { children: point.date }), _jsx("td", { children: point.value.toFixed(2) })] }, point.date))) })] })) })] }));
};

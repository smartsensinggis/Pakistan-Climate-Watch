import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import axios from "axios";
import { Download, MapPin, Search } from "lucide-react";
import {
  fetchClimateAnomalies,
  fetchCurrentConditions,
  searchClimateLocations,
} from "../../services/climateApi";
import type {
  ClimateAnomalyPoint,
  ClimateAnalysisResponse,
  ClimateFrequency,
  ClimateLocation,
  ClimateVariable,
  CurrentConditions,
} from "../../types/climate";

const VARIABLE_OPTIONS: { id: ClimateVariable; label: string }[] = [
  { id: "temperature_2m_mean", label: "Mean temperature" },
  { id: "temperature_2m_max", label: "Maximum temperature" },
  { id: "temperature_2m_min", label: "Minimum temperature" },
  { id: "precipitation_sum", label: "Precipitation total" },
];

const DEFAULT_LAHORE_LOCATION: ClimateLocation = {
  name: "Lahore, Punjab, Pakistan",
  latitude: 31.52,
  longitude: 74.36,
  country: "Pakistan",
  admin1: "Punjab",
  timezone: "Asia/Karachi",
};
const MIN_COMPARABLE_YEARS_FOR_PERCENTILE = 10;

const pakistanTodayInput = () => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
};
const latestDailyDateInput = pakistanTodayInput();
const [todayYear, todayMonth, todayDay] = latestDailyDateInput.split("-").map(Number);
const yearNow = todayYear;
const lastYear = yearNow - 1;
const latestMonth = new Date(todayYear, todayMonth - 2, 1);
const toMonthInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
const latestDailyDate = new Date(todayYear, todayMonth - 1, todayDay);
const toDateInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
const lastDayOfMonth = (month: string) => {
  const [year, value] = month.split("-").map(Number);
  return `${month}-${new Date(year, value, 0).getDate().toString().padStart(2, "0")}`;
};
const firstDayOfMonth = (month: string) => `${month}-01`;
const displayPeriod = (value: string, frequency: ClimateFrequency) =>
  frequency === "monthly"
    ? new Date(`${value}T00:00:00Z`).toLocaleDateString(undefined, {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : new Date(`${value}T00:00:00Z`).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        });
const displayMonth = (month: number) =>
  new Date(Date.UTC(2000, month - 1, 1)).toLocaleDateString(undefined, {
    month: "short",
    timeZone: "UTC",
  });

const calculateMonthlyAnomalyMeans = (
  points: ClimateAnalysisResponse["points"],
) => {
  const summaries = Array.from({ length: 12 }, () => ({
    total: 0,
    samplePeriods: 0,
  }));
  points.forEach((point) => {
    const monthIndex = Number(point.date.slice(5, 7)) - 1;
    if (monthIndex >= 0 && monthIndex < summaries.length) {
      summaries[monthIndex].total += point.anomaly;
      summaries[monthIndex].samplePeriods += 1;
    }
  });

  return summaries.map((summary, index) => ({
    month: index + 1,
    label: displayMonth(index + 1),
    anomaly: summary.samplePeriods
      ? summary.total / summary.samplePeriods
      : null,
    samplePeriods: summary.samplePeriods,
  }));
};

type AnomalyHistogramBin = {
  center: number;
  lower: number;
  upper: number;
  count: number;
  label: string;
  containsReference: boolean;
};

const buildAnomalyHistogram = (
  points: ClimateAnomalyPoint[],
  referenceValue?: number,
): AnomalyHistogramBin[] => {
  const values = points
    .map((point) => point.anomaly)
    .filter((value) => Number.isFinite(value));
  if (!values.length) return [];

  const min = Math.min(...values);
  const max = Math.max(...values);
  const binCount =
    min === max
      ? 1
      : Math.min(8, Math.max(1, Math.ceil(Math.log2(values.length) + 1)));
  const range = min === max ? Math.max(Math.abs(min) * 0.05, 0.5) : max - min;
  const rangeMin = min === max ? min - range : min;
  const rangeMax = min === max ? max + range : max;
  const binWidth = (rangeMax - rangeMin) / binCount;

  return Array.from({ length: binCount }, (_, index) => {
    const lower = rangeMin + index * binWidth;
    const upper = index === binCount - 1 ? rangeMax : lower + binWidth;
    const count = values.filter((value) =>
      index === binCount - 1
        ? value >= lower && value <= upper
        : value >= lower && value < upper,
    ).length;

    return {
      center: (lower + upper) / 2,
      lower,
      upper,
      count,
      label: `${lower.toFixed(2)} to ${upper.toFixed(2)}`,
      containsReference:
        referenceValue !== undefined &&
        referenceValue >= lower &&
        (index === binCount - 1
          ? referenceValue <= upper
          : referenceValue < upper),
    };
  });
};

const AnomalyDistributionChart = ({
  analysis,
  compact = false,
}: {
  analysis: ClimateAnalysisResponse;
  compact?: boolean;
}) => {
  const isDaily = analysis.frequency === "daily";
  const referencePoint = isDaily
    ? analysis.points.find((point) => point.date === analysis.requested_end_date)
    : analysis.points[analysis.points.length - 1];
  const distributionPoints =
    referencePoint && !isDaily
      ? analysis.points.filter(
          (point) =>
            point.date.slice(5, 7) === referencePoint.date.slice(5, 7),
        )
      : isDaily
        ? analysis.points
        : [];

  if (!referencePoint || !distributionPoints.length) {
    return (
      <p className="mt-2 text-sm text-slate-500" role="status">
        No comparable anomaly observations are available for the selected period.
      </p>
    );
  }

  const histogram = buildAnomalyHistogram(
    distributionPoints,
    referencePoint.anomaly,
  );
  const rankFromValues = distributionPoints.filter(
    (point) => point.anomaly <= referencePoint.anomaly,
  ).length;
  const rank = isDaily ? referencePoint.rank ?? rankFromValues : rankFromValues;
  const percentile =
    isDaily
      ? referencePoint.percentile ??
        (rank / distributionPoints.length) * 100
      : (rank / distributionPoints.length) * 100;
  const isToday =
    isDaily && analysis.requested_end_date === latestDailyDateInput;
  const isPrecipitation = analysis.variable === "precipitation_sum";

  return (
    <div
      className={
        compact
          ? "rounded-2xl border border-teal-900/10 bg-white/75 p-3 shadow-sm backdrop-blur-sm sm:p-4"
          : "mt-4"
      }
    >
      <h4 className="text-sm font-semibold text-slate-800">
        Historical anomaly distribution
      </h4>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        {isDaily
          ? `${isToday ? "Today" : "Selected date"}: ${displayPeriod(analysis.requested_end_date, "daily")} (Pakistan time) · same calendar date across ${distributionPoints.length} sample years.`
          : `${displayMonth(Number(referencePoint.date.slice(5, 7)))} anomalies across ${distributionPoints.length} matching years.`}{" "}
        Anomalies use the {analysis.normal_start_year}–{analysis.normal_end_year} reference normal at{" "}
        {analysis.location.name}.
      </p>
      <p className="mt-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-slate-800">
        <span className="font-semibold text-red-700">
          {isToday ? "Today" : isDaily ? "Selected date" : "Latest analyzed month"}
          {referencePoint.is_provisional ? " (provisional)" : ""}:
        </span>{" "}
        {referencePoint.anomaly > 0 ? "+" : ""}
        {referencePoint.anomaly.toFixed(2)} {analysis.unit}
        {" · "}
        Rank {rank} of {distributionPoints.length}
        {" · "}
        {distributionPoints.length >= MIN_COMPARABLE_YEARS_FOR_PERCENTILE
          ? `Percentile ${percentile.toFixed(1)}%`
          : "Percentile not shown (small sample)"}
      </p>
      <div
        className={`mt-2 w-full ${
          compact ? "h-[clamp(185px,28vh,255px)]" : "h-[300px]"
        }`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={histogram}
            margin={
              compact
                ? { top: 22, right: 16, left: 8, bottom: 26 }
                : { top: 24, right: 20, left: 12, bottom: 30 }
            }
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              type="number"
              dataKey="center"
              domain={[histogram[0].lower, histogram[histogram.length - 1].upper]}
              tickFormatter={(value) => Number(value).toFixed(1)}
              tick={{ fontSize: 11 }}
              label={{
                value: `${isPrecipitation ? "Precipitation" : "Temperature"} anomaly (${analysis.unit})`,
                position: "insideBottom",
                offset: -18,
                style: { textAnchor: "middle", fontSize: 11 },
              }}
            />
            <YAxis
              allowDecimals={false}
              domain={[0, "dataMax + 1"]}
              tick={{ fontSize: 11 }}
              label={{
                value: "Comparable years (count)",
                angle: -90,
                position: "insideLeft",
                style: { textAnchor: "middle", fontSize: 11 },
              }}
            />
            <Tooltip
              labelFormatter={(_, payload) =>
                payload?.[0]?.payload?.label
                  ? `${payload[0].payload.label} ${analysis.unit}`
                  : ""
              }
              formatter={(value) => [value, "Comparable years"]}
            />
            <Bar dataKey="count" name="Comparable years" maxBarSize={64}>
              {histogram.map((bin) => (
                <Cell
                  key={bin.center}
                  fill={bin.containsReference ? "#dc2626" : "#0f766e"}
                />
              ))}
            </Bar>
            <ReferenceLine
              x={referencePoint.anomaly}
              stroke="#b91c1c"
              strokeWidth={2}
              strokeDasharray="5 4"
              label={{
                value: isToday ? "Today" : isDaily ? "Selected date" : "Latest value",
                position: "insideTop",
                fill: "#b91c1c",
                fontSize: 11,
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-red-600" />
          Bin containing the highlighted value
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed border-red-700" />
          Exact latest value
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-500">
        Rank is ascending (1 = lowest); percentile is the share of comparable observations at or below the highlighted value. The highlighted observation is included in the histogram.
      </p>
      {distributionPoints.length < MIN_COMPARABLE_YEARS_FOR_PERCENTILE && (
        <p className="mt-2 text-xs text-amber-700" role="status">
          This is a small sample; the histogram is descriptive and its rank may be sensitive to individual years.
        </p>
      )}
    </div>
  );
};

const downloadInteractiveCharts = (analysis: ClimateAnalysisResponse) => {
  const isDaily = analysis.frequency === "daily";
  const selectedPoint = isDaily
    ? analysis.points.find((point) => point.date === analysis.requested_end_date)
    : undefined;
  const monthlyAnomalies = isDaily
    ? []
    : calculateMonthlyAnomalyMeans(analysis.points);
  const payload = {
    location: analysis.location.name,
    variable:
      VARIABLE_OPTIONS.find((option) => option.id === analysis.variable)?.label ??
      analysis.variable,
    frequency: analysis.frequency,
    unit: analysis.unit,
    latestDate: analysis.actual_end_date,
    referenceStartYear: analysis.normal_start_year,
    referenceEndYear: analysis.normal_end_year,
    labels: analysis.points.map((point) =>
      isDaily ? point.date.slice(0, 4) : point.date.slice(0, 7),
    ),
    dates: analysis.points.map((point) => point.date),
    values: analysis.points.map((point) => point.value),
    normals: analysis.points.map((point) => point.normal),
    anomalies: analysis.points.map((point) => point.anomaly),
    provisional: analysis.points.map((point) => point.is_provisional ?? false),
    monthlyAnomalies,
    rank: selectedPoint?.rank ?? null,
    percentile: selectedPoint?.percentile ?? null,
    source: analysis.source,
    model: analysis.model,
    attribution: analysis.attribution,
  };
  const serializedPayload = JSON.stringify(payload).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pakistan Climate Analytics - Climate analysis</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
  <style>
    body{font:15px system-ui,sans-serif;color:#172554;margin:0;padding:24px;background:#f8fafc}
    main{max-width:1100px;margin:auto}h1{font-size:24px}h2{font-size:18px;margin:28px 0 8px}
    .chart{height:360px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px}
    .meta{color:#475569}.notice{color:#9f1239}
    footer{margin-top:28px;padding-top:16px;border-top:1px solid #cbd5e1;color:#475569;font-size:13px;line-height:1.7}
  </style>
</head>
<body>
  <main>
    <h1 id="title">Pakistan Climate Analytics - Climate analysis</h1>
    <p id="metadata" class="meta"></p>
    <p id="statistics" class="meta"></p>
    <p id="chart-error" class="notice"></p>
    <h2 id="values-title"></h2>
    <div class="chart"><canvas id="values-chart"></canvas></div>
    <h2 id="anomaly-title"></h2>
    <div class="chart"><canvas id="anomaly-chart"></canvas></div>
    <h2 id="normal-title"></h2>
    <div id="normal-chart-container" class="chart" hidden><canvas id="normal-chart"></canvas></div>
    <p id="source" class="meta"></p>
    <footer>
      <strong>Pakistan Climate Analytics</strong><br>
      Center for Geographical Information System (CGIS)<br>
      Smart Sensing for Climate and Development (SCD)<br>
      University of the Punjab (PU)<br>
      <span id="attribution"></span>
    </footer>
  </main>
  <script id="climate-data" type="application/json">${serializedPayload}</script>
  <script>
    const data = JSON.parse(document.getElementById("climate-data").textContent);
    document.title = "Pakistan Climate Analytics - " + data.variable + " - " + data.location;
    document.getElementById("title").textContent = data.variable + " - " + data.location;
    document.getElementById("values-title").textContent = data.frequency === "daily"
      ? "Same-calendar-day values and normal"
      : "Monthly values and normal";
    document.getElementById("anomaly-title").textContent = data.frequency === "daily"
      ? "Daily anomaly by sample year"
      : "Monthly anomaly";
    document.getElementById("metadata").textContent =
        (data.frequency === "daily" ? "Reference date: " : "Latest month: ") +
        data.latestDate + " | Reference years: " + data.referenceStartYear +
        "–" + data.referenceEndYear + " (" + data.dates.length + " values)" +
        (data.provisional.some(Boolean)
          ? " | Today's value is a provisional forecast estimate"
          : "");
    document.getElementById("statistics").textContent = data.rank == null
      ? "Latest value: " + data.values[data.values.length - 1].toFixed(2) + " " + data.unit +
        " | Latest anomaly: " + data.anomalies[data.anomalies.length - 1].toFixed(2) + " " + data.unit
      : "Selected-date rank: " + data.rank + "/" + data.dates.length +
        " (low to high) | Percentile: " + data.percentile.toFixed(1) + "%";
    document.getElementById("source").textContent = data.source + " | " + data.model +
      " | Weather data by Open-Meteo.com";
    document.getElementById("attribution").textContent = data.attribution;
    if (typeof Chart === "undefined") {
      document.getElementById("chart-error").textContent =
        "Connect to the internet to load the interactive Chart.js charts.";
    } else {
      const lastIndex = data.dates.length - 1;
      const common = {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { position: "top" } },
        scales: {
          x: {
            ticks: {
              callback: (_value, index) => {
                const label = data.labels[index] || "";
                if (data.frequency === "daily") return label;
                return index === 0 || index === lastIndex || label.slice(5, 7) === "01"
                  ? label.slice(0, 4)
                  : "";
              }
            }
          }
        }
      };
      new Chart(document.getElementById("values-chart"), {
        type: "bar",
        data: { labels: data.labels, datasets: [
          { label: "Selected-period value (" + data.unit + ")", data: data.values,
            backgroundColor: data.values.map((_, index) => index === lastIndex ? "#dc2626" : "#0f766e") },
          { type: "line", label: "Reference normal (" + data.unit + ")", data: data.normals,
            borderColor: "#64748b", pointRadius: 2, fill: false, order: 0 }
        ] },
        options: common
      });
      new Chart(document.getElementById("anomaly-chart"), {
        type: "bar",
        data: { labels: data.labels, datasets: [
          { label: "Anomaly (" + data.unit + ")", data: data.anomalies,
            backgroundColor: data.anomalies.map((value, index) =>
              index === lastIndex ? "#dc2626" : value >= 0 ? "#dc6b48" : "#2684a5") }
        ] },
        options: common
      });
      if (data.frequency === "monthly") {
        document.getElementById("normal-title").textContent =
          "Mean monthly anomaly by calendar month";
        document.getElementById("normal-chart-container").hidden = false;
        new Chart(document.getElementById("normal-chart"), {
          type: "bar",
          data: { labels: data.monthlyAnomalies.map((item) => item.label), datasets: [
            { label: "Mean anomaly (" + data.unit + ")",
              data: data.monthlyAnomalies.map((item) => item.anomaly),
              backgroundColor: data.monthlyAnomalies.map((item) =>
                item.anomaly == null ? "#cbd5e1" : item.anomaly >= 0 ? "#dc6b48" : "#2684a5") },
            { type: "line", label: "No anomaly", data: Array(12).fill(0),
              borderColor: "#64748b", pointRadius: 0, borderWidth: 1.5, order: 0 }
          ] },
          options: {
            ...common,
            scales: { x: { ticks: { autoSkip: false } } },
            plugins: {
              ...common.plugins,
              tooltip: {
                callbacks: {
                  footer: (items) => {
                    const summary = data.monthlyAnomalies[items[0].dataIndex];
                    return "Mean of " + summary.samplePeriods + " analyzed months";
                  }
                }
              }
            }
          }
        });
      }
    }
  </script>
</body>
</html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `pakistan-climate-analytics-${analysis.frequency}-${analysis.variable}-${analysis.actual_start_date}-to-${analysis.actual_end_date}.html`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const requestErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (error.code === "ERR_NETWORK") {
      return "The climate API is unreachable. Start the backend on port 8000, then retry.";
    }
  }
  return fallback;
};

export function ClimateAnomalySection({
  compactPreview = false,
}: {
  compactPreview?: boolean;
}) {
  const [query, setQuery] = useState("Lahore");
  const [locations, setLocations] = useState<ClimateLocation[]>([]);
  const [selectedLocation, setSelectedLocation] =
    useState<ClimateLocation | null>(DEFAULT_LAHORE_LOCATION);
  const [frequency, setFrequency] = useState<ClimateFrequency>("daily");
  const [variable, setVariable] = useState<ClimateVariable>("temperature_2m_mean");
  const [startDate, setStartDate] = useState("1950-01");
  const [endDate, setEndDate] = useState(toMonthInput(latestMonth));
  const [dailyReferenceDate, setDailyReferenceDate] = useState(toDateInput(latestDailyDate));
  const [dailyYears, setDailyYears] = useState("30");
  const [normalStartYear, setNormalStartYear] = useState("1991");
  const [normalEndYear, setNormalEndYear] = useState("2020");
  const [analysis, setAnalysis] = useState<ClimateAnalysisResponse | null>(null);
  const [current, setCurrent] = useState<CurrentConditions | null>(null);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [error, setError] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [currentMessage, setCurrentMessage] = useState("");
  const initialAnalysisStartedRef = useRef(false);

  const findLocations = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setLocationMessage("");
    setSelectedLocation(null);
    setAnalysis(null);
    setCurrent(null);
    setCurrentMessage("");
    if (query.trim().length < 2) {
      setLocationMessage("Enter at least two characters to search.");
      return;
    }

    setLoadingLocations(true);
    try {
      const results = await searchClimateLocations(query.trim());
      setLocations(results);
      setLocationMessage(results.length ? "" : "No Pakistan locations matched that search.");
    } catch (requestError) {
      setLocations([]);
      setLocationMessage(
        requestErrorMessage(requestError, "Location search failed. Please try again."),
      );
    } finally {
      setLoadingLocations(false);
    }
  };

  const runAnalysis = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setError("");
    setAnalysis(null);
    setCurrent(null);
    setCurrentMessage("");
    if (!selectedLocation) {
      setError("Search for and select a Pakistan location first.");
      return;
    }

    const referenceYear = Number(dailyReferenceDate.slice(0, 4));
    const sampleYears = Number(dailyYears);
    if (frequency === "daily" && dailyReferenceDate.slice(5) === "02-29") {
      setError("February 29 cannot be sampled across every calendar year. Choose another date.");
      return;
    }
    if (
      frequency === "daily" &&
      (!Number.isInteger(sampleYears) ||
        sampleYears < 2 ||
        sampleYears > referenceYear - 1949)
    ) {
      setError(`Choose between 2 and ${referenceYear - 1949} sample years.`);
      return;
    }
    const requestStart = frequency === "monthly"
      ? firstDayOfMonth(startDate)
      : dailyReferenceDate;
    const requestEnd = frequency === "monthly"
      ? lastDayOfMonth(endDate)
      : dailyReferenceDate;
    const requestNormalStartYear = frequency === "monthly"
      ? Number(normalStartYear)
      : referenceYear - sampleYears + 1;
    const requestNormalEndYear = frequency === "monthly"
      ? Number(normalEndYear)
      : referenceYear;
    setLoadingAnalysis(true);
    try {
      const result = await fetchClimateAnomalies({
        location_name: selectedLocation.name,
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
        variable,
        frequency,
        start_date: requestStart,
        end_date: requestEnd,
        normal_start_year: requestNormalStartYear,
        normal_end_year: requestNormalEndYear,
      });
      setAnalysis(result);
      try {
        setCurrent(await fetchCurrentConditions(selectedLocation));
      } catch {
        setCurrent(null);
        setCurrentMessage("Current model conditions are temporarily unavailable.");
      }
    } catch (requestError) {
      setError(
        requestErrorMessage(requestError, "Climate analysis failed. Please try again."),
      );
    } finally {
      setLoadingAnalysis(false);
    }
  };

  useEffect(() => {
    if (initialAnalysisStartedRef.current) return;
    initialAnalysisStartedRef.current = true;
    void runAnalysis();
  }, []);

  const chartData = analysis?.points.map((point) => ({
    ...point,
    label: analysis.frequency === "daily"
      ? point.date.slice(0, 4)
      : displayPeriod(point.date, analysis.frequency),
  }));
  const monthlyAnomalyData = analysis?.frequency === "monthly"
    ? calculateMonthlyAnomalyMeans(analysis.points)
    : [];
  const firstMonthlyYear = chartData?.[0]?.date.slice(0, 4);
  const lastMonthlyYear = chartData?.[chartData.length - 1]?.date.slice(0, 4);
  const monthlyYearInterval =
    firstMonthlyYear && lastMonthlyYear
      ? Math.max(1, Math.ceil((Number(lastMonthlyYear) - Number(firstMonthlyYear) + 1) / 12))
      : 1;
  const monthlyAxisTicks = chartData && analysis?.frequency === "monthly"
    ? chartData
        .filter((point, index) => {
          return (
            index === 0 ||
            index === chartData.length - 1 ||
            (point.date.slice(5, 7) === "01" &&
              (Number(point.date.slice(0, 4)) - Number(firstMonthlyYear)) %
                monthlyYearInterval ===
                0)
          );
        })
        .map((point) => point.label)
    : undefined;
  const latestPoint = analysis?.points[analysis.points.length - 1];
  const selectedDailyPoint = analysis?.frequency === "daily"
    ? analysis.points.find((point) => point.date === analysis.requested_end_date)
    : undefined;
  const dailyMaxYears = Number(dailyReferenceDate.slice(0, 4)) - 1949;
  const isPrecipitation =
    (analysis?.variable ?? variable) === "precipitation_sum";

  if (compactPreview) {
    return (
      <div className="space-y-3">
        {error && (
          <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
            {error}
          </p>
        )}
        {analysis ? (
          <AnomalyDistributionChart analysis={analysis} compact />
        ) : (
          <div className="flex min-h-56 items-center justify-center gap-3 rounded-2xl border border-teal-900/10 bg-white/75 p-6 text-sm text-slate-600 shadow-sm backdrop-blur-sm">
            {loadingAnalysis && (
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-teal-700 border-t-transparent"
                aria-hidden="true"
              />
            )}
            {loadingAnalysis
              ? "Loading Lahore's same-date climate analysis…"
              : error
                ? "Lahore's analysis could not be loaded."
                : "Lahore's anomaly analysis will appear here."}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="mx-auto max-w-7xl space-y-5">
        <section className="rounded-2xl border border-teal-900/10 bg-white/90 p-5 shadow-sm sm:p-7">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-800">
            Climate analysis · Open-Meteo historical reanalysis
          </p>
          <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            Climate normals and anomalies
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            Select a Pakistan location and climate variable. Monthly analysis
            can cover the historical record from 1950. Daily analysis compares
            one calendar date across a selected number of years, including the
            selected date's year. This point-based Open-Meteo series is separate
            from the district data shown above.
          </p>
        </section>

        <section className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm sm:p-6">
            <p className="text-sm font-semibold text-slate-800">
              1. Choose a location in Pakistan
            </p>
            <form
              onSubmit={findLocations}
              className="mt-3 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
            >
              <label className="block text-sm text-slate-700" htmlFor="location-query">
                Search by place name
                <input
                  id="location-query"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="For example, Lahore"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-100"
                />
              </label>
              <button
                type="submit"
                disabled={loadingLocations}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-teal-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Search className="h-4 w-4" />
                {loadingLocations ? "Searching" : "Search"}
              </button>
            </form>

            {locationMessage && (
              <p               className="mt-3 text-sm text-slate-600" role="status">
                {locationMessage}
              </p>
            )}
            {locations.length > 0 && (
              <div
                className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3"
                aria-label="Location search results"
              >
                {locations.map((location) => (
                  <button
                    key={`${location.latitude}-${location.longitude}-${location.name}`}
                    type="button"
                    onClick={() => {
                      setSelectedLocation(location);
                      setAnalysis(null);
                      setCurrent(null);
                      setCurrentMessage("");
                    }}
                    className={[
                      "flex min-w-0 w-full items-start gap-2 rounded-xl border p-3 text-left text-sm transition-colors",
                      selectedLocation?.latitude === location.latitude &&
                      selectedLocation.longitude === location.longitude
                        ? "border-teal-700 bg-teal-50"
                        : "border-slate-200 hover:border-teal-500 hover:bg-teal-50/60",
                    ].join(" ")}
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-800" />
                    <span className="min-w-0">
                      <span className="block font-semibold text-slate-800">{location.name}</span>
                      <span className="text-xs text-slate-500">
                        {location.latitude.toFixed(3)}, {location.longitude.toFixed(3)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={runAnalysis}
              className="mt-5 border-t border-slate-200 pt-5"
            >
              <p className="text-sm font-semibold text-slate-800">
                2. Set up your climate analysis
              </p>
              <div className="mt-5 grid items-end gap-5 sm:grid-cols-2">
                <label className="block text-sm text-slate-700">
                  Climate variable
                  <select
                    value={variable}
                    onChange={(event) => setVariable(event.target.value as ClimateVariable)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5"
                  >
                    {VARIABLE_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>{option.label}</option>
                    ))}
                  </select>
                </label>

                <fieldset>
                  <legend className="text-sm text-slate-700">
                    Analysis frequency
                  </legend>
                  <div className="mt-2 flex rounded-xl border border-slate-300 bg-slate-50 p-1.5">
                    {(["monthly", "daily"] as ClimateFrequency[]).map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={frequency === value}
                        onClick={() => {
                          setFrequency(value);
                          if (value === "monthly") {
                            setStartDate("1950-01");
                            setEndDate(toMonthInput(latestMonth));
                          } else {
                            setDailyReferenceDate(toDateInput(latestDailyDate));
                            setDailyYears("30");
                          }
                        }}
                        className={[
                          "rounded-lg px-3 py-1.5 text-sm capitalize transition-colors",
                          frequency === value
                            ? "bg-teal-800 font-semibold text-white shadow-sm"
                            : "text-slate-700 hover:bg-white",
                        ].join(" ")}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>

              {variable === "precipitation_sum" && (
                <p className="mt-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-950">
                  Precipitation uses ERA5 (~25 km), which provides the complete
                  daily rainfall series. Temperature uses the finer ERA5-Land
                  grid (~11 km), so point results use different model resolutions.
                </p>
              )}

              <div className="mt-5 grid items-start gap-5 border-t border-slate-200 pt-5 xl:grid-cols-2">
                {frequency === "monthly" ? (
                  <>
                    <fieldset>
                      <legend className="text-sm font-semibold text-slate-800">
                        Analysis time period
                      </legend>
                      <div className="mt-2 grid grid-cols-2 gap-3">
                        <label className="text-sm text-slate-700">
                          From month
                          <input
                            type="month"
                            min="1950-01"
                            max={toMonthInput(latestMonth)}
                            value={startDate}
                            onChange={(event) => setStartDate(event.target.value)}
                            className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 px-2 py-2.5"
                            required
                          />
                        </label>
                        <label className="text-sm text-slate-700">
                          To month
                          <input
                            type="month"
                            min="1950-01"
                            max={toMonthInput(latestMonth)}
                            value={endDate}
                            onChange={(event) => setEndDate(event.target.value)}
                            className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 px-2 py-2.5"
                            required
                          />
                        </label>
                      </div>
                    </fieldset>
                    <fieldset>
                      <legend className="text-sm font-semibold text-slate-800">
                        Normal reference years
                      </legend>
                      <div className="mt-2 grid grid-cols-2 gap-3">
                        <label className="text-sm text-slate-700">
                          From year
                          <input
                            type="number"
                            min="1950"
                            max={lastYear}
                            value={normalStartYear}
                            onChange={(event) => setNormalStartYear(event.target.value)}
                            className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2"
                            required
                          />
                        </label>
                        <label className="text-sm text-slate-700">
                          To year
                          <input
                            type="number"
                            min="1950"
                            max={lastYear}
                            value={normalEndYear}
                            onChange={(event) => setNormalEndYear(event.target.value)}
                            className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2"
                            required
                          />
                        </label>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-slate-500">
                        A 30-year period is the standard climate-normal length.
                      </p>
                    </fieldset>
                  </>
                ) : (
                  <fieldset className="xl:col-span-2">
                    <legend className="text-sm font-semibold text-slate-800">
                      Daily reference sample
                    </legend>
                    <div className="mt-2 grid items-end gap-3 sm:grid-cols-2">
                      <label className="text-sm text-slate-700">
                        Reference calendar date
                        <input
                          type="date"
                          min="1951-01-01"
                          max={toDateInput(latestDailyDate)}
                          value={dailyReferenceDate}
                          onChange={(event) => {
                            const value = event.target.value;
                            setDailyReferenceDate(value);
                            if (value.length === 10) {
                              const maxYears = Number(value.slice(0, 4)) - 1949;
                              if (Number(dailyYears) > maxYears) {
                                setDailyYears(String(maxYears));
                              }
                            }
                          }}
                          className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 px-2 py-2"
                          required
                        />
                      </label>
                      <label className="text-sm text-slate-700">
                        Sample window (years)
                        <input
                          type="number"
                          min="2"
                          max={dailyMaxYears}
                          value={dailyYears}
                          onChange={(event) => setDailyYears(event.target.value)}
                          className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2"
                          required
                        />
                      </label>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      {dailyReferenceDate === latestDailyDateInput
                        ? "Today's sample includes a provisional full-day model estimate and may change as forecasts update."
                        : <>Uses exactly {dailyYears || "N"} same-calendar-day observations, from {dailyReferenceDate
                            ? Number(dailyReferenceDate.slice(0, 4)) - Number(dailyYears) + 1
                            : "—"} to {dailyReferenceDate?.slice(0, 4) || "—"}. </>}
                      February 29 is excluded because it does not occur every year.
                    </p>
                  </fieldset>
                )}
              </div>

              <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-600">
                  {selectedLocation
                    ? <>Selected location: <strong className="text-slate-900">{selectedLocation.name}</strong></>
                    : "Search for and select a location to enable analysis."}
                </p>
                <button
                  type="submit"
                  disabled={loadingAnalysis || !selectedLocation}
                  className="w-full rounded-xl bg-teal-800 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-52"
                >
                  {loadingAnalysis ? "Calculating…" : "Calculate anomalies"}
                </button>
              </div>
            </form>
          </div>

          <section className="min-h-[420px] min-w-0 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm sm:p-5" aria-live="polite">
            <h3 className="text-lg font-bold text-slate-900">
              {analysis
                ? `${VARIABLE_OPTIONS.find((option) => option.id === analysis.variable)?.label ?? analysis.variable} anomaly`
                : "Anomaly chart"}
            </h3>
            {error && (
              <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
                {error}
              </p>
            )}
            {!analysis && !error && (
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Select a location and analysis period to compare observations
                with their climate normal.
              </p>
            )}
            {analysis && chartData && (
              <>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span>
                    {analysis.frequency === "daily" ? "Same-date sample" : "Reference"}:{" "}
                    {analysis.normal_start_year}–{analysis.normal_end_year}
                    {analysis.frequency === "daily" ? ` (${analysis.points.length} values)` : ""}
                  </span>
                  <span>Units: {analysis.unit}</span>
                  <span>
                    {analysis.frequency === "daily" ? "Reference date" : "Last analysis period"}:{" "}
                    {displayPeriod(
                      analysis.frequency === "daily"
                        ? analysis.requested_end_date
                        : analysis.actual_end_date,
                      analysis.frequency,
                    )}
                  </span>
                </div>
                {analysis.frequency === "daily" && selectedDailyPoint && (
                  selectedDailyPoint.is_provisional && (
                    <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-5 text-amber-950" role="status">
                      Today's value is a provisional full-day model estimate, not a
                      finalized historical observation. It is included in the
                      same-date sample and may change as forecasts update.
                    </p>
                  )
                )}
                {analysis.frequency === "daily" && selectedDailyPoint && (
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Selected-date value</p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {selectedDailyPoint.value.toFixed(2)} {analysis.unit}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Same-date normal</p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {selectedDailyPoint.normal.toFixed(2)} {analysis.unit}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Daily anomaly</p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {selectedDailyPoint.anomaly.toFixed(2)} {analysis.unit}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Rank / percentile</p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {selectedDailyPoint.rank ?? "—"} / {analysis.points.length}
                        {" · "}
                        {selectedDailyPoint.percentile?.toFixed(1) ?? "—"}%
                      </p>
                    </div>
                    <p className="col-span-2 text-xs leading-5 text-slate-500 sm:col-span-4">
                      Rank is ascending (1 = lowest); percentile is the share of
                      sample values at or below the selected date's value.
                    </p>
                  </div>
                )}
                {analysis.frequency === "monthly" && latestPoint && (
                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">
                        Latest month · {displayPeriod(latestPoint.date, "monthly")}
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {latestPoint.value.toFixed(2)} {analysis.unit}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Monthly normal</p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {latestPoint.normal.toFixed(2)} {analysis.unit}
                      </p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs text-slate-500">Latest anomaly</p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {latestPoint.anomaly.toFixed(2)} {analysis.unit}
                      </p>
                    </div>
                  </div>
                )}
                <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => downloadInteractiveCharts(analysis)}
                      className="inline-flex items-center gap-2 rounded-lg border border-teal-800 px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50"
                    >
                      <Download className="h-4 w-4" />
                      Download {analysis.frequency} interactive charts (HTML)
                    </button>
                    <p className="mt-1 text-xs text-slate-500">
                      Interactive charts in the downloaded file require an internet connection.
                    </p>
                </div>
                <AnomalyDistributionChart analysis={analysis} />
                <h4 className="mt-5 text-sm font-semibold text-slate-800">
                  {analysis.frequency === "daily"
                    ? "Daily anomaly by sample year"
                    : "Anomaly from normal"}
                </h4>
                <div className="mt-4 h-[330px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="label"
                        ticks={analysis.frequency === "monthly" ? monthlyAxisTicks : undefined}
                        interval={analysis.frequency === "monthly" ? 0 : "preserveStartEnd"}
                        minTickGap={24}
                        tick={{ fontSize: 11 }}
                      />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        label={{
                          value: `${isPrecipitation ? "Precipitation" : "Temperature"} anomaly (${analysis.unit})`,
                          angle: -90,
                          position: "insideLeft",
                          style: { textAnchor: "middle", fontSize: 11 },
                        }}
                      />
                      <Tooltip labelFormatter={(label) => String(label)} />
                      <ReferenceLine y={0} stroke="#475569" />
                      <Bar dataKey="anomaly" maxBarSize={18}>
                        {chartData.map((point, index) => (
                          <Cell
                            key={point.date}
                            fill={
                              index === chartData.length - 1
                                ? "#dc2626"
                                : point.anomaly >= 0
                                  ? "#dc6b48"
                                  : "#2684a5"
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  The latest analyzed period is highlighted in red in both charts.
                </p>
                {analysis.frequency === "monthly" && (
                  <>
                    <h4 className="mt-5 text-sm font-semibold text-slate-800">
                      Mean monthly anomaly by calendar month
                    </h4>
                    <p className="mt-1 text-xs text-slate-500">
                      Average anomaly for each calendar month across the selected analysis
                      period. Positive values are above normal; negative values are below
                      normal. Hover to see the number of analyzed months included.
                    </p>
                    <div className="mt-2 h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={monthlyAnomalyData}
                          margin={{ top: 10, right: 12, left: 0, bottom: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                          <YAxis
                            tick={{ fontSize: 11 }}
                            label={{
                              value: `Mean anomaly (${analysis.unit})`,
                              angle: -90,
                              position: "insideLeft",
                              style: { textAnchor: "middle", fontSize: 11 },
                            }}
                          />
                          <Tooltip
                            formatter={(value, _name, item) => [
                              value == null
                                ? "No analyzed months"
                                : `${Number(value).toFixed(2)} ${analysis.unit}`,
                              `Mean anomaly (${item.payload.samplePeriods} months)`,
                            ]}
                          />
                          <ReferenceLine y={0} stroke="#475569" />
                          <Bar
                            dataKey="anomaly"
                            name="Mean anomaly"
                            maxBarSize={36}
                          >
                            {monthlyAnomalyData.map((item) => (
                              <Cell
                                key={item.month}
                                fill={
                                  item.anomaly == null
                                    ? "#cbd5e1"
                                    : item.anomaly >= 0
                                      ? "#dc6b48"
                                      : "#2684a5"
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </>
                )}
                {analysis.variable === "precipitation_sum" && (
                  <p className="text-xs text-slate-600">
                    Positive anomalies are wetter than normal; negative anomalies
                    are drier. Percent anomalies are available in the API when the
                    normal is greater than zero.
                  </p>
                )}
                <p className="mt-2 text-xs text-slate-500">
                  {analysis.source} · {analysis.model} ·{" "}
                  <a
                    href="https://open-meteo.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="text-teal-800 underline"
                  >
                    {analysis.attribution}
                  </a>
                </p>
                {current && (
                  <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                    <strong>Current model snapshot</strong>
                    <span className="ml-2">
                      {current.temperature_c == null
                        ? "Temperature unavailable"
                        : `${current.temperature_c} °C`}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">
                      valid at {current.valid_at}; model estimate, separate from historical anomalies
                    </span>
                  </div>
                )}
                {currentMessage && (
                  <p className="mt-3 text-xs text-slate-500" role="status">
                    {currentMessage}
                  </p>
                )}
              </>
            )}
          </section>
        </section>
      </div>
    </section>
  );
}

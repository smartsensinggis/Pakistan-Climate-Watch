import type { TimeSeriesPoint } from "../../types/timeseries";
import { format, subDays } from "date-fns";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import "./dashboard-modules.css";

type Props = {
  series: TimeSeriesPoint[];
  loading?: boolean;
  error?: string;
  datasetLatest?: string;
};

const formatDate = (value: string) => {
  try {
    return format(new Date(value), "MMM d");
  } catch {
    return value;
  }
};

const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="trend-chart__tooltip">
      <strong>{formatDate(point.date)}</strong>
      <p>{point.value.toFixed(2)}</p>
    </div>
  );
};

const rollingAverage = (series: TimeSeriesPoint[], window = 7) => {
  if (series.length < window) return undefined;
  const slice = series.slice(-window);
  const sum = slice.reduce((acc, point) => acc + point.value, 0);
  return sum / window;
};

export const TrendDeck = ({ series, loading, error, datasetLatest }: Props) => {
  const lastPoint = series.length ? series[series.length - 1] : undefined;
  const lastDate = lastPoint ? new Date(lastPoint.date) : undefined;
  const cutoff =
    lastDate && !Number.isNaN(lastDate.getTime()) ? subDays(lastDate, 90) : undefined;
  const windowed = cutoff
    ? series.filter((point) => {
        const date = new Date(point.date);
        return !Number.isNaN(date.getTime()) && date >= cutoff;
      })
    : series;
  const limited = windowed.slice(-120);
  const chartData = limited.map((point) => ({
    date: point.date,
    value: point.value,
  }));

  const delta =
    limited.length >= 2
      ? limited[limited.length - 1].value - limited[0].value
      : 0;

  const avg7 = rollingAverage(limited);

  return (
    <section className="module-card trend-deck">
      <header className="module-card__header">
        <h3>Trend Deck</h3>
        <p>
          Last 90 days (capped at latest data), delta & rolling averages.
          {datasetLatest ? ` • Dataset latest: ${datasetLatest}` : ""}
        </p>
      </header>

      {loading ? (
        <p>Loading time series…</p>
      ) : error ? (
        <p>{error}</p>
      ) : chartData.length === 0 ? (
        <p>No data available for this selection.</p>
      ) : (
        <div className="trend-chart">
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={chartData} margin={{ left: 0, right: 0, top: 10 }}>
              <defs>
                <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38d7c1" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#38d7c1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="date"
                tickFormatter={(value) => formatDate(value)}
                minTickGap={32}
              />
              <YAxis
                width={50}
                tickLine={false}
                axisLine={false}
                fontSize={12}
              />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#38d7c1"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorValue)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
          <div className="trend-chart__meta">
            <span>
              {formatDate(chartData[0].date)} →{" "}
              {formatDate(chartData[chartData.length - 1].date)}
            </span>
            <span>Δ {delta.toFixed(2)}</span>
            {avg7 !== undefined && <span>7d avg {avg7.toFixed(2)}</span>}
          </div>
        </div>
      )}
    </section>
  );
};


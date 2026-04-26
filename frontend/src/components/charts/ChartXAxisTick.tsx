/**
 * Two-line X-axis tick for date-based charts.
 * - 30-day view: "Mar 15" (date of month) on first line, year on second.
 * - 12-month view: "Mar" on first line, year on second.
 * Rendered below the axis line so labels don't sit on the line.
 */
import { format, isValid, parseISO } from "date-fns";

const safeDate = (value: unknown): Date | null => {
  if (value == null) return null;
  const d = typeof value === "string" ? parseISO(value) : new Date(value as Date);
  return isValid(d) ? d : null;
};

/** Offset so both lines of the label sit clearly below the axis line */
const LABEL_BELOW_OFFSET = 16;

export type ChartXAxisTickMode = "monthYear" | "dayMonth";

interface ChartXAxisTickProps {
  x?: number;
  y?: number;
  payload?: { value?: unknown };
  mode?: ChartXAxisTickMode;
}

export function ChartXAxisTick({
  x = 0,
  y = 0,
  payload,
  mode = "monthYear",
}: ChartXAxisTickProps): React.ReactElement | null {
  const value = payload?.value;
  const d = safeDate(value);
  if (!d) return null;

  const line1 = mode === "monthYear" ? format(d, "MMM") : format(d, "MMM d");
  const line2 = format(d, "yyyy");

  return (
    <g transform={`translate(${x},${y + LABEL_BELOW_OFFSET})`}>
      <text
        textAnchor="middle"
        dominantBaseline="hanging"
        className="fill-gray-800 dark:fill-slate-200"
        style={{ fontSize: 14, fontWeight: 500 }}
      >
        <tspan x={0} dy={0} display="block">
          {line1}
        </tspan>
        <tspan x={0} dy="1.15em" display="block">
          {line2}
        </tspan>
      </text>
    </g>
  );
}

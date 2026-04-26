import { useState } from "react";
import { NDVI_RANGE, NDVI_SCALE, buildNdviGradient } from "../utils/colorScales";
import { ChevronDown, ChevronUp } from "lucide-react";

/**
 * Fixed scales for legend display - keeps legend consistent across time periods
 */
const FIXED_LEGEND_SCALES: Record<string, { min: number; max: number; gradient: string }> = {
  temp_mean: { min: 0, max: 45, gradient: "linear-gradient(to right, #2563eb, #ffffff, #dc2626)" },
  temp_max: { min: 15, max: 50, gradient: "linear-gradient(to right, #fbbf24, #dc2626, #7f1d1d)" },
  temp_min: { min: -10, max: 35, gradient: "linear-gradient(to right, #3b82f6, #ffffff, #fbbf24)" },
  temperature_2m: { min: 0, max: 45, gradient: "linear-gradient(to right, #2563eb, #ffffff, #dc2626)" },
  temperature_2m_max: { min: 15, max: 50, gradient: "linear-gradient(to right, #fbbf24, #dc2626, #7f1d1d)" },
  temperature_2m_min: { min: -10, max: 35, gradient: "linear-gradient(to right, #3b82f6, #ffffff, #fbbf24)" },
  precipitation: { min: 0, max: 80, gradient: "linear-gradient(to right, #7dd3fc, #2563eb, #312e81)" },
  total_precipitation: { min: 0, max: 80, gradient: "linear-gradient(to right, #7dd3fc, #2563eb, #312e81)" },
  vci: { min: 0, max: 100, gradient: "linear-gradient(to right, #7f1d1d, #fbbf24, #15803d)" },
  relative_humidity: { min: 0, max: 100, gradient: "linear-gradient(to right, #f8fafc, #60a5fa, #1e3a8a)" },
};

interface MapLegendProps {
  variable: string;
  min: number;
  max: number;
  districtCount: number;
}

export function MapLegend({ variable, min, max, districtCount }: MapLegendProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const isIndex = variable.includes("spi") || variable.includes("spei");
  const isNdvi = variable === "ndvi";
  const fixedScale = FIXED_LEGEND_SCALES[variable];
  
  // Use fixed scale if available, otherwise use dynamic range
  const displayMin = isNdvi ? NDVI_RANGE.min : (fixedScale?.min ?? min);
  const displayMax = isNdvi ? NDVI_RANGE.max : (fixedScale?.max ?? max);
  const mid = displayMin + (displayMax - displayMin) / 2;
  const fallbackGradient = "linear-gradient(90deg,#e2e8f0,#e2e8f0)";

  const getColorScale = () => {
    if (isIndex) {
      return [
        { value: -3, color: "#8B0000", label: "Extreme Drought" },
        { value: -2, color: "#DC143C", label: "Severe Drought" },
        { value: -1, color: "#FF8C00", label: "Moderate Drought" },
        { value: 0, color: "#D3D3D3", label: "Normal" },
        { value: 1, color: "#87CEEB", label: "Moderate Wet" },
        { value: 2, color: "#4169E1", label: "Very Wet" },
        { value: 3, color: "#000080", label: "Extreme Wet" },
      ];
    }
    if (isNdvi) {
      return NDVI_SCALE;
    }
    if (min === max) {
      return [{ value: min, color: "#e2e8f0", label: "No variation" }];
    }
    
    if (variable === "precipitation" || variable === "total_precipitation") {
      return [
        { value: min, color: "#7dd3fc", label: "Dry" },
        { value: mid, color: "#2563eb", label: "Moderate" },
        { value: max, color: "#312e81", label: "Heavy" },
      ];
    }
    if (variable === "vci") {
      return [
        { value: min, color: "#7f1d1d", label: "Severe Stress" },
        { value: mid, color: "#fbbf24", label: "Moderate" },
        { value: max, color: "#15803d", label: "Favorable" },
      ];
    }
    if (variable === "relative_humidity") {
      return [
        { value: min, color: "#f8fafc", label: "Dry" },
        { value: mid, color: "#60a5fa", label: "Humid" },
        { value: max, color: "#1e3a8a", label: "Very Humid" },
      ];
    }

    return [
      { value: min, color: "#2563eb", label: "Low" },
      { value: mid, color: "#ffffff", label: "Normal" },
      { value: max, color: "#dc2626", label: "High" },
    ];
  };

  const colors = getColorScale();
  const gradient =
    colors.length > 1
      ? isNdvi
        ? buildNdviGradient()
        : fixedScale?.gradient ?? `linear-gradient(to right, ${colors.map((c) => c.color).join(", ")})`
      : fallbackGradient;

  return (
    <div className="absolute bottom-6 left-6 z-10 w-80 overflow-hidden rounded-lg bg-white/95 shadow-lg transition-all duration-300 dark:bg-slate-950/95">
      {!isExpanded && (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="w-full px-4 py-3 transition-colors hover:bg-gray-50 dark:hover:bg-slate-900/60"
        >
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">
                {variable.toUpperCase()}
              </span>
              {districtCount > 0 && (
                <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500">
                  {districtCount} dist.
                </span>
              )}
            </div>
            <ChevronDown className="h-4 w-4 text-gray-600 dark:text-slate-300" />
          </div>

          <div
            className="mb-1.5 h-2 rounded"
            style={{
              background: gradient,
            }}
          />

          <div className="flex justify-between text-xs text-gray-600 dark:text-slate-400">
            <span>{displayMin.toFixed(1)}</span>
            <span>{isIndex ? "0" : mid.toFixed(1)}</span>
            <span>{displayMax.toFixed(1)}</span>
          </div>
        </button>
      )}

      {isExpanded && (
        <div className="w-80">
          <button
            type="button"
            onClick={() => setIsExpanded(false)}
            className="flex w-full items-center justify-between px-4 py-3 transition-colors hover:bg-gray-50 dark:hover:bg-slate-900/60"
          >
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-800 dark:text-slate-100">
                {variable.toUpperCase()}
              </span>
              {districtCount > 0 && (
                <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500">
                  {districtCount} dist.
                </span>
              )}
            </div>
            <ChevronUp className="h-4 w-4 text-gray-600 dark:text-slate-300" />
          </button>

          <div className="px-4 pb-4">
            <div
              className="relative mb-2 h-4 rounded"
              style={{
                background: gradient,
              }}
            />

            <div className="mb-3 flex justify-between text-xs text-gray-600 dark:text-slate-400">
              <span>{displayMin.toFixed(1)}</span>
              <span>{isIndex ? "0" : mid.toFixed(1)}</span>
              <span>{displayMax.toFixed(1)}</span>
            </div>

            <div className="space-y-1.5">
              {colors.map((item) => (
                <div key={item.label} className="flex items-center text-xs text-gray-700 dark:text-slate-300">
                  <div
                    className="mr-2 h-3 w-6 flex-shrink-0 rounded"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

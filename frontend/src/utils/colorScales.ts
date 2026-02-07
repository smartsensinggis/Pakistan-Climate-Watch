export type ColorScaleStop = {
  value: number;
  color: string;
  label: string;
};

export const NDVI_RANGE = { min: -0.1, max: 1 };

export const NDVI_SCALE: ColorScaleStop[] = [
  { value: -0.1, color: "#4A90E2", label: "Water/No veg" },
  { value: 0.0, color: "#A0522D", label: "Bare soil" },
  { value: 0.2, color: "#FFD700", label: "Sparse" },
  { value: 0.4, color: "#90EE90", label: "Moderate" },
  { value: 0.6, color: "#228B22", label: "Dense" },
  { value: 0.8, color: "#006400", label: "Very dense" },
];

export const getNdviColor = (value: number): { color: string; label: string } => {
  if (value < 0) return { color: "#4A90E2", label: "Water/No veg" };
  if (value < 0.2) return { color: "#A0522D", label: "Bare soil" };
  if (value < 0.4) return { color: "#FFD700", label: "Sparse" };
  if (value < 0.6) return { color: "#90EE90", label: "Moderate" };
  if (value < 0.8) return { color: "#228B22", label: "Dense" };
  return { color: "#006400", label: "Very dense" };
};

export const buildNdviGradient = (): string => {
  const range = NDVI_RANGE.max - NDVI_RANGE.min;
  const stops: Array<{ value: number; color: string }> = [
    ...NDVI_SCALE.map((stop) => ({ value: stop.value, color: stop.color })),
    { value: NDVI_RANGE.max, color: "#006400" },
  ];
  const toPercent = (value: number) =>
    Math.max(0, Math.min(100, ((value - NDVI_RANGE.min) / range) * 100));
  return (
    "linear-gradient(90deg," +
    stops
      .map((stop) => {
        const pct = toPercent(stop.value).toFixed(1);
        return `${stop.color} ${pct}%, ${stop.color} ${pct}%`;
      })
      .join(", ") +
    ")"
  );
};

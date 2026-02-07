import { useEffect, useMemo, useRef, useState } from "react";
import type { FeatureCollection as GeoJSONFeatureCollection } from "geojson";
import maplibregl, {
  LngLatBounds,
  type ExpressionSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./dashboard-modules.css";
import { useDistrictGeoJSON } from "../../hooks/useDistrictGeoJSON";
import { useDashboardStore, type SelectedRegion } from "../../state/dashboardStore";
import type { DistrictSnapshotResponse } from "../../types/regions";
import { MapLegend } from "../MapLegend";
import { getNdviColor } from "../../utils/colorScales";
const MAP_STYLE = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";
const SOURCE_ID = "districts";
const FILL_LAYER_ID = "district-fill";
const OUTLINE_LAYER_ID = "district-outline";
const HIGHLIGHT_LAYER_ID = "district-highlight";

const extendBounds = (bounds: LngLatBounds, coords: any): void => {
  if (!coords) return;
  if (typeof coords[0] === "number") {
    bounds.extend(coords as [number, number]);
    return;
  }
  coords.forEach((c: any) => extendBounds(bounds, c));
};

const NO_DATA_COLOR = "#334155";

/**
 * Fixed color scales for consistent temporal comparison.
 * When viewing maps across different dates, the same value should always
 * appear as the same color - regardless of the data range on that day.
 */
const FIXED_COLOR_SCALES: Record<string, { min: number; max: number; colors: [number[], number[], number[]] }> = {
  // Temperature variables (°C)
  temp_mean: { min: 0, max: 45, colors: [[37, 99, 235], [255, 255, 255], [220, 38, 38]] },       // blue → white → red
  temp_max: { min: 15, max: 50, colors: [[251, 191, 36], [220, 38, 38], [127, 29, 29]] },        // amber → red → dark red
  temp_min: { min: -10, max: 35, colors: [[59, 130, 246], [255, 255, 255], [251, 191, 36]] },    // blue → white → amber
  temperature_2m: { min: 0, max: 45, colors: [[37, 99, 235], [255, 255, 255], [220, 38, 38]] },
  temperature_2m_max: { min: 15, max: 50, colors: [[251, 191, 36], [220, 38, 38], [127, 29, 29]] },
  temperature_2m_min: { min: -10, max: 35, colors: [[59, 130, 246], [255, 255, 255], [251, 191, 36]] },
  
  // Precipitation (mm) - monthly totals typically 0-300mm
  precipitation: { min: 0, max: 300, colors: [[254, 243, 199], [59, 130, 246], [30, 58, 138]] }, // cream → blue → navy
  total_precipitation: { min: 0, max: 300, colors: [[254, 243, 199], [59, 130, 246], [30, 58, 138]] },
  
  // Vegetation indices
  ndvi: { min: 0, max: 0.8, colors: [[120, 53, 15], [250, 204, 21], [21, 128, 61]] },            // brown → yellow → green
  vci: { min: 0, max: 100, colors: [[127, 29, 29], [251, 191, 36], [21, 128, 61]] },             // dark red → amber → green
  
  // Precipitation anomaly (%)
  precipitation_anomaly: { min: -100, max: 100, colors: [[127, 29, 29], [255, 255, 255], [30, 58, 138]] }, // brown → white → blue
};

/**
 * Get color using fixed scale if available, otherwise use dynamic scaling.
 */
const colorForFixedScale = (
  variableId: string,
  value: number,
  dynamicMin: number,
  dynamicMax: number,
): { color: string; label: string } => {
  const fixedScale = FIXED_COLOR_SCALES[variableId];
  
  if (fixedScale) {
    const { min, max, colors } = fixedScale;
    const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
    const [low, mid, high] = colors;
    const blend = (a: number[], b: number[], t2: number) =>
      a.map((v, i) => Math.round(v + (b[i] - v) * t2));
    const rgb = t <= 0.5 ? blend(low, mid, t * 2) : blend(mid, high, (t - 0.5) * 2);
    const color = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
    const label = t < 0.33 ? "Low" : t > 0.66 ? "High" : "Normal";
    return { color, label };
  }
  
  // Fall back to dynamic scaling for unknown variables
  return colorForLinear(value, dynamicMin, dynamicMax);
};

const formatDate = (value?: string) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
};

const colorForIndex = (value: number): { color: string; label: string } => {
  if (value <= -2.0) return { color: "#8B0000", label: "Extreme dry" };
  if (value <= -1.5) return { color: "#DC143C", label: "Severe dry" };
  if (value <= -1.0) return { color: "#FF4500", label: "Moderate dry" };
  if (value <= -0.5) return { color: "#FF8C00", label: "Mild dry" };
  if (value < 0.5) return { color: "#D3D3D3", label: "Normal" };
  if (value < 1.0) return { color: "#87CEEB", label: "Mild wet" };
  if (value < 1.5) return { color: "#4169E1", label: "Moderate wet" };
  if (value < 2.0) return { color: "#0000CD", label: "Very wet" };
  return { color: "#000080", label: "Extreme wet" };
};

const colorForLinear = (
  value: number,
  min: number,
  max: number,
): { color: string; label: string } => {
  if (min === max) return { color: "#e2e8f0", label: "Normal" };
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const low = [14, 165, 233];
  const mid = [248, 250, 252];
  const high = [239, 68, 68];
  const blend = (a: number[], b: number[], t2: number) =>
    a.map((v, i) => Math.round(v + (b[i] - v) * t2));
  const rgb =
    t <= 0.5 ? blend(low, mid, t * 2) : blend(mid, high, (t - 0.5) * 2);
  const color = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  const label = t < 0.33 ? "Low" : t > 0.66 ? "High" : "Normal";
  return { color, label };
};

const buildFillExpression = (
  selectedRegion: SelectedRegion | undefined,
): ExpressionSpecification => [
      "case",
      getHighlightExpression(selectedRegion),
      "#38d7c1",
  ["get", "metric_color"],
];

const legendGradient = (variableId: string) => {
  if (variableId.startsWith("spi") || variableId.startsWith("spei")) {
    return "linear-gradient(90deg,#7f1d1d,#dc2626,#f59e0b,#e2e8f0,#60a5fa,#2563eb,#1e3a8a)";
  }
  return "linear-gradient(90deg,#0ea5e9,#f8fafc,#ef4444)";
};

const getHighlightExpression = (
  selectedRegion: SelectedRegion | undefined,
): ExpressionSpecification => {
  if (!selectedRegion) {
    return ["==", ["get", "district_id"], ""];
  }
  if (selectedRegion.level === "district") {
    return ["==", ["get", "district_id"], selectedRegion.code ?? ""];
  }
  if (selectedRegion.level === "province") {
    return ["==", ["get", "province_id"], selectedRegion.code ?? ""];
  }
  return ["==", ["get", "district_id"], ""];
};

type SpatialModuleProps = {
  variableId: string;
  variableName: string;
  variableUnit?: string;
  targetDate?: string;
  snapshots?: DistrictSnapshotResponse;
  snapshotsLoading?: boolean;
  snapshotsError?: string;
  fullBleed?: boolean;
  showHeader?: boolean;
  onOpenModal?: (districtId: string) => void;
};

export const SpatialModule = ({
  variableId,
  variableName,
  variableUnit,
  targetDate,
  snapshots,
  snapshotsLoading,
  snapshotsError,
  fullBleed = false,
  showHeader = true,
  onOpenModal,
}: SpatialModuleProps) => {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const variableNameRef = useRef(variableName);
  const variableUnitRef = useRef(variableUnit);
  const onOpenModalRef = useRef(onOpenModal);
  const [mapReady, setMapReady] = useState(false);
  const [legendOpen, setLegendOpen] = useState(true);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    name: string;
    value?: number;
    date?: string;
    label?: string;
  } | null>(null);
  const { data, loading, error } = useDistrictGeoJSON();
  const { selectedRegion, setSelectedRegion, setActiveProvince } = useDashboardStore(
    (state) => ({
      selectedRegion: state.selectedRegion,
      setSelectedRegion: state.setSelectedRegion,
      setActiveProvince: state.setActiveProvince,
    }),
  );

  const selectedFeature = useMemo(() => {
    if (!data || !selectedRegion) return undefined;
    return data.features.find(
      (feature) => feature.properties?.district_id === selectedRegion.code,
    );
  }, [data, selectedRegion]);

  const nationalBounds = useMemo(() => {
    if (!data) return null;
    const bounds = new maplibregl.LngLatBounds();
    data.features.forEach((feature) =>
      extendBounds(bounds, (feature.geometry as any)?.coordinates),
    );
    return bounds.isEmpty() ? null : bounds;
  }, [data]);

  useEffect(() => {
    variableNameRef.current = variableName;
    variableUnitRef.current = variableUnit;
    onOpenModalRef.current = onOpenModal;
  }, [variableName, variableUnit, onOpenModal]);

  useEffect(() => {
    popupRef.current?.remove();
    popupRef.current = null;
    setHoverInfo(null);
  }, [variableId, targetDate, snapshots?.latest_date, snapshots?.count]);

  useEffect(() => {
    if (mapRef.current || !mapContainer.current) return;
    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLE,
      center: [69.3, 30.6],
      zoom: 5.2,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.on("load", () => setMapReady(true));
    map.on("click", FILL_LAYER_ID, (event) => {
      const feature = event.features?.[0];
      const districtId = feature?.properties?.district_id;
      const dataId = feature?.properties?.data_id;
      const provinceId = feature?.properties?.province_id
        ? String(feature.properties.province_id)
        : undefined;
      const provinceName = feature?.properties?.province_name
        ? String(feature.properties.province_name)
        : undefined;
      if (districtId) {
        if (provinceId) {
          setActiveProvince(provinceId, provinceName);
        }
        setSelectedRegion({
          level: "district",
          code: String(districtId),
          name: feature?.properties?.district_name ?? String(districtId),
          data_id: dataId ? String(dataId) : undefined,
        });
        const props: any = feature?.properties ?? {};
        const value =
          typeof props.metric_value === "number"
            ? props.metric_value
            : typeof props.metric_value === "string"
              ? Number(props.metric_value)
              : undefined;
        const label = props.metric_label as string | undefined;
        const date = props.metric_date ? new Date(props.metric_date).toLocaleDateString() : "—";
        const popup = popupRef.current ?? new maplibregl.Popup({ closeButton: false });
        const container = document.createElement("div");
        container.className = "spatial-popup";
        const name = variableNameRef.current;
        const unit = variableUnitRef.current;
        container.innerHTML = `
          <div class="spatial-popup__title">${props.district_name ?? "District"}</div>
          <div class="spatial-popup__row">
            <span class="spatial-popup__label">${name ?? "Value"}</span>
            <span class="spatial-popup__value">
              ${
                typeof value === "number"
                  ? `${value.toFixed(2)}${unit ? ` ${unit}` : ""}`
                  : "No data"
              }
            </span>
          </div>
          <div class="spatial-popup__meta">
            <span class="spatial-popup__meta-label">Class</span>
            <span>${label ?? "—"}</span>
          </div>
          <div class="spatial-popup__meta">
            <span class="spatial-popup__meta-label">Date</span>
            <span>${date}</span>
          </div>
          <button class="spatial-popup__action" type="button">View time-series</button>
        `;
        container
          .querySelector(".spatial-popup__action")
          ?.addEventListener("click", () => onOpenModalRef.current?.(String(districtId)));
        popup.setLngLat(event.lngLat).setDOMContent(container).addTo(map);
        popupRef.current = popup;
      } else if (provinceId) {
        setActiveProvince(provinceId, provinceName);
        setSelectedRegion({
          level: "province",
          code: provinceId,
          name: provinceName ?? "Province",
        });
      }
    });
    mapRef.current = map;

    return () => {
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [setSelectedRegion, setActiveProvince]);

  const choroplethStats = useMemo(() => {
    if (!snapshots?.snapshots.length) return undefined;
    const values = snapshots.snapshots
      .map((item) => {
        if (typeof item.value === "number") return item.value;
        if (typeof item.value === "string") {
          const parsed = Number(item.value);
          return Number.isFinite(parsed) ? parsed : undefined;
        }
        return undefined;
      })
      .filter((value): value is number => typeof value === "number");
    if (values.length === 0) return undefined;
    return {
      min: Math.min(...values),
      max: Math.max(...values),
    };
  }, [snapshots]);

  const enrichedGeoJSON = useMemo(() => {
    if (!data) return undefined;
    if (!snapshots?.snapshots.length) {
      return {
        ...data,
        features: data.features.map((feature) => ({
          ...feature,
          properties: {
            ...feature.properties,
            metric_value: null,
            metric_date: null,
            metric_color: NO_DATA_COLOR,
            metric_label: "No data",
          },
        })),
      };
    }
    const valueMap = new Map(
      snapshots.snapshots.map((item) => [item.district_id, item]),
    );
    return {
      ...data,
      features: data.features.map((feature) => {
        const districtId = feature.properties?.district_id;
        const snapshot = districtId ? valueMap.get(String(districtId)) : undefined;
        let rawValue: number | undefined;
        if (typeof snapshot?.value === "number") {
          rawValue = snapshot.value;
        } else if (typeof snapshot?.value === "string") {
          const parsed = Number(snapshot.value);
          rawValue = Number.isFinite(parsed) ? parsed : undefined;
        }
        const isIndex = variableId.startsWith("spi") || variableId.startsWith("spei");
        const isNdvi = variableId === "ndvi";
        const colorMeta =
          typeof rawValue === "number" && choroplethStats
            ? isIndex
              ? colorForIndex(rawValue)
              : isNdvi
                ? getNdviColor(rawValue)
                : colorForFixedScale(variableId, rawValue, choroplethStats.min, choroplethStats.max)
            : { color: NO_DATA_COLOR, label: "No data" };
        return {
          ...feature,
          properties: {
            ...feature.properties,
            metric_value: rawValue ?? null,
            metric_date: snapshot?.date ?? null,
            metric_color: colorMeta.color,
            metric_label: colorMeta.label,
          },
        };
      }),
    };
  }, [data, snapshots, variableId, choroplethStats]);

  useEffect(() => {
    if (!mapReady || !enrichedGeoJSON || !mapRef.current) return;
    const map = mapRef.current;
    const existingSource = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (existingSource) {
      existingSource.setData(enrichedGeoJSON as GeoJSONFeatureCollection);
    } else {
      map.addSource(SOURCE_ID, {
        type: "geojson",
        data: enrichedGeoJSON as GeoJSONFeatureCollection,
        promoteId: "district_id",
      });
      map.addLayer({
        id: FILL_LAYER_ID,
        type: "fill",
        source: SOURCE_ID,
        paint: {
          "fill-color": buildFillExpression(selectedRegion),
          "fill-opacity": 0.85,
        },
      });
      map.addLayer({
        id: OUTLINE_LAYER_ID,
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": "#0f172a",
          "line-width": 0.8,
          "line-opacity": 0.4,
        },
      });
      map.addLayer({
        id: HIGHLIGHT_LAYER_ID,
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": "#f6b756",
          "line-width": 2.4,
        },
        filter: ["==", "district_id", ""],
      });

      const bounds = new maplibregl.LngLatBounds();
      enrichedGeoJSON.features.forEach((feature) =>
        extendBounds(bounds, (feature.geometry as any)?.coordinates),
      );
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { padding: 20 });
      }
    }
  }, [enrichedGeoJSON, mapReady, selectedRegion?.code, choroplethStats]);

  useEffect(() => {
    if (!mapReady || !mapRef.current || !nationalBounds) return;
    if (selectedRegion) return;
    mapRef.current.fitBounds(nationalBounds, {
      padding: { top: 90, right: 90, bottom: 90, left: 90 },
      duration: 0,
      maxZoom: 5.2,
    });
  }, [mapReady, nationalBounds, selectedRegion]);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    const map = mapRef.current;
    const highlightLayerExists = Boolean(map.getLayer(HIGHLIGHT_LAYER_ID));
    if (highlightLayerExists) {
      if (selectedRegion?.level === "district") {
        map.setFilter(HIGHLIGHT_LAYER_ID, [
          "==",
          "district_id",
          selectedRegion.code ?? "",
        ]);
      } else if (selectedRegion?.level === "province") {
        map.setFilter(HIGHLIGHT_LAYER_ID, [
          "==",
          "province_id",
          selectedRegion.code ?? "",
        ]);
      } else {
        map.setFilter(HIGHLIGHT_LAYER_ID, ["==", "district_id", ""]);
      }
    }

    if (selectedFeature) {
      const bounds = new maplibregl.LngLatBounds();
      extendBounds(bounds, (selectedFeature.geometry as any)?.coordinates);
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: 60,
          duration: 700,
          maxZoom: 8,
        });
      }
    }

    if (map.getLayer(FILL_LAYER_ID)) {
      map.setPaintProperty(
        FILL_LAYER_ID,
        "fill-color",
        buildFillExpression(selectedRegion),
      );
      if (selectedRegion?.level === "district") {
        map.setPaintProperty(FILL_LAYER_ID, "fill-opacity", [
          "case",
          ["==", ["get", "district_id"], selectedRegion.code ?? ""],
          0.9,
          0.15,
        ]);
      } else {
        map.setPaintProperty(FILL_LAYER_ID, "fill-opacity", 0.85);
      }
    }

    if (map.getLayer(OUTLINE_LAYER_ID)) {
      map.setPaintProperty(
        OUTLINE_LAYER_ID,
        "line-opacity",
        selectedRegion?.level === "province" ? 0 : 0.4,
      );
    }
  }, [selectedFeature, selectedRegion, mapReady, choroplethStats]);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    const map = mapRef.current;
    const handleMove = (event: maplibregl.MapLayerMouseEvent) => {
      const feature = event.features?.[0];
      if (!feature) {
        setHoverInfo(null);
        return;
      }
      const props: any = feature.properties ?? {};
      const value =
        typeof props.metric_value === "number"
          ? props.metric_value
          : typeof props.metric_value === "string"
            ? Number(props.metric_value)
            : undefined;
      const label = props.metric_label as string | undefined;
      setHoverInfo({
        x: event.point.x,
        y: event.point.y,
        name: props.district_name ?? "District",
        value,
        date: props.metric_date ?? undefined,
        label,
      });
    };
    const handleLeave = () => setHoverInfo(null);
    map.on("mousemove", FILL_LAYER_ID, handleMove);
    map.on("mouseleave", FILL_LAYER_ID, handleLeave);
    return () => {
      map.off("mousemove", FILL_LAYER_ID, handleMove);
      map.off("mouseleave", FILL_LAYER_ID, handleLeave);
    };
  }, [mapReady]);

  const latestLabel =
    snapshots?.resolved_date ??
    snapshots?.latest_date ??
    snapshots?.snapshots?.find((snap) => snap.date)?.date ??
    "";
  const requestedLabel = snapshots?.requested_date ?? targetDate ?? "";
  const hasRequested = Boolean(requestedLabel);
  const showResolved = Boolean(requestedLabel && latestLabel && requestedLabel !== latestLabel);

  const isIndex = variableId.startsWith("spi") || variableId.startsWith("spei");

  return (
    <section
      className={fullBleed ? "spatial-module spatial-module--full" : "module-card spatial-module"}
    >
      {showHeader ? (
        <header
          className={
            fullBleed ? "spatial-module__header spatial-module__header--inline" : "module-card__header"
          }
        >
        <div>
          <p className="module-card__eyebrow">Spatial intelligence</p>
          <h3>{variableName}</h3>
          <p className="module-card__meta">
              {snapshots?.count ?? 0} districts •{" "}
              {hasRequested
                ? `requested ${requestedLabel}${showResolved ? ` · using ${latestLabel}` : ""}`
                : latestLabel
                  ? `latest ${latestLabel}`
                  : "awaiting data"}
          </p>
        </div>
        <button
          type="button"
          className="button-secondary"
          onClick={() => setLegendOpen((value) => !value)}
        >
          {legendOpen ? "Hide legend" : "Show legend"}
        </button>
      </header>
      ) : null}
      <div className="spatial-module__map" ref={mapContainer}>
        {loading && <p className="spatial-module__status">Loading map…</p>}
        {error && <p className="spatial-module__status">{error}</p>}
        {snapshotsLoading && (
          <p className="spatial-module__status">Updating choropleth…</p>
        )}
        {snapshotsError && (
          <p className="spatial-module__status">{snapshotsError}</p>
        )}
        {hoverInfo && (
          <div
            className="spatial-module__tooltip"
            style={{ left: hoverInfo.x + 12, top: hoverInfo.y + 12 }}
          >
            <p className="spatial-module__tooltip-title">{hoverInfo.name}</p>
          </div>
        )}
        {legendOpen && choroplethStats && (
          <MapLegend
            variable={variableId}
            min={choroplethStats.min}
            max={choroplethStats.max}
            districtCount={snapshots?.count ?? 0}
          />
        )}
      </div>
    </section>
  );
};


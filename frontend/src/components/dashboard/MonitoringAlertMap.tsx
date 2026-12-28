import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, {
  type ExpressionSpecification,
  type GeoJSONSource,
  type Map as MapLibreMap,
  type Popup,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Geometry, Position } from "geojson";
import type { FeatureCollection } from "../../types/regions";
import {
  BASEMAPS,
  DEFAULT_BASEMAP,
  getBasemapStyle,
  type BasemapOption,
} from "../../config/basemaps";
import { useDistrictGeoJSON } from "../../hooks/useDistrictGeoJSON";

export type MonitoringAlertStatus = "urgent" | "warning" | "normal" | "no-data";

export type MonitoringMapDistrict = {
  districtId: string;
  districtName: string;
  provinceName?: string;
  status: MonitoringAlertStatus;
  metricText: string;
};

type Props = {
  districts: MonitoringMapDistrict[];
  problemType: string;
};

const SOURCE_ID = "monitoring-alert-districts";
const FILL_LAYER_ID = "monitoring-alert-district-fill";
const OUTLINE_LAYER_ID = "monitoring-alert-district-outline";

const STATUS_STYLES: Array<{
  status: MonitoringAlertStatus;
  label: string;
  color: string;
}> = [
  { status: "urgent", label: "Urgent", color: "#b91c1c" },
  { status: "warning", label: "Warning", color: "#d97706" },
  { status: "normal", label: "Normal", color: "#15803d" },
  { status: "no-data", label: "No data", color: "#94a3b8" },
];

const STATUS_LABELS: Record<MonitoringAlertStatus, string> = {
  urgent: "Urgent",
  warning: "Warning",
  normal: "Normal",
  "no-data": "No data",
};

const extendCoordinates = (bounds: maplibregl.LngLatBounds, coordinates: unknown) => {
  if (!Array.isArray(coordinates)) return;
  if (
    coordinates.length >= 2 &&
    typeof coordinates[0] === "number" &&
    typeof coordinates[1] === "number"
  ) {
    bounds.extend([coordinates[0], coordinates[1]]);
    return;
  }
  coordinates.forEach((coordinate) => extendCoordinates(bounds, coordinate));
};

const extendGeometryBounds = (
  bounds: maplibregl.LngLatBounds,
  geometry: FeatureCollection["features"][number]["geometry"],
) => {
  if (!geometry) return;
  if (geometry.type === "GeometryCollection") {
    geometry.geometries.forEach((item) => extendGeometryBounds(bounds, item));
    return;
  }
  extendCoordinates(bounds, geometry.coordinates);
};

const geometryRings = (geometry: Geometry | null): Position[][] => {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return geometry.coordinates;
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flat();
  if (geometry.type === "GeometryCollection") {
    return geometry.geometries.flatMap(geometryRings);
  }
  return [];
};

const projectPosition = (position: Position): [number, number] => {
  const longitude = position[0];
  const latitude = Math.max(-85.05112878, Math.min(85.05112878, position[1]));
  const latitudeRadians = (latitude * Math.PI) / 180;
  const x = (longitude + 180) / 360;
  const y =
    0.5 -
    Math.log((1 + Math.sin(latitudeRadians)) / (1 - Math.sin(latitudeRadians))) /
      (4 * Math.PI);
  return [x, y];
};

const popupContent = (
  properties: Record<string, unknown>,
  problemType: string,
) => {
  const content = document.createElement("div");
  content.className = "monitoring-alert-map__popup";

  const title = document.createElement("strong");
  title.textContent = String(properties.alert_district_name ?? "District");
  content.appendChild(title);

  const province = String(properties.alert_province_name ?? "");
  const status = STATUS_LABELS[
    String(properties.alert_status ?? "no-data") as MonitoringAlertStatus
  ] ?? "No data";
  const metric = String(properties.alert_metric_text ?? "No data");
  const subtitle = document.createElement("p");
  subtitle.textContent = province;
  content.appendChild(subtitle);

  const alert = document.createElement("p");
  alert.textContent = `${problemType} alert: ${status}`;
  content.appendChild(alert);

  const measurement = document.createElement("p");
  measurement.textContent = metric;
  content.appendChild(measurement);

  return content;
};

export const MonitoringAlertMap = ({
  districts,
  problemType,
}: Props) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const problemTypeRef = useRef(problemType);
  const fittedBoundsRef = useRef(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string>();
  const [styleVersion, setStyleVersion] = useState(0);
  const [activeBasemap, setActiveBasemap] =
    useState<BasemapOption>(DEFAULT_BASEMAP);
  const [basemapMenuOpen, setBasemapMenuOpen] = useState(false);
  const [fallbackPopupDistrict, setFallbackPopupDistrict] =
    useState<MonitoringMapDistrict | null>(null);
  const appliedBasemapIdRef = useRef(DEFAULT_BASEMAP.id);
  const { data: boundaryData, loading: boundariesLoading, error: boundariesError } =
    useDistrictGeoJSON();

  problemTypeRef.current = problemType;

  const districtById = useMemo(
    () => new Map(districts.map((district) => [district.districtId, district])),
    [districts],
  );

  const mapData = useMemo<FeatureCollection | undefined>(() => {
    if (!boundaryData) return undefined;
    return {
      ...boundaryData,
      features: boundaryData.features.map((feature) => {
        const properties = feature.properties ?? {};
        const districtId = String(properties.district_id ?? "");
        const district = districtById.get(districtId);

        return {
          ...feature,
          properties: {
            ...properties,
            alert_status: district?.status ?? "no-data",
            alert_district_name:
              district?.districtName ?? String(properties.district_name ?? "District"),
            alert_province_name:
              district?.provinceName ?? String(properties.province_name ?? ""),
            alert_metric_text: district?.metricText ?? "No data",
          },
        };
      }),
    };
  }, [boundaryData, districtById]);

  const counts = useMemo(
    () =>
      districts.reduce<Record<MonitoringAlertStatus, number>>(
        (result, district) => {
          result[district.status] += 1;
          return result;
        },
        { urgent: 0, warning: 0, normal: 0, "no-data": 0 },
      ),
    [districts],
  );

  const svgDistricts = useMemo(() => {
    if (!mapData?.features.length) return [];

    const features = mapData.features.map((feature) => ({
      feature,
      rings: geometryRings(feature.geometry),
    }));
    const projectedPoints = features.flatMap(({ rings }) =>
      rings.flatMap((ring) => ring.map(projectPosition)),
    );
    if (!projectedPoints.length) return [];

    const minX = Math.min(...projectedPoints.map(([x]) => x));
    const maxX = Math.max(...projectedPoints.map(([x]) => x));
    const minY = Math.min(...projectedPoints.map(([, y]) => y));
    const maxY = Math.max(...projectedPoints.map(([, y]) => y));
    const width = 960;
    const height = 560;
    const padding = 22;
    const scale = Math.min(
      (width - padding * 2) / Math.max(maxX - minX, 0.000001),
      (height - padding * 2) / Math.max(maxY - minY, 0.000001),
    );
    const offsetX = (width - (maxX - minX) * scale) / 2;
    const offsetY = (height - (maxY - minY) * scale) / 2;
    const project = (position: Position) => {
      const [x, y] = projectPosition(position);
      return [
        offsetX + (x - minX) * scale,
        offsetY + (y - minY) * scale,
      ] as const;
    };

    return features
      .filter(({ rings }) => rings.length > 0)
      .map(({ feature, rings }) => {
        const properties = feature.properties ?? {};
        const rawStatus = String(properties.alert_status ?? "no-data");
        const status: MonitoringAlertStatus =
          rawStatus in STATUS_LABELS ? (rawStatus as MonitoringAlertStatus) : "no-data";
        const style = STATUS_STYLES.find((item) => item.status === status) ?? STATUS_STYLES[3];
        const path = rings
          .map((ring) =>
            ring
              .map((position, index) => {
                const [x, y] = project(position);
                return `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
              })
              .join(" ") + " Z",
          )
          .join(" ");

        return {
          districtId: String(properties.district_id ?? ""),
          districtName: String(properties.alert_district_name ?? "District"),
          provinceName: String(properties.alert_province_name ?? ""),
          status,
          metricText: String(properties.alert_metric_text ?? "No data"),
          color: style.color,
          path,
        };
      });
  }, [mapData]);

  useEffect(() => {
    if (!basemapMenuOpen) return;
    const handleClick = () => setBasemapMenuOpen(false);
    const timer = setTimeout(() => document.addEventListener("click", handleClick), 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", handleClick);
    };
  }, [basemapMenuOpen]);

  useEffect(() => {
    popupRef.current?.remove();
    popupRef.current = null;
    setFallbackPopupDistrict(null);
  }, [problemType]);

  useEffect(() => {
    if (!containerRef.current) return;

    let map: MapLibreMap;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: getBasemapStyle(DEFAULT_BASEMAP),
        center: [69.3, 30.6],
        zoom: 4,
        maxZoom: 11,
        bearing: 0,
        pitch: 0,
      });
    } catch (error) {
      console.error("Monitoring map failed to initialize.", error);
      setMapError(
        "Interactive map unavailable; showing district boundaries without basemap tiles, pan, or zoom.",
      );
      return;
    }

    mapRef.current = map;
    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(containerRef.current);
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.on("style.load", () => {
      setMapReady(true);
      setMapError(undefined);
      setStyleVersion((version) => version + 1);
    });
    map.on("error", (event) => {
      console.error("Monitoring map encountered a rendering error.", event.error);
      if (!map.isStyleLoaded()) {
        setMapError(
          "Interactive map unavailable; showing district boundaries without basemap tiles, pan, or zoom.",
        );
      }
    });
    map.on("mousemove", (event) => {
      if (!map.getLayer(FILL_LAYER_ID)) {
        map.getCanvas().style.cursor = "";
        return;
      }
      const feature = map.queryRenderedFeatures(event.point, {
        layers: [FILL_LAYER_ID],
      })[0];
      map.getCanvas().style.cursor = feature ? "pointer" : "";
    });
    map.on("click", (event) => {
      if (!map.getLayer(FILL_LAYER_ID)) return;
      const feature = map.queryRenderedFeatures(event.point, {
        layers: [FILL_LAYER_ID],
      })[0];
      if (!feature?.properties) {
        popupRef.current?.remove();
        popupRef.current = null;
        return;
      }

      popupRef.current?.remove();
      popupRef.current = new maplibregl.Popup({
        closeButton: true,
        closeOnClick: true,
        offset: 10,
      })
        .setLngLat(event.lngLat)
        .setDOMContent(popupContent(feature.properties, problemTypeRef.current))
        .addTo(map);
    });

    return () => {
      popupRef.current?.remove();
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || activeBasemap.id === appliedBasemapIdRef.current) return;
    popupRef.current?.remove();
    popupRef.current = null;
    appliedBasemapIdRef.current = activeBasemap.id;
    map.setStyle(getBasemapStyle(activeBasemap));
  }, [activeBasemap, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !mapData || !styleVersion) return;

    const existingSource = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (!existingSource) {
      map.addSource(SOURCE_ID, { type: "geojson", data: mapData });
    } else {
      existingSource.setData(mapData);
    }

    if (!map.getLayer(FILL_LAYER_ID)) {
      map.addLayer({
        id: FILL_LAYER_ID,
        type: "fill",
        source: SOURCE_ID,
        paint: {
          "fill-color": [
            "match",
            ["get", "alert_status"],
            "urgent",
            "#b91c1c",
            "warning",
            "#d97706",
            "normal",
            "#15803d",
            "#94a3b8",
          ] as ExpressionSpecification,
          "fill-opacity": 0.76,
          "fill-outline-color": "#ffffff",
        },
      });
    }

    if (!map.getLayer(OUTLINE_LAYER_ID)) {
      map.addLayer({
        id: OUTLINE_LAYER_ID,
        type: "line",
        source: SOURCE_ID,
        paint: {
          "line-color": "#334155",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.35, 9, 1],
          "line-opacity": 0.7,
        },
      });
    }

    if (!fittedBoundsRef.current && mapData.features.length > 0) {
      const bounds = new maplibregl.LngLatBounds();
      mapData.features.forEach((feature) => extendGeometryBounds(bounds, feature.geometry));
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { padding: 48, maxZoom: 5.5, duration: 0 });
        fittedBoundsRef.current = true;
      }
    }
  }, [mapData, mapReady, styleVersion]);

  return (
    <section className="mt-4 overflow-hidden rounded-2xl border border-gray-200/70 bg-white/70 dark:border-slate-800/70 dark:bg-slate-950/30">
      <header className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div>
          <h4 className="text-sm font-bold text-gray-900 dark:text-slate-50">
            {problemType} warning map
          </h4>
          <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
            Click a district to open its monitoring details.
          </p>
        </div>
        <span className="text-xs font-semibold text-gray-500 dark:text-slate-400">
          {districts.length} districts
        </span>
      </header>

      <div className="relative h-[520px] min-h-[360px] border-t border-gray-200/70 dark:border-slate-800/70 md:h-[600px]">
        <div
          ref={containerRef}
          className="h-full w-full"
          role="application"
          aria-label={`${problemType} warning map by district`}
        />
        <div className="absolute right-3 top-3 z-20">
          <button
            type="button"
            disabled={Boolean(mapError)}
            aria-expanded={basemapMenuOpen}
            onClick={() => setBasemapMenuOpen((open) => !open)}
            className="flex h-8 items-center rounded-lg border border-gray-300/60 bg-white/90 px-3 text-xs font-medium text-gray-700 shadow-sm backdrop-blur-sm transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700/60 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {activeBasemap.label}
          </button>
          {basemapMenuOpen && !mapError && (
            <div className="absolute right-0 mt-1.5 w-40 overflow-hidden rounded-lg border border-gray-200/70 bg-white/95 shadow-lg backdrop-blur-sm dark:border-slate-700/60 dark:bg-slate-900/95">
              {BASEMAPS.map((basemap) => (
                <button
                  key={basemap.id}
                  type="button"
                  onClick={() => {
                    setActiveBasemap(basemap);
                    setBasemapMenuOpen(false);
                  }}
                  className={[
                    "block w-full px-3 py-2 text-left text-xs font-medium transition-colors",
                    basemap.id === activeBasemap.id
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300"
                      : "text-gray-700 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800/70",
                  ].join(" ")}
                >
                  {basemap.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {mapError && fallbackPopupDistrict && (
          <aside
            className="absolute right-3 top-14 z-20 w-64 rounded-xl border border-gray-200 bg-white/95 p-4 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
            role="dialog"
            aria-label={`${fallbackPopupDistrict.districtName} warning details`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h5 className="text-sm font-bold text-gray-900 dark:text-slate-50">
                  {fallbackPopupDistrict.districtName}
                </h5>
                <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                  {fallbackPopupDistrict.provinceName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close district details"
                onClick={() => setFallbackPopupDistrict(null)}
                className="text-lg leading-none text-gray-500 hover:text-gray-900 dark:text-slate-400 dark:hover:text-white"
              >
                ×
              </button>
            </div>
            <p className="mt-3 text-sm font-semibold text-gray-800 dark:text-slate-100">
              {problemType} alert: {STATUS_LABELS[fallbackPopupDistrict.status]}
            </p>
            <p className="mt-1 text-sm text-gray-700 dark:text-slate-200">
              {fallbackPopupDistrict.metricText}
            </p>
          </aside>
        )}
        {mapError && svgDistricts.length > 0 && (
          <svg
            className="absolute inset-0 h-full w-full bg-[#eef4f2] p-3"
            viewBox="0 0 960 560"
            role="img"
            aria-label={`Static ${problemType} warning map by district`}
            preserveAspectRatio="xMidYMid meet"
          >
            {svgDistricts.map((district) => (
              <path
                key={district.districtId}
                d={district.path}
                fill={district.color}
                fillOpacity="0.84"
                stroke="#ffffff"
                strokeWidth="0.9"
                strokeLinejoin="round"
                fillRule="evenodd"
                vectorEffect="non-scaling-stroke"
                tabIndex={0}
                role="button"
                aria-label={`${district.districtName}, ${STATUS_LABELS[district.status]}, ${district.metricText}`}
                onClick={() => setFallbackPopupDistrict(district)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setFallbackPopupDistrict(district);
                  }
                }}
              >
                <title>
                  {[district.districtName, district.provinceName, STATUS_LABELS[district.status], district.metricText]
                    .filter(Boolean)
                    .join(" · ")}
                </title>
              </path>
            ))}
          </svg>
        )}
        <aside
          className="absolute left-3 top-3 z-10 w-44 rounded-xl border border-gray-200 bg-white/95 p-3 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
          aria-label={`${problemType} warning legend`}
        >
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-gray-700 dark:text-slate-200">
            District status
          </p>
          <ul className="space-y-1.5">
            {STATUS_STYLES.map(({ status, label, color }) => (
              <li
                key={status}
                className="flex items-center justify-between gap-3 text-xs text-gray-700 dark:text-slate-200"
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-sm border border-black/10"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  {label}
                </span>
                <span className="tabular-nums text-gray-500 dark:text-slate-400">
                  {counts[status]}
                </span>
              </li>
            ))}
          </ul>
        </aside>

        {(boundariesLoading || mapError || boundariesError || !mapData?.features.length) && (
          <div className="absolute bottom-3 left-3 z-10 max-w-[min(24rem,calc(100%-1.5rem))] rounded-lg bg-white/95 px-3 py-2 text-xs text-gray-700 shadow dark:bg-slate-900/95 dark:text-slate-200">
            {mapError ??
              boundariesError ??
              (boundariesLoading
                ? "Loading district boundaries…"
                : "No district boundary data is available.")}
          </div>
        )}
      </div>
    </section>
  );
};

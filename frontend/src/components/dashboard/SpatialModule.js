import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./dashboard-modules.css";
import { useDistrictGeoJSON } from "../../hooks/useDistrictGeoJSON";
import { useDashboardStore } from "../../state/dashboardStore";
const MAP_STYLE = "https://demotiles.maplibre.org/style.json";
const SOURCE_ID = "districts";
const FILL_LAYER_ID = "district-fill";
const OUTLINE_LAYER_ID = "district-outline";
const HIGHLIGHT_LAYER_ID = "district-highlight";
const extendBounds = (bounds, coords) => {
    if (!coords)
        return;
    if (typeof coords[0] === "number") {
        bounds.extend(coords);
        return;
    }
    coords.forEach((c) => extendBounds(bounds, c));
};
const buildFillExpression = (selectedRegion, min, max) => {
    if (min === undefined || max === undefined || min === max) {
        return [
            "case",
            getHighlightExpression(selectedRegion),
            "#38d7c1",
            "#1f2937",
        ];
    }
    return [
        "case",
        getHighlightExpression(selectedRegion),
        "#38d7c1",
        [
            "interpolate",
            ["linear"],
            ["coalesce", ["get", "metric_value"], min],
            min,
            "#2c7bb6",
            (min + max) / 2,
            "#ffffbf",
            max,
            "#d7191c",
        ],
    ];
};
const getHighlightExpression = (selectedRegion) => {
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
export const SpatialModule = ({ variableId, variableName, snapshots, snapshotsLoading, snapshotsError, fullBleed = false, }) => {
    const mapContainer = useRef(null);
    const mapRef = useRef(null);
    const [mapReady, setMapReady] = useState(false);
    const [legendOpen, setLegendOpen] = useState(false);
    const { data, loading, error } = useDistrictGeoJSON();
    const { selectedRegion, setSelectedRegion, setActiveProvince } = useDashboardStore((state) => ({
        selectedRegion: state.selectedRegion,
        setSelectedRegion: state.setSelectedRegion,
        setActiveProvince: state.setActiveProvince,
    }));
    const selectedFeature = useMemo(() => {
        if (!data || !selectedRegion)
            return undefined;
        return data.features.find((feature) => feature.properties?.district_id === selectedRegion.code);
    }, [data, selectedRegion]);
    useEffect(() => {
        if (mapRef.current || !mapContainer.current)
            return;
        const map = new maplibregl.Map({
            container: mapContainer.current,
            style: MAP_STYLE,
            center: [68.7, 29.5],
            zoom: 4.5,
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
            }
            else if (provinceId) {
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
            map.remove();
            mapRef.current = null;
        };
    }, [setSelectedRegion]);
    const enrichedGeoJSON = useMemo(() => {
        if (!data)
            return undefined;
        if (!snapshots?.snapshots.length)
            return data;
        const valueMap = new Map(snapshots.snapshots.map((item) => [item.district_id, item]));
        return {
            ...data,
            features: data.features.map((feature) => {
                const districtId = feature.properties?.district_id;
                const snapshot = districtId ? valueMap.get(String(districtId)) : undefined;
                return {
                    ...feature,
                    properties: {
                        ...feature.properties,
                        metric_value: snapshot?.value ?? null,
                        metric_date: snapshot?.date ?? null,
                    },
                };
            }),
        };
    }, [data, snapshots]);
    const choroplethStats = useMemo(() => {
        if (!snapshots?.snapshots.length)
            return undefined;
        const values = snapshots.snapshots
            .map((item) => (typeof item.value === "number" ? item.value : undefined))
            .filter((value) => value !== undefined);
        if (values.length === 0)
            return undefined;
        return {
            min: Math.min(...values),
            max: Math.max(...values),
        };
    }, [snapshots]);
    useEffect(() => {
        if (!mapReady || !enrichedGeoJSON || !mapRef.current)
            return;
        const map = mapRef.current;
        const existingSource = map.getSource(SOURCE_ID);
        if (existingSource) {
            existingSource.setData(enrichedGeoJSON);
        }
        else {
            map.addSource(SOURCE_ID, {
                type: "geojson",
                data: enrichedGeoJSON,
                promoteId: "district_id",
            });
            map.addLayer({
                id: FILL_LAYER_ID,
                type: "fill",
                source: SOURCE_ID,
                paint: {
                    "fill-color": buildFillExpression(selectedRegion, choroplethStats?.min, choroplethStats?.max),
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
            enrichedGeoJSON.features.forEach((feature) => extendBounds(bounds, feature.geometry?.coordinates));
            if (!bounds.isEmpty()) {
                map.fitBounds(bounds, { padding: 20 });
            }
        }
    }, [enrichedGeoJSON, mapReady, selectedRegion?.code, choroplethStats]);
    useEffect(() => {
        if (!mapReady || !mapRef.current)
            return;
        const map = mapRef.current;
        const highlightLayerExists = Boolean(map.getLayer(HIGHLIGHT_LAYER_ID));
        if (highlightLayerExists) {
            if (selectedRegion?.level === "district") {
                map.setFilter(HIGHLIGHT_LAYER_ID, [
                    "==",
                    "district_id",
                    selectedRegion.code ?? "",
                ]);
            }
            else if (selectedRegion?.level === "province") {
                map.setFilter(HIGHLIGHT_LAYER_ID, [
                    "==",
                    "province_id",
                    selectedRegion.code ?? "",
                ]);
            }
            else {
                map.setFilter(HIGHLIGHT_LAYER_ID, ["==", "district_id", ""]);
            }
        }
        if (selectedFeature) {
            const bounds = new maplibregl.LngLatBounds();
            extendBounds(bounds, selectedFeature.geometry?.coordinates);
            if (!bounds.isEmpty()) {
                map.fitBounds(bounds, { padding: 16, duration: 700 });
            }
        }
        if (map.getLayer(FILL_LAYER_ID)) {
            map.setPaintProperty(FILL_LAYER_ID, "fill-color", buildFillExpression(selectedRegion, choroplethStats?.min, choroplethStats?.max));
            if (selectedRegion?.level === "district") {
                map.setPaintProperty(FILL_LAYER_ID, "fill-opacity", [
                    "case",
                    ["==", ["get", "district_id"], selectedRegion.code ?? ""],
                    0.9,
                    0.15,
                ]);
            }
            else {
                map.setPaintProperty(FILL_LAYER_ID, "fill-opacity", 0.85);
            }
        }
        if (map.getLayer(OUTLINE_LAYER_ID)) {
            map.setPaintProperty(OUTLINE_LAYER_ID, "line-opacity", selectedRegion?.level === "province" ? 0 : 0.4);
        }
    }, [selectedFeature, selectedRegion, mapReady, choroplethStats]);
    const latestLabel = snapshots?.latest_date ??
        snapshots?.snapshots?.find((snap) => snap.date)?.date ??
        "";
    return (_jsxs("section", { className: fullBleed ? "spatial-module spatial-module--full" : "module-card spatial-module", children: [_jsxs("header", { className: fullBleed ? "spatial-module__header spatial-module__header--inline" : "module-card__header", children: [_jsxs("div", { children: [_jsx("p", { className: "module-card__eyebrow", children: "Spatial intelligence" }), _jsx("h3", { children: variableName }), _jsxs("p", { className: "module-card__meta", children: [snapshots?.count ?? 0, " districts \u2022 ", latestLabel ? `latest ${latestLabel}` : "awaiting data"] })] }), _jsx("button", { type: "button", className: "button-secondary", onClick: () => setLegendOpen((value) => !value), children: legendOpen ? "Hide legend" : "Show legend" })] }), _jsxs("div", { className: "spatial-module__map", ref: mapContainer, children: [loading && _jsx("p", { className: "spatial-module__status", children: "Loading map\u2026" }), error && _jsx("p", { className: "spatial-module__status", children: error }), snapshotsLoading && (_jsx("p", { className: "spatial-module__status", children: "Updating choropleth\u2026" })), snapshotsError && (_jsx("p", { className: "spatial-module__status", children: snapshotsError })), choroplethStats && legendOpen && (_jsxs("div", { className: "spatial-module__legend", children: [_jsx("span", { children: choroplethStats.min.toFixed(1) }), _jsx("div", { className: "spatial-module__legend-bar" }), _jsx("span", { children: choroplethStats.max.toFixed(1) })] }))] })] }));
};

import type { StyleSpecification } from "maplibre-gl";

export type BasemapOption = {
  id: string;
  label: string;
  url: string;
  kind: "style" | "raster";
  attribution?: string;
};

export const BASEMAPS: BasemapOption[] = [
  {
    id: "streets",
    label: "Streets",
    url: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
    kind: "style",
  },
  {
    id: "dark-canvas",
    label: "Dark Canvas",
    url: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
    kind: "style",
  },
  {
    id: "light-canvas",
    label: "Light Canvas",
    url: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
    kind: "style",
  },
  {
    id: "imagery",
    label: "Imagery",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    kind: "raster",
    attribution: "Esri, Maxar, Earthstar Geographics",
  },
  {
    id: "topographic",
    label: "Topographic",
    url: "https://a.tile.opentopomap.org/{z}/{x}/{y}.png",
    kind: "raster",
    attribution: "© OpenTopoMap (CC-BY-SA)",
  },
];

export const DEFAULT_BASEMAP = BASEMAPS[0];

export const getBasemapStyle = (
  basemap: BasemapOption,
): string | StyleSpecification => {
  if (basemap.kind === "style") return basemap.url;

  const sourceId = `${basemap.id}-tiles`;
  return {
    version: 8,
    sources: {
      [sourceId]: {
        type: "raster",
        tiles: [basemap.url],
        tileSize: 256,
        attribution: basemap.attribution ?? "",
      },
    },
    layers: [{ id: `${basemap.id}-layer`, type: "raster", source: sourceId }],
  };
};

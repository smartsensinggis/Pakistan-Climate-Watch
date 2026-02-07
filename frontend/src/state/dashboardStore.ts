import { addDays, formatISO, subDays } from "date-fns";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type TimePreset = "last_7d" | "last_30d" | "season" | "custom";

type TimeRange = {
  preset: TimePreset;
  start: string;
  end: string;
};

export type SelectedRegion = {
  level: "national" | "province" | "district";
  code: string;
  name: string;
  // Phase 1 dual-ID: GAUL numeric code as string for legacy data queries (optional).
  data_id?: string;
};

type DashboardState = {
  timeRange: TimeRange;
  variableGroups: string[];
  selectedRegion?: SelectedRegion;
  activeProvinceId?: string;
  activeProvinceName?: string;
  compareRegions: string[];
  focusModule?: "spatial" | "trends" | "monitoring" | "data" | null;
  alertsOnly: boolean;
  setTimePreset: (preset: TimePreset) => void;
  setCustomRange: (start: string, end: string) => void;
  setVariableGroups: (groups: string[]) => void;
  setSelectedRegion: (region?: SelectedRegion) => void;
  setActiveProvince: (provinceId?: string, provinceName?: string) => void;
  toggleCompareRegion: (code: string) => void;
  setFocusModule: (module: DashboardState["focusModule"]) => void;
  toggleFocusModule: (module: DashboardState["focusModule"]) => void;
  setAlertsOnly: (value: boolean) => void;
};

const iso = (date: Date) => formatISO(date, { representation: "date" });

const defaultTimeRange: TimeRange = {
  preset: "last_30d",
  start: iso(subDays(new Date(), 30)),
  end: iso(new Date()),
};

const presetToRange = (preset: TimePreset): TimeRange => {
  const today = new Date();
  if (preset === "last_7d") {
    return { preset, start: iso(subDays(today, 7)), end: iso(today) };
  }
  if (preset === "last_30d") {
    return { preset, start: iso(subDays(today, 30)), end: iso(today) };
  }
  if (preset === "season") {
    const year = today.getFullYear();
    const start = iso(new Date(year, 5, 1)); // June 1
    const end = iso(new Date(year, 8, 30)); // Sept 30
    return { preset, start, end };
  }
  return defaultTimeRange;
};

export const useDashboardStore = create<DashboardState>()(
  persist(
    (set, get) => ({
      timeRange: defaultTimeRange,
      variableGroups: ["temperature"],
      selectedRegion: undefined,
      activeProvinceId: undefined,
      activeProvinceName: undefined,
      compareRegions: [],
      focusModule: null,
      alertsOnly: false,
      setTimePreset: (preset) =>
        set((state) => ({
          timeRange:
            preset === "custom"
              ? { ...state.timeRange, preset: "custom" }
              : presetToRange(preset),
        })),
      setCustomRange: (start, end) =>
        set({
          timeRange: {
            preset: "custom",
            start,
            end: end || iso(addDays(new Date(start), 1)),
          },
        }),
      setVariableGroups: (groups) => set({ variableGroups: groups }),
      setSelectedRegion: (region) => set({ selectedRegion: region }),
      setActiveProvince: (provinceId, provinceName) =>
        set({
          activeProvinceId: provinceId || undefined,
          activeProvinceName: provinceName || undefined,
        }),
      toggleCompareRegion: (code) => {
        const current = get().compareRegions;
        const exists = current.includes(code);
        set({
          compareRegions: exists
            ? current.filter((item) => item !== code)
            : [...current, code],
        });
      },
      setFocusModule: (module) => set({ focusModule: module }),
      toggleFocusModule: (module) =>
        set((state) => ({
          focusModule: state.focusModule === module ? null : module,
        })),
      setAlertsOnly: (value) => set({ alertsOnly: value }),
    }),
    {
      name: "dashboard-store",
      partialize: (state) => ({
        timeRange: state.timeRange,
        variableGroups: state.variableGroups,
        selectedRegion: state.selectedRegion,
        activeProvinceId: state.activeProvinceId,
        activeProvinceName: state.activeProvinceName,
      }),
    },
  ),
);


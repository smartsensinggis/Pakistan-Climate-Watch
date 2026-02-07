import { ArrowRight } from "lucide-react";
import type { DistrictAlert } from "../../services/overviewApi";

export type OperationalMetricSummary = {
  label: string;
  status: string;
  statusTone: "positive" | "negative" | "neutral";
  value: string;
  context: string;
};

type StatusSectionProps = {
  priorityDistricts: DistrictAlert[];
  latestSweep?: string;
  operationalMetrics: OperationalMetricSummary[];
  onViewDistrict: (districtId: string) => void;
  onViewAllAlerts: () => void;
  onViewData: () => void;
};

const statusToneClass = {
  positive: "text-green-600 dark:text-green-400",
  negative: "text-red-600 dark:text-red-400",
  neutral: "text-gray-500 dark:text-gray-400",
} as const;

const statusBadgeClass = {
  stable: "bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-200",
  active: "bg-amber-50 text-amber-600 dark:bg-amber-500/20 dark:text-amber-200",
  live: "bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-200",
} as const;

export default function StatusSection({
  priorityDistricts,
  latestSweep,
  operationalMetrics,
  onViewDistrict,
  onViewAllAlerts,
  onViewData,
}: StatusSectionProps) {
  const hasPriority = priorityDistricts.length > 0;
  const sweepLabel = latestSweep ?? "Not available";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="bg-white rounded-xl shadow-card border border-gray-100 p-6 dark:bg-slate-900 dark:border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-base font-semibold tracking-tight text-gray-900 dark:text-slate-50">
            {hasPriority ? "Priority districts" : "All clear"}
          </h3>
          <span
            className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
              hasPriority ? statusBadgeClass.active : statusBadgeClass.stable
            }`}
          >
            {hasPriority ? "ACTIVE" : "STABLE"}
          </span>
        </div>

        {hasPriority ? (
          <div className="space-y-4">
            {priorityDistricts.map((district) => (
              <div
                key={district.district_id}
                className="flex items-center justify-between border border-gray-100 rounded-lg px-3 py-2 dark:border-slate-800"
              >
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">
                    {district.name}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {district.alert_type?.replace("_", " ") ?? "Alert"} ·{" "}
                    {district.key_metric ?? "Metric pending"}
                  </p>
                </div>
                <button
                  type="button"
                  className="text-sm font-medium text-primary-600 hover:text-primary-700 flex items-center gap-1 dark:text-primary-300 dark:hover:text-primary-200"
                  onClick={() => onViewDistrict(district.district_id)}
                >
                  View
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="text-sm font-medium text-primary-600 hover:text-primary-700 flex items-center gap-1"
              onClick={onViewAllAlerts}
            >
              View all alerts
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
              <p className="text-sm font-medium text-gray-900 mb-1 dark:text-white">
                All districts stable
              </p>
              <p className="text-sm text-gray-600 mb-3 dark:text-gray-300">
                No active alerts detected.
              </p>
              <p className="text-xs text-gray-500 mb-4 dark:text-gray-400">
                Latest sweep: {sweepLabel}
              </p>
            <button
              type="button"
                className="text-sm font-medium text-primary-600 hover:text-primary-700 flex items-center gap-1 dark:text-primary-300 dark:hover:text-primary-200"
              onClick={onViewData}
            >
              View data
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-card border border-gray-100 p-6 dark:bg-slate-900 dark:border-slate-800">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-base font-semibold tracking-tight text-gray-900 dark:text-slate-50">
            Operational signals
          </h3>
          <span
            className={`px-2.5 py-1 text-xs font-semibold rounded-full ${statusBadgeClass.live}`}
          >
            LIVE
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {operationalMetrics.map((metric) => (
            <div key={metric.label}>
              <div className="flex items-center gap-2 mb-1">
                <span className="ui-kicker">
                  {metric.label}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    statusToneClass[metric.statusTone]
                  }`}
                >
                  {metric.status}
                </span>
              </div>
              <div className="tabular-nums text-xl font-bold tracking-tight text-gray-900 mb-0.5 dark:text-slate-50">
                {metric.value}
              </div>
              <div className="ui-subtle">{metric.context}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


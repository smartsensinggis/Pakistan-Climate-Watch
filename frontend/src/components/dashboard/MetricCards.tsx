import type { LucideIcon } from "lucide-react";

export type MetricCardConfig = {
  title: string;
  value: string | number;
  change?: string;
  changeTone?: "positive" | "negative" | "neutral";
  sublabel?: string;
  icon: LucideIcon;
  iconClass: string;
};

type MetricCardsProps = {
  metrics: MetricCardConfig[];
};

export default function MetricCards({ metrics }: MetricCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5">
      {metrics.map((metric) => (
        <div
          key={metric.title}
          className="bg-white rounded-xl shadow-card border border-gray-100 p-4 hover:shadow-card-hover transition-shadow dark:bg-slate-900 dark:border-slate-800"
        >
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${metric.iconClass}`}
          >
            <metric.icon className="w-5 h-5" />
          </div>

          <div className="ui-value-lg">{metric.value}</div>
          {metric.change && (
            <div
              className={`mt-1 text-xs font-semibold ${
                metric.changeTone === "negative"
                  ? "text-red-500 dark:text-red-400"
                  : metric.changeTone === "neutral"
                    ? "text-gray-500 dark:text-gray-400"
                    : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {metric.change}
            </div>
          )}

          <div className="ui-subtle mt-2 font-medium">
            {metric.sublabel || metric.title}
          </div>
        </div>
      ))}
    </div>
  );
}


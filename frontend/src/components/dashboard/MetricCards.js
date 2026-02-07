import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export default function MetricCards({ metrics }) {
    return (_jsx("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5", children: metrics.map((metric) => (_jsxs("div", { className: "bg-white rounded-xl shadow-card border border-gray-100 p-4 hover:shadow-card-hover transition-shadow dark:bg-slate-900 dark:border-slate-800", children: [_jsx("div", { className: `w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${metric.iconClass}`, children: _jsx(metric.icon, { className: "w-5 h-5" }) }), _jsx("div", { className: "ui-value-lg", children: metric.value }), metric.change && (_jsx("div", { className: `mt-1 text-xs font-semibold ${metric.changeTone === "negative"
                        ? "text-red-500 dark:text-red-400"
                        : metric.changeTone === "neutral"
                            ? "text-gray-500 dark:text-gray-400"
                            : "text-emerald-600 dark:text-emerald-400"}`, children: metric.change })), _jsx("div", { className: "ui-subtle mt-2 font-medium", children: metric.sublabel || metric.title })] }, metric.title))) }));
}

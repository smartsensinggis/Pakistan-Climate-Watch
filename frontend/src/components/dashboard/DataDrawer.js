import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import "./dashboard-modules.css";
const buildCurlSnippet = (districtId, variableId) => {
    const body = JSON.stringify({
        district_id: districtId ?? "",
        variable_id: variableId,
    });
    return [
        "curl -X POST http://localhost:8000/api/explore/timeseries",
        "-H \"Content-Type: application/json\"",
        `-d '${body}'`,
    ].join(" \\\n  ");
};
export const DataDrawer = ({ open, onClose, variables, indices, selectedRegion, }) => {
    if (!open)
        return null;
    const copySnippet = async (variableId) => {
        try {
            await navigator.clipboard.writeText(buildCurlSnippet(selectedRegion?.district_id, variableId));
            alert("API snippet copied to clipboard"); // eslint-disable-line no-alert
        }
        catch (error) {
            console.error(error);
        }
    };
    return (_jsxs("div", { className: "data-drawer", children: [_jsx("div", { className: "data-drawer__backdrop", onClick: onClose }), _jsxs("aside", { className: "data-drawer__panel", children: [_jsxs("header", { className: "data-drawer__header", children: [_jsxs("div", { children: [_jsx("p", { className: "pulse-card__label", children: "Data Library" }), _jsxs("h2", { children: ["Variables & indices (", variables?.length ?? 0, " + ", indices?.length ?? 0, ")"] })] }), _jsx("button", { type: "button", className: "button-secondary", onClick: onClose, children: "Close" })] }), _jsxs("section", { children: [_jsx("h3", { children: "Variables" }), _jsx("div", { className: "data-drawer__grid", children: variables?.map((variable) => (_jsxs("article", { className: "data-drawer__card", children: [_jsxs("div", { children: [_jsx("h4", { children: variable.name }), _jsxs("p", { className: "pulse-card__label", children: [variable.source, " \u2022 ", variable.unit] })] }), _jsxs("div", { className: "data-drawer__actions", children: [_jsx("button", { type: "button", className: "button-primary", onClick: () => copySnippet(variable.id), children: "Copy API" }), _jsx("button", { type: "button", className: "button-secondary", disabled: true, title: "Download job wiring in progress", children: "Download" })] })] }, variable.id))) })] }), _jsxs("section", { children: [_jsx("h3", { children: "Indices" }), _jsx("div", { className: "data-drawer__grid", children: indices?.map((index) => (_jsxs("article", { className: "data-drawer__card", children: [_jsxs("div", { children: [_jsx("h4", { children: index.name }), _jsx("p", { className: "pulse-card__label", children: index.description ?? "Climate index" })] }), _jsx("div", { className: "data-drawer__actions", children: _jsx("button", { type: "button", className: "button-secondary", onClick: () => copySnippet(index.id), children: "Copy API" }) })] }, index.id))) })] })] })] }));
};

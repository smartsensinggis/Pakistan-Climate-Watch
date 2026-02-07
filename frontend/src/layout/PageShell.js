import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Header } from "./Header";
import { Footer } from "./Footer";
import "./PageShell.css";
export const PageShell = ({ children }) => (_jsxs("div", { className: "page-shell", children: [_jsx(Header, {}), _jsx("main", { className: "page-shell__content", children: children }), _jsx(Footer, {})] }));

import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Link } from "react-router-dom";
import "./Header.css";
export const Header = () => (_jsxs("header", { className: "app-header", children: [_jsxs("div", { className: "app-header__brand", children: [_jsx("span", { role: "img", "aria-label": "Pakistan flag", children: "\uD83C\uDDF5\uD83C\uDDF0" }), _jsx("span", { children: "Pakistan Climate Analytics" })] }), _jsxs("nav", { className: "app-header__nav", children: [_jsx(Link, { to: "/", children: "Home" }), _jsx(Link, { to: "/explore", children: "Explore Data" })] })] }));

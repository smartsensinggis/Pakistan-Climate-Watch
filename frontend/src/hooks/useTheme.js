import { useEffect, useState } from "react";
const STORAGE_KEY = "climate-portal-theme";
const getInitialTheme = () => {
    if (typeof window === "undefined") {
        return "light";
    }
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "dark" || stored === "light") {
        return stored;
    }
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
        return "dark";
    }
    return "light";
};
export function useTheme() {
    const [theme, setTheme] = useState(getInitialTheme);
    useEffect(() => {
        if (typeof document === "undefined")
            return;
        const root = document.documentElement;
        if (theme === "dark") {
            root.classList.add("dark");
            root.classList.add("theme-dark");
        }
        else {
            root.classList.remove("dark");
            root.classList.remove("theme-dark");
        }
        window.localStorage.setItem(STORAGE_KEY, theme);
    }, [theme]);
    const toggleTheme = () => {
        setTheme((prev) => (prev === "dark" ? "light" : "dark"));
    };
    return { theme, toggleTheme };
}

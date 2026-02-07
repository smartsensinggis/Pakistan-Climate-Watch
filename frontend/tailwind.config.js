/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class", ".theme-dark"],
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Premium, modern: Plus Jakarta Sans (UI) + Space Grotesk (brand/headings)
        sans: ["Plus Jakarta Sans", "Roboto", "system-ui", "sans-serif"],
        display: ["Space Grotesk", "Plus Jakarta Sans", "Roboto", "system-ui", "sans-serif"],
      },
      colors: {
        primary: {
          50: "#f0fdfa",
          100: "#ccfbf1",
          500: "#14b8a6",
          600: "#0d9488",
          700: "#0f766e",
        },
      },
      boxShadow: {
        // Softer + more premium (works better on both light and dark backgrounds)
        card: "0 1px 2px rgb(15 23 42 / 0.06), 0 12px 24px rgb(15 23 42 / 0.08)",
        "card-hover": "0 2px 6px rgb(15 23 42 / 0.10), 0 18px 38px rgb(15 23 42 / 0.12)",
      },
    },
  },
  plugins: [],
};


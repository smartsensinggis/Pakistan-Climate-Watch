/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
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
          50: "#e2eee5",
          100: "#cde2d4",
          500: "#218578",
          600: "#0c625b",
          700: "#084f4a",
        },
      },
      boxShadow: {
        // Softer + more premium (works better on both light and dark backgrounds)
        card: "0 2px 5px rgb(21 53 58 / 0.08), 0 12px 28px rgb(21 53 58 / 0.10)",
        "card-hover": "0 3px 8px rgb(21 53 58 / 0.12), 0 20px 40px rgb(21 53 58 / 0.16)",
      },
    },
  },
  plugins: [],
};

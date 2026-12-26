/** @type {import('tailwindcss').Config} */
const palette = require("tailwindcss/colors");
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}", "./server/{articles,languageChannels,pages,ranking,shared}.mjs"],
  darkMode: "class",
  theme: {
    extend: {
      // Desktop layout starts at the iPad mini's 744px width instead of 768px
      screens: {
        md: "744px",
      },
      colors: {
        // Neutral graphite instead of Tailwind's blue-tinted grays
        gray: palette.neutral,
        slate: palette.neutral,
        border: "hsl(var(--border) / <alpha-value>)",
        background: "hsl(var(--background) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        "color-empty": "#ebedf0",
        "color-scale-1": "#9be9a8",
        "color-scale-2": "#40c463",
        "color-scale-3": "#30a14e",
        "color-scale-4": "#216e39",
      },
    },
  },
  plugins: [],
};

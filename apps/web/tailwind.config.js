/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
        serif: ['"Source Serif 4"', "Georgia", "serif"],
      },
      colors: {
        brand: {
          DEFAULT: "var(--color-accent)",
          soft: "var(--color-accent-soft)",
        },
        ink: {
          DEFAULT: "var(--color-text)",
          muted: "var(--color-muted)",
        },
        panel: {
          DEFAULT: "var(--color-surface)",
          soft: "var(--color-surface-soft)",
          border: "var(--color-border)",
        },
        navy: {
          950: "#0a1628",
          900: "#0f2140",
          800: "#1a3358",
          700: "#244670",
          brand: "#005691",
        },
      },
      boxShadow: {
        panel: "var(--color-shadow)",
      },
    },
  },
  plugins: [],
};

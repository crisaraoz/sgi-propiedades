/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
        serif: ['"Source Serif 4"', "Georgia", "serif"],
      },
      colors: {
        navy: {
          950: "#0a1628",
          900: "#0f2140",
          800: "#1a3358",
          700: "#244670",
        },
        slate: {
          mist: "#e8edf3",
          400: "#94a3b8",
        },
      },
    },
  },
  plugins: [],
};
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      screens: { wide: "1600px" },
      fontFamily: {
        // SF Pro on Apple devices; Inter (the closest open face) everywhere else.
        sans: ["-apple-system", "BlinkMacSystemFont", '"SF Pro Text"', '"Inter Variable"', "Inter", '"Segoe UI Variable Text"', "system-ui", "sans-serif"],
        display: ["-apple-system", "BlinkMacSystemFont", '"SF Pro Display"', '"Inter Variable"', "Inter", "system-ui", "sans-serif"],
        mono: ['"SF Mono"', "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      colors: {
        // Apple's neutral greys replace Tailwind's zinc everywhere.
        zinc: {
          50: "#F5F5F7", 100: "#EDEDF0", 200: "#E0E0E5", 300: "#C7C7CC", 400: "#8E8E93",
          500: "#6E6E73", 600: "#545458", 700: "#3A3A3C", 800: "#2C2C2E", 900: "#1D1D1F", 950: "#111113",
        },
        // Apple blue as the one accent.
        brand: {
          50: "#EEF6FF", 100: "#DCEBFE", 200: "#B9D7FD", 300: "#84BAFB", 400: "#4A9BF7",
          500: "#0A84FF", 600: "#0071E3", 700: "#0062C4", 800: "#00509F", 900: "#003E7C",
        },
        // Apple system colours, for fills and marks.
        ios: {
          blue: "#007AFF", green: "#34C759", indigo: "#5856D6", orange: "#FF9500", pink: "#FF2D55",
          purple: "#AF52DE", red: "#FF3B30", teal: "#30B0C7", yellow: "#FFCC00", mint: "#00C7BE", gray: "#8E8E93",
        },
        // Their high-contrast versions, for text on light glass.
        ink: {
          blue: "#0058D0", green: "#1E7B34", indigo: "#3634A3", orange: "#B24A00", pink: "#C8103F",
          purple: "#8944AB", red: "#D70015", teal: "#00708F", yellow: "#946200", mint: "#0C7B76", gray: "#636366",
        },
        canvas: "#EEF1F6",
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
      boxShadow: {
        xs: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
        card: "0 10px 30px -12px rgb(15 23 42 / 0.16), 0 2px 6px -2px rgb(15 23 42 / 0.06)",
        raised: "0 14px 34px -12px rgb(15 23 42 / 0.22), 0 4px 10px -4px rgb(15 23 42 / 0.08)",
        overlay: "0 30px 60px -12px rgb(15 23 42 / 0.30), 0 10px 24px -8px rgb(15 23 42 / 0.12)",
        knob: "0 3px 8px rgb(0 0 0 / 0.15), 0 3px 1px rgb(0 0 0 / 0.06)",
        pill: "0 3px 8px rgb(0 0 0 / 0.12), 0 3px 1px rgb(0 0 0 / 0.04), 0 0 0 0.5px rgb(0 0 0 / 0.04)",
        focus: "0 0 0 3.5px rgb(0 122 255 / 0.28)",
      },
      borderRadius: {
        "4xl": "1.75rem",
      },
      transitionTimingFunction: {
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
        spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "fade-up": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "scale-in": { from: { opacity: "0", transform: "scale(0.96)" }, to: { opacity: "1", transform: "scale(1)" } },
        "slide-in-right": { from: { opacity: "0", transform: "translateX(24px) scale(0.98)" }, to: { opacity: "1", transform: "translateX(0) scale(1)" } },
        shimmer: { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } },
        pop: { "0%": { transform: "scale(0.5)", opacity: "0" }, "60%": { transform: "scale(1.1)", opacity: "1" }, "100%": { transform: "scale(1)" } },
        flash: { "0%, 100%": { backgroundColor: "rgb(0 122 255 / 0)" }, "25%": { backgroundColor: "rgb(0 122 255 / 0.12)" } },
        "ping-soft": { "0%": { transform: "scale(1)", opacity: "0.6" }, "80%, 100%": { transform: "scale(2.4)", opacity: "0" } },
        float: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-6px)" } },
      },
      animation: {
        "fade-in": "fade-in 240ms ease-out both",
        "fade-up": "fade-up 420ms cubic-bezier(0.16, 1, 0.3, 1) both",
        "scale-in": "scale-in 280ms cubic-bezier(0.16, 1, 0.3, 1) both",
        "slide-in-right": "slide-in-right 420ms cubic-bezier(0.16, 1, 0.3, 1) both",
        shimmer: "shimmer 1.8s linear infinite",
        pop: "pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1) both",
        flash: "flash 1.4s ease-out 1",
        "ping-soft": "ping-soft 1.8s cubic-bezier(0, 0, 0.2, 1) infinite",
        float: "float 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

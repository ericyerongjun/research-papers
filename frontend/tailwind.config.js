/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        "bg-base": "#1a1a1a",
        "bg-surface": "#262624",
        "bg-elevated": "#2f2f2c",
        border: "#3d3d3a",
        "border-hover": "#4d4d4a",
        accent: "#cc785c",
        "accent-hover": "#d4845a",
        "text-primary": "#e8e6e1",
        "text-secondary": "#9b9790",
        "text-muted": "#6b6965",
        success: "#5c9e6e",
        warning: "#c9973a",
        error: "#c45c5c",
        "ai-tag-bg": "#3d2e28",
        "ai-tag-text": "#cc785c",
        "ai-tag-border": "#4d3530",
        "status-unread-bg": "#2a2a3a",
        "status-unread-text": "#7b8fd4",
        "status-reading-bg": "#2a3530",
        "status-reading-text": "#5c9e6e",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
    },
  },
  plugins: [],
};

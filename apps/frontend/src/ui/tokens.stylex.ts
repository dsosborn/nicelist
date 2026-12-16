// Generated from src/ui/tokens/nicelist.tokens.json and nicelist.dark.tokens.json.
// Edit those JSON files, then run `pnpm tokens`.

import * as stylex from "@stylexjs/stylex";

const DARK = "@media (prefers-color-scheme: dark)";

export const colors = stylex.defineVars({
  background: { default: "#f6f1ea", [DARK]: "#1c1410" },
  surface: { default: "#ffffff", [DARK]: "#2a1e18" },
  foreground: { default: "#1c1410", [DARK]: "#f6f1ea" },
  border: { default: "#e4d9cf", [DARK]: "#3d2e26" },
  borderStrong: { default: "#cbbbae", [DARK]: "#6b5344" },
  muted: { default: "#5c4b40", [DARK]: "#c4b2a4" },
  accent: { default: "#8a6a52", [DARK]: "#d4b59a" },
  link: { default: "#1c1410", [DARK]: "#f6f1ea" },
  solidBg: { default: "#1c1410", [DARK]: "#f6f1ea" },
  solidFg: { default: "#ffffff", [DARK]: "#1c1410" },
  error: { default: "#8a3b24", [DARK]: "#f0c2b0" },
  overlay: { default: "rgba(28, 16, 8, 0.45)", [DARK]: "rgba(12, 8, 6, 0.62)" },
  statusOpen: { default: "#3f5130", [DARK]: "#c5d4a4" },
  statusTaken: { default: "#8a5a2b", [DARK]: "#e4c48a" },
  statusBought: { default: "#7a4636", [DARK]: "#e0b09a" },
  focus: { default: "#1c1410", [DARK]: "#f6f1ea" },
});

export const font = stylex.defineVars({
  family: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
  bodySize: "1rem",
  titleSize: "2.5rem",
  titleWeight: "500",
  statusWeight: "600",
});

export const space = stylex.defineVars({
  xs: "0.25rem",
  sm: "0.5rem",
  md: "0.75rem",
  lg: "1rem",
  xl: "1.25rem",
});

export const radius = stylex.defineVars({
  control: "12px",
  card: "18px",
  pill: "999px",
});

export const hit = stylex.defineVars({
  min: "24px",
  primary: "44px",
});

const light = {
  background: "#f6f1ea",
  surface: "#ffffff",
  foreground: "#1c1410",
  border: "#e4d9cf",
  borderStrong: "#cbbbae",
  muted: "#5c4b40",
  accent: "#8a6a52",
  link: "#1c1410",
  solidBg: "#1c1410",
  solidFg: "#ffffff",
  error: "#8a3b24",
  overlay: "rgba(28, 16, 8, 0.45)",
  statusOpen: "#3f5130",
  statusTaken: "#8a5a2b",
  statusBought: "#7a4636",
  focus: "#1c1410",
} as const;

const dark = {
  background: "#1c1410",
  surface: "#2a1e18",
  foreground: "#f6f1ea",
  border: "#3d2e26",
  borderStrong: "#6b5344",
  muted: "#c4b2a4",
  accent: "#d4b59a",
  link: "#f6f1ea",
  solidBg: "#f6f1ea",
  solidFg: "#1c1410",
  error: "#f0c2b0",
  overlay: "rgba(12, 8, 6, 0.62)",
  statusOpen: "#c5d4a4",
  statusTaken: "#e4c48a",
  statusBought: "#e0b09a",
  focus: "#f6f1ea",
} as const;

export const lightTheme = stylex.createTheme(colors, light);
export const darkTheme = stylex.createTheme(colors, dark);

// Generated from apps/frontend/src/ui/tokens/nicelist.tokens.json and nicelist.dark.tokens.json.
// Edit those JSON files, then run `pnpm tokens` in apps/frontend.

import * as stylex from "@stylexjs/stylex";

const DARK = "@media (prefers-color-scheme: dark)";

export const colors = stylex.defineVars({
  background: { default: "#faf7f2", [DARK]: "#1c1410" },
  canvasCream: { default: "#f6f1ea", [DARK]: "#120c09" },
  surface: { default: "#ffffff", [DARK]: "#2a1e18" },
  surfaceSubtle: { default: "#efe7dd", [DARK]: "#352720" },
  foreground: { default: "#1c1410", [DARK]: "#f6f1ea" },
  border: { default: "#e4d9cf", [DARK]: "#3d2e26" },
  borderStrong: { default: "#93765e", [DARK]: "#ab8d79" },
  muted: { default: "#5c4b40", [DARK]: "#c4b2a4" },
  accent: { default: "#775b47", [DARK]: "#d4b59a" },
  accentGold: { default: "#c6953d", [DARK]: "#d6aa55" },
  accentGoldFg: { default: "#1c1410", [DARK]: "#1c1410" },
  link: { default: "#1c1410", [DARK]: "#f6f1ea" },
  solidBg: { default: "#1c1410", [DARK]: "#f6f1ea" },
  solidFg: { default: "#ffffff", [DARK]: "#1c1410" },
  error: { default: "#8a3b24", [DARK]: "#f0c2b0" },
  errorBg: { default: "#f6e6e1", [DARK]: "#46352d" },
  overlay: { default: "rgba(28, 16, 8, 0.45)", [DARK]: "rgba(12, 8, 6, 0.62)" },
  statusOpen: { default: "#3f5130", [DARK]: "#c5d4a4" },
  statusOpenBg: { default: "#edf2e8", [DARK]: "#40372c" },
  statusTaken: { default: "#855629", [DARK]: "#e4c48a" },
  statusTakenBg: { default: "#f5ece1", [DARK]: "#443528" },
  statusBought: { default: "#7a4636", [DARK]: "#e0b09a" },
  statusBoughtBg: { default: "#f3e8e4", [DARK]: "#43322a" },
  focus: { default: "#96691f", [DARK]: "#d6aa55" },
  focusHalo: { default: "#ffffff", [DARK]: "#1c1410" },
  glassFill: { default: "rgba(255, 255, 255, 0.72)", [DARK]: "rgba(42, 30, 24, 0.72)" },
  glassFillStrong: { default: "rgba(255, 255, 255, 0.86)", [DARK]: "rgba(42, 30, 24, 0.84)" },
  glassRim: { default: "rgba(255, 255, 255, 0.9)", [DARK]: "rgba(246, 241, 234, 0.14)" },
  glassShadow: { default: "rgba(28, 20, 16, 0.08)", [DARK]: "rgba(0, 0, 0, 0.36)" },
});

export const font = stylex.defineVars({
  family: "var(--font-sans, 'Plus Jakarta Sans'), system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
  displayFamily: "var(--font-display, Newsreader), Georgia, serif",
  monoFamily: "var(--font-mono, 'IBM Plex Mono'), ui-monospace, SFMono-Regular, Menlo, monospace",
  xsSize: "0.75rem",
  smSize: "0.875rem",
  bodySize: "1rem",
  lgSize: "1.125rem",
  xlSize: "1.375rem",
  h2Size: "1.75rem",
  titleSize: "2.5rem",
  xsLine: "1rem",
  smLine: "1.25rem",
  bodyLine: "1.5rem",
  lgLine: "1.625rem",
  xlLine: "1.75rem",
  h2Line: "2.125rem",
  titleLine: "2.875rem",
  regularWeight: "400",
  titleWeight: "500",
  statusWeight: "600",
  boldWeight: "700",
});

export const space = stylex.defineVars({
  xxs: "0.125rem",
  xs: "0.25rem",
  sm: "0.5rem",
  md: "0.75rem",
  lg: "1rem",
  xl: "1.25rem",
  xxl: "1.5rem",
  xxxl: "2rem",
  section: "3rem",
});

export const radius = stylex.defineVars({
  none: "0px",
  sm: "8px",
  control: "12px",
  card: "18px",
  sheet: "24px",
  pill: "999px",
});

export const hit = stylex.defineVars({
  min: "24px",
  sm: "36px",
  primary: "44px",
  lg: "52px",
});

export const blur = stylex.defineVars({
  pill: "18px",
  chrome: "24px",
  card: "28px",
  sheet: "32px",
});

const light = {
  background: "#faf7f2",
  canvasCream: "#f6f1ea",
  surface: "#ffffff",
  surfaceSubtle: "#efe7dd",
  foreground: "#1c1410",
  border: "#e4d9cf",
  borderStrong: "#93765e",
  muted: "#5c4b40",
  accent: "#775b47",
  accentGold: "#c6953d",
  accentGoldFg: "#1c1410",
  link: "#1c1410",
  solidBg: "#1c1410",
  solidFg: "#ffffff",
  error: "#8a3b24",
  errorBg: "#f6e6e1",
  overlay: "rgba(28, 16, 8, 0.45)",
  statusOpen: "#3f5130",
  statusOpenBg: "#edf2e8",
  statusTaken: "#855629",
  statusTakenBg: "#f5ece1",
  statusBought: "#7a4636",
  statusBoughtBg: "#f3e8e4",
  focus: "#96691f",
  focusHalo: "#ffffff",
  glassFill: "rgba(255, 255, 255, 0.72)",
  glassFillStrong: "rgba(255, 255, 255, 0.86)",
  glassRim: "rgba(255, 255, 255, 0.9)",
  glassShadow: "rgba(28, 20, 16, 0.08)",
} as const;

const dark = {
  background: "#1c1410",
  canvasCream: "#120c09",
  surface: "#2a1e18",
  surfaceSubtle: "#352720",
  foreground: "#f6f1ea",
  border: "#3d2e26",
  borderStrong: "#ab8d79",
  muted: "#c4b2a4",
  accent: "#d4b59a",
  accentGold: "#d6aa55",
  accentGoldFg: "#1c1410",
  link: "#f6f1ea",
  solidBg: "#f6f1ea",
  solidFg: "#1c1410",
  error: "#f0c2b0",
  errorBg: "#46352d",
  overlay: "rgba(12, 8, 6, 0.62)",
  statusOpen: "#c5d4a4",
  statusOpenBg: "#40372c",
  statusTaken: "#e4c48a",
  statusTakenBg: "#443528",
  statusBought: "#e0b09a",
  statusBoughtBg: "#43322a",
  focus: "#d6aa55",
  focusHalo: "#1c1410",
  glassFill: "rgba(42, 30, 24, 0.72)",
  glassFillStrong: "rgba(42, 30, 24, 0.84)",
  glassRim: "rgba(246, 241, 234, 0.14)",
  glassShadow: "rgba(0, 0, 0, 0.36)",
} as const;

export const lightTheme = stylex.createTheme(colors, light);
export const darkTheme = stylex.createTheme(colors, dark);

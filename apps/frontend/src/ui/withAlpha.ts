import { parseColor } from "./parseColor";

export function withAlpha(hex: string, alpha: number) {
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    throw new Error(`alpha ${alpha} is out of range`);
  }
  const { r, g, b } = parseColor(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

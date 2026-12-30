export function withAlpha(color: string, alpha: number) {
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    throw new Error(`alpha ${alpha} is out of range`);
  }
  return `rgb(from ${color} r g b / ${alpha})`;
}

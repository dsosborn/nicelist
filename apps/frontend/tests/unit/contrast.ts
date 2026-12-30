type Rgb = { r: number; g: number; b: number; a: number };

function finiteChannel(value: number, label: string) {
  if (!Number.isFinite(value)) {
    throw new Error(`invalid ${label}`);
  }
  return value;
}

export function parseColor(value: string): Rgb {
  const hex = value.trim();
  if (hex.startsWith("#")) {
    const raw = hex.slice(1);
    if (!/^[0-9a-fA-F]+$/.test(raw)) throw new Error(`unsupported hex ${value}`);
    const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
    if (full.length !== 6 && full.length !== 8) throw new Error(`unsupported hex ${value}`);
    return {
      r: finiteChannel(Number.parseInt(full.slice(0, 2), 16), `hex ${value}`),
      g: finiteChannel(Number.parseInt(full.slice(2, 4), 16), `hex ${value}`),
      b: finiteChannel(Number.parseInt(full.slice(4, 6), 16), `hex ${value}`),
      a: full.length === 8 ? finiteChannel(Number.parseInt(full.slice(6, 8), 16) / 255, `hex ${value}`) : 1,
    };
  }
  const rgba = hex.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/,
  );
  if (!rgba) throw new Error(`unsupported color ${value}`);
  return {
    r: finiteChannel(Number(rgba[1]), `color ${value}`),
    g: finiteChannel(Number(rgba[2]), `color ${value}`),
    b: finiteChannel(Number(rgba[3]), `color ${value}`),
    a: rgba[4] === undefined ? 1 : finiteChannel(Number(rgba[4]), `color ${value}`),
  };
}

export function composite(fg: Rgb, bg: Rgb): Rgb {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
    a,
  };
}

function channel(value: number) {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(color: Rgb) {
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
}

export function contrastRatio(foreground: string, background: string, behind = "#ffffff") {
  const bg = composite(parseColor(background), parseColor(behind));
  const fg = composite(parseColor(foreground), bg);
  const lighter = Math.max(luminance(fg), luminance(bg));
  const darker = Math.min(luminance(fg), luminance(bg));
  const ratio = (lighter + 0.05) / (darker + 0.05);
  if (!Number.isFinite(ratio)) {
    throw new Error(`contrast ratio is not finite for ${foreground} on ${background}`);
  }
  return ratio;
}

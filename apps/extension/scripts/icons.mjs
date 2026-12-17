import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const wine = [110, 36, 48, 255];
const gold = [226, 182, 87, 255];
const goldDeep = [166, 124, 45, 255];
const cream = [255, 246, 232, 255];
const ivory = [243, 226, 196, 255];
const bowLight = [240, 212, 138, 255];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public", "icons");
fs.mkdirSync(outDir, { recursive: true });

for (const size of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(outDir, `icon-${size}.png`), png(size, size, raster(size)));
}

function raster(size) {
  const sample = 4;
  const n = size * sample;
  const buf = new Float32Array(n * n * 4);
  const leftBow = bow(32, 23, -1);
  const rightBow = bow(32, 23, 1);

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const sx = ((x + 0.5) / n) * 64;
      const sy = ((y + 0.5) / n) * 64;
      let color = null;
      if (inCircle(sx, sy, 32, 32, 32)) color = wine;
      if (onRing(sx, sy, 32, 32, 29, 0.75)) color = gold;
      if (inRoundRect(sx, sy, 15, 28, 34, 22, 3)) color = cream;
      if (inRoundRect(sx, sy, 15, 23, 34, 8, 2)) color = ivory;
      if (inRect(sx, sy, 29, 16, 6, 34)) color = gold;
      if (inRect(sx, sy, 15, 34, 34, 6)) color = gold;
      if (inside(leftBow, sx, sy)) color = gold;
      if (inside(rightBow, sx, sy)) color = bowLight;
      if (inCircle(sx, sy, 32, 23, 3)) color = goldDeep;
      if (color) {
        const i = (y * n + x) * 4;
        buf[i] = color[0];
        buf[i + 1] = color[1];
        buf[i + 2] = color[2];
        buf[i + 3] = color[3];
      }
    }
  }
  return downsample(buf, n, size);
}

function bow(x, y, side) {
  const start = [x, y];
  const first = bez(start, [x + side * -7, y - 12], [x + side * -18, y - 7], [x + side * -11, y + 1]);
  const mid = first[first.length - 1];
  const second = bez(mid, [mid[0] + side * 4, mid[1] + 3], [x, y], [x, y]);
  return [start, ...first, ...second];
}

function bez(p0, p1, p2, p3) {
  const pts = [];
  for (let i = 1; i <= 24; i++) {
    const t = i / 24;
    const u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return pts;
}

function inCircle(x, y, cx, cy, r) {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function onRing(x, y, cx, cy, r, width) {
  const d = Math.hypot(x - cx, y - cy);
  return Math.abs(d - r) <= width / 2;
}

function inRect(x, y, rx, ry, w, h) {
  return x >= rx && y >= ry && x <= rx + w && y <= ry + h;
}

function inRoundRect(x, y, rx, ry, w, h, r) {
  if (!inRect(x, y, rx, ry, w, h)) return false;
  const cx = x < rx + r ? rx + r : x > rx + w - r ? rx + w - r : x;
  const cy = y < ry + r ? ry + r : y > ry + h - r ? ry + h - r : y;
  if (cx === x || cy === y) return true;
  return inCircle(x, y, cx, cy, r);
}

function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function downsample(src, n, size) {
  const factor = n / size;
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          const i = ((y * factor + dy) * n + (x * factor + dx)) * 4;
          const pa = src[i + 3] / 255;
          r += src[i] * pa;
          g += src[i + 1] * pa;
          b += src[i + 2] * pa;
          a += pa;
        }
      }
      const count = factor * factor;
      const alpha = a / count;
      const o = (y * size + x) * 4;
      if (alpha > 0) {
        out[o] = Math.round(r / a);
        out[o + 1] = Math.round(g / a);
        out[o + 2] = Math.round(b / a);
      }
      out[o + 3] = Math.round(alpha * 255);
    }
  }
  return out;
}

function png(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

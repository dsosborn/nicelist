import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { stylexVitePlugin } from "../vite.stylex.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "dist");

await build({
  root,
  base: "./",
  plugins: [stylexVitePlugin(), react()],
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: path.join(root, "popup.html"),
      },
    },
  },
});

fs.copyFileSync(path.join(root, "manifest.json"), path.join(outDir, "manifest.json"));
verifyDist(outDir);
console.log("built extension into", outDir);

function verifyDist(dir) {
  const debugName = "PopupApp__styles";
  for (const file of filesIn(dir)) {
    if (!/\.(?:js|css|html|map|mjs|json)$/.test(file)) continue;
    if (fs.readFileSync(file, "utf8").includes(debugName)) {
      fail(`${debugName} in ${path.relative(dir, file)}`);
    }
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  for (const size of [16, 32, 48, 128]) {
    const rel = `icons/icon-${size}.png`;
    if (manifest.icons?.[String(size)] !== rel) fail(`manifest.icons.${size} should be ${rel}`);
    if (manifest.action?.default_icon?.[String(size)] !== rel) {
      fail(`manifest.action.default_icon.${size} should be ${rel}`);
    }
    const buf = fs.readFileSync(path.join(dir, rel));
    if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") fail(`${rel} is not a png`);
    if (buf.readUInt32BE(16) !== size || buf.readUInt32BE(20) !== size) {
      fail(`${rel} is not ${size}x${size}`);
    }
  }
}

function filesIn(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(full) : [full];
  });
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

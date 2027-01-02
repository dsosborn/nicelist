import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(frontendDir, "src/fonts");
const destDir = path.join(frontendDir, "public/fonts");

export const licenseFiles = [
  "OFL-plus-jakarta-sans.txt",
  "OFL-newsreader.txt",
  "OFL-ibm-plex-mono.txt",
];

export function copyFontLicenses() {
  fs.mkdirSync(destDir, { recursive: true });
  for (const file of licenseFiles) {
    fs.copyFileSync(path.join(sourceDir, file), path.join(destDir, file));
  }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) copyFontLicenses();

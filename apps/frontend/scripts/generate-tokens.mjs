import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoDir = path.resolve(frontendDir, "../..");
const lightPath = path.join(frontendDir, "src/ui/tokens/nicelist.tokens.json");
const darkPath = path.join(frontendDir, "src/ui/tokens/nicelist.dark.tokens.json");

const groupExports = [
  ["color", "colors"],
  ["font", "font"],
  ["space", "space"],
  ["radius", "radius"],
  ["hit", "hit"],
  ["blur", "blur"],
];

const internalGroups = new Set(["primitive"]);

const FONT_VARIABLES = {
  "Plus Jakarta Sans": "--font-sans",
  Newsreader: "--font-display",
  "IBM Plex Mono": "--font-mono",
};

const requiredTokens = ["color.focus", "color.focusHalo"];
const tokenName = /^[A-Za-z][A-Za-z0-9]*$/;
const dimensionUnits = new Set(["px", "rem"]);
const hexColor = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const rgbColor =
  /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+|1\.0+))?\s*\)$/;

const outputs = [
  {
    path: path.join(frontendDir, "src/ui/tokens.stylex.ts"),
    render: (light, dark) =>
      renderTokens(
        light,
        dark,
        `// Generated from src/ui/tokens/nicelist.tokens.json and nicelist.dark.tokens.json.
// Edit those JSON files, then run \`pnpm tokens\`.`,
      ),
  },
  {
    path: path.join(repoDir, "apps/extension/src/popup/tokens.stylex.ts"),
    render: (light, dark) =>
      renderTokens(
        light,
        dark,
        `// Generated from apps/frontend/src/ui/tokens/nicelist.tokens.json and nicelist.dark.tokens.json.
// Edit those JSON files, then run \`pnpm tokens\` in apps/frontend.`,
      ),
  },
  {
    path: path.join(frontendDir, "src/ui/tokens/tokens.css"),
    render: (light, dark) =>
      renderTokensCss(
        light,
        dark,
        `/* Generated from src/ui/tokens/nicelist.tokens.json and nicelist.dark.tokens.json.
   Edit those JSON files, then run \`pnpm tokens\`. */`,
      ),
  },
  {
    path: path.join(repoDir, "apps/extension/src/popup/tokens.css"),
    render: (light, dark) =>
      renderTokensCss(
        light,
        dark,
        `/* Generated from apps/frontend/src/ui/tokens/nicelist.tokens.json and nicelist.dark.tokens.json.
   Edit those JSON files, then run \`pnpm tokens\` in apps/frontend. */`,
      ),
  },
];

export function validateDocuments(light, dark) {
  assertExportedGroups(light);
  assertNames(light);
  assertNames(dark);

  const lightTokens = collectTokens(light);
  for (const token of lightTokens) {
    assertToken(token);
  }

  const lightColors = new Set(tokenNames(light.color));
  for (const key of Object.keys(dark)) {
    if (key === "$schema") continue;
    if (key !== "color") {
      throw new Error(`dark file has unexpected group ${key}`);
    }
  }
  if (!dark.color) {
    throw new Error("dark file is missing the color group");
  }
  for (const token of collectTokens({ color: dark.color })) {
    assertToken(token);
    const name = token.path.slice("color.".length);
    if (!lightColors.has(name)) {
      throw new Error(`dark color ${name} is not in the light file`);
    }
  }

  const darkPaths = new Set(collectTokens({ color: dark.color }).map((token) => token.path));
  const lightPaths = new Set(lightTokens.map((token) => token.path));
  for (const required of requiredTokens) {
    if (!lightPaths.has(required)) {
      throw new Error(`light theme is missing required token ${required}`);
    }
    if (!darkPaths.has(required)) {
      throw new Error(`dark theme is missing required token ${required}`);
    }
  }
}

function assertNames(node, pathName = "") {
  if (!node || typeof node !== "object" || Array.isArray(node)) return;
  if ("$value" in node || "$type" in node) return;
  for (const key of Object.keys(node)) {
    if (key.startsWith("$")) continue;
    if (!tokenName.test(key)) {
      throw new Error(`invalid token name ${pathName}${key}`);
    }
    assertNames(node[key], `${pathName}${key}.`);
  }
}

function assertExportedGroups(light) {
  const exported = new Set(groupExports.map(([group]) => group));
  for (const key of Object.keys(light)) {
    if (key.startsWith("$")) continue;
    if (exported.has(key) || internalGroups.has(key)) continue;
    throw new Error(`unexported token group ${key}`);
  }
}

export function renderTokens(light, dark, header) {
  const colorLines = tokenNames(light.color).map((name) => {
    const day = cssValue(light.color[name]);
    const night = cssValue(dark.color[name]);
    return `  ${name}: { default: ${quote(day)}, [DARK]: ${quote(night)} },`;
  });
  const themeLines = (source) =>
    tokenNames(light.color)
      .map((name) => `  ${name}: ${quote(cssValue(source.color[name]))},`)
      .join("\n");
  const otherGroups = groupExports
    .filter(([group]) => group !== "color")
    .map(([group, exportName]) => {
      const lines = tokenNames(light[group]).map(
        (name) => `  ${name}: ${quote(cssValue(light[group][name]))},`,
      );
      return `export const ${exportName} = stylex.defineVars({\n${lines.join("\n")}\n});`;
    });

  return `${header}

import * as stylex from "@stylexjs/stylex";

const DARK = "@media (prefers-color-scheme: dark)";

export const colors = stylex.defineVars({
${colorLines.join("\n")}
});

${otherGroups.join("\n\n")}

const light = {
${themeLines(light)}
} as const;

const dark = {
${themeLines(dark)}
} as const;

export const lightTheme = stylex.createTheme(colors, light);
export const darkTheme = stylex.createTheme(colors, dark);
`;
}

export function renderTokensCss(light, dark, header) {
  const lightColors = cssVarBlock(light.color, "color");
  const darkColors = cssVarBlock(dark.color, "color");
  const shared = groupExports
    .filter(([group]) => group !== "color")
    .map(([group]) => cssVarBlock(light[group], group))
    .join("\n");

  return `${header}

:root {
${lightColors}
${shared}
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
${indent(darkColors)}
  }
}

:root[data-theme="light"] {
${lightColors}
}

:root[data-theme="dark"] {
${darkColors}
}

:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
  box-shadow: 0 0 0 6px var(--color-focusHalo);
}

@media (forced-colors: active) {
  :focus-visible {
    outline: 2px solid Highlight;
    outline-offset: 2px;
    box-shadow: none;
  }
}
`;
}

function cssVarBlock(group, prefix) {
  return tokenNames(group)
    .map((name) => `  --${prefix}-${name}: ${cssValue(group[name])};`)
    .join("\n");
}

function indent(block) {
  return block
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
}

function collectTokens(node, pathName = "") {
  if (!node || typeof node !== "object" || Array.isArray(node)) return [];
  if ("$value" in node || "$type" in node) {
    return [{ path: pathName, ...node }];
  }
  return Object.entries(node).flatMap(([key, value]) => {
    if (key.startsWith("$")) return [];
    const next = pathName ? `${pathName}.${key}` : key;
    return collectTokens(value, next);
  });
}

function assertToken(token) {
  if (!token.$type) {
    throw new Error(`${token.path} is missing $type`);
  }
  if (!("$value" in token)) {
    throw new Error(`${token.path} is missing $value`);
  }
  assertTokenValue(token);
}

function assertTokenValue(token) {
  if (token.$type === "color") {
    assertColorValue(token);
    assertCssColor(cssValue(token), token.path);
    return;
  }
  if (token.$type === "dimension") {
    const { value, unit } = token.$value ?? {};
    if (typeof value !== "number" || !Number.isFinite(value) || !dimensionUnits.has(unit)) {
      throw new Error(`${token.path} is not a dimension`);
    }
    return;
  }
  if (token.$type === "fontFamily") {
    if (!Array.isArray(token.$value) || token.$value.length === 0) {
      throw new Error(`${token.path} is not a font family`);
    }
    for (const name of token.$value) {
      if (typeof name !== "string" || !/^-?[a-zA-Z0-9][a-zA-Z0-9 -]*$/.test(name)) {
        throw new Error(`${token.path} has an invalid font family name`);
      }
    }
    return;
  }
  if (token.$type === "fontWeight") {
    if (typeof token.$value !== "number" || !Number.isInteger(token.$value) || token.$value < 1 || token.$value > 1000) {
      throw new Error(`${token.path} is not a font weight`);
    }
    return;
  }
  throw new Error(`unsupported token type ${token.$type}`);
}

function assertColorValue(token) {
  const value = token.$value;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${token.path} is not a color`);
  }
  if (typeof value.hex === "string" && !hexColor.test(value.hex)) {
    throw new Error(`${token.path} has an invalid hex color`);
  }
  if (!Array.isArray(value.components) || value.components.length !== 3) {
    throw new Error(`${token.path} is missing color components`);
  }
  for (const channel of value.components) {
    if (typeof channel !== "number" || !Number.isFinite(channel) || channel < 0 || channel > 1) {
      throw new Error(`${token.path} has a color component out of range`);
    }
  }
  if ("alpha" in value) {
    if (typeof value.alpha !== "number" || !Number.isFinite(value.alpha) || value.alpha < 0 || value.alpha > 1) {
      throw new Error(`${token.path} has an alpha out of range`);
    }
  }
}

function assertCssColor(value, pathName) {
  if (hexColor.test(value)) return;
  const match = value.match(rgbColor);
  if (!match) {
    throw new Error(`${pathName} is not a valid CSS color`);
  }
  for (const channel of match.slice(1, 4)) {
    const number = Number(channel);
    if (!Number.isInteger(number) || number < 0 || number > 255) {
      throw new Error(`${pathName} has a color component out of range`);
    }
  }
  if (match[4] !== undefined) {
    const alpha = Number(match[4]);
    if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
      throw new Error(`${pathName} has an alpha out of range`);
    }
  }
}

function tokenNames(group) {
  if (!group) return [];
  return Object.keys(group).filter((key) => !key.startsWith("$"));
}

export function cssValue(token) {
  if (token.$type === "color") {
    const { components, alpha = 1, hex } = token.$value;
    if (alpha === 1 && typeof hex === "string") return hex;
    const [red, green, blue] = components.map((channel) => Math.round(channel * 255));
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }
  if (token.$type === "dimension") {
    return `${token.$value.value}${token.$value.unit}`;
  }
  if (token.$type === "fontFamily") {
    const [primary, ...rest] = token.$value;
    const loaded = FONT_VARIABLES[primary];
    const stack = [loaded ? `var(${loaded}, ${quoteFamily(primary)})` : quoteFamily(primary)];
    return [...stack, ...rest.map(quoteFamily)].join(", ");
  }
  if (token.$type === "fontWeight") {
    return String(token.$value);
  }
  throw new Error(`unsupported token type ${token.$type}`);
}

function quoteFamily(name) {
  if (/^[a-zA-Z-][a-zA-Z0-9-]*$/.test(name)) return name;
  return `'${name}'`;
}

function quote(value) {
  return JSON.stringify(value);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function generatedOutputs() {
  const light = readJson(lightPath);
  const dark = readJson(darkPath);
  validateDocuments(light, dark);
  return outputs.map((output) => ({
    path: output.path,
    contents: output.render(light, dark),
  }));
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const nextOutputs = generatedOutputs();
  const check = process.argv.includes("--check");
  if (check) {
    let stale = false;
    for (const output of nextOutputs) {
      const current = fs.existsSync(output.path) ? fs.readFileSync(output.path, "utf8") : "";
      if (current !== output.contents) {
        console.error(`${path.relative(repoDir, output.path)} is stale. Run pnpm tokens.`);
        stale = true;
      }
    }
    if (stale) process.exit(1);
  } else {
    for (const output of nextOutputs) {
      fs.writeFileSync(output.path, output.contents);
    }
  }
}

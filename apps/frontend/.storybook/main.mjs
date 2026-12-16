import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stylexVitePlugin } from "../vite.stylex.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const PUBLIC_KEYS = [
  "NEXT_PUBLIC_COGNITO_USER_POOL_ID",
  "NEXT_PUBLIC_COGNITO_APP_CLIENT_ID",
  "NEXT_PUBLIC_COGNITO_REGION",
  "NEXT_PUBLIC_APPSYNC_ENDPOINT",
  "NEXT_PUBLIC_APPSYNC_API_KEY",
  "NEXT_PUBLIC_COGNITO_DOMAIN",
  "NEXT_PUBLIC_OAUTH_REDIRECT_SIGN_IN",
  "NEXT_PUBLIC_OAUTH_REDIRECT_SIGN_OUT",
  "NEXT_PUBLIC_GTM_ID",
];

function loadPublicEnv(mode, dir) {
  const files = [".env", ".env.local", `.env.${mode}`, `.env.${mode}.local`];
  const env = {};
  for (const file of files) {
    const full = path.join(dir, file);
    if (!fs.existsSync(full)) continue;
    for (const line of fs.readFileSync(full, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (!key.startsWith("NEXT_PUBLIC_")) continue;
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      env[key] = value;
    }
  }
  return env;
}

/** @type {import('@storybook/react-vite').StorybookConfig} */
const config = {
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  framework: {
    name: "@storybook/react-vite",
    options: {},
  },
  async viteFinal(viteConfig) {
    const env = loadPublicEnv(viteConfig.mode ?? "development", rootDir);
    const define = { ...(viteConfig.define ?? {}) };
    for (const key of PUBLIC_KEYS) {
      define[`process.env.${key}`] = JSON.stringify(env[key] ?? "");
    }
    viteConfig.define = define;
    viteConfig.plugins = [stylexVitePlugin(), ...(viteConfig.plugins || [])];
    viteConfig.resolve = viteConfig.resolve || {};
    viteConfig.resolve.alias = {
      ...(viteConfig.resolve.alias || {}),
      "@": path.join(rootDir, "src"),
      "next/link": path.join(rootDir, ".storybook/next-link.tsx"),
    };
    return viteConfig;
  },
};

export default config;

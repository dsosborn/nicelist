import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { findEarlyReturnBugs } from "./early-return-lint.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const built = path.join(root, "resolvers/built");
const CODE_LIMIT = 30720;

const files = fs.existsSync(built) ? fs.readdirSync(built).filter((file) => file.endsWith(".js")) : [];
if (!files.length) {
  console.error("No bundled resolvers in infra/resolvers/built. Run node infra/scripts/bundle-resolvers.mjs first.");
  process.exit(1);
}

let oversized = 0;
const sizes = [];
for (const file of files) {
  const size = fs.readFileSync(path.join(built, file), "utf8").length;
  sizes.push([size, file]);
  if (size > CODE_LIMIT) {
    console.error(`${file} is ${size} characters; CI allows ${CODE_LIMIT}`);
    oversized += 1;
  }
}

const eslint = new ESLint({
  cwd: root,
  overrideConfigFile: path.join(root, "eslint.resolvers.config.mjs"),
  ignore: false,
  errorOnUnmatchedPattern: true,
});
const results = await eslint.lintFiles(files.map((file) => path.join(built, file)));
const formatter = await eslint.loadFormatter("stylish");
const text = await formatter.format(results);
if (text) process.stdout.write(text.endsWith("\n") ? text : text + "\n");

const errors = results.reduce((sum, result) => sum + result.errorCount, 0);
const warnings = results.reduce((sum, result) => sum + result.warningCount, 0);
sizes.sort((a, b) => b[0] - a[0]);
console.log(`linted ${files.length} resolvers, ${errors} errors, ${warnings} warnings`);
for (const [size, file] of sizes) console.log(size, file);

const manifest = JSON.parse(fs.readFileSync(path.join(root, "resolver-src/manifest.json"), "utf8"));
let longPipelines = 0;
for (const [name, steps] of Object.entries(manifest.pipelines || {})) {
  if (steps.length > 10) {
    console.error(`${name} has ${steps.length} functions; AppSync allows 10`);
    longPipelines += 1;
  }
}
const pipelineSource = fs.readFileSync(path.join(root, "resolver-src/pipeline.js"), "utf8");
const earlyBugs = findEarlyReturnBugs({
  srcDir: path.join(root, "resolver-src"),
  manifest,
  pipelineSource,
});
for (const bug of earlyBugs) console.error(bug.reason);
if (earlyBugs.length) {
  console.error(`${earlyBugs.length} early-return resolver${earlyBugs.length === 1 ? "" : "s"} skip shaping`);
}

if (errors || warnings || oversized || earlyBugs.length || longPipelines) process.exit(1);

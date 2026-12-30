import fs from "node:fs";
import path from "node:path";

export function pipelineShapes(pipelineSource) {
  const match = pipelineSource.match(/const shapes = \{([\s\S]*?)\};/);
  if (!match) return new Set();
  return new Set([...match[1].matchAll(/^\s*([A-Za-z0-9_]+):/gm)].map((item) => item[1]));
}

function functionBody(source, name) {
  const start = source.indexOf("export function " + name);
  if (start === -1) return "";
  const next = source.indexOf("export function ", start + 1);
  return source.slice(start, next === -1 ? source.length : next);
}

export function assignsResult(source) {
  return /ctx\.stash\.result\s*=/.test(source) || /\bfinish\s*\(\s*ctx\s*,/.test(source);
}

export function earlyReturns(source) {
  return /runtime\.earlyReturn\s*\(/.test(source);
}

function readResolver(srcDir, name) {
  return fs.readFileSync(path.join(srcDir, name + ".js"), "utf8");
}

// Pipeline responses that build the GraphQL payload from stash do not need the
// last function to leave stash.result. createShoppingList is shaped as
// shoppingSummary, which still returns stash.result.
function pipelineOwnsPayload(field, shapes) {
  return shapes.has(field) && field !== "createShoppingList";
}

export function findEarlyReturnBugs({ srcDir, manifest, pipelineSource }) {
  const shapes = pipelineShapes(pipelineSource);
  const bugs = [];
  for (const [pipeline, functions] of Object.entries(manifest.pipelines || {})) {
    if (pipeline.startsWith("Subscription.")) continue;
    const field = pipeline.split(".")[1];
    if (pipelineOwnsPayload(field, shapes)) continue;
    const last = functions[functions.length - 1];
    const lastSource = readResolver(srcDir, last);
    const request = functionBody(lastSource, "request");
    const response = functionBody(lastSource, "response");
    if (!earlyReturns(request) || assignsResult(request)) continue;
    const earlierAssigns = functions.slice(0, -1).some((name) => assignsResult(readResolver(srcDir, name)));
    if (earlierAssigns) continue;
    if (assignsResult(response) || !assignsResult(lastSource)) {
      bugs.push({
        pipeline,
        function: last,
        reason:
          last +
          " returns early without setting ctx.stash.result, so " +
          pipeline +
          " resolves to null",
      });
    }
  }
  return bugs;
}

import fs from "node:fs";
import path from "node:path";

const CALL = /runtime(?:\.earlyReturn|\[\s*["']earlyReturn["']\s*\])\s*\(/g;
const MARKER = /\/\/\s*early-return-null:\s*\S/;

function skipString(source, index) {
  const quote = source[index];
  let i = index + 1;
  while (i < source.length) {
    if (source[i] === "\\") {
      i += 2;
      continue;
    }
    if (source[i] === quote) return i + 1;
    i += 1;
  }
  return source.length;
}

function readCall(source, openParen) {
  let i = openParen + 1;
  let depth = 1;
  while (i < source.length && depth) {
    const char = source[i];
    if (char === '"' || char === "'" || char === "`") {
      i = skipString(source, i);
      continue;
    }
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    i += 1;
  }
  return { arg: source.slice(openParen + 1, i - 1).trim(), end: i };
}

function lineAt(source, index) {
  const start = source.lastIndexOf("\n", index - 1) + 1;
  const end = source.indexOf("\n", index);
  return source.slice(start, end === -1 ? source.length : end);
}

export function findEarlyReturnCalls(source) {
  const calls = [];
  CALL.lastIndex = 0;
  let match;
  while ((match = CALL.exec(source))) {
    const open = match.index + match[0].length - 1;
    const parsed = readCall(source, open);
    calls.push({
      index: match.index,
      text: match[0],
      arg: parsed.arg,
      line: lineAt(source, match.index),
    });
    CALL.lastIndex = parsed.end;
  }
  return calls;
}

function pipelineFunctions(manifest) {
  const names = new Set();
  for (const functions of Object.values(manifest.pipelines || {})) {
    for (const name of functions) names.add(name);
  }
  return [...names].sort();
}

export function findEarlyReturnBugs({ srcDir, manifest }) {
  const bugs = [];
  for (const name of pipelineFunctions(manifest)) {
    const file = path.join(srcDir, name + ".js");
    if (!fs.existsSync(file)) {
      bugs.push({ function: name, reason: name + " is listed in a pipeline but has no resolver source" });
      continue;
    }
    const source = fs.readFileSync(file, "utf8");
    for (const call of findEarlyReturnCalls(source)) {
      if (call.arg === "null") {
        if (!MARKER.test(call.line)) {
          bugs.push({
            function: name,
            reason: name + " earlyReturn(null) needs an inline // early-return-null: <reason> marker",
          });
        }
        continue;
      }
      if (!/^finish\s*\(/.test(call.arg)) {
        bugs.push({
          function: name,
          reason: name + " earlyReturn(" + call.arg + ") must go through finish()",
        });
      }
    }
  }
  return bugs;
}

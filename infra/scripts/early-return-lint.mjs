import fs from "node:fs";
import path from "node:path";
import { parse } from "acorn";

const NULL_MARKER = /early-return-null:\s*\S/;
const PASS_MARKER = /early-return-passthrough:\s*\S/;

function walk(node, visit) {
  if (!node || typeof node !== "object") return;
  visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit));
    else if (value && typeof value.type === "string") walk(value, visit);
  }
}

function isEarlyReturnCallee(callee) {
  if (!callee || callee.type !== "MemberExpression") return false;
  if (!callee.object || callee.object.type !== "Identifier" || callee.object.name !== "runtime") return false;
  if (!callee.computed && callee.property && callee.property.type === "Identifier") {
    return callee.property.name === "earlyReturn";
  }
  return callee.computed && callee.property && callee.property.type === "Literal" && callee.property.value === "earlyReturn";
}

function isFinishCall(node) {
  return node && node.type === "CallExpression" && node.callee && node.callee.type === "Identifier" && node.callee.name === "finish";
}

function isNullLiteral(node) {
  return node && node.type === "Literal" && node.value === null;
}

function commentsFor(comments, node) {
  return comments.filter((comment) => comment.loc.start.line === node.loc.start.line || comment.end <= node.start && node.start - comment.end < 3);
}

export function findEarlyReturnCalls(source) {
  const comments = [];
  const ast = parse(source, {
    ecmaVersion: "latest",
    sourceType: "module",
    locations: true,
    onComment: comments,
  });
  const calls = [];
  walk(ast, (node) => {
    if (node.type !== "CallExpression" || !isEarlyReturnCallee(node.callee)) return;
    const argNode = node.arguments[0];
    calls.push({
      arg: argNode ? source.slice(argNode.start, argNode.end) : "",
      argNode,
      comments: commentsFor(comments, node).map((comment) => comment.value),
      line: node.loc.start.line,
    });
  });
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
      const text = call.comments.join("\n");
      if (isNullLiteral(call.argNode)) {
        if (!NULL_MARKER.test(text)) {
          bugs.push({
            function: name,
            reason: name + " earlyReturn(null) needs an inline // early-return-null: <reason> marker",
          });
        }
        continue;
      }
      if (isFinishCall(call.argNode)) continue;
      if (!PASS_MARKER.test(text)) {
        bugs.push({
          function: name,
          reason: name + " earlyReturn(" + call.arg + ") must go through finish() or carry // early-return-passthrough: <reason>",
        });
      }
    }
  }
  return bugs;
}

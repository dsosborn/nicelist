import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "acorn";

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ALLOWLIST = path.join(here, "early-return-allowlist.json");
const UTILS = "@aws-appsync/utils";

function walk(node, parent, visit) {
  if (!node || typeof node !== "object") return;
  visit(node, parent);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, node, visit));
    else if (value && typeof value.type === "string") walk(value, node, visit);
  }
}

function patternNames(node, names) {
  if (!node) return;
  if (node.type === "Identifier") names.push(node.name);
  else if (node.type === "RestElement") patternNames(node.argument, names);
  else if (node.type === "AssignmentPattern") patternNames(node.left, names);
  else if (node.type === "ArrayPattern") node.elements.forEach((element) => patternNames(element, names));
  else if (node.type === "ObjectPattern") {
    node.properties.forEach((property) => {
      if (property.type === "RestElement") patternNames(property.argument, names);
      else patternNames(property.value, names);
    });
  }
}

function isFinishCall(node) {
  return (
    node &&
    node.type === "CallExpression" &&
    !node.optional &&
    node.callee &&
    node.callee.type === "Identifier" &&
    node.callee.name === "finish"
  );
}

function allowedEarlyReturnCall(node, source) {
  if (!node || node.type !== "CallExpression" || node.optional) return false;
  const callee = node.callee;
  if (!callee || callee.type !== "MemberExpression" || callee.computed || callee.optional) return false;
  if (!callee.object || callee.object.type !== "Identifier" || callee.object.name !== "runtime") return false;
  if (!callee.property || callee.property.type !== "Identifier" || callee.property.name !== "earlyReturn") return false;
  return source.slice(callee.start, callee.end) === "runtime.earlyReturn";
}

function parseSource(source) {
  return parse(source, { ecmaVersion: "latest", sourceType: "module", locations: true });
}

export function inspectResolverSource(source, functionName) {
  const bugs = [];
  let ast;
  try {
    ast = parseSource(source);
  } catch (error) {
    return { bugs: [{ function: functionName, reason: functionName + " could not be parsed: " + error.message }], calls: [] };
  }

  let importedRuntime = false;
  const calls = [];

  walk(ast, null, (node, parent) => {
    if (node.type === "ImportDeclaration" && node.source && node.source.value === UTILS) {
      for (const specifier of node.specifiers) {
        if (specifier.type === "ImportNamespaceSpecifier") {
          bugs.push({ function: functionName, reason: functionName + " must not namespace-import @aws-appsync/utils" });
        }
        if (specifier.type === "ImportSpecifier") {
          const imported = specifier.imported.type === "Identifier" ? specifier.imported.name : specifier.imported.value;
          if (imported === "runtime" && specifier.local.name !== "runtime") {
            bugs.push({ function: functionName, reason: functionName + " must import runtime without renaming it" });
          }
          if (specifier.local.name === "runtime" && imported !== "runtime") {
            bugs.push({ function: functionName, reason: functionName + " binds runtime to an import other than runtime" });
          }
          if (imported === "runtime" && specifier.local.name === "runtime") importedRuntime = true;
        }
      }
    }

    const declared = [];
    if (node.type === "FunctionDeclaration" || node.type === "FunctionExpression" || node.type === "ArrowFunctionExpression") {
      if (node.id) declared.push(node.id.name);
      node.params.forEach((param) => patternNames(param, declared));
    }
    if (node.type === "ClassDeclaration" || node.type === "ClassExpression") {
      if (node.id) declared.push(node.id.name);
    }
    if (node.type === "VariableDeclarator") patternNames(node.id, declared);
    if (node.type === "CatchClause") patternNames(node.param, declared);
    if (declared.includes("runtime")) {
      bugs.push({ function: functionName, reason: functionName + " declares or shadows runtime" });
    }

    if (node.type === "Identifier" && node.name === "runtime") {
      const importBinding = parent && parent.type === "ImportSpecifier" && parent.local === node;
      const callObject =
        parent &&
        parent.type === "MemberExpression" &&
        parent.object === node &&
        allowedEarlyReturnCall(
          // The member is allowed only when it is the direct callee of a non-optional call.
          findParentCall(ast, parent),
          source,
        );
      if (!importBinding && !callObject) {
        bugs.push({ function: functionName, reason: functionName + " references runtime outside runtime.earlyReturn(...)" });
      }
    }

    if (node.type === "Identifier" && node.name.includes("earlyReturn")) {
      const allowedProperty =
        parent &&
        parent.type === "MemberExpression" &&
        parent.property === node &&
        !parent.computed &&
        allowedEarlyReturnCall(findParentCall(ast, parent), source);
      if (!allowedProperty) {
        bugs.push({ function: functionName, reason: functionName + " names earlyReturn outside runtime.earlyReturn(...)" });
      }
    }

    if (node.type === "Literal" && typeof node.value === "string" && node.value.includes("earlyReturn")) {
      bugs.push({ function: functionName, reason: functionName + " contains a string with earlyReturn" });
    }
    if (node.type === "TemplateElement" && node.value && String(node.value.cooked || node.value.raw || "").includes("earlyReturn")) {
      bugs.push({ function: functionName, reason: functionName + " contains a template string with earlyReturn" });
    }

    if (allowedEarlyReturnCall(node, source)) {
      const argNode = node.arguments[0];
      calls.push({
        function: functionName,
        arg: argNode ? source.slice(argNode.start, argNode.end) : "",
        finish: isFinishCall(argNode),
        line: node.loc.start.line,
      });
    }
  });

  if (calls.length && !importedRuntime) {
    bugs.push({ function: functionName, reason: functionName + " calls runtime.earlyReturn without importing runtime from @aws-appsync/utils" });
  }

  return { bugs, calls };
}

function findParentCall(ast, member) {
  let found = null;
  walk(ast, null, (node, parent) => {
    if (node === member && parent && (parent.type === "CallExpression" || parent.type === "ChainExpression")) found = parent;
    if (node === member && parent && parent.type === "ChainExpression") {
      walk(ast, null, (inner, innerParent) => {
        if (inner === parent && innerParent && innerParent.type === "CallExpression") found = innerParent;
      });
    }
  });
  return found && found.type === "CallExpression" ? found : null;
}

function loadAllowlist(allowlistPath) {
  return JSON.parse(fs.readFileSync(allowlistPath, "utf8"));
}

function resolverFiles(srcDir) {
  return fs
    .readdirSync(srcDir)
    .filter((file) => file.endsWith(".js"))
    .sort();
}

export function collectEarlyReturnCalls({ srcDir }) {
  const calls = [];
  const bugs = [];
  for (const file of resolverFiles(srcDir)) {
    const functionName = file.slice(0, -3);
    const inspected = inspectResolverSource(fs.readFileSync(path.join(srcDir, file), "utf8"), functionName);
    bugs.push(...inspected.bugs);
    calls.push(...inspected.calls.map((call) => ({ ...call, file })));
  }
  return { calls, bugs };
}

export function findEarlyReturnBugs({ srcDir, manifest, allowlistPath = DEFAULT_ALLOWLIST }) {
  const bugs = [];
  const seenFunctions = new Set(resolverFiles(srcDir).map((file) => file.slice(0, -3)));
  for (const functions of Object.values(manifest.pipelines || {})) {
    for (const name of functions) {
      if (!seenFunctions.has(name)) {
        bugs.push({ function: name, reason: name + " is listed in a pipeline but has no resolver source" });
      }
    }
  }

  const collected = collectEarlyReturnCalls({ srcDir });
  bugs.push(...collected.bugs);

  const allowlist = loadAllowlist(allowlistPath);
  const entries = Array.isArray(allowlist) ? allowlist : allowlist.entries || [];
  const used = new Set();
  const grouped = new Map();
  for (const call of collected.calls) {
    if (call.finish) continue;
    const key = call.function + "\0" + call.arg;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(call);
  }

  for (const [key, calls] of grouped) {
    const [functionName, arg] = key.split("\0");
    const entry = entries.find((item) => item.function === functionName && item.arg === arg);
    if (!entry) {
      bugs.push({
        function: functionName,
        reason: functionName + " earlyReturn(" + arg + ") is not finish() and is not on the allowlist",
      });
      continue;
    }
    used.add(entry);
    if (entry.count !== calls.length) {
      bugs.push({
        function: functionName,
        reason: functionName + " earlyReturn(" + arg + ") count is " + calls.length + ", allowlist expects " + entry.count,
      });
    }
    if (!entry.reason || !String(entry.reason).trim()) {
      bugs.push({ function: functionName, reason: functionName + " allowlist entry for " + arg + " needs a reason" });
    }
  }

  for (const entry of entries) {
    if (!used.has(entry)) {
      bugs.push({
        function: entry.function,
        reason: "unused allowlist entry " + entry.function + " earlyReturn(" + entry.arg + ")",
      });
    }
  }

  return bugs;
}

export function pipelinesFor(manifest, functionName) {
  return Object.entries(manifest.pipelines || {})
    .filter(([, functions]) => functions.includes(functionName))
    .map(([name]) => name);
}

export function stashWrites(source) {
  const ast = parseSource(source);
  const writes = new Set();
  walk(ast, null, (node) => {
    if (node.type !== "AssignmentExpression" || !node.left || node.left.type !== "MemberExpression") return;
    const object = node.left.object;
    if (!object || object.type !== "MemberExpression") return;
    if (!object.object || object.object.type !== "Identifier" || object.object.name !== "ctx") return;
    if (!object.property || object.property.type !== "Identifier" || object.property.name !== "stash") return;
    if (!node.left.computed && node.left.property && node.left.property.type === "Identifier") writes.add(node.left.property.name);
  });
  return [...writes].sort();
}

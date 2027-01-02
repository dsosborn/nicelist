import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const GOLD = new Set(["accentGold", "--color-accentGold"]);
const FOCUS = new Set(["focus", "--color-focus"]);

export type UsageHit = { file: string; line: number; text: string };

export function findGoldColorUses(file: string, source: string): UsageHit[] {
  if (file.endsWith(".css")) return findCssUses(file, source, "gold-color");
  return findScriptUses(file, source, "gold-color");
}

export function findFocusUses(file: string, source: string): UsageHit[] {
  if (file.endsWith(".css")) return findCssUses(file, source, "focus");
  return findScriptUses(file, source, "focus");
}

function findScriptUses(file: string, source: string, mode: "gold-color" | "focus") {
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const aliases = collectAliases(sourceFile);
  const hits: UsageHit[] = [];

  const visit = (node: ts.Node) => {
    if (mode === "focus" && referencesToken(node, FOCUS, aliases)) {
      hits.push(hit(file, sourceFile, node));
      return;
    }
    if (mode === "gold-color" && isColorProperty(node) && referencesToken(node, GOLD, aliases)) {
      hits.push(hit(file, sourceFile, node));
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return dedupe(hits);
}

function collectAliases(sourceFile: ts.SourceFile) {
  const aliases = new Map<string, Set<string>>();
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const tokens = tokenNamesIn(node.initializer, aliases);
      if (tokens.size) aliases.set(node.name.text, tokens);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return aliases;
}

function isColorProperty(node: ts.Node): node is ts.PropertyAssignment {
  if (!ts.isPropertyAssignment(node)) return false;
  const name = propertyName(node.name);
  return name === "color";
}

function referencesToken(node: ts.Node, tokens: Set<string>, aliases: Map<string, Set<string>>) {
  return tokenNamesIn(node, aliases).size > 0 && [...tokenNamesIn(node, aliases)].some((name) => tokens.has(name));
}

function tokenNamesIn(node: ts.Node, aliases: Map<string, Set<string>>, seen = new Set<string>()): Set<string> {
  const names = new Set<string>();
  const visit = (current: ts.Node) => {
    if (
      ts.isPropertyAccessExpression(current) &&
      ts.isIdentifier(current.name) &&
      ts.isIdentifier(current.expression) &&
      current.expression.text === "colors"
    ) {
      names.add(current.name.text);
    }
    if (ts.isElementAccessExpression(current) && current.argumentExpression && ts.isStringLiteral(current.argumentExpression)) {
      names.add(current.argumentExpression.text);
    }
    if (ts.isIdentifier(current) && aliases.has(current.text) && !seen.has(current.text)) {
      seen.add(current.text);
      for (const name of aliases.get(current.text) ?? []) names.add(name);
    }
    if (ts.isStringLiteral(current) || ts.isNoSubstitutionTemplateLiteral(current)) {
      if (current.text.includes("--color-accentGold")) names.add("--color-accentGold");
      if (current.text.includes("--color-focus") && !current.text.includes("--color-focusHalo")) {
        names.add("--color-focus");
      }
    }
    if (ts.isTemplateExpression(current)) {
      const text = current.getText();
      if (text.includes("--color-accentGold")) names.add("--color-accentGold");
      if (text.includes("--color-focus") && !text.includes("--color-focusHalo")) names.add("--color-focus");
    }
    ts.forEachChild(current, visit);
  };
  visit(node);
  return names;
}

function findCssUses(file: string, source: string, mode: "gold-color" | "focus") {
  const hits: UsageHit[] = [];
  for (const decl of cssDeclarations(source)) {
    const value = decl.value;
    const gold = value.includes("accentGold") || value.includes("--color-accentGold");
    const focus = /(^|[^-\w])focus([^-\w]|$)/.test(value) || value.includes("--color-focus") && !value.includes("--color-focusHalo");
    if (mode === "gold-color" && decl.property === "color" && gold) {
      hits.push({ file, line: decl.line, text: `${decl.property}: ${decl.value}` });
    }
    if (mode === "focus" && focus) {
      hits.push({ file, line: decl.line, text: `${decl.property}: ${decl.value}` });
    }
  }
  return hits;
}

function cssDeclarations(source: string) {
  const decls: { property: string; value: string; line: number }[] = [];
  const stripped = source.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "));
  let property = "";
  let value = "";
  let line = 1;
  let startLine = 1;
  let mode: "prop" | "value" | "other" = "other";

  for (let i = 0; i < stripped.length; i++) {
    const char = stripped[i];
    if (char === "\n") line++;
    if (mode === "other") {
      if (char === "{") mode = "prop";
      continue;
    }
    if (mode === "prop") {
      if (char === "}") {
        mode = "other";
        property = "";
        continue;
      }
      if (char === ":") {
        mode = "value";
        value = "";
        startLine = line;
        continue;
      }
      if (char === "{") {
        property = "";
        continue;
      }
      property += char;
      continue;
    }
    if (char === ";" || char === "}") {
      decls.push({ property: property.trim(), value: value.trim(), line: startLine });
      property = "";
      value = "";
      mode = char === "}" ? "other" : "prop";
      continue;
    }
    value += char;
  }
  return decls;
}

function propertyName(name: ts.PropertyName) {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
  return name.getText();
}

function hit(file: string, sourceFile: ts.SourceFile, node: ts.Node): UsageHit {
  const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  return { file, line: line + 1, text: node.getText(sourceFile).replace(/\s+/g, " ").trim() };
}

function dedupe(hits: UsageHit[]) {
  const seen = new Set<string>();
  return hits.filter((item) => {
    const key = `${item.file}:${item.line}:${item.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function readSource(file: string) {
  return fs.readFileSync(file, "utf8");
}

export function relativeHit(repoRoot: string, item: UsageHit) {
  return `${path.relative(repoRoot, item.file)}:${item.line}: ${item.text}`;
}

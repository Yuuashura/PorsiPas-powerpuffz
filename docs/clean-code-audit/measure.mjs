import { mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { join, relative, posix } from "node:path";
import { ESLint } from "eslint";

const output = process.argv[2];
if (!output) throw new Error("Berikan folder keluaran audit.");
mkdirSync(output, { recursive: true });
const allFiles = ["src", "shared", "server"].flatMap(root =>
  readdirSync(root, { recursive: true, withFileTypes: true }).filter(file => file.isFile())
    .map(file => join(file.parentPath, file.name).replaceAll("\\", "/"))).sort();
const sources = allFiles.filter(file => /\.tsx?$/.test(file));
const graph = new Map(sources.map(file => [file, new Set()]));
const functions = [];
const hooks = {};
const tokenWindows = new Map();
const functionTypes = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);
const branches = new Set(["IfStatement", "SwitchStatement", "ConditionalExpression", "TryStatement",
  "DoWhileStatement", "WhileStatement", "ForStatement", "ForInStatement", "ForOfStatement"]);

function inspect(context) {
  const file = relative(process.cwd(), context.filename).replaceAll("\\", "/");
  const records = new Map();
  const code = context.sourceCode;
  function visit(node) {
    const line = node.loc.start.line;
    if (functionTypes.has(node.type)) {
      const name = node.id?.name ?? node.parent.id?.name ?? node.parent.key?.name ?? "callback";
      let head = node;
      if (["Property", "MethodDefinition", "PropertyDefinition"].includes(node.parent.type)) {
        head = node.parent;
      } else if (node.type === "ArrowFunctionExpression") {
        head = code.getTokenBefore(node.body, token => token.value === "=>");
      }
      const record = { file, line, column: node.loc.start.column + 1, name, head: head.loc.start,
        lines: node.loc.end.line - line + 1, depth: 0, hooks: [], cc: 0 };
      records.set(node, record);
      functions.push(record);
    }
    if (branches.has(node.type) || node.type === "CallExpression") {
      const ancestors = code.getAncestors(node);
      const index = ancestors.findLastIndex(parent => records.has(parent));
      const owner = records.get(ancestors[index]);
      if (owner && branches.has(node.type)) {
        const depth = 1 + ancestors.slice(index + 1).filter(parent => branches.has(parent.type)).length;
        owner.depth = Math.max(owner.depth, depth);
      }
      const hook = node.callee?.name ?? node.callee?.property?.name;
      if (owner && /^use[A-Z]/.test(hook)) {
        owner.hooks.push(hook);
        hooks[hook] = (hooks[hook] ?? 0) + 1;
      }
    }
    const specifier = node.source?.value;
    if (typeof specifier !== "string" || !specifier.startsWith(".")) return;
    const target = posix.join(posix.dirname(file), specifier);
    const module = [target, target+".ts", target+".tsx", target+"/index.ts", target+"/index.tsx"].find(path => graph.has(path));
    if (module) graph.get(file).add(module);
  }
  return { "*": visit, "Program:exit"() {
    const tokens = code.ast.tokens;
    const values = tokens.map(token => token.value);
    for (let i = 0; i + 50 <= tokens.length; i++) {
      const key = values.slice(i, i + 50).join("\u0001");
      const locations = tokenWindows.get(key) ?? [];
      locations.push(file + ":" + tokens[i].loc.start.line);
      tokenWindows.set(key, locations);
    }
  } };
}

const eslint = new ESLint({ overrideConfig: {
  plugins: { audit: { rules: { inventory: { create: inspect } } } },
  rules: { "audit/inventory": "warn", complexity: ["warn", 0] },
} });
for (const result of await eslint.lintFiles(sources)) {
  const file = relative(process.cwd(), result.filePath).replaceAll("\\", "/");
  const entries = functions.filter(fn => fn.file === file);
  for (const issue of result.messages) {
    if (issue.ruleId !== "complexity") throw new Error(file + " " + issue.message);
    const entry = entries.find(fn => fn.head.line === issue.line && fn.head.column + 1 === issue.column);
    if (!entry || entry.cc) throw new Error(file + " " + issue.line + ":" + issue.column + " " + issue.message);
    entry.cc = Number(issue.message.match(/complexity of (\d+)/)[1]);
  }
}
if (functions.some(fn => !fn.cc)) throw new Error("Ada fungsi yang belum diukur");
const cycles = [];
const visited = new Set();
function walk(file, path) {
  if (path.includes(file)) cycles.push([...path.slice(path.indexOf(file)), file]);
  if (visited.has(file)) return;
  visited.add(file);
  for (const target of graph.get(file)) walk(target, [...path, file]);
}
for (const file of sources) walk(file, []);
functions.sort((a,b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column);
const duplicates = [...tokenWindows.values()].filter(group => group.length > 1);
const edges = [...graph].flatMap(([file, targets]) => [...targets].map(target => file + "," + target));
const summary = {
  files: allFiles.length, sources: sources.length, functions: functions.length, hooks,
  maxCC: Math.max(...functions.map(fn => fn.cc)), ccOver10: functions.filter(fn => fn.cc > 10).length,
  maxDepth: Math.max(...functions.map(fn => fn.depth)),
  depthOver3: functions.filter(fn => fn.depth > 3).length,
  components80plus: functions.filter(fn => /^[A-Z]/.test(fn.name) && fn.file.endsWith(".tsx") && fn.lines >= 80).length,
  edges: edges.length, cycles, duplicateWindows: duplicates.length,
  tokenWindows: tokenWindows.size,
};
function save(name, lines) {
  writeFileSync(join(output, name), lines.join("\n")+"\n");
}
save("functions.csv", ["file,line,column,name,lines,cc,depth,hooks", ...functions.map(fn =>
  [fn.file, fn.line, fn.column, fn.name, fn.lines, fn.cc, fn.depth, fn.hooks.join(" ")].join(","))]);
save("imports.csv", ["from,to", ...edges]);
save("duplicates.txt", [...new Set(duplicates.map(group => group.join(" | ")))]);
save("summary.json", [JSON.stringify(summary, null, 2)]);
console.log(summary);
console.table(functions.sort((a,b) => b.cc-a.cc).slice(0,35).map(({file,line,name,lines,cc,depth}) =>
  ({file:posix.basename(file),line,name,lines,cc,depth})));

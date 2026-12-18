import { realpath, readdir, readFile, lstat } from "node:fs/promises";
import { resolve, relative, sep, isAbsolute, basename } from "node:path";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const root = resolve(import.meta.dirname, "../..");
const excluded = new Set([
  ".git",
  "node_modules",
  ".local",
  "dist",
  "coverage",
  "test-results",
  "playwright-report",
]);
const blocked = (path: string) =>
  isAbsolute(path) ||
  path.split(sep).some((p) => p === ".." || excluded.has(p.toLowerCase()));
type Finding = { file: string; line: number; rule: string };
const secret =
  /(?<![\w-])\b(?:[\w]*(?:secret|api[_-]?key|password|access[_-]?token|private[_-]?key|auth[_-]?token|secret_access_key))["']?\s*[:=]\s*["'][^"'\s]{6,}["']|(?:AKIA[A-Z0-9]{16}|AIza[\w-]{35}|gh[pousr]_[\w]{20,}|sk-[\w-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)|mongodb(?:\+srv)?:\/\/[^/\s]+:[^/\s]+@/i;
// Unquoted dotenv and shell assignments. Ignore empty entries and variable references.
const literal =
  /^\s*(?:export\s+)?[\w-]*(?:secret|api[_-]?key|password|access[_-]?token|private[_-]?key|auth[_-]?token|secret_access_key)\s*=\s*[\w+/.=-]{6,}\s*(?:#.*)?$/i;
const dead = /\b[\w-]+\.herokuapp\.com\b/i;

function buttons(text: string, report: (line: number, rule: string) => void) {
  const source = ts.createSourceFile(
    "input.tsx",
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      const attrs = new Map(
        node.attributes.properties
          .filter(ts.isJsxAttribute)
          .map((a) => [
            a.name.getText(source),
            a.initializer?.getText(source) ?? "true",
          ]),
      );
      const issue = (rule: string) =>
        report(
          source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
          rule,
        );
      const named = (value?: string) =>
        Boolean(value && !/^["'{\s]*(?:undefined|null)?[\s"'}]*$/.test(value));
      const role = attrs.get("role")?.replace(/["']/g, "");
      if (
        ["div", "span", "p", "li", "section", "img", "a"].includes(tag) &&
        (attrs.has("onClick") || attrs.has("onclick") || role === "button") &&
        !(tag === "a" && attrs.has("href"))
      )
        issue("use-native-button");
      if (tag === "button" || role === "button") {
        const visible =
          ts.isJsxElement(node.parent) &&
          node.parent.children.some((child) =>
            ts.isJsxText(child)
              ? child.text.trim().length > 0
              : ts.isJsxExpression(child)
                ? named(child.getText(source))
                : ts.isJsxElement(child) &&
                  child.openingElement.tagName.getText(source) !== "svg" &&
                  child.children.some(
                    (c) =>
                      (ts.isJsxText(c) && c.text.trim()) ||
                      (ts.isJsxExpression(c) && named(c.getText(source))),
                  ),
          );
        if (
          !named(attrs.get("aria-label")) &&
          !named(attrs.get("aria-labelledby")) &&
          !visible
        )
          issue("missing-accessible-name");
        if (
          attrs.has("aria-pressed") &&
          !/^(?:["'](?:true|false|mixed)["']|\{.+\})$/.test(
            attrs.get("aria-pressed")!,
          )
        )
          issue("invalid-pressed");
        if (
          attrs.get("aria-hidden")?.includes("true") ||
          (tag === "button" && role && role !== "button")
        )
          issue("check-button-role");
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
function ignored(path: string) {
  try {
    execFileSync("git", ["check-ignore", "-q", "--", path], {
      cwd: root,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

export async function scan(dir: string, env: boolean) {
  const findings: Finding[] = [];
  let scanned = 0;
  async function walk(path: string) {
    const file = relative(root, path);
    if (blocked(file) || blocked(relative(root, await realpath(path))))
      throw Error("Outside project");
    const info = await lstat(path);
    if (info.isSymbolicLink()) throw Error("Link blocked");
    if (info.isDirectory()) {
      if (env && path === root && !ignored(".env"))
        findings.push({ file: ".gitignore", line: 1, rule: "unprotected-env" });
      for (const item of await readdir(path, { withFileTypes: true })) {
        if (
          excluded.has(item.name.toLowerCase()) ||
          item.isSymbolicLink() ||
          item.name === "fixtures"
        )
          continue;
        await walk(resolve(path, item.name));
      }
      return;
    }
    if (!info.isFile() || info.nlink > 1) throw Error("Unsupported file");
    const name = basename(path);
    const report = (line: number, rule: string) =>
      findings.push({ file: file.split(sep).join("/"), line, rule });
    if (/^\.env(?:\.|$)/i.test(name) && name !== ".env.example") {
      if (env && !ignored(file)) report(1, "unprotected-env");
      return;
    }
    if (
      !/\.(?:[cm]?[jt]sx?|html|json|ya?ml|example|txt|md|css)$/i.test(name) ||
      name === "package-lock.json"
    )
      return;
    if (info.size > 2_000_000) throw Error("File too large");
    scanned++;
    const text = await readFile(path, "utf8");
    if (env)
      text.split(/\r?\n/).forEach((line, i) => {
        if (secret.test(line) || literal.test(line))
          report(i + 1, "possible-secret");
        if (dead.test(line)) report(i + 1, "retired-host");
      });
    else if (/\.(?:[jt]sx?|html)$/i.test(name)) buttons(text, report);
  }
  const start = resolve(root, dir);
  if (blocked(relative(root, start))) throw Error("Invalid scope");
  await walk(start);
  return { scanned, findings };
}

/**
 * Post-build guard: refuse any regex lookbehind (`(?<=…)` or `(?<!…)`) in emitted JS under
 * `dist/`, including string/template patterns intended for `new RegExp` and embedded browser
 * scripts (shell runtimes, check page, conformance harness, vendored libraries).
 *
 * Safari / iOS before 16.4 cannot parse regex lookbehind: a literal lookbehind is a SyntaxError
 * for the whole module, and a string lookbehind throws when compiled by `new RegExp`.
 *
 *   node scripts/check-no-lookbehind.ts [dist-dir]
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseSync } from "rolldown/utils";

export type LookbehindKind = "regex-literal" | "string-literal" | "template-literal";

export interface LookbehindFinding {
  readonly file: string;
  readonly line: number;
  readonly kind: LookbehindKind;
  readonly text: string;
}

export interface DistCheckResult {
  readonly filesChecked: number;
  readonly embeddedChecked: number;
  readonly findings: readonly LookbehindFinding[];
}

interface AstNode {
  readonly type: string;
  readonly start: number;
  readonly [key: string]: unknown;
}

const isNode = (value: unknown): value is AstNode =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { type?: unknown }).type === "string" &&
  typeof (value as { start?: unknown }).start === "number";

/**
 * Index of the first lookbehind group opener (`(?<=` or `(?<!`) in a regex pattern source, or -1.
 * Escapes (`\(?<=`) and character classes (`[(?<=]`) are skipped; named groups (`(?<name>…)`) and
 * lookaheads (`(?=…)`, `(?!…)`) return -1.
 */
export function findLookbehind(pattern: string): number {
  let inClass = false;
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i];
    if (char === "\\") {
      i += 1;
    } else if (inClass) {
      if (char === "]") {
        inClass = false;
      }
    } else if (char === "[") {
      inClass = true;
    } else if (
      char === "(" &&
      pattern[i + 1] === "?" &&
      pattern[i + 2] === "<" &&
      (pattern[i + 3] === "=" || pattern[i + 3] === "!")
    ) {
      return i;
    }
  }
  return -1;
}

function excerpt(text: string): string {
  const flat = text.replaceAll(/\s+/gu, " ").trim();
  return flat.length > 120 ? `${flat.slice(0, 117)}...` : flat;
}

function lineAt(code: string, offset: number): number {
  if (offset <= 0) {
    return 1;
  }
  let line = 1;
  for (let i = 0; i < offset && i < code.length; i += 1) {
    if (code.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

/**
 * Scan one JavaScript file or bundle for regex lookbehinds in regex literals, string literals,
 * and template literals.
 */
export function scanSourceForLookbehind(
  code: string,
  file: string,
  sourceType: "module" | "script" = "module",
): LookbehindFinding[] {
  const parsed = parseSync(file, code, { lang: "js", sourceType });
  if (parsed.errors.length > 0) {
    throw new Error(`${file}: failed to parse: ${parsed.errors[0]?.message ?? "unknown error"}`);
  }
  const findings: LookbehindFinding[] = [];
  const add = (node: AstNode, kind: LookbehindKind, text: string) => {
    findings.push({
      file,
      line: lineAt(code, node.start),
      kind,
      text: excerpt(text),
    });
  };
  const visit = (node: unknown, raw: boolean): void => {
    if (Array.isArray(node)) {
      for (const child of node) {
        visit(child, raw);
      }
      return;
    }
    if (!isNode(node)) {
      return;
    }
    if (node.type === "Literal") {
      const regex = node.regex as { pattern?: unknown; flags?: unknown } | undefined;
      if (regex !== undefined && typeof regex.pattern === "string") {
        if (findLookbehind(regex.pattern) >= 0) {
          const flags = typeof regex.flags === "string" ? regex.flags : "";
          add(node, "regex-literal", `/${regex.pattern}/${flags}`);
        }
      } else if (typeof node.value === "string" && findLookbehind(node.value) >= 0) {
        add(node, "string-literal", node.value);
      }
      return;
    }
    if (node.type === "TemplateElement") {
      const value = node.value as { raw?: unknown; cooked?: unknown } | undefined;
      const text = raw ? value?.raw : value?.cooked;
      if (typeof text === "string" && findLookbehind(text) >= 0) {
        add(node, "template-literal", text);
      }
      return;
    }
    for (const [key, child] of Object.entries(node)) {
      if (key === "type" || key === "start" || key === "end") {
        continue;
      }
      const childRaw =
        node.type === "TaggedTemplateExpression"
          ? key === "quasi"
          : node.type === "TemplateLiteral"
            ? raw
            : false;
      visit(child, childRaw);
    }
  };
  visit(parsed.program, false);
  return findings;
}

async function listJsFiles(dir: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listJsFiles(full)));
    } else if (entry.isFile() && /\.m?js$/u.test(entry.name)) {
      files.push(full);
    }
  }
  return files.sort();
}

const REQUIRED_EMBEDDED_MODULES = [
  "check/page-source.js",
  "conformance/harness-source.js",
  "libraries/files.generated.js",
] as const;

const REQUIRED_SHELL_RUNTIMES = [
  "shell/runtime.js:SHELL_RUNTIME",
  "shell/annotate.js:ANNOTATE_RUNTIME",
  "shell/find.js:FIND_RUNTIME",
  "shell/links.js:LINKS_RUNTIME",
  "shell/use.js:USE_RUNTIME",
  "shell/legacy.js:LEGACY_GLOBALS_RUNTIME",
] as const;

/**
 * Scan every emitted JS file under `distDir` plus embedded browser scripts (the check page,
 * conformance harness, vendored libraries, and in-frame shell runtimes) parsed as scripts.
 */
export async function checkDistDir(
  distDir: string,
  options: { readonly requireEmbedded?: boolean } = {},
): Promise<DistCheckResult> {
  const root = resolve(distDir);
  const files = await listJsFiles(root);
  if (files.length === 0) {
    throw new Error(`no JS files found under ${root}`);
  }
  const findings: LookbehindFinding[] = [];
  const relativeFiles = new Set<string>();
  for (const file of files) {
    const rel = relative(root, file).replaceAll("\\", "/");
    relativeFiles.add(rel);
    const code = await readFile(file, "utf8");
    findings.push(...scanSourceForLookbehind(code, rel, "module"));
  }

  let embeddedChecked = 0;
  const seenEmbeddedModules = new Set<string>();
  const seenShellRuntimes = new Set<string>();

  for (const rel of ["check/page-source.js", "conformance/harness-source.js"] as const) {
    if (!relativeFiles.has(rel)) {
      continue;
    }
    const mod = (await import(pathToFileURL(join(root, rel)).href)) as { default?: unknown };
    if (typeof mod.default !== "string") {
      throw new Error(`${rel}: expected default string export`);
    }
    seenEmbeddedModules.add(rel);
    embeddedChecked += 1;
    findings.push(...scanSourceForLookbehind(mod.default, `${rel} (embedded)`, "script"));
  }

  if (relativeFiles.has("libraries/files.generated.js")) {
    const mod = (await import(pathToFileURL(join(root, "libraries/files.generated.js")).href)) as {
      LIBRARY_FILES?: Record<string, unknown>;
    };
    const entries = Object.entries(mod.LIBRARY_FILES ?? {});
    if (entries.length === 0) {
      throw new Error("libraries/files.generated.js: expected non-empty LIBRARY_FILES export");
    }
    seenEmbeddedModules.add("libraries/files.generated.js");
    for (const [name, content] of entries) {
      if (name.endsWith(".js") && typeof content === "string") {
        embeddedChecked += 1;
        findings.push(
          ...scanSourceForLookbehind(content, `libraries/files.generated.js:${name}`, "script"),
        );
      }
    }
  }

  for (const rel of relativeFiles) {
    if (!rel.startsWith("shell/") || !rel.endsWith(".js")) {
      continue;
    }
    const mod = (await import(pathToFileURL(join(root, rel)).href)) as Record<string, unknown>;
    for (const [exportName, value] of Object.entries(mod)) {
      if (exportName.endsWith("_RUNTIME") && typeof value === "string") {
        seenShellRuntimes.add(`${rel}:${exportName}`);
        embeddedChecked += 1;
        findings.push(...scanSourceForLookbehind(value, `${rel}:${exportName}`, "script"));
      }
    }
  }

  if (options.requireEmbedded === true) {
    for (const req of REQUIRED_EMBEDDED_MODULES) {
      if (!seenEmbeddedModules.has(req)) {
        throw new Error(`expected embedded script module not found in dist: ${req}`);
      }
    }
    for (const req of REQUIRED_SHELL_RUNTIMES) {
      if (!seenShellRuntimes.has(req)) {
        throw new Error(`expected shell runtime export not found in dist: ${req}`);
      }
    }
  }

  return { filesChecked: files.length, embeddedChecked, findings };
}

async function main(): Promise<void> {
  const distDir = resolve(process.argv[2] ?? fileURLToPath(new URL("../dist/", import.meta.url)));
  const result = await checkDistDir(distDir, { requireEmbedded: true });
  if (result.findings.length > 0) {
    process.stderr.write(
      `check-no-lookbehind: found ${result.findings.length} lookbehind construct(s) in built output (breaks Safari / iOS < 16.4):\n`,
    );
    for (const finding of result.findings) {
      process.stderr.write(
        `  ${finding.file}:${finding.line} [${finding.kind}]: ${finding.text}\n`,
      );
    }
    process.exit(1);
  }
  process.stdout.write(
    `check-no-lookbehind: ${result.filesChecked} dist JS files and ${result.embeddedChecked} embedded scripts contain no regex lookbehind.\n`,
  );
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await main();
}

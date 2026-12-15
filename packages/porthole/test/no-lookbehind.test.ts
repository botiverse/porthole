import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  checkDistDir,
  findLookbehind,
  scanSourceForLookbehind,
} from "../scripts/check-no-lookbehind.ts";

describe("findLookbehind", () => {
  test("finds positive and negative lookbehinds", () => {
    expect(findLookbehind("(?<=a)b")).toBe(0);
    expect(findLookbehind("x(?<!y)z")).toBe(1);
    expect(findLookbehind("foo|(?:bar)(?<=\\p{L})")).toBe(11);
  });

  test("ignores escapes, character classes, lookaheads, and named groups", () => {
    expect(findLookbehind("\\(?<=a)")).toBe(-1);
    expect(findLookbehind("[(?<=]")).toBe(-1);
    expect(findLookbehind("[(?<!]a")).toBe(-1);
    expect(findLookbehind("(?=a)(?!b)(?<name>c)")).toBe(-1);
    expect(findLookbehind("plain text")).toBe(-1);
  });
});

describe("scanSourceForLookbehind", () => {
  test("accepts clean JS including lookaheads and named capture groups", () => {
    const code = `
      const a = /(?=foo)(?!bar)(?<word>\\w+)/u;
      const b = new RegExp("(?=x)(?<id>[a-z]+)", "gu");
      const c = String.raw\`(?=lookahead)\`;
      export { a, b, c };
    `;
    expect(scanSourceForLookbehind(code, "clean.js")).toEqual([]);
  });

  test("catches regex literals, string literals, and template literals with lookbehind", () => {
    const code = [
      "export const a = /(?<=x)y/u;",
      'export const b = new RegExp("(?<!x)y", "u");',
      "export const c = `foo(?<=bar)`;",
      "export const d = String.raw`(?<!\\d)x`;",
    ].join("\n");
    const findings = scanSourceForLookbehind(code, "bad.js");
    expect(findings.map((f) => ({ line: f.line, kind: f.kind }))).toEqual([
      { line: 1, kind: "regex-literal" },
      { line: 2, kind: "string-literal" },
      { line: 3, kind: "template-literal" },
      { line: 4, kind: "template-literal" },
    ]);
  });

  test("ignores lookbehind text inside comments", () => {
    const code = "// previously used (?<=a)b and (?<!c)d\nexport const ok = 1;\n";
    expect(scanSourceForLookbehind(code, "comment.js")).toEqual([]);
  });
});

describe("checkDistDir", () => {
  test("scans dist files and embedded scripts, catching lookbehinds even after an unclosed '[' in an embedded string", async () => {
    const dir = await mkdtemp(join(tmpdir(), "porthole-lookbehind-"));
    try {
      await mkdir(join(dir, "check"), { recursive: true });
      await writeFile(join(dir, "index.js"), "export const ok = /(?=a)b/u;\n");
      // An unclosed `[` in a string literal inside the embedded script would mask a naive
      // pattern scan on the outer JSON string, so parsing the embedded script as JS is required.
      const embedded = 'const bracket = "["; const re = /(?<=a)b/u; void bracket; void re;';
      await writeFile(
        join(dir, "check/page-source.js"),
        `const source = ${JSON.stringify(embedded)};\nexport default source;\n`,
      );

      const result = await checkDistDir(dir);
      expect(result.filesChecked).toBe(2);
      expect(result.embeddedChecked).toBe(1);
      expect(result.findings).toEqual([
        expect.objectContaining({
          file: "check/page-source.js (embedded)",
          kind: "regex-literal",
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test("scans shell/*_RUNTIME exports and enforces requireEmbedded", async () => {
    const dir = await mkdtemp(join(tmpdir(), "porthole-lookbehind-shell-"));
    try {
      await mkdir(join(dir, "shell"), { recursive: true });
      const runtime = 'const s = "["; const r = /(?<!x)y/u; void s; void r;';
      await writeFile(
        join(dir, "shell/runtime.js"),
        `export const SHELL_RUNTIME = ${JSON.stringify(runtime)};\n`,
      );

      const result = await checkDistDir(dir);
      expect(result.embeddedChecked).toBe(1);
      expect(result.findings).toEqual([
        expect.objectContaining({
          file: "shell/runtime.js:SHELL_RUNTIME",
          kind: "regex-literal",
        }),
      ]);

      await expect(checkDistDir(dir, { requireEmbedded: true })).rejects.toThrow(
        /expected embedded script module not found/u,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

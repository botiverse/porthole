import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve as resolvePath } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  admitFiles,
  checkFileSet,
  fileLimits,
  filePathProblem,
  FILE_SET_DIRECTIVES,
  fileSetCspDirectives,
  fileSetDirectives,
  fileTypeOf,
  lintFiles,
  lookupFile,
  presets,
  requestFilePath,
} from "../src/index.ts";
import { compile } from "../src/compile/compile.ts";
import { addressWithoutQuery, withoutSealedAddresses } from "../src/bridge/navigation.ts";
import { createHost, PAGES_PER_SECOND } from "../src/host/create-host.ts";
import { LATE_NOTICE_MS, PAGE_OF_SET_MS } from "../src/host/pages-of-set.ts";
import type { PlatformHost } from "../src/platform/types.ts";
import type { PortholeConfig } from "../src/config/schema.ts";
import type { InstanceRef } from "../src/isolation/types.ts";
import {
  createContentHost,
  createServer,
  prefixedName,
  versionBase,
  versionedAddress,
  type StoredFiles,
} from "../src/server/index.ts";

/**
 * A version made of files (P081-P084): the path rules, the type table, the CSP for a set's own
 * files, and serving: in frames by the sealed access in the path, on tabs under the version's own
 * address; headers, ETags, ranges, 404s and traversal.
 */

const sha = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex");

/** A store of file sets by `id@version`, each file's text or bytes. */
function fileStore(sets: Record<string, Record<string, string | Uint8Array>>, spa = false) {
  const reads: string[] = [];
  return {
    reads,
    get: (id: string, version: string): Promise<StoredFiles | null> => {
      const set = sets[`${id}@${version}`];
      if (set === undefined) {
        return Promise.resolve(null);
      }
      const bytes = (each: string | Uint8Array) =>
        typeof each === "string" ? new TextEncoder().encode(each) : each;
      return Promise.resolve({
        files: Object.fromEntries(
          Object.entries(set).map(([path, body]) => [
            path,
            { size: bytes(body).byteLength, sha256: sha(bytes(body)), type: "text/html" },
          ]),
        ),
        spa,
        read: (path: string) => {
          reads.push(path);
          const body = set[path];
          return Promise.resolve(body === undefined ? null : bytes(body));
        },
      });
    },
  };
}

const PAGE = (version: string) =>
  `<!doctype html><html><head><link rel="stylesheet" href="./style.css"><script type="module" src="./assets/app.js"></script></head><body><main id="v">version ${version}</main><a href="about">about</a></body></html>`;

const SET = (version: string): Record<string, string | Uint8Array> => ({
  "index.html": PAGE(version),
  "about.html": `<!doctype html><title>About</title><p>about ${version}</p>`,
  "style.css": `main { color: rgb(${version}, 0, 0); }`,
  "assets/app.js": `document.body.dataset.v = "${version}";`,
  "data.json": `{"version":"${version}"}`,
  "notes.txt": "<script>alert(1)</script>",
  "logo.svg": `<svg xmlns="http://www.w3.org/2000/svg"><script>parent.x=1</script></svg>`,
  "media/clip.bin": new Uint8Array(Array.from({ length: 100 }, (_, index) => index)),
  "media/clip.mp4": new Uint8Array(Array.from({ length: 100 }, (_, index) => index)),
  "docs/index.html": "<!doctype html><title>Docs</title>",
  "docs/404.html": "<!doctype html><title>Docs 404</title><p>no such doc</p>",
  "404.html": "<!doctype html><title>404</title><p>nothing here</p>",
});

const HOST = "https://app.example.com";
const DOMAIN = "example-usercontent.com";
const CONTENT = `https://*.${DOMAIN}`;
const secret = new Uint8Array(32).fill(9);

function frames(
  store = fileStore({ "site@1": SET("1"), "site@2": SET("2") }),
  artifact: PortholeConfig = presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] }),
) {
  const checks: string[] = [];
  const revoked = new Set<string>();
  const server = createServer({
    content: { domain: DOMAIN, scheme: "https" },
    secret,
    hostOrigins: [HOST],
    configs: { artifact },
    artifacts: store,
    authorize: {
      check: ({ subject, request }) => {
        checks.push(new URL(request.url).pathname);
        return subject !== undefined && revoked.has(subject)
          ? { allow: false, code: "revoked" }
          : { allow: true };
      },
    },
  });
  return { server, store, checks, revoked };
}

const site = (version: string, scope = "site-scope"): InstanceRef => ({
  scope,
  document: { kind: "artifact", id: "site", version },
});

const req = (url: string, headers: Record<string, string> = {}, method = "GET") =>
  new Request(url, { method, headers: { "sec-fetch-dest": "iframe", ...headers } });

/** Opens a version in a frame: the ticket's answer, and the base its files are under. */
async function framed(
  app: ReturnType<typeof frames>,
  instance: InstanceRef,
  grant: { viewer: string; subject?: string } = { viewer: "ada", subject: "share-1" },
) {
  const location = await app.server.issue(instance, grant);
  const answer = await app.server.handle(
    req(location.url, { "sec-fetch-dest": "iframe", "sec-fetch-mode": "navigate" }),
  );
  if (answer === null) {
    throw new Error("nothing answered");
  }
  // The entry comes in the ticket's answer; its shell moves the frame to its files' address.
  const html = await answer.clone().text();
  const base =
    /"files":\{"base":"[^"]+","address":"([^"]+)","expires":\d+,"set":\{[^}]*\}\}/u.exec(
      html,
    )?.[1] ?? "";
  return { location, answer, base, html };
}

const fetchAt = async (
  app: ReturnType<typeof frames>,
  url: string,
  headers: Record<string, string> = {},
  method = "GET",
): Promise<Response> => {
  const answer = await app.server.handle(req(url, headers, method));
  if (answer === null) {
    throw new Error(`nothing answered ${url}`);
  }
  return answer;
};

const navigate = { "sec-fetch-dest": "iframe", "sec-fetch-mode": "navigate" };
const subresource = (dest: string) => ({ "sec-fetch-dest": dest, "sec-fetch-mode": "no-cors" });

afterEach(() => {
  vi.useRealTimers();
});

/** A served display's door that says `open` at once (P125): these cases are about its frame. */
const openingDoor: NonNullable<PlatformHost["createDoor"]> = () => ({
  transport: {
    send: () => {},
    listen: (listener) => {
      void Promise.resolve().then(() =>
        listener({
          jsonrpc: "2.0",
          method: "porthole/notifications/frame-status",
          params: { state: "open" },
        }),
      );
      return () => {};
    },
    close: () => {},
  },
  element: null,
  onLoad: () => () => {},
  destroy: () => {},
});

describe("published paths (P081)", () => {
  it("takes canonical relative paths, case-sensitive", () => {
    for (const path of [
      "index.html",
      "assets/index-Dc-CZvvv.js",
      "a b/c d.png",
      "Über/ß.txt",
      "x".repeat(255),
    ]) {
      expect(filePathProblem(path), path).toBeNull();
    }
  });

  it("refuses what isn't canonical, or could mean something else on the way", () => {
    for (const path of [
      "",
      "/index.html",
      "dir/",
      "a//b",
      "./a",
      "a/./b",
      "../a",
      "a/../b",
      "a\\b",
      "a%2fb",
      "%2e%2e/x",
      "a?b",
      "a#b",
      "a\u0000b",
      "a\u001fb",
      "a\u007fb",
      "a\u0085b",
      "a\u2028b",
      "a\u2029b",
      "Café.txt",
      " a.txt",
      "a /b",
      "__porthole/x.js",
      "x".repeat(256),
      `${"a/".repeat(300)}b`,
    ]) {
      expect(filePathProblem(path), JSON.stringify(path)).not.toBeNull();
    }
    expect(filePathProblem(42)).not.toBeNull();
  });

  it("checks a version: collisions by case, a file that is a directory, the entry, the limits", () => {
    const ok = checkFileSet({ "index.html": { size: 10 }, "a/b.js": { size: 5 } });
    expect(ok).toEqual([]);
    const codes = (problems: ReturnType<typeof checkFileSet>) => problems.map((each) => each.code);
    expect(
      codes(
        checkFileSet({ "index.html": { size: 1 }, "A.png": { size: 1 }, "a.png": { size: 1 } }),
      ),
    ).toEqual(["collision"]);
    expect(
      codes(checkFileSet({ "index.html": { size: 1 }, a: { size: 1 }, "a/b": { size: 1 } })),
    ).toEqual(["collision"]);
    expect(codes(checkFileSet({ "main.html": { size: 1 } }))).toEqual(["entry"]);
    expect(checkFileSet({ "main.html": { size: 1 } }, { entry: "main.html" })).toEqual([]);
    // The entry must be a page (P125, P124-2): a set opening at a non-page is refused.
    expect(codes(checkFileSet({ "note.txt": { size: 1 } }, { entry: "note.txt" }))).toEqual([
      "entry",
    ]);
    expect(
      codes(
        checkFileSet({ "index.html": { size: 1 }, "pic.svg": { size: 1 } }, { entry: "pic.svg" }),
      ),
    ).toEqual(["entry"]);
    expect(checkFileSet({ "page.htm": { size: 1 } }, { entry: "page.htm" })).toEqual([]);
    expect(codes(checkFileSet({ "index.html": { size: 1 }, "../x": { size: 1 } }))).toEqual([
      "path",
    ]);
    const limits = { maxFiles: 2, maxFileBytes: 10, maxVersionBytes: 15 };
    expect(
      codes(
        checkFileSet(
          { "index.html": { size: 9 }, "a.js": { size: 11 }, "b.js": { size: 1 } },
          { limits },
        ),
      ),
    ).toEqual(["count", "size", "total"]);
    expect(fileLimits()).toEqual({
      maxFiles: 1000,
      maxFileBytes: 25 * 1024 * 1024,
      maxVersionBytes: 100 * 1024 * 1024,
    });
    expect(fileLimits({ maxFiles: 5 }).maxFiles).toBe(5);
  });
});

describe("a request's path (P081)", () => {
  it("decodes once and refuses what decodes into a separator, an escape or a dot segment", () => {
    expect(requestFilePath("assets/app.js")).toBe("assets/app.js");
    expect(requestFilePath("a%20b/c.png")).toBe("a b/c.png");
    expect(requestFilePath("")).toBe("");
    expect(requestFilePath("docs/")).toBe("docs/");
    for (const raw of [
      "..%2fx",
      "%2e%2e%2fx",
      "%252e%252e/x",
      "a%5cb",
      "a%00b",
      "a//b",
      "%2e",
      "%2E%2E",
      "%zz",
      "a%3fb",
      "a%23b",
      "a%C2%85b",
      "a%E2%80%A8b",
      "a%E2%80%A9b",
    ]) {
      expect(requestFilePath(raw), raw).toBeNull();
    }
  });

  it("finds files as static hosts do: dir/ is its index, name is name.html, nearest 404.html", () => {
    const files = new Set([
      "index.html",
      "about.html",
      "docs/index.html",
      "docs/404.html",
      "404.html",
      "app.js",
    ]);
    const has = (path: string) => files.has(path);
    const nav = { navigation: true };
    expect(lookupFile(has, "", nav)).toEqual({ kind: "file", path: "index.html", status: 200 });
    expect(lookupFile(has, "about", nav)).toEqual({
      kind: "file",
      path: "about.html",
      status: 200,
    });
    expect(lookupFile(has, "about/", nav)).toEqual({ kind: "redirect", to: "about" });
    expect(lookupFile(has, "docs", nav)).toEqual({ kind: "redirect", to: "docs/" });
    expect(lookupFile(has, "docs/", nav)).toEqual({
      kind: "file",
      path: "docs/index.html",
      status: 200,
    });
    expect(lookupFile(has, "docs/x/y", nav)).toEqual({
      kind: "file",
      path: "docs/404.html",
      status: 404,
    });
    expect(lookupFile(has, "nope", nav)).toEqual({ kind: "file", path: "404.html", status: 404 });
    expect(lookupFile(has, "nope.js", { navigation: false })).toEqual({ kind: "none" });
    expect(lookupFile(has, "route/a", { navigation: true, spa: true })).toEqual({
      kind: "file",
      path: "index.html",
      status: 200,
    });
    expect(lookupFile(has, "route/a.js", { navigation: false, spa: true })).toEqual({
      kind: "none",
    });
    expect(lookupFile(has, "x", { navigation: true, entry: "app/main.html" })).toEqual({
      kind: "file",
      path: "404.html",
      status: 404,
    });
    expect(
      lookupFile((path) => path === "app/main.html", "", {
        navigation: true,
        entry: "app/main.html",
      }),
    ).toEqual({ kind: "redirect", to: "app/main.html" });
    expect(lookupFile(() => false, "x", nav)).toEqual({ kind: "none" });
  });
});

describe("types (P081)", () => {
  it("come from Porthole's table by extension, never the uploader's", () => {
    expect(fileTypeOf("index.html")).toEqual({ type: "text/html; charset=utf-8", role: "page" });
    expect(fileTypeOf("A.HTM").role).toBe("page");
    expect(fileTypeOf("assets/x.mjs")).toEqual({
      type: "text/javascript; charset=utf-8",
      role: "script",
    });
    expect(fileTypeOf("notes.txt")).toEqual({ type: "text/plain; charset=utf-8", role: "file" });
    expect(fileTypeOf("logo.svg")).toEqual({ type: "image/svg+xml", role: "file" });
    expect(fileTypeOf("x.wasm").type).toBe("application/wasm");
    for (const path of ["x.exe", "x", ".html", "x.xhtml", "x.php", "x.toString", "x.__proto__"]) {
      expect(fileTypeOf(path), path).toEqual({ type: "application/octet-stream", role: "file" });
    }
  });
});

describe("the CSP of a set's page (P082)", () => {
  it("opens the version's own path for what loads, never 'self', and nothing else", () => {
    const config = presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] });
    const source = `https://a.${DOMAIN}/v/3/`;
    const directives = new Map(
      fileSetCspDirectives(compile(config).cspDirectives, source).map(([name, ...sources]) => [
        name,
        sources,
      ]),
    );
    for (const name of [
      "script-src",
      "style-src",
      "font-src",
      "img-src",
      "media-src",
      "connect-src",
      "worker-src",
    ]) {
      expect(directives.get(name), name).toContain(source);
      expect(directives.get(name), name).not.toContain("'none'");
    }
    for (const [name, sources] of directives) {
      expect(sources, name).not.toContain("'self'");
    }
    expect(directives.get("frame-src")).toEqual(["'none'"]);
    expect(directives.get("object-src")).toEqual(["'none'"]);
    expect(directives.get("base-uri")).toEqual(["'none'"]);
    expect(directives.get("form-action")).toEqual(["'none'"]);
    expect(directives.get("default-src")).toEqual(["'none'"]);
    // The config's own CSP is unchanged: opaque frames and single pages keep P022 whole.
    expect(compile(config).csp).not.toContain(DOMAIN);
  });
});

describe("a page's own frames in its CSP (P128)", () => {
  const source = `https://a.${DOMAIN}/v/3/`;
  const directivesOf = (config: PortholeConfig) =>
    new Map(
      fileSetCspDirectives(compile(config).cspDirectives, source, fileSetDirectives(config)).map(
        ([name, ...sources]) => [name, sources],
      ),
    );

  it("by default frames nothing: a set's page keeps frame-src 'none'", () => {
    const config = presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] });
    expect(fileSetDirectives(config)).toEqual(FILE_SET_DIRECTIVES);
    expect(directivesOf(config).get("frame-src")).toEqual(["'none'"]);
  });

  it("opted in, frames the version's own path and nothing else: no origin, no 'self', no scheme", () => {
    const config = presets.artifact({
      isolation: "domain",
      contentOrigins: [CONTENT],
      nestedFrames: "own",
    });
    expect(fileSetDirectives(config)).toEqual([...FILE_SET_DIRECTIVES, "frame-src"]);
    const directives = directivesOf(config);
    expect(directives.get("frame-src")).toEqual([source]);
    // Frames only: plugins, child-src's fallback, forms and <base> are as they were.
    expect(directives.get("object-src")).toEqual(["'none'"]);
    expect(directives.get("child-src")).toEqual(["blob:"]);
    expect(directives.get("form-action")).toEqual(["'none'"]);
    expect(directives.get("base-uri")).toEqual(["'none'"]);
    for (const [name, sources] of directives) {
      expect(sources, name).not.toContain("'self'");
    }
    // The frame's own CSP (an opaque frame's, a single page's) frames nothing: srcdoc needs none.
    expect(compile(config).csp).toContain("frame-src 'none'");
    expect(compile(presets.artifact({ nestedFrames: "own" })).csp).toContain("frame-src 'none'");
    // The embedding page's frame-src, the frame's sandbox and allow are as before.
    const strict = compile(presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] }));
    expect(compile(config).embedderFrameSources).toEqual(strict.embedderFrameSources);
    expect(compile(config).sandbox).toBe(strict.sandbox);
    expect(compile(config).allow).toBe(strict.allow);
  });

  it("served opted in: a page's files are framed by its own origin too; the ticket's answer by the app's alone", async () => {
    const app = frames(
      undefined,
      presets.artifact({ isolation: "domain", contentOrigins: [CONTENT], nestedFrames: "own" }),
    );
    const { answer, base, location } = await framed(app, site("1"));
    expect(answer.headers.get("content-security-policy")).toContain(
      `frame-src ${location.origin}/__porthole/f/`,
    );
    expect(answer.headers.get("content-security-policy")).toMatch(
      new RegExp(`; frame-ancestors ${HOST}$`, "u"),
    );
    const child = await fetchAt(app, `${base}about.html`, navigate);
    expect(child.status).toBe(200);
    const csp = child.headers.get("content-security-policy") ?? "";
    expect(csp).toContain(`frame-src ${location.origin}/__porthole/f/;`);
    expect(csp).toMatch(new RegExp(`; frame-ancestors ${location.origin} ${HOST}$`, "u"));
    // A page of the set is in the shell, which keeps its own frames.
    expect(await child.text()).toContain('"nestedFrames":"own"');
    // Not opted in: as before.
    const strict = frames();
    const before = await framed(strict, site("1"));
    const page = await fetchAt(strict, `${before.base}about.html`, navigate);
    expect(page.headers.get("content-security-policy")).toContain("frame-src 'none'");
    expect(page.headers.get("content-security-policy")).toMatch(
      new RegExp(`; frame-ancestors ${HOST}$`, "u"),
    );
    // The shell's own code names the option; the plan carries it only when opted in.
    expect(await page.text()).not.toContain('"nestedFrames":"own"');
  });
});

describe("a file set in a frame (P083)", () => {
  it("the ticket's answer is the entry, moved to its files' address, where its access is in the path", async () => {
    const app = frames();
    const { answer, base, location, html: first } = await framed(app, site("1"));
    expect(answer.status).toBe(200);
    expect(answer.headers.get("set-cookie")).toBeNull();
    expect(answer.headers.get("cache-control")).toBe("no-store");
    expect(answer.headers.get("content-security-policy")).toContain(
      `connect-src ${location.origin}/__porthole/f/`,
    );
    expect(first).toContain("version 1");
    expect(first).toContain(`"files":{"base":"${base}","address":"${base}","expires":`);
    expect(base.startsWith(`${location.origin}/__porthole/f/`)).toBe(true);
    expect(base.endsWith("/")).toBe(true);
    // The access is sealed: neither the viewer nor the host's subject is in it.
    const token = base.slice(`${location.origin}/__porthole/f/`.length, -1);
    const raw = Buffer.from(token, "base64url").toString("latin1");
    expect(raw).not.toContain("ada");
    expect(raw).not.toContain("share-1");
    expect(token).not.toContain("ada");

    const page = await fetchAt(app, base, navigate);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(page.headers.get("x-content-type-options")).toBe("nosniff");
    expect(page.headers.get("cache-control")).toBe("private, no-cache");
    const csp = page.headers.get("content-security-policy") ?? "";
    expect(csp).toContain(
      `script-src 'unsafe-inline' 'unsafe-eval' blob: ${location.origin}/__porthole/f/`,
    );
    expect(csp).toContain(`connect-src ${location.origin}/__porthole/f/`);
    expect(csp).toContain("frame-src 'none'");
    expect(csp).toContain(`frame-ancestors ${HOST}`);
    expect(csp).not.toContain("'self'");
    // Its frame's sandbox and denied features, should its address be opened on a tab (P099).
    expect(csp).toContain("; sandbox allow-scripts allow-same-origin;");
    expect(page.headers.get("permissions-policy")).toContain("camera=()");
    expect(answer.headers.get("content-security-policy")).toContain(
      "; sandbox allow-scripts allow-same-origin;",
    );
    const html = await page.text();
    // The page is in the shell, as data, with the base its navigations may stay under.
    expect(html).toContain('"files":{"base":');
    expect(html).toContain(JSON.stringify(base).slice(1, -1));
    expect(html).toContain("version 1");
  });

  it("serves each file with Porthole's type, nosniff, its own CSP, immutable, a strong ETag", async () => {
    const app = frames();
    const { base } = await framed(app, site("1"));
    const css = await fetchAt(app, `${base}style.css`, subresource("style"));
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect(css.headers.get("x-content-type-options")).toBe("nosniff");
    expect(css.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(css.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    expect(css.headers.get("content-security-policy")).toBe(
      `default-src 'none'; sandbox; frame-ancestors ${HOST}`,
    );
    const etag = `"${sha(SET("1")["style.css"] as string)}"`;
    expect(css.headers.get("etag")).toBe(etag);
    expect(await css.text()).toBe("main { color: rgb(1, 0, 0); }");

    const again = await fetchAt(app, `${base}style.css`, {
      ...subresource("style"),
      "if-none-match": etag,
    });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe("");

    // A script gets the page's CSP: a worker's policy is its script's.
    const script = await fetchAt(app, `${base}assets/app.js`, subresource("script"));
    expect(script.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(script.headers.get("content-security-policy")).toContain("worker-src blob: ");
    expect(script.headers.get("content-security-policy")).not.toContain("sandbox");
    expect(script.headers.get("permissions-policy")).toBeNull();

    // An .html uploaded as .txt is text, and never sniffed.
    const notes = await fetchAt(app, `${base}notes.txt`, navigate);
    expect(notes.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(notes.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await notes.text()).toBe("<script>alert(1)</script>");

    // An SVG opened as a document runs nothing: sandboxed, nothing loads.
    const svg = await fetchAt(app, `${base}logo.svg`, navigate);
    expect(svg.headers.get("content-type")).toBe("image/svg+xml");
    expect(svg.headers.get("content-security-policy")).toContain("sandbox");

    // A type the table doesn't know is a download.
    const bin = await fetchAt(app, `${base}media/clip.bin`, subresource("empty"));
    expect(bin.headers.get("content-type")).toBe("application/octet-stream");
    expect(bin.headers.get("content-disposition")).toBe("attachment");

    const head = await fetchAt(app, `${base}data.json`, subresource("empty"), "HEAD");
    expect(head.status).toBe(200);
    expect(head.headers.get("content-length")).toBe(
      String((SET("1")["data.json"] as string).length),
    );
    expect(await head.text()).toBe("");
  });

  it("answers ranges: 206 for one that fits, 416 for one that doesn't", async () => {
    const app = frames();
    const { base } = await framed(app, site("1"));
    const url = `${base}media/clip.mp4`;
    const part = await fetchAt(app, url, { ...subresource("video"), range: "bytes=10-19" });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 10-19/100");
    expect(part.headers.get("content-length")).toBe("10");
    expect([...new Uint8Array(await part.arrayBuffer())]).toEqual([
      10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
    ]);
    const tail = await fetchAt(app, url, { ...subresource("video"), range: "bytes=-5" });
    expect(tail.headers.get("content-range")).toBe("bytes 95-99/100");
    const open = await fetchAt(app, url, { ...subresource("video"), range: "bytes=98-" });
    expect([...new Uint8Array(await open.arrayBuffer())]).toEqual([98, 99]);
    const beyond = await fetchAt(app, url, { ...subresource("video"), range: "bytes=100-200" });
    expect(beyond.status).toBe(416);
    expect(beyond.headers.get("content-range")).toBe("bytes */100");
    const many = await fetchAt(app, url, { ...subresource("video"), range: "bytes=0-1,5-6" });
    expect(many.status).toBe(200);
    expect(many.headers.get("accept-ranges")).toBe("bytes");
  });

  it("cuts ranges from a stream too", async () => {
    const bytes = new Uint8Array(Array.from({ length: 64 }, (_, index) => index));
    const app = frames({
      reads: [],
      get: () =>
        Promise.resolve({
          files: {
            "index.html": { size: 5, sha256: sha("<p>x</p>") },
            "a.webm": { size: 64, sha256: sha(bytes) },
          },
          read: (path: string) =>
            Promise.resolve(
              path === "a.webm"
                ? new ReadableStream<Uint8Array>({
                    start(controller) {
                      for (let at = 0; at < 64; at += 16) {
                        controller.enqueue(bytes.slice(at, at + 16));
                      }
                      controller.close();
                    },
                  })
                : new TextEncoder().encode("<p>x</p>"),
            ),
        }),
    });
    const { base } = await framed(app, site("1"));
    const part = await fetchAt(app, `${base}a.webm`, {
      ...subresource("video"),
      range: "bytes=14-33",
    });
    expect(part.status).toBe(206);
    expect([...new Uint8Array(await part.arrayBuffer())]).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 14),
    );
    const whole = await fetchAt(app, `${base}a.webm`, subresource("video"));
    expect((await whole.arrayBuffer()).byteLength).toBe(64);
  });

  it("finds pages as static hosts do, and 404s what isn't in the set", async () => {
    const app = frames();
    const { base } = await framed(app, site("1"));
    const about = await fetchAt(app, `${base}about`, navigate);
    expect(about.status).toBe(200);
    expect(await about.text()).toContain("about 1");
    const docs = await fetchAt(app, `${base}docs`, navigate);
    expect(docs.status).toBe(307);
    expect(docs.headers.get("location")).toBe(`${base}docs/`);
    const missing = await fetchAt(app, `${base}docs/nothing`, navigate);
    expect(missing.status).toBe(404);
    expect(await missing.text()).toContain("no such doc");
    const top = await fetchAt(app, `${base}nothing`, navigate);
    expect(top.status).toBe(404);
    expect(await top.text()).toContain("nothing here");
    const asset = await fetchAt(app, `${base}nothing.js`, subresource("script"));
    expect(asset.status).toBe(404);
    expect(asset.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(app.store.reads).not.toContain("nothing.js");
  });

  it("refuses traversal, however it is spelled, and never reads outside the manifest", async () => {
    const app = frames();
    const { base } = await framed(app, site("1"));
    for (const raw of [
      "..%2findex.html",
      "%2e%2e%2findex.html",
      "%252e%252e/index.html",
      "assets%5capp.js",
      "assets%2fapp.js",
      "a%00.js",
    ]) {
      const answer = await fetchAt(app, `${base}${raw}`, subresource("script"));
      expect(answer.status, raw).toBe(404);
    }
    // The URL parser resolves what it sees: dots and backslashes stay within the origin's paths,
    // and out of the token they open nothing.
    for (const path of ["/../../d/x", "\\..\\..\\x", "/%2e%2e/%2e%2e/x"]) {
      const url = new URL(`${base.slice(0, -1)}${path}`);
      const answer = await fetchAt(app, url.href, subresource("script"));
      expect([401, 404], `${path} → ${url.pathname}`).toContain(answer.status);
    }
  });

  it("never lets a service worker in", async () => {
    const app = frames();
    const { base } = await framed(app, site("1"));
    const script = await fetchAt(app, `${base}assets/app.js`, {
      "sec-fetch-dest": "serviceworker",
      "service-worker": "script",
    });
    expect(script.status).toBe(403);
  });

  it("a version's access serves that version only, whatever is published after", async () => {
    const app = frames();
    const one = await framed(app, site("1"));
    const two = await framed(app, site("2"));
    expect(await (await fetchAt(app, `${one.base}data.json`)).text()).toBe('{"version":"1"}');
    expect(await (await fetchAt(app, `${two.base}data.json`)).text()).toBe('{"version":"2"}');
  });

  it("an access is this origin's only, unforgeable, and ends", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const app = frames();
    const { base, location } = await framed(app, site("1"));
    const token = base.slice(`${location.origin}/__porthole/f/`.length, -1);
    const elsewhere = app.server.originFor("another-scope");
    expect((await fetchAt(app, `${elsewhere}/__porthole/f/${token}/data.json`)).status).toBe(401);
    const tampered = `${token.slice(0, 20)}${token[20] === "A" ? "B" : "A"}${token.slice(21)}`;
    expect(
      (await fetchAt(app, `${location.origin}/__porthole/f/${tampered}/data.json`)).status,
    ).toBe(401);
    expect((await fetchAt(app, `${base}data.json`)).status).toBe(200);
    vi.setSystemTime(Date.now() + 3_601_000);
    expect((await fetchAt(app, `${base}data.json`)).status).toBe(401);
  });

  it("asks the host's check on every file, and a revoked subject gets nothing more", async () => {
    const app = frames();
    const { base } = await framed(app, site("1"));
    expect((await fetchAt(app, `${base}style.css`)).status).toBe(200);
    expect(app.checks).toContain(new URL(`${base}style.css`).pathname);
    app.revoked.add("share-1");
    expect((await fetchAt(app, `${base}style.css`)).status).toBe(403);
  });

  it("a single-page app answers its routes with the entry, navigations only", async () => {
    const app = frames(
      fileStore({ "site@1": { "index.html": "<p>app</p>", "app.js": "1" } }, true),
    );
    const { base } = await framed(app, site("1"));
    const route = await fetchAt(app, `${base}settings/profile`, navigate);
    expect(route.status).toBe(200);
    // The entry, as data in the shell's plan.
    expect(await route.text()).toContain('"document":"\\u003cp>app');
    expect((await fetchAt(app, `${base}settings/profile.js`, subresource("script"))).status).toBe(
      404,
    );
  });

  it("a one-page version is served as in 0.5, at its document", async () => {
    const server = createServer({
      content: { domain: DOMAIN, scheme: "https" },
      secret,
      hostOrigins: [HOST],
      configs: { artifact: presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] }) },
      artifacts: { get: () => Promise.resolve({ html: "<p>one page</p>" }) },
    });
    const location = await server.issue(site("1"), { viewer: "ada" });
    const answer = await server.handle(req(location.url));
    expect(answer?.status).toBe(200);
    expect(answer?.headers.get("cache-control")).toBe("no-store");
    expect(await answer?.text()).toContain("one page");
  });
});

// Tabs: clean addresses (P068) where the app names the version's own address (P081).
const APP = "https://app.example.com";
const AUTHORIZE = `${APP}/porthole/authorize`;
const origin = (scope: string) => `https://a-${scope}.usercontent.example.net`;

class Browser {
  readonly jar = new Map<string, string>();
  headers(extra: Record<string, string> = {}): Headers {
    const cookies = [...this.jar].map(([name, value]) => `${name}=${value}`).join("; ");
    return new Headers({
      "sec-fetch-dest": "document",
      "sec-fetch-mode": "navigate",
      ...(cookies === "" ? {} : { cookie: cookies }),
      ...extra,
    });
  }
  keep(response: Response): void {
    for (const each of response.headers.getSetCookie()) {
      const [pair = ""] = each.split(";");
      const at = pair.indexOf("=");
      this.jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
  }
}

function tabs() {
  const latest = new Map<string, string>([["abc", "1"]]);
  const store = fileStore({ "abc@1": SET("1"), "abc@2": SET("2") });
  const instance = (scope: string, version: string): InstanceRef => ({
    scope,
    document: { kind: "artifact", id: scope, version },
  });
  const content = createContentHost<{ id: string }>({
    domain: "usercontent.example.net",
    appOrigins: [APP],
    secret: "a test secret that is at least thirty-two bytes long",
    configs: (source) => ({
      artifact: presets.artifact({ isolation: "domain", contentOrigins: [source] }),
    }),
    name: prefixedName("a-"),
    instance: () => null,
    access: (_instance, viewer) => (viewer === null ? null : { viewer: viewer.id }),
    source: store.get,
    entry: {
      authorizeUrl: AUTHORIZE,
      at: (scope, path) => {
        const at = versionedAddress(path);
        const version = at === null ? null : (at.version ?? latest.get(scope) ?? null);
        return at === null || version === null
          ? null
          : {
              instance: instance(scope, version),
              base: versionBase(version),
              file: at.file,
              pinned: true,
            };
      },
    },
  });
  const authorize = content.authorize((request) => {
    const who = request.headers.get("x-viewer");
    return who === null ? null : { id: who };
  });
  /** A request as the browser sends it, following redirects; the hops and the last answer. */
  async function open(browser: Browser, url: string, extra: Record<string, string> = {}) {
    const hops = [url];
    let at = url;
    for (;;) {
      const request = new Request(at, {
        headers: browser.headers({ "x-viewer": "ada", ...extra }),
      });
      const answer = at.startsWith(APP) ? await authorize(request) : await content.fetch(request);
      if (answer === null) {
        throw new Error(`nothing answered ${at}`);
      }
      browser.keep(answer);
      if (![302, 303, 307].includes(answer.status)) {
        return { hops, answer, at };
      }
      at = new URL(answer.headers.get("location") ?? "", at).href;
      hops.push(at);
    }
  }
  return { content, latest, open };
}

describe("a file set on a tab (P081)", () => {
  it("the latest address goes to the version's own, where its files are", async () => {
    const app = tabs();
    const browser = new Browser();
    const { answer, at, hops } = await app.open(browser, `${origin("abc")}/`);
    expect(at).toBe(`${origin("abc")}/v/1/`);
    expect(hops.some((each) => each.startsWith(AUTHORIZE))).toBe(true);
    expect(answer.status).toBe(200);
    const csp = answer.headers.get("content-security-policy") ?? "";
    expect(csp).toContain(`script-src 'unsafe-inline' 'unsafe-eval' blob: ${origin("abc")}/v/1/`);
    expect(csp).not.toContain(`${origin("abc")}/v/2/`);
    // On a tab no frame sandboxes it: its own CSP does, with the frame's tokens (P099).
    expect(csp).toContain("; sandbox allow-scripts allow-same-origin;");
    // Its version named for the host's notices (P098), no ticket's address.
    expect(await answer.text()).toContain(
      `"files":{"base":"${origin("abc")}/v/1/","set":{"id":"abc","version":"1"}}`,
    );
    // Its files ride on the session, immutable at the version's own address.
    const css = await app.open(browser, `${origin("abc")}/v/1/style.css`, subresource("style"));
    expect(css.hops.length).toBe(1);
    expect(css.answer.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    expect(await css.answer.text()).toContain("rgb(1, 0, 0)");
    // A file of the latest goes to the same file of the version's own address.
    const direct = await app.open(new Browser(), `${origin("abc")}/data.json`);
    expect(direct.at).toBe(`${origin("abc")}/v/1/data.json`);
    expect(await direct.answer.text()).toBe('{"version":"1"}');
    // The version's address without its slash is its directory.
    const bare = await app.open(browser, `${origin("abc")}/v/1`);
    expect(bare.hops).toEqual([`${origin("abc")}/v/1`, `${origin("abc")}/v/1/`]);
  });

  it("a page loaded as the latest keeps its own version's files when a newer one is published", async () => {
    const app = tabs();
    const browser = new Browser();
    const first = await app.open(browser, `${origin("abc")}/`);
    expect(first.at).toBe(`${origin("abc")}/v/1/`);
    app.latest.set("abc", "2");
    // The page's relative loads, made after the publish, are version 1's.
    const data = await app.open(browser, `${origin("abc")}/v/1/data.json`, subresource("empty"));
    expect(data.hops.length).toBe(1);
    expect(await data.answer.text()).toBe('{"version":"1"}');
    // The latest address now opens the new version, at its own address.
    const next = await app.open(browser, `${origin("abc")}/`);
    expect(next.at).toBe(`${origin("abc")}/v/2/`);
    expect(await (await app.open(browser, `${origin("abc")}/v/2/data.json`)).answer.text()).toBe(
      '{"version":"2"}',
    );
    // And the first version's session never serves the second's address.
    const other = new Browser();
    await app.open(other, `${origin("abc")}/v/1/`);
    const crossed = await app.content.fetch(
      new Request(`${origin("abc")}/v/2/data.json`, {
        headers: other.headers(subresource("empty")),
      }),
    );
    // A subresource without a session for its address is refused, never sent to sign in (P081).
    expect(crossed?.status).toBe(401);
    expect(crossed?.headers.get("set-cookie")).toBeNull();
  });

  it("versionedAddress reads the usual convention", () => {
    expect(versionedAddress("/")).toEqual({ version: null, file: "" });
    expect(versionedAddress("/style.css")).toEqual({ version: null, file: "style.css" });
    expect(versionedAddress("/v/3")).toEqual({ version: "3", file: "" });
    expect(versionedAddress("/v/3/")).toEqual({ version: "3", file: "" });
    expect(versionedAddress("/v/3/assets/a.js")).toEqual({ version: "3", file: "assets/a.js" });
    expect(versionedAddress("/v/%2e%2e/x")).toBeNull();
    // Kept for an asset library across versions: no version's address.
    expect(versionedAddress("/_blob/abc")).toBeNull();
    expect(versionedAddress("/v/3/_blob/abc")).toEqual({ version: "3", file: "_blob/abc" });
    expect(versionBase("3")).toBe("/v/3/");
  });
});

describe("the agent's side: a page with files, linted and admitted (P081)", () => {
  const served = presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] });
  const GOOD = {
    "index.html": `<!doctype html><html><head><link rel="stylesheet" href="css/site.css"><script type="module" src="./js/app.mjs"></script></head>
<body><img src="img/a.png" alt=""><a href="about">About</a><a href="docs/">Docs</a><a href="#top">Top</a><a href="https://example.com/">out</a></body></html>`,
    "about.html": "<!doctype html><title>About</title><a href='./'>home</a>",
    "docs/index.html": "<!doctype html><title>Docs</title><a href='../about.html'>about</a>",
    "css/site.css": "body { background: url(../img/a.png); } @import 'more.css';",
    "css/more.css": "",
    "js/app.mjs":
      "import { x } from './lib.mjs'; fetch('./data.json'); new Worker(new URL('./worker.js', import.meta.url));",
    "js/lib.mjs": "export const x = 1;",
    "js/worker.js": "fetch('../data.json');",
    "data.json": "{}",
    "img/a.png": new Uint8Array([1, 2, 3]),
  };

  it("finds nothing wrong with a set whose references are all its own files", () => {
    expect(lintFiles(served, GOOD)).toEqual([]);
  });

  it("the Vite + React fixture lints clean", async () => {
    const { readdir, readFile } = await import("node:fs/promises");
    const path = await import("node:path");
    const root = path.join(import.meta.dirname, "..", "leak", "fixtures", "vite-react", "out");
    const files: Record<string, Uint8Array> = {};
    for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
      if (entry.isFile()) {
        const full = path.join(entry.parentPath, entry.name);
        files[path.relative(root, full).split(path.sep).join("/")] = await readFile(full);
      }
    }
    expect(Object.keys(files).sort()).toContain("index.html");
    expect(lintFiles(served, files)).toEqual([]);
  });

  it("errs on a page's root-relative reference and a broken set; warns on what isn't there", () => {
    const findings = lintFiles(served, {
      ...GOOD,
      "index.html": `<!doctype html><html><head>
<script type="module" crossorigin src="/assets/index.js"></script></head>
<body><img src="img/missing.png" alt=""><script>document.write("x")</script></body></html>`,
      "Data.json": "{}",
      "tool.exe": new Uint8Array([0]),
      "js/app.mjs": "import './nope.mjs'; fetch('./gone.json');",
    });
    const brief = findings.map((each) => [
      each.rule,
      each.severity,
      each.path ?? "",
      each.line ?? 0,
    ]);
    expect(brief).toEqual(
      expect.arrayContaining([
        ["files", "error", "Data.json", 0],
        ["root-path", "error", "index.html", 2],
        ["missing-file", "warning", "index.html", 3],
        ["document-write", "error", "index.html", 3],
        ["file-type", "warning", "tool.exe", 0],
        ["missing-file", "warning", "js/app.mjs", 1],
      ]),
    );
    expect(findings.find((each) => each.rule === "root-path")?.message).toContain('base: "./"');
    expect(findings.filter((each) => each.rule === "missing-file").length).toBe(3);
  });

  it("a page that isn't served can't come with files; nor can a set without its entry", () => {
    expect(lintFiles(presets.artifact(), GOOD).map((each) => each.rule)).toEqual(["files"]);
    const { "index.html": _entry, ...rest } = GOOD;
    expect(
      lintFiles(served, rest).some((each) => each.rule === "files" && each.path === "index.html"),
    ).toBe(true);
    expect(lintFiles(served, { "app.html": "<p>x</p>" }, { entry: "app.html" })).toEqual([]);
  });

  it("admitFiles refuses what certainly fails, naming the file and line, and notes the rest", () => {
    const refused = admitFiles(served, { "index.html": '<script src="/x.js"></script>' });
    expect(refused.ok).toBe(false);
    expect(refused.ok ? "" : refused.refusal).toContain("- index.html line 1: /x.js starts with /");
    const noted = admitFiles(served, { "index.html": '<img src="missing.png">' });
    expect(noted.ok).toBe(true);
    expect(noted.ok ? noted.note : "").toContain(
      "index.html line 1: missing.png names missing.png",
    );
    expect(admitFiles(served, GOOD)).toEqual({ ok: true, findings: [], note: null });
    expect(
      admitFiles(served, { "index.html": '<script src="/x.js"></script>' }, { refuseOn: "never" })
        .ok,
    ).toBe(true);
  });
});

describe("a page's own frames, linted with its files (P128)", () => {
  const own = presets.artifact({
    isolation: "domain",
    contentOrigins: [CONTENT],
    nestedFrames: "own",
  });

  it("looks up a frame's file in the set, and says nothing of one that is there", () => {
    expect(
      lintFiles(own, {
        "index.html": '<iframe src="chart.html"></iframe><iframe srcdoc="<p>x</p>"></iframe>',
        "chart.html": "<p>chart</p>",
      }),
    ).toEqual([]);
    const missing = lintFiles(own, { "index.html": '<iframe src="chart.html"></iframe>' });
    expect(missing.map((each) => [each.rule, each.path])).toEqual([["missing-file", "index.html"]]);
    const outside = lintFiles(own, {
      "index.html": '<iframe src="https://www.example.org/"></iframe>',
    });
    expect(outside.map((each) => [each.severity, each.rule])).toEqual([["error", "nested-frame"]]);
  });
});

describe("a page with files held to one screen (P106)", () => {
  const served = presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] });
  const SHELL =
    "html, body { height: 100%; overflow: hidden; }\n#root { position: fixed; height: 100dvh; overflow: hidden; }";
  const UNDO = "html, body, #root { height: auto; overflow: visible; position: static; }";
  const page = (head: string) =>
    `<!doctype html><html><head>${head}</head><body><div id="root"></div><script type="module" src="./app.js"></script></body></html>`;
  const held = (files: Record<string, string>) =>
    lintFiles(served, { "app.js": "", ...files }).filter((each) => each.rule === "scroll-lock");

  it("reads the stylesheets a page links and what they import, and names the file and line", () => {
    const linked = held({
      "index.html": page('<link rel="stylesheet" href="./assets/index.css">'),
      "assets/index.css": `.x { color: red }\n${SHELL}`,
    });
    expect(linked.map((each) => [each.severity, each.path, each.line])).toEqual([
      ["warning", "assets/index.css", 2],
    ]);
    expect(linked[0]?.message).toContain(
      "add html, body, #root { height: auto; overflow: visible; position: static } after those rules",
    );
    const imported = held({
      "index.html": page('<link rel="stylesheet" href="css/site.css">'),
      "css/site.css": "@import 'base/shell.css';\nbody { color: black }",
      "css/base/shell.css": SHELL,
    });
    expect(imported.map((each) => [each.path, each.line])).toEqual([["css/base/shell.css", 1]]);
    // Each page of the set, by what it links; a page's own <style> once, not twice.
    const pages = held({
      "index.html": page(`<style>${SHELL}</style>`),
      "about.html": page('<link rel="stylesheet" href="shell.css">'),
      "plain.html": page(""),
      "shell.css": SHELL,
    });
    expect(pages.map((each) => each.path)).toEqual(["index.html", "shell.css"]);
  });

  it("an override in a later stylesheet or <style>, in either order, is seen", () => {
    expect(
      held({
        "index.html": page(
          '<link rel="stylesheet" href="shell.css"><link rel="stylesheet" href="undo.css">',
        ),
        "shell.css": SHELL,
        "undo.css": UNDO,
      }),
    ).toEqual([]);
    expect(
      held({
        "index.html": page(`<link rel="stylesheet" href="shell.css"><style>${UNDO}</style>`),
        "shell.css": SHELL,
      }),
    ).toEqual([]);
    // The override before the shell's rules loses to them.
    expect(
      held({
        "index.html": page(`<style>${UNDO}</style><link rel="stylesheet" href="shell.css">`),
        "shell.css": SHELL,
      }).length,
    ).toBe(1);
    // A sheet for print, one that isn't in the set, or an alternate one: not read.
    expect(
      held({
        "index.html": page(
          '<link rel="stylesheet" href="shell.css" media="print"><link rel="alternate stylesheet" href="shell.css"><link rel="stylesheet" href="gone.css">',
        ),
        "shell.css": SHELL,
      }),
    ).toEqual([]);
  });

  it("reads each stylesheet once, within one budget a page: fan-out and repeated links stay cheap", async () => {
    const { scrollLock, SHEETS } = await import("../src/check/scroll.ts");
    // Ten sheets, each importing the next six times: 6^10 imports if each were followed.
    const sheets: Record<string, string> = {};
    for (let index = 0; index < 10; index += 1) {
      sheets[`s${index}.css`] = `${`@import "s${index + 1}.css";\n`.repeat(6)}p { color: red }`;
    }
    sheets["s10.css"] = SHELL;
    let asked = 0;
    const sheet = (href: string) => {
      asked += 1;
      const text = sheets[href];
      return text === undefined ? null : { path: href, least: text.length, text: () => text };
    };
    const started = performance.now();
    const fanned = scrollLock(page('<link rel="stylesheet" href="s0.css">'), {
      noun: "page",
      path: "index.html",
      sheet,
    });
    expect(fanned?.path).toBe("s10.css");
    expect(asked).toBeLessThanOrEqual(11);
    // A thousand links to one sheet: asked for and read once.
    asked = 0;
    scrollLock(page('<link rel="stylesheet" href="s10.css">'.repeat(1_000)), {
      noun: "page",
      path: "index.html",
      sheet,
    });
    expect(asked).toBe(1);
    // Past SHEETS distinct sheets, the rest isn't read: the hold in the last one goes unseen.
    const many: Record<string, string> = {};
    for (let index = 0; index < SHEETS; index += 1) {
      many[`m${index}.css`] = "p { color: red }";
    }
    many["last.css"] = SHELL;
    const links = Object.keys(many)
      .map((path) => `<link rel="stylesheet" href="${path}">`)
      .join("");
    expect(
      scrollLock(page(links), {
        noun: "page",
        path: "index.html",
        sheet: (href) => {
          const text = many[href];
          return text === undefined ? null : { path: href, least: text.length, text: () => text };
        },
      }),
    ).toBeNull();
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it("asks for no sheet past a page's caps, and decodes none it won't read (P110)", async () => {
    const { scrollLock, READ, SHEETS } = await import("../src/check/scroll.ts");
    // The 1026 audit: lintFiles decoded every sheet a page linked and kept it for the set, though
    // the rule reads at most SHEETS of them and READ characters (400 sheets of 240 KB held 200 MB).
    const links = Array.from(
      { length: 400 },
      (_, index) => `<link rel="stylesheet" href="s${index}.css">`,
    ).join("");
    let asked = 0;
    let decoded = 0;
    const sized = (least: number) => (href: string) => {
      asked += 1;
      return {
        path: href,
        least,
        text: () => {
          decoded += 1;
          return `p{}${" ".repeat(least - 3)}`;
        },
      };
    };
    // SHEETS read, and none asked for after them.
    scrollLock(page(links), { noun: "page", path: "index.html", sheet: sized(16) });
    expect([asked, decoded]).toEqual([SHEETS, SHEETS]);
    // 240 KB each: those that fit READ decoded; the rest asked for their fewest characters only (a
    // later one that fits would still be read), and none decoded.
    asked = 0;
    decoded = 0;
    scrollLock(page(links), { noun: "page", path: "index.html", sheet: sized(240 * 1024) });
    expect([asked, decoded]).toEqual([400, Math.floor(READ / (240 * 1024))]);
  });

  it("counts a sheet's characters, as strings or as bytes: non-ASCII CSS keeps its overrides (P110)", () => {
    // P110's re-review: sheets given as bytes were charged and cut by their bytes (up to three a
    // character), so an override past 2 MiB of a sheet's bytes, or in a sheet past the page's 4 MiB
    // of them, went unread and the hold before it was warned. Caps count characters, as given.
    const cjk = (count: number) => `/* ${"一".repeat(count)} */\n`;
    const versions: Record<string, string>[] = [
      // The override past 2 MiB of the sheet's bytes, within 2 MiB of its characters.
      {
        "a.css": "html { overflow: hidden }\n",
        "b.css": `${cjk(800_000)}html { overflow: visible }\n`,
      },
      // Two sheets of 1.4 M characters (8.4 MB as bytes) fit the page's 4 MiB of characters.
      {
        "a.css": "html { overflow: hidden }\n",
        "b.css": cjk(1_400_000),
        "c.css": `html { overflow: visible }\n${cjk(1_400_000)}`,
      },
    ];
    const encoder = new TextEncoder();
    for (const sheets of versions) {
      const links = Object.keys(sheets)
        .map((path) => `<link rel="stylesheet" href="${path}">`)
        .join("");
      const index = `<!doctype html><html><head>${links}</head><body><p>x</p></body></html>`;
      for (const bytes of [false, true]) {
        const files: Record<string, string | Uint8Array> = { "index.html": index };
        for (const [path, text] of Object.entries(sheets)) {
          files[path] = bytes ? encoder.encode(text) : text;
        }
        const found = lintFiles(served, files).filter((each) => each.rule === "scroll-lock");
        expect(found, bytes ? "as bytes" : "as strings").toEqual([]);
      }
    }
    // Heavy by design (megabytes of CSS, decoded): a minute, not the default 5 s, on a busy machine.
  }, 60_000);

  /** An app's stylesheet of `bytes`: many class rules, some scroll boxes, nothing that holds. */
  const appSheet = (bytes: number) => {
    let css = "";
    for (let index = 0; css.length < bytes; index += 1) {
      css +=
        index % 20 === 0
          ? `.list-${index} { overflow-y: auto; max-height: 20rem }\n`
          : `.c-${index} > .d-${index} { color: #123; padding: ${index}px; margin: 0 auto }\n`;
    }
    return css;
  };
  const note = (count: number) =>
    `${count} page${count === 1 ? "" : "s"} not checked for scroll lock: the check reads the entry and at most 7 other pages, within one budget. If one of them holds html, body or its root to one screen (overflow: hidden with height: 100% or 100vh, or position: fixed), let it scroll as a document.`;
  const scrollFindings = (files: Record<string, string>) =>
    lintFiles(served, files)
      .filter((each) => each.rule === "scroll-lock")
      .map((each) => each.path ?? each.message);

  it("checks the entry and at most 7 other pages: 999 pages sharing a sheet cost what 8 do, and the rest are said", () => {
    // P106's fifth review: the version's sheets, read once and kept, took about 100 bytes a byte
    // (a page with one 2 MiB sheet ran out of memory at 128 MB). The rule now reads the pages an
    // agent opens first: the entry, then the others in path order, eight in all; each streams its
    // sheets as 8daa075 did. Each page here holds itself (its own <style>), so a finding names it.
    // 999 pages and the sheet: a version's most files (1,000).
    const version = (pages: number) => {
      // A sheet of 1 MB: eight pages of it fit the version's 8 MiB.
      const files: Record<string, string> = { "app.css": appSheet(1_000_000) };
      const each = page(`<link rel="stylesheet" href="app.css"><style>${SHELL}</style>`);
      files["index.html"] = each;
      for (let index = 0; index < pages - 1; index += 1) {
        files[`p${String(index).padStart(3, "0")}.html`] = each;
      }
      return files;
    };
    const many = version(999);
    const eight = version(8);
    const timed = (files: Record<string, string>): number => {
      const started = performance.now();
      lintFiles(served, files);
      return performance.now() - started;
    };
    let whole = Infinity;
    let few = Infinity;
    for (let round = 0; round < 3; round += 1) {
      whole = Math.min(whole, timed(many));
      // Eight pages' work, at most a second idle; 8daa075 read all 999 (41 s).
      expect(whole, `999 pages: ${whole.toFixed(0)} ms`).toBeLessThan(10_000);
      few = Math.min(few, timed(eight));
    }
    // Every page is linted, eight checked for this rule: about what eight pages cost.
    expect(
      whole / few,
      `999 pages ${whole.toFixed(0)} ms, 8 pages ${few.toFixed(0)} ms`,
    ).toBeLessThan(4);
    expect(scrollFindings(many)).toEqual([
      "index.html",
      ...Array.from({ length: 7 }, (_, index) => `p00${index}.html`),
      note(991),
    ]);
    // Eight pages or fewer: no note.
    expect(scrollFindings(eight)).toHaveLength(8);
    // Heavy by design: a minute, not the default 5 s, on a busy machine.
  }, 60_000);

  it("checks pages within one budget for the version: a page past what's left stops the rest", async () => {
    const { scrollBudget, scrollLock, VERSION_READ } = await import("../src/check/scroll.ts");
    // VERSION_READ (8 MiB) for all the pages checked: every sheet each reads (one two pages link
    // is read for each). Four pages each linking a sheet just under 2 MiB fit; the fifth doesn't,
    // and it stops the rest, the cheap ones after it too.
    const big = appSheet(2 * 1024 * 1024 - 4_096);
    const linking = page(`<link rel="stylesheet" href="big.css"><style>${SHELL}</style>`);
    const files: Record<string, string> = { "app.js": "", "big.css": big, "index.html": linking };
    for (let index = 0; index < 7; index += 1) {
      files[`p${index}.html`] = index < 4 ? linking : page(`<style>${SHELL}</style>`);
    }
    expect(scrollFindings(files)).toEqual(["index.html", "p0.html", "p1.html", "p2.html", note(4)]);
    // A page's own <style> is charged too (each within a page's 4 MiB): three pages of 3.5 MiB
    // each, the third past the budget.
    const budget = scrollBudget();
    const styled = page(`<style>${SHELL}\n${appSheet(3.5 * 1024 * 1024)}</style>`);
    expect(scrollLock(styled, { noun: "page", budget })).not.toBeNull();
    expect(budget.bytes).toBeLessThan(VERSION_READ - 3.5 * 1024 * 1024);
    expect(scrollLock(styled, { noun: "page", budget })).not.toBeNull();
    expect(scrollLock(styled, { noun: "page", budget })).toBeNull();
    expect(budget.spent).toBe(true);
    // Spent: a page that would cost nothing isn't checked either.
    expect(scrollLock(page(`<style>${SHELL}</style>`), { noun: "page", budget })).toBeNull();
    // Heavy by design (about 8 MiB of sheets, as its neighbours): a minute, not the default 5 s.
  }, 60_000);

  it("matches scroll rules against a version's markup within one budget of steps", () => {
    // VERSION_STEPS (2,000,000) for the pages checked: each of these spends a page's million
    // (2,000 elements 32 deep, 256 scroll rules whose first compound matches none of them), so two
    // are checked and the third stops the rest.
    const nest = `${"<div>".repeat(31)}<div></div>${"</div>".repeat(31)}`;
    const rules = Array.from(
      { length: 256 },
      (_, index) => `.n${index} ${"div ".repeat(30)}div { overflow: auto }`,
    );
    const deep = `<!doctype html><html><head><style>html, body { height: 100%; overflow: hidden }\n${rules.join("\n")}</style></head><body><div id="root">${nest.repeat(63)}</div></body></html>`;
    const files: Record<string, string> = { "index.html": deep };
    for (let index = 0; index < 3; index += 1) {
      files[`p${index}.html`] = deep;
    }
    expect(scrollFindings(files)).toEqual(["index.html", "p0.html", note(2)]);
    // Heavy by design: a minute, not the default 5 s, on a busy machine.
  }, 60_000);

  /** Runs `script` (an ES module, with `lintFiles`, `served`, `fill`, `MiB`) under a 48 MB heap. */
  const underHeap = (script: string): string => {
    const index = pathToFileURL(resolvePath(import.meta.dirname, "../src/index.ts")).href;
    const prelude = `
      const { lintFiles, presets } = await import(${JSON.stringify(index)});
      const served = presets.artifact({ isolation: "domain", contentOrigins: [${JSON.stringify(CONTENT)}] });
      const fill = (unit, bytes) => { const parts = []; let n = 0; for (let i = 0; n < bytes; i += 1) { const u = unit(i); parts.push(u); n += u.length; } return parts.join(""); };
      const MiB = 1024 * 1024;
    `;
    return execFileSync(
      process.execPath,
      ["--max-old-space-size=48", "--input-type=module", "--eval", prelude + script],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  };

  it("reads a page's 2 MiB stylesheet in little memory: under a 48 MB heap", () => {
    // P106's fifth review: one page linking one 2 MiB sheet of `.kN{top:0}` took 222-266 MB of
    // heap and ran out at 128 MB (the parsed sheet kept for the version). Streamed, each of these
    // runs in a heap of 32 MB: rules on what the check reads, ones that match, and one rule's
    // 300,000 selectors (it ran out at 128 MB in 8daa075 too: all split, and kept for the scroll
    // rules). The sixth review's layers: a page's 1,024 at most (each kept the values of every
    // rule in it: 2 MiB of anonymous layers needed 128 MB, of layers 15 parts deep 256 MB). The
    // seventh's: a layer's name of 1.9 MB, its anonymous layers each copying it (out of memory at
    // 1,024 MB; with a 1 MB name, past 300 s), isn't read past 256 characters.
    const shapes = `{
      rules: fill((i) => \`.k\${i}{top:0}\`, 2 * MiB),
      matching: fill(() => "div{top:0}", 2 * MiB),
      selectors: fill((i) => \`.a\${i},\`, 2 * MiB - 20) + ".z{top:0}",
      anonymous: fill(() => "@layer{html,body,#root{overflow:hidden;inset:0}}", 2 * MiB),
      dotted: fill((i) => \`@layer a\${i}.b.c.d.e.f.g.h.i.j.k.l.m.n.o{html{top:0}}\`, 2 * MiB),
      named: fill((i) => \`@layer a\${i}{html,body,#root{overflow:hidden;height:100%;position:fixed;top:0;bottom:0;max-height:100vh}}\`, 2 * MiB),
      long: "@layer " + "A".repeat(Math.floor(1.9 * MiB)) + "{" + "@layer{html{top:0}}".repeat(5_500) + "}",
    }`;
    expect(
      underHeap(`
        for (const [name, sheet] of Object.entries(${shapes})) {
          const started = performance.now();
          lintFiles(served, { "index.html": '<link rel="stylesheet" href="s.css"><div id="root"><p>x</p></div>', "s.css": sheet });
          // Each in a second or so on a busy machine: 5 s says it isn't the work it was.
          const took = performance.now() - started;
          process.stdout.write(name + (took < 5_000 ? " " : \` (\${Math.round(took)} ms) \`));
        }
      `),
    ).toBe("rules matching selectors anonymous dotted named long");
    // Heavy by design: a minute, not the default 5 s, on a busy machine.
  }, 60_000);

  it("keeps no page's text past its own lint: 500 pages of 192 KB under a 48 MB heap", () => {
    // P106's sixth review: lintFiles kept every page's decoded text for the rule, which reads 8
    // (500 pages of 192 KB, as bytes, ran out at 96 MB). Only their paths are kept now, and the
    // eight it checks decoded again there.
    expect(
      underHeap(`
        const encoder = new TextEncoder();
        const files = {};
        for (let i = 0; i < 500; i += 1) {
          files[\`p\${String(i).padStart(3, "0")}.html\`] = encoder.encode(\`<!doctype html><html><head><style>html, body { height: 100%; overflow: hidden }</style></head><body><div id="root"><p>\${"word ".repeat(38_000)}</p>\${i}</div></body></html>\`);
        }
        const findings = lintFiles(served, files).filter((each) => each.rule === "scroll-lock");
        process.stdout.write(String(findings.length) + " " + findings.at(-1).message.split(":")[0]);
      `),
    ).toBe("9 492 pages not checked for scroll lock");
  }, 60_000);

  it("lints a page linking a 1.8 MB stylesheet of declarations for body in linear time", () => {
    // P106's second review: each declaration copied the list of those before it, so this one sheet
    // (230,000 declarations) took 285 s on an arm64 box (over 400 s in the review). Kept as each
    // layer's winner so far: about 0.2 s there, so the bound is many times that; quadratic, minutes.
    const sheet = `html, body { height: 100%; }\nbody { ${"top: 0; ".repeat(230_000)}overflow: hidden }`;
    expect(sheet.length).toBeGreaterThan(1_800_000);
    const started = performance.now();
    const findings = held({
      "index.html": page('<link rel="stylesheet" href="shell.css">'),
      "shell.css": sheet,
    });
    const took = performance.now() - started;
    expect(findings.map((each) => [each.path, each.line])).toEqual([["shell.css", 2]]);
    expect(took, `${took.toFixed(0)} ms`).toBeLessThan(3_000);
  });

  it("admitFiles publishes it, with the warning in its note", () => {
    const admitted = admitFiles(served, {
      "index.html": page('<link rel="stylesheet" href="shell.css">'),
      "shell.css": SHELL,
      "app.js": "",
    });
    expect(admitted.ok).toBe(true);
    expect(admitted.ok ? admitted.note : "").toContain(
      "- shell.css line 1: The page looks held to one screen in its frame",
    );
  });

  it("fails soft: a throw in the rule is the page not checked, said so, never a failed lint (P110)", async () => {
    const { scrollLock } = await import("../src/check/scroll.ts");
    expect(
      scrollLock(page('<link rel="stylesheet" href="s.css">'), {
        noun: "page",
        path: "index.html",
        sheet: () => {
          throw new RangeError("Invalid code point 16777215");
        },
      }),
    ).toEqual({
      message:
        "The page wasn't checked for scroll lock: its styles couldn't be read. If it holds html, body or its root to one screen (overflow: hidden with height: 100% or 100vh, or position: fixed), let it scroll as a document.",
      path: "index.html",
    });
    // The escape that threw out of admitFiles in 0.11, in a linked sheet and in a page past the
    // entry: admitted, the rule read (the hold after it is found).
    const admitted = admitFiles(served, {
      "index.html": page('<link rel="stylesheet" href="vendor.css">'),
      "vendor.css": `.icon-\\ffffff:before { content: "x" }\n${SHELL}`,
      "other.html": page("<style>.\\110000 { color: red }</style>"),
      "app.js": "",
    });
    expect(admitted.ok).toBe(true);
    expect(admitted.ok ? admitted.note : "").toContain(
      "- vendor.css line 2: The page looks held to one screen in its frame",
    );
  });
});

describe("after the security review of 0.6.0's first cut", () => {
  it("publish refuses Unicode format characters: an override, a zero-width space, a BOM (Cf)", () => {
    for (const path of ["a‮gnp.js", "a​b.html", "﻿index.html", "soft­hyphen.css"]) {
      expect(filePathProblem(path), JSON.stringify(path)).toContain("format character");
    }
    expect(requestFilePath("a%E2%80%AEb.js")).toBeNull();
  });

  it("publish and request refuse Unicode line and paragraph separators (Zl, Zp, NEL)", () => {
    for (const [char, escaped] of [
      ["\u2028", "\\u2028"],
      ["\u2029", "\\u2029"],
      ["\u0085", "\\u0085"],
    ] as const) {
      const path = `a${char}b.html`;
      expect(filePathProblem(path), escaped).toBe(
        "a path holds no control or format characters, or line/paragraph separators (U+2028, U+2029)",
      );
      const problems = checkFileSet({ "index.html": { size: 1 }, [path]: { size: 1 } });
      expect(problems).toHaveLength(1);
      expect(problems[0]?.message).toContain(`"a${escaped}b.html"`);
      expect(/[\u0085\u2028\u2029]/.test(problems[0]?.message ?? "")).toBe(false);
    }
    expect(requestFilePath("a%E2%80%A8b.html")).toBeNull();
    expect(requestFilePath("a%E2%80%A9b.html")).toBeNull();
    expect(requestFilePath("a%C2%85b.html")).toBeNull();
  });

  it("traversal: the inputs do traverse under a weaker decoder, never under requestFilePath, and read is asked only for manifest paths", async () => {
    const adversarial = [
      "%252e%252e/secret.txt",
      "..%2fsecret.txt",
      "%2e%2e%2fsecret.txt",
      "sub%5c..%5c..%5csecret.txt",
      "sub%2f..%2f..%2fsecret.txt",
    ];
    // The control: decoding twice (or once, then normalizing) would reach above the version.
    const weaker = (raw: string) =>
      decodeURIComponent(decodeURIComponent(raw)).replaceAll("\\", "/");
    for (const raw of adversarial) {
      expect(weaker(raw).split("/"), raw).toContain("..");
      expect(requestFilePath(raw), raw).toBeNull();
    }
    // A store that would answer anything it is asked (a filesystem's way): Porthole asks only
    // for the manifest's own paths.
    const asked: string[] = [];
    const app = frames({
      reads: asked,
      get: () =>
        Promise.resolve({
          files: {
            "index.html": { size: 3, sha256: sha("<p>") },
            "sub/a.js": { size: 1, sha256: sha("1") },
          },
          read: (path: string) => {
            asked.push(path);
            return Promise.resolve(
              new TextEncoder().encode(path === "index.html" ? "<p>" : `secret ${path}`),
            );
          },
        }),
    });
    const { base } = await framed(app, site("1"));
    for (const raw of adversarial) {
      const answer = await fetchAt(app, `${base}${raw}`, subresource("script"));
      expect(answer.status, raw).toBe(404);
      expect(await answer.text()).not.toContain("secret");
    }
    expect(
      asked.every((each) => each === "index.html" || each === "sub/a.js"),
      asked.join(),
    ).toBe(true);
  });

  it("lint reads adversarial text in linear time: 1 MB costs what sixteen times 64 KB does; nothing past a limit", () => {
    const served = presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] });
    const mb = 1024 * 1024;
    // What this guards (after the review of 0.6.0, P081-P084): no pattern that grows faster than
    // the text (72 KB of `import a ` took 3.9 s). A time limit says how fast the machine is, not
    // that (659 ms for 1 MB on a busy box, P098): so the same work is timed both ways, once as
    // 1 MB and once as sixteen 64 KB texts, each the fastest of three (interleaved, so a busy
    // machine slows both alike). Linear, the two cost about the same (measured 0.2-1.3x; under
    // 3x CPU oversubscription, at most 4.2x); quadratic, 1 MB costs sixteen times as much (the
    // scans before the review: 9.6-16x at 48 KB). Six times the old case's work: 9.6 s on a machine
    // three times oversubscribed, so its cap is a minute, not the default 5 s.
    const fastest = (files: Record<string, string>, times: number): number => {
      const started = performance.now();
      for (let each = 0; each < times; each += 1) {
        admitFiles(served, files);
      }
      return performance.now() - started;
    };
    const setsOf = (unit: string, bytes: number) => {
      const big = unit.repeat(Math.ceil(bytes / unit.length));
      const page = unit.repeat(Math.floor((190_000 * bytes) / mb / unit.length));
      return [
        { "index.html": "<p>x</p>", "a.js": big },
        { "index.html": "<p>x</p>", "a.css": big },
        { "index.html": page, "a.mjs": big },
      ];
    };
    for (const unit of [
      "import a ",
      "<img ",
      "<script ",
      '<img src="',
      "url(",
      "fetch('",
      "from './",
      "import('./",
      "new URL('",
      "new Worker('",
      "@import '",
      "a\n",
    ]) {
      const small = setsOf(unit, mb / 16);
      const whole = setsOf(unit, mb);
      for (const [index, files] of whole.entries()) {
        let parts = Infinity;
        let once = Infinity;
        for (let round = 0; round < 3; round += 1) {
          parts = Math.min(parts, fastest(small[index] as Record<string, string>, 16));
          once = Math.min(once, fastest(files, 1));
        }
        const said = `${JSON.stringify(unit)} ${Object.keys(files).join(" ")}: 1 MB ${once.toFixed(1)} ms, 16 × 64 KB ${parts.toFixed(1)} ms`;
        expect(once / parts, said).toBeLessThan(8);
        // And a bound beside it, twenty times what a busy machine takes (the slowest 1 MB here: 31 ms
        // idle, 143 ms at load 52 on 16 CPUs): a scan that grew faster than the text needs minutes.
        expect(once, said).toBeLessThan(3_000);
      }
    }
    // Over a limit: only the set's problem, nothing read.
    const limited = presets.artifact({
      isolation: "domain",
      contentOrigins: [CONTENT],
      limits: { maxFileBytes: 1_000 },
    });
    const findings = lintFiles(limited, {
      "index.html": "<p>x</p>",
      "a.js": "import a ".repeat(200),
    });
    expect(findings.map((each) => each.rule)).toEqual(["files"]);
    // A page over its own limit is said so, and not read.
    const oversize = lintFiles(served, {
      "index.html": `<p>${"x".repeat(250_000)}<iframe></iframe>`,
    });
    expect(oversize.map((each) => each.rule)).toEqual(["size"]);
  }, 60_000);

  it("a sealed address is deterministic per 24h UTC bucket (SIV), keeps viewer/subject isolated, does not churn on same-day renew, and rolls over past the bucket + 1h grace (P083)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const day0 = Date.UTC(2026, 11, 3, 10, 0, 0);
    vi.setSystemTime(day0);
    const app = frames();
    const openFor = async (viewer: string, subject: string, sessionSeconds = 3 * 86_400) => {
      const loc = await app.server.issue(site("1"), { viewer, subject, sessionSeconds });
      const answer = await app.server.handle(req(loc.url, navigate));
      const html = (await answer?.text()) ?? "";
      return {
        origin: loc.origin,
        base: /"address":"([^"]+)"/u.exec(html)?.[1] ?? "",
        expires: Number(/"expires":(\d+)/u.exec(html)?.[1]),
      };
    };

    const first = await openFor("ada", "share-1");
    // Bucket end (Day 1 00:00 UTC) + 1h grace = Day 1 01:00 UTC.
    const expectedBucketEnd = Date.UTC(2026, 11, 4, 1, 0, 0);
    expect(first.expires).toBe(expectedBucketEnd);

    // Re-opening hours later in the same UTC day produces the exact same URL (browser cache hit).
    vi.setSystemTime(Date.UTC(2026, 11, 3, 22, 30, 0));
    const sameDay = await openFor("ada", "share-1");
    expect(sameDay.base).toBe(first.base);
    expect(sameDay.expires).toBe(first.expires);

    // Different viewer or different subject always gets a distinct sealed URL.
    const otherViewer = await openFor("bob", "share-1");
    const otherSubject = await openFor("ada", "share-2");
    expect(otherViewer.base).not.toBe(first.base);
    expect(otherSubject.base).not.toBe(first.base);
    expect(otherViewer.base).not.toBe(otherSubject.base);

    const own = {
      "sec-fetch-site": "same-origin",
      "sec-fetch-mode": "cors",
      "sec-fetch-dest": "empty",
    };
    // Only the page itself renews its address: never a navigation, never another site.
    expect((await fetchAt(app, `${first.base}__porthole/renew`, navigate)).status).toBe(403);
    expect(
      (
        await fetchAt(app, `${first.base}__porthole/renew`, {
          ...own,
          "sec-fetch-site": "cross-site",
        })
      ).status,
    ).toBe(403);

    // Renewing inside the same UTC bucket keeps the exact same URL (no cache churn).
    const sameDayRenew = (await (
      await fetchAt(app, `${first.base}__porthole/renew`, own)
    ).json()) as {
      base: string;
      expires: number;
    };
    expect(sameDayRenew.base).toBe(first.base);
    expect(sameDayRenew.expires).toBe(first.expires);

    // Past bucket end + 1h grace (Day 1 01:05 UTC): standalone open ends, ownLoad stays valid until session end.
    vi.setSystemTime(Date.UTC(2026, 11, 4, 1, 5, 0));
    expect((await fetchAt(app, first.base, navigate)).status).toBe(401);
    expect(
      (await fetchAt(app, `${first.base}data.json`, { "sec-fetch-site": "none" })).status,
    ).toBe(401);
    expect((await fetchAt(app, `${first.base}data.json`, own)).status).toBe(200);
    expect((await fetchAt(app, `${first.base}__porthole/renew`, navigate)).status).toBe(401);

    // Renewing in the next UTC bucket moves to Day 1's deterministic bucket.
    const renewed = (await (await fetchAt(app, `${first.base}__porthole/renew`, own)).json()) as {
      base: string;
      expires: number;
    };
    expect(renewed.base).not.toBe(first.base);
    expect(renewed.base.startsWith(`${first.origin}/__porthole/f/`)).toBe(true);
    expect(renewed.expires).toBe(Date.UTC(2026, 11, 5, 1, 0, 0));
    expect((await fetchAt(app, renewed.base, navigate)).status).toBe(200);

    // The host's authorize check still refuses immediately on revocation (P050).
    app.revoked.add("share-1");
    expect((await fetchAt(app, `${first.base}data.json`, own)).status).toBe(403);
    expect((await fetchAt(app, `${renewed.base}data.json`, own)).status).toBe(403);
    app.revoked.delete("share-1");

    // Past the 3-day session end (Day 3 01:05 UTC): both addresses end.
    vi.setSystemTime(Date.UTC(2026, 11, 6, 1, 5, 0));
    expect((await fetchAt(app, `${first.base}data.json`, own)).status).toBe(401);
    expect((await fetchAt(app, `${renewed.base}data.json`, own)).status).toBe(401);

    // Short sessions (< 24h, e.g. 600s untracked login or 23h session) keep exact original P083
    // behavior: standalone lifetime capped at 1h (min(expiresAt, now + 1h)), renewed hourly.
    const short = await openFor("ada", "short-1", 600);
    expect(short.expires - Date.now()).toBeLessThanOrEqual(600_000);
    vi.setSystemTime(Date.now() + 601_000);
    expect((await fetchAt(app, `${short.base}data.json`, own)).status).toBe(401);

    const subDay = await openFor("ada", "subday-23h", 23 * 3_600);
    expect(subDay.expires - Date.now()).toBeGreaterThan(3_590_000);
    expect(subDay.expires - Date.now()).toBeLessThanOrEqual(3_600_000);
    vi.setSystemTime(Date.now() + 3_700_000);
    expect((await fetchAt(app, subDay.base, navigate)).status).toBe(401);
    expect((await fetchAt(app, `${subDay.base}data.json`, own)).status).toBe(200);
    const subDayRenewed = (await (
      await fetchAt(app, `${subDay.base}__porthole/renew`, own)
    ).json()) as { base: string; expires: number };
    expect(subDayRenewed.base).not.toBe(subDay.base);
    expect(subDayRenewed.expires - Date.now()).toBeLessThanOrEqual(3_600_000);
    expect((await fetchAt(app, subDayRenewed.base, navigate)).status).toBe(200);

    // 23:30 UTC open: a 24h grant (86400s) yields 1.5h until Day+1 01:00 UTC (at 01:05 ownLoad is 401);
    // a 48h grant (2 * 86400s) guarantees >= 25h across UTC midnight and renews cleanly at 00:55 UTC.
    vi.setSystemTime(Date.UTC(2026, 11, 10, 23, 30, 0));
    const oneDayLate = await openFor("ada", "late-24h", 86_400);
    const twoDayLate = await openFor("ada", "late-48h", 2 * 86_400);
    expect(oneDayLate.expires).toBe(Date.UTC(2026, 11, 11, 1, 0, 0));
    expect(twoDayLate.expires).toBe(Date.UTC(2026, 11, 11, 1, 0, 0));
    vi.setSystemTime(Date.UTC(2026, 11, 11, 0, 55, 0));
    const twoDayRenewed = (await (
      await fetchAt(app, `${twoDayLate.base}__porthole/renew`, own)
    ).json()) as { base: string; expires: number };
    expect(twoDayRenewed.base).not.toBe(twoDayLate.base);
    expect(twoDayRenewed.expires).toBe(Date.UTC(2026, 11, 12, 1, 0, 0));
    vi.setSystemTime(Date.UTC(2026, 11, 11, 1, 5, 0));
    expect((await fetchAt(app, `${oneDayLate.base}data.json`, own)).status).toBe(401);
    expect((await fetchAt(app, `${twoDayLate.base}data.json`, own)).status).toBe(200);
    expect((await fetchAt(app, twoDayRenewed.base, navigate)).status).toBe(200);
  });

  it("bucketed (>= 24h) sessions reuse the ticket's authorize allow on immediate subresources while revoking new frames and cached subresources at once", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2026, 11, 10, 10, 0, 0));
    let allow = true;
    let checks = 0;
    const server = createServer({
      content: { domain: DOMAIN, scheme: "https" },
      secret,
      hostOrigins: [HOST],
      configs: {
        artifact: presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] }),
      },
      artifacts: fileStore({ "site@1": SET("1") }),
      authorize: {
        ttlSeconds: 30,
        check: () => {
          checks += 1;
          return allow ? { allow: true } : { allow: false, code: "revoked" };
        },
      },
    });

    const firstLoc = await server.issue(site("1"), {
      viewer: "ada",
      subject: "s1",
      sessionSeconds: 2 * 86_400,
    });
    const firstDoc = await server.handle(req(firstLoc.url, navigate));
    expect(firstDoc?.status).toBe(200);
    expect(checks).toBe(1);
    const base = /"address":"([^"]+)"/u.exec((await firstDoc?.text()) ?? "")?.[1] ?? "";
    expect(base).toContain("/__porthole/f/");

    // Immediate subresource reuses the ticket's 30s authorize allow without a second check.
    const asset = await server.handle(
      req(`${base}data.json`, { ...subresource("empty"), referer: base }),
    );
    expect(asset?.status).toBe(200);
    expect(checks).toBe(1);

    // Revoking immediately denies a new ticket open AND evicts the bucketed subresource cache.
    allow = false;
    vi.setSystemTime(Date.UTC(2026, 11, 10, 10, 0, 5));
    const secondLoc = await server.issue(site("1"), {
      viewer: "ada",
      subject: "s1",
      sessionSeconds: 2 * 86_400,
    });
    const secondDoc = await server.handle(req(secondLoc.url, navigate));
    expect(secondDoc?.status).toBe(403);
    expect(checks).toBe(2);

    const revokedAsset = await server.handle(
      req(`${base}data.json`, { ...subresource("empty"), referer: base }),
    );
    expect(revokedAsset?.status).toBe(403);
    expect(checks).toBe(3);
  });

  it("a tab: a subresource without a session is refused with no state; only a page opening begins an entry", async () => {
    const app = tabs();
    for (const mode of ["cors", "no-cors", "same-origin"]) {
      const answer = await app.content.fetch(
        new Request(`${origin("abc")}/v/1/data.json`, {
          headers: { "sec-fetch-mode": mode, "sec-fetch-dest": "empty" },
        }),
      );
      expect(answer?.status, mode).toBe(401);
      expect(answer?.headers.get("set-cookie"), mode).toBeNull();
      expect(answer?.headers.get("cache-control"), mode).toBe("no-store");
    }
    const page = await app.content.fetch(
      new Request(`${origin("abc")}/v/1/`, {
        headers: { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" },
      }),
    );
    expect(page?.status).toBe(302);
    expect(page?.headers.get("set-cookie")).toContain("porthole-n-");
  });

  it("a tab: files are immutable only where the app says the base is pinned; the most specific base serves", async () => {
    const instance = (version: string): InstanceRef => ({
      scope: "abc",
      document: { kind: "artifact", id: "abc", version },
    });
    const store = fileStore({ "abc@1": SET("1"), "abc@2": SET("2") });
    const content = createContentHost<{ id: string }>({
      domain: "usercontent.example.net",
      appOrigins: [APP],
      secret: "a test secret that is at least thirty-two bytes long",
      configs: (source) => ({
        artifact: presets.artifact({ isolation: "domain", contentOrigins: [source] }),
      }),
      name: prefixedName("a-"),
      instance: () => null,
      access: (_instance, viewer) => (viewer === null ? null : { viewer: viewer.id }),
      source: store.get,
      entry: {
        authorizeUrl: AUTHORIZE,
        // "/latest/…" is the latest, not pinned; "/v/1/…" version 1, pinned.
        at: (_scope, path) =>
          path.startsWith("/latest/")
            ? { instance: instance("2"), base: "/latest/" }
            : path.startsWith("/v/1/")
              ? { instance: instance("1"), base: "/v/1/", pinned: true }
              : null,
      },
    });
    const authorize = content.authorize(() => ({ id: "ada" }));
    const browser = new Browser();
    const open = async (url: string, extra: Record<string, string> = {}) => {
      let at = url;
      for (;;) {
        const request = new Request(at, { headers: browser.headers(extra) });
        const answer = at.startsWith(APP) ? await authorize(request) : await content.fetch(request);
        browser.keep(answer as Response);
        if (![302, 303, 307].includes(answer?.status ?? 0)) {
          return answer as Response;
        }
        at = new URL(answer?.headers.get("location") ?? "", at).href;
      }
    };
    await open(`${origin("abc")}/latest/`);
    const latest = await open(`${origin("abc")}/latest/style.css`, subresource("style"));
    expect(latest.headers.get("cache-control")).toBe("private, no-cache");
    await open(`${origin("abc")}/v/1/`);
    const pinned = await open(`${origin("abc")}/v/1/style.css`, subresource("style"));
    expect(pinned.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
    expect(await pinned.text()).toContain("rgb(1, 0, 0)");
  });

  it("an entry's base and file stay what they say: no dot segment, no odd character, nothing past the base", async () => {
    const server = createServer({
      content: { domain: DOMAIN, scheme: "https", name: prefixedName("a-") },
      secret,
      hostOrigins: [HOST],
      configs: { artifact: presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] }) },
      artifacts: fileStore({ "site@1": SET("1") }),
      entry: { authorizeUrl: `${HOST}/porthole/authorize` },
    });
    const begun = await server.handle(
      new Request(`https://a-x.${DOMAIN}/`, {
        headers: { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" },
      }),
    );
    const state = server.entryState(
      new URL(begun?.headers.get("location") ?? "").searchParams.get("state") ?? "",
    );
    expect(state).not.toBeNull();
    const instance: InstanceRef = {
      scope: "x",
      document: { kind: "artifact", id: "site", version: "1" },
    };
    for (const address of [
      { base: "/v/../" },
      { base: "/v/./" },
      { base: "/a;b/" },
      { base: "/a,b/" },
      { base: "/a'b/" },
      { base: "/a b/" },
      { base: "/v/1" },
      { base: "/__porthole/x/" },
      { base: "/v/1/", file: "../2/index.html" },
      { base: "/v/1/", file: "a/%2e%2e/%2E%2e/x" },
      { base: "/v/1/", file: "a\\..\\x" },
      { base: "/v/1/", file: "/x" },
      { base: "/v/1/", file: "a?b" },
    ]) {
      await expect(
        server.enterBy(state as NonNullable<typeof state>, instance, { viewer: "ada" }, address),
        JSON.stringify(address),
      ).rejects.toThrow(TypeError);
    }
    await expect(
      server.enterBy(
        state as NonNullable<typeof state>,
        instance,
        { viewer: "ada" },
        { base: "/v/1.2/", file: "a b.png", pinned: true },
      ),
    ).resolves.toContain("/__porthole/entry?code=");
    expect(versionedAddress("/v/./x")).toBeNull();
    expect(versionedAddress("/v/../x")).toBeNull();
  });

  it("the host is never told a sealed address: a report's, a blocked navigation's (P083)", () => {
    const token = "A".repeat(60);
    const sealed = `https://a-x.${DOMAIN}/__porthole/f/${token}/`;
    expect(withoutSealedAddresses(`TypeError: x at ${sealed}assets/app.js:1:2`)).toBe(
      "TypeError: x at ./assets/app.js:1:2",
    );
    expect(withoutSealedAddresses(`/__porthole/f/${token}/notes.txt`)).toBe("./notes.txt");
    expect(addressWithoutQuery("./notes.txt?secret=1")).toBe("./notes.txt?…");
  });

  it("the host takes `porthole/navigating` only from a display whose pages may come with files, for one load, soon (P084)", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    const run = async (config: PortholeConfig) => {
      const navigated: (() => void)[] = [];
      const listeners: ((message: unknown) => void)[] = [];
      let surfaces = 0;
      const platform: PlatformHost = {
        name: "stand-in",
        createDoor: openingDoor,
        createSurface: () => {
          surfaces += 1;
          return {
            transport: {
              send: () => {},
              listen: (listener) => {
                listeners.push(listener);
                return () => {};
              },
              close: () => {},
            },
            element: null,
            setHeight: () => {},
            setColorScheme: () => {},
            userActivation: () => undefined,
            onNavigated: (listener) => {
              navigated.push(listener);
              return () => {};
            },
            onLoad: () => () => {},
            destroy: () => {},
          };
        },
      };
      const container = {
        ownerDocument: {
          defaultView: { location: { origin: HOST }, navigator: { language: "en" } },
        },
        getBoundingClientRect: () => ({ width: 600 }),
      } as unknown as HTMLElement;
      const locator = {
        locate: () =>
          Promise.resolve({
            url: `https://abc.${DOMAIN}/__porthole/d/x`,
            origin: `https://abc.${DOMAIN}`,
            reports: true,
            door: { url: `https://abc.${DOMAIN}/__porthole/door/x?ticket=d` },
          }),
      };
      const display = createHost(config, { platform, locator }).mount(container, {
        displayId: "d1",
        title: "Page",
        scheme: "light",
        instance: site("1", "abc"),
      });
      const events: string[] = [];
      display.on("navigated", () => events.push("navigated"));
      await vi.advanceTimersByTimeAsync(0);
      const say = () => {
        for (const listener of listeners) {
          listener({ jsonrpc: "2.0", method: "porthole/navigating", params: { url: "./about" } });
        }
      };
      const load = () => navigated.at(-1)?.();
      say();
      load();
      const first = [...events];
      // Banked: said, then a load much later (started again once a late notice can't come, P098).
      say();
      vi.setSystemTime(Date.now() + 11_000);
      load();
      await vi.advanceTimersByTimeAsync(LATE_NOTICE_MS);
      const banked = [...events];
      display.destroy();
      return { first, banked, surfaces };
    };
    const files = await run(presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] }));
    expect(files.first).toEqual([]);
    expect(files.banked).toEqual(["navigated"]);
    const widget = await run(
      presets.inlineWidget({ isolation: "domain", contentOrigins: [CONTENT] }),
    );
    expect(widget.first).toEqual(["navigated"]);
  });

  // P098: a set's page whose notice came late (on Chromium a cross-process postMessage can reach
  // the host after the next page's load) is the same display: nothing the frame asked meanwhile
  // was answered, and it is answered once the notice for the mounted version comes; a load no
  // notice explained starts the display again once the wait is over (pages-of-set.test.ts says
  // the rest).
  it("a display waits LATE_NOTICE_MS for a set's page's late notice, answering nothing meanwhile (P098)", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    const navigated: (() => void)[] = [];
    const listeners: ((message: unknown) => void)[] = [];
    const sent: unknown[] = [];
    let surfaces = 0;
    const platform: PlatformHost = {
      name: "stand-in",
      createDoor: openingDoor,
      createSurface: () => {
        surfaces += 1;
        return {
          transport: {
            send: (message) => void sent.push(message),
            listen: (listener) => {
              listeners.push(listener);
              return () => {};
            },
            close: () => {},
          },
          element: null,
          setHeight: () => {},
          setColorScheme: () => {},
          userActivation: () => undefined,
          onNavigated: (listener) => {
            navigated.push(listener);
            return () => {};
          },
          onLoad: () => () => {},
          destroy: () => {},
        };
      },
    };
    const container = {
      ownerDocument: {
        defaultView: { location: { origin: HOST }, navigator: { language: "en" } },
      },
      getBoundingClientRect: () => ({ width: 600 }),
    } as unknown as HTMLElement;
    const locator = {
      locate: () =>
        Promise.resolve({
          url: `https://abc.${DOMAIN}/__porthole/d/x`,
          origin: `https://abc.${DOMAIN}`,
          reports: true,
          door: { url: `https://abc.${DOMAIN}/__porthole/door/x?ticket=d` },
        }),
    };
    const display = createHost(
      presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] }),
      {
        platform,
        locator,
      },
    ).mount(container, {
      displayId: "d1",
      title: "Page",
      scheme: "light",
      instance: site("1", "abc"),
    });
    const events: string[] = [];
    display.on("navigated", () => events.push("navigated"));
    await vi.advanceTimersByTimeAsync(0);
    const say = (message: unknown) => {
      for (const listener of listeners.slice()) {
        listener(message);
      }
    };
    const ping = (id: number) => ({ jsonrpc: "2.0", id, method: "ping", params: {} });
    const answered = (id: number) =>
      sent.some((each) => (each as { id?: unknown; result?: unknown }).id === id);
    say(ping(1));
    expect(answered(1)).toBe(true);
    // A load, then a request, then the arriving page's notice for this version.
    navigated.at(-1)?.();
    say(ping(2));
    await vi.advanceTimersByTimeAsync(LATE_NOTICE_MS - 1);
    expect(answered(2)).toBe(false);
    say({
      jsonrpc: "2.0",
      method: "porthole/navigating",
      params: { url: "./about", arrived: true, set: { id: "site", version: "1" } },
    });
    expect(answered(2)).toBe(true);
    await vi.advanceTimersByTimeAsync(LATE_NOTICE_MS);
    expect({ events, surfaces }).toEqual({ events: [], surfaces: 1 });
    // A load nobody announced: its request never answered, the display started again.
    navigated.at(-1)?.();
    say(ping(3));
    await vi.advanceTimersByTimeAsync(LATE_NOTICE_MS);
    expect(answered(3)).toBe(false);
    expect({ events, surfaces }).toEqual({ events: ["navigated"], surfaces: 2 });
    display.destroy();
  });

  // P156: the host hears which page of the set the frame moved to, named as a place names it
  // (P155), once each, after the run's `initialized`; a run started again is on the page the host
  // framed (pages-of-set.test.ts says which notices and loads tell it).
  /** A served file set's display on a stand-in platform, what it told of its pages, and the frame's words. */
  async function pagesDisplay() {
    const navigated: (() => void)[] = [];
    const listeners: ((message: unknown) => void)[] = [];
    const platform: PlatformHost = {
      name: "stand-in",
      createDoor: openingDoor,
      createSurface: () => ({
        transport: {
          send: () => {},
          listen: (listener) => {
            listeners.push(listener);
            return () => {};
          },
          close: () => {},
        },
        element: null,
        setHeight: () => {},
        setColorScheme: () => {},
        userActivation: () => undefined,
        onNavigated: (listener) => {
          navigated.push(listener);
          return () => {};
        },
        onLoad: () => () => {},
        destroy: () => {},
      }),
    };
    const container = {
      ownerDocument: {
        defaultView: { location: { origin: HOST }, navigator: { language: "en" } },
      },
      getBoundingClientRect: () => ({ width: 600 }),
    } as unknown as HTMLElement;
    const locator = {
      locate: () =>
        Promise.resolve({
          url: `https://abc.${DOMAIN}/__porthole/d/x`,
          origin: `https://abc.${DOMAIN}`,
          reports: true,
          door: { url: `https://abc.${DOMAIN}/__porthole/door/x?ticket=d` },
        }),
    };
    const display = createHost(
      presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] }),
      { platform, locator },
    ).mount(container, {
      displayId: "d1",
      title: "Page",
      scheme: "light",
      instance: site("1", "abc"),
    });
    const events: string[] = [];
    display.on("initialized", () => events.push("initialized"));
    display.on("page", ({ page }) => events.push(page));
    await vi.advanceTimersByTimeAsync(0);
    const say = (message: unknown) => {
      for (const listener of listeners.slice()) {
        listener(message);
      }
    };
    const SET_1 = { id: "site", version: "1" };
    return {
      display,
      events,
      load: () => navigated.at(-1)?.(),
      arrived: (url: string) =>
        say({
          jsonrpc: "2.0",
          method: "porthole/navigating",
          params: { url, arrived: true, set: SET_1 },
        }),
      leaving: (url: string) =>
        say({ jsonrpc: "2.0", method: "porthole/navigating", params: { url, set: SET_1 } }),
      // Another version's page: a load that waits for its word is started again at once (P098).
      foreign: (url: string) =>
        say({
          jsonrpc: "2.0",
          method: "porthole/navigating",
          params: { url, arrived: true, set: { id: "site", version: "2" } },
        }),
      ready: () => say({ jsonrpc: "2.0", method: "ui/notifications/initialized", params: {} }),
    };
  }

  it("tells the host each page of the set the frame moves to, after the run's initialized (P156)", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    const { display, events, load, arrived, leaving, ready } = await pagesDisplay();
    // A move before the handshake is told right after it.
    arrived("./about?id=7#team");
    expect(events).toEqual([]);
    ready();
    expect(events).toEqual(["initialized", "./about"]);
    // Once for each page: the leaving page's word and the arriving page's are one move; a page's
    // query and fragment are never told.
    leaving("./docs/my%20report.html?token=x#s");
    load();
    arrived("./docs/my%20report.html?token=x#s");
    leaving("./");
    load();
    // An address that is no place's page names none; the load is still the set's.
    arrived("https://elsewhere.test/about");
    arrived("./a b.html");
    expect(events).toEqual(["initialized", "./about", "./docs/my%20report.html", "./"]);
    // A run started again (a load nobody announced, past every page's word) starts on the page the
    // host framed.
    await vi.advanceTimersByTimeAsync(PAGE_OF_SET_MS);
    load();
    await vi.advanceTimersByTimeAsync(LATE_NOTICE_MS);
    await vi.advanceTimersByTimeAsync(0);
    events.length = 0;
    ready();
    arrived("./");
    expect(events).toEqual(["initialized", "./"]);
    display.destroy();
  });

  // After the review of P156: a page's notices reach the host before any of the bridge's gates, so
  // a page that says it moved again and again, with no load, is told at most PAGES_PER_SECOND a
  // second; the page it is on last is told once the second frees, and a new run forgets it.
  it("tells at most PAGES_PER_SECOND pages a second, the latest once the second frees (P156)", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    const { display, events, load, arrived, foreign, ready } = await pagesDisplay();
    ready();
    events.length = 0;
    const burst = Array.from({ length: 20 }, (_, n) => (n % 2 === 0 ? "./a" : "./b"));
    for (const page of burst) {
      arrived(page);
    }
    arrived("./c");
    expect(events).toEqual(["./a", "./b", "./a", "./b"].slice(0, PAGES_PER_SECOND));
    await vi.advanceTimersByTimeAsync(999);
    expect(events).toHaveLength(PAGES_PER_SECOND);
    await vi.advanceTimersByTimeAsync(1);
    expect(events.slice(PAGES_PER_SECOND)).toEqual(["./c"]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(events.slice(PAGES_PER_SECOND)).toEqual(["./c"]);
    // A run started again while a page waits to be told: it never is.
    for (const page of burst) {
      arrived(page);
    }
    const told = events.length;
    // The first burst's four and its last page, then this burst's four.
    expect(told).toBe(PAGES_PER_SECOND * 2 + 1);
    // The burst's last word takes the next load as that page (still waiting to be told); a load no
    // word explained, then another version's page, starts the display again.
    load();
    load();
    foreign("./x");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(events).toHaveLength(told);
    display.destroy();
  });
});

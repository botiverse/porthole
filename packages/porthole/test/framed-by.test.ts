import { createHash } from "node:crypto";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { presets } from "../src/index.ts";
import type { InstanceRef } from "../src/isolation/types.ts";
import { includesOrigin, normalOrigin } from "../src/isolation/served.ts";
import {
  createContentHost,
  createServer,
  doorResponse,
  doorStatusResponse,
  statusPage,
  type ServerOptions,
} from "../src/server/index.ts";
import {
  ENTER_SCRIPT_PATH,
  pageScript,
  STATUS_SCRIPT_PATH,
  STRICT_ENTER_SCRIPT_PATH,
  STRICT_STATUS_SCRIPT_PATH,
} from "../src/server/pages.ts";
import { ANNOTATE_RUNTIME } from "../src/shell/annotate.ts";
import { FIND_RUNTIME } from "../src/shell/find.ts";
import { LEGACY_GLOBALS_RUNTIME } from "../src/shell/legacy.ts";
import { SHELL_RUNTIME } from "../src/shell/runtime.ts";
import { USE_RUNTIME } from "../src/shell/use.ts";
import { FRAME_STATUS_METHOD } from "../src/isolation/types.ts";

/**
 * `framedBy` (P141): an outer page's origins that may be an ancestor of every frame a host shows,
 * above the host's own page. They are in every `frame-ancestors` Porthole sends and nowhere else:
 * never a host origin a frame hears or tells, never in a page's `data-porthole-hosts` or a shell's
 * plan. Where they are set, a page says `*` (a desktop scheme among the
 * host origins) only to a parent the engine names as a host origin, never to an outer page.
 */

const secret = new Uint8Array(32).fill(7);
const HOST = "https://app.example.com";
const DESKTOP = "ferry://app";
const DECK = "https://deck.example.net";
const DOMAIN = "example-usercontent.com";
const CONTENT = `https://*.${DOMAIN}`;

const encode = (text: string) => new TextEncoder().encode(text);
const files: Record<string, string> = {
  "index.html": `<!doctype html><html><head><script src="./app.js"></script></head><body>files</body></html>`,
  "app.js": "window.ran = true;",
  "notes.txt": "hi",
};
const fileSet = {
  files: Object.fromEntries(
    Object.entries(files).map(([name, body]) => [
      name,
      { size: encode(body).byteLength, sha256: "", type: "text/plain" },
    ]),
  ),
  read: (name: string) =>
    Promise.resolve(files[name] === undefined ? null : encode(files[name] ?? "")),
};

const configs = {
  inlineWidget: presets.inlineWidget({ isolation: "domain", contentOrigins: [CONTENT] }),
  artifact: presets.artifact({ isolation: "domain", contentOrigins: [CONTENT] }),
  mcpApp: presets.mcpApp({ isolation: "domain", contentOrigins: [CONTENT] }),
  url: presets.url({ contentOrigins: [CONTENT] }),
  artifactFrames: presets.artifact({
    isolation: "domain",
    contentOrigins: [CONTENT],
    nestedFrames: "own",
  }),
};

function server(extra: Partial<ServerOptions> = {}) {
  return createServer({
    content: { domain: DOMAIN, scheme: "https" },
    secret,
    hostOrigins: [HOST, DESKTOP],
    framedBy: [DECK],
    configs,
    artifacts: {
      get: (id) =>
        Promise.resolve(
          id === "set" ? fileSet : { html: "<!doctype html><html><body><p>one</p></body></html>" },
        ),
    },
    upstream: () => new Response("<!doctype html><p>app</p>", { headers: { "x-app": "1" } }),
    ...extra,
  });
}

const ask = (url: string, dest = "iframe", headers: Record<string, string> = {}) =>
  new Request(url, {
    headers: { "sec-fetch-dest": dest, "sec-fetch-site": "cross-site", ...headers },
  });

const cookieOf = (response: Response): string =>
  (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

/** The `frame-ancestors` sources of every policy a response carries (null: none names it). */
function ancestorsOf(response: Response): string[] | null {
  const policies = (response.headers.get("content-security-policy") ?? "")
    .split(/[;,]/u)
    .map((each) => each.trim())
    .filter((each) => each.startsWith("frame-ancestors "));
  return policies.length === 0 ? null : policies.flatMap((each) => each.split(/\s+/u).slice(1));
}

/**
 * Every kind of answer `/server` frames, under one `framedBy`: a shell, an artifact page, a page of
 * a file set and its files, a page's own frames, an MCP
 * Apps proxy, a door and a used door, a url-mode app's entry page and its answers, the 401, 404
 * and renew answers.
 */
async function everyAnswer(porthole: ReturnType<typeof server>) {
  const answers: { readonly name: string; readonly response: Response }[] = [];
  const keep = async (name: string, response: Response | null) => {
    expect(response, name).not.toBeNull();
    answers.push({ name, response: response! });
    return response!;
  };
  const shellAt: InstanceRef = { scope: "s1", document: { kind: "shell", preset: "inlineWidget" } };
  const shell = await porthole.issue(shellAt, { viewer: "v" });
  const shown = await keep("shell", await porthole.handle(ask(shell.url)));
  expect(shown.status).toBe(200);
  await keep("shell's ticket used", await porthole.handle(ask(shell.url)));
  await keep("not found", await porthole.handle(ask(`${shell.origin}/nothing/here`)));
  if (shell.door !== undefined) {
    await keep("door", await porthole.handle(ask(shell.door.url)));
    await keep("door used", await porthole.handle(ask(shell.door.url)));
  }
  const page = await porthole.issue(
    { scope: "s2", document: { kind: "artifact", id: "page", version: "1" } },
    { viewer: "v" },
  );
  await keep("artifact page", await porthole.handle(ask(page.url)));
  const proxy = await porthole.issue(
    { scope: "s3", document: { kind: "mcp-proxy" } },
    { viewer: "v" },
  );
  await keep("mcp app proxy", await porthole.handle(ask(proxy.url)));
  for (const [scope, config] of [
    ["set-1", "artifact"],
    ["set-2", "artifactFrames"],
  ] as const) {
    const set = await porthole.issue(
      { scope, document: { kind: "artifact", id: "set", version: "1", preset: config } },
      { viewer: "v" },
    );
    const entry = await keep(`${config}: a file set's ticket`, await porthole.handle(ask(set.url)));
    const html = await entry.clone().text();
    const base = /"base":"([^"]+)"/u.exec(html)?.[1];
    expect(base, `${config}: the set's sealed base`).toBeDefined();
    const at = new URL(base!, set.origin).href;
    await keep(`${config}: its page at its base`, await porthole.handle(ask(at)));
    await keep(`${config}: its script`, await porthole.handle(ask(`${at}app.js`, "script")));
    await keep(`${config}: a text file`, await porthole.handle(ask(`${at}notes.txt`, "empty")));
    await keep(
      `${config}: a renewal from elsewhere`,
      await porthole.handle(ask(`${at}__porthole/renew`, "empty")),
    );
  }
  const app = await porthole.issue(
    { scope: "u1", document: { kind: "external", url: "https://app.test/landing" } },
    { viewer: "v" },
  );
  const entered = await keep("url mode: the entry page", await porthole.handle(ask(app.url)));
  const cookie = cookieOf(entered);
  if (cookie !== "") {
    await keep(
      "url mode: the app's answer",
      await porthole.handle(ask(`${app.origin}/landing`, "iframe", { cookie })),
    );
  }
  return answers;
}

describe("framedBy is checked like a host origin (P141)", () => {
  const base = {
    content: { domain: DOMAIN, scheme: "https" as const },
    secret,
    hostOrigins: [HOST],
    configs: {},
  };

  it("takes exact https origins, and http on loopback", () => {
    expect(() => createServer({ ...base, framedBy: [DECK] })).not.toThrow();
    expect(() =>
      createServer({ ...base, framedBy: ["http://localhost:5173", "http://127.0.0.1:8080"] }),
    ).not.toThrow();
  });

  it("refuses a wildcard, a path, a keyword, a list, null, a desktop scheme and plain http", () => {
    for (const bad of [
      "https://*.example.net",
      "https://deck.example.net/",
      "https://deck.example.net/app",
      "https://Deck.example.net",
      "*",
      "'self'",
      "https://deck.example.net https://evil.example",
      "https://deck.example.net; script-src *",
      "null",
      "ferry://app",
      "http://deck.example.net",
      "",
    ]) {
      expect(() => createServer({ ...base, framedBy: [bad] }), bad).toThrow(/framedBy/u);
    }
  });

  it("refuses a host origin (it frames and talks already) and the content domain's site", () => {
    expect(() => createServer({ ...base, framedBy: [HOST] })).toThrow(/host origin already/u);
    expect(() => createServer({ ...base, framedBy: [`https://deck.${DOMAIN}`] })).toThrow(
      /same site/u,
    );
    expect(() => createServer({ ...base, framedBy: [`https://${DOMAIN}`] })).toThrow(/same site/u);
  });

  it("the helpers a content Worker of its own answers with check them too", () => {
    expect(() =>
      doorResponse({ hostOrigins: [HOST], framedBy: ["https://*.deck.example"] }),
    ).toThrow(/framedBy/u);
    expect(() =>
      statusPage({ status: 401, title: "t", detail: "d", hostOrigins: [HOST], framedBy: [HOST] }),
    ).toThrow(/host origin/u);
  });
});

describe("framedBy's port and host are as a browser serializes them (P145, Ferryman's edges probe of 0.15.0)", () => {
  const hostOrigins = [HOST, "ferry://app"];
  const base = {
    content: { domain: DOMAIN, scheme: "https" as const },
    secret,
    hostOrigins,
    configs: {},
  };
  const kitWith = (framedBy: readonly string[]) =>
    createContentHost<null>({
      domain: DOMAIN,
      appOrigins: hostOrigins,
      framedBy,
      secret,
      configs: {},
      instance: () => null,
      access: () => null,
    });
  /** Every place that takes `framedBy`, each throwing or not for `origin`. */
  const takers: readonly (readonly [string, (origin: string) => unknown])[] = [
    ["createServer", (origin) => createServer({ ...base, framedBy: [origin] })],
    ["the host kit", (origin) => kitWith([origin])],
    [
      "statusPage",
      (origin) =>
        statusPage({ status: 404, title: "t", detail: "d", hostOrigins, framedBy: [origin] }),
    ],
    ["doorResponse", (origin) => doorResponse({ hostOrigins, framedBy: [origin] })],
    [
      "doorStatusResponse",
      (origin) =>
        doorStatusResponse({ hostOrigins, framedBy: [origin], status: 401, reason: "session" }),
    ],
  ];

  it.each([
    "https://deck.example.net:0",
    "https://deck.example.net:00",
    "https://deck.example.net:65536",
    "https://deck.example.net:99999",
    "https://deck.example.net:0443",
    "https://deck.example.net:08443",
    `${HOST}:0443`,
    "http://localhost:0",
    "http://127.0.0.1:65536",
    "https://0x7f.0.0.1",
    "https://0177.0.0.1",
    "https://127.1",
    "https://203.0.113.07",
  ])("refuses %s everywhere it is taken", (origin) => {
    for (const [name, take] of takers) {
      expect(() => take(origin), name).toThrow(/framedBy/u);
    }
  });

  it.each([
    // Refused before (P141, P144), and still.
    HOST,
    `${HOST}:443`,
    "https://deck.example.net.",
    "https://deck.example.net.:8443",
    "https://user@deck.example.net",
    "https://déck.example.net",
    "https://DECK.example.net",
    "https://deck.example.net/x",
    "http://deck.example.net",
    "ferry://App",
  ])("still refuses %s", (origin) => {
    for (const [name, take] of takers) {
      expect(() => take(origin), name).toThrow(/framedBy/u);
    }
  });

  it.each([
    "https://deck.example.net:1",
    "https://deck.example.net:8443",
    "https://deck.example.net:65535",
    // A default port: a browser drops it, and it is compared so (P144).
    "https://deck.example.net:443",
    "https://203.0.113.7",
    "http://localhost:5173",
    "http://127.0.0.1:8080",
    "http://[::1]:3000",
  ])("takes %s everywhere it is taken", (origin) => {
    for (const [name, take] of takers) {
      expect(() => take(origin), name).not.toThrow();
    }
  });

  it("a host origin's port is held the same way", () => {
    for (const origin of [`${HOST}:0`, `${HOST}:99999`, `${HOST}:0443`, "ferry://app:0"]) {
      expect(() => createServer({ ...base, hostOrigins: [origin] }), origin).toThrow(
        /hostOrigins/u,
      );
    }
    expect(() => createServer({ ...base, hostOrigins: [`${HOST}:8443`] })).not.toThrow();
  });

  it("embeds that isn't a boolean throws", () => {
    expect(() => createServer({ ...base, embeds: "true" as unknown as boolean })).toThrow(
      /embeds/u,
    );
  });
});

describe("framedBy is in every frame-ancestors, and nowhere else (P141)", () => {
  it("every answer that names frame-ancestors names the outer page after the host origins; none says it elsewhere", async () => {
    const answers = await everyAnswer(server());
    expect(answers.map(({ name }) => name)).toHaveLength(19);
    for (const { name, response } of answers) {
      const ancestors = ancestorsOf(response);
      if (ancestors !== null) {
        expect(ancestors, `${name}: frame-ancestors`).toContain(DECK);
        expect(ancestors.indexOf(HOST), `${name}: host origin before it`).toBeLessThan(
          ancestors.indexOf(DECK),
        );
      }
      for (const [header, value] of response.headers) {
        if (header !== "content-security-policy") {
          expect(value, `${name}: ${header}`).not.toContain("deck.example.net");
        }
      }
      // Not in a page's body: not in data-porthole-hosts, a shell's plan, or anything it says.
      const body = await response.text();
      expect(body, `${name}: body`).not.toContain("deck.example.net");
    }
    // Every framed document says who may frame it.
    const framed = answers.filter(({ response }) =>
      (response.headers.get("content-type") ?? "").startsWith("text/html"),
    );
    for (const { name, response } of framed) {
      expect(ancestorsOf(response), `${name}: has frame-ancestors`).not.toBeNull();
    }
  });

  it("without framedBy, nothing changes: frame-ancestors is the host origins, no page is strict", async () => {
    const answers = await everyAnswer(server({ framedBy: [] }));
    for (const { name, response } of answers) {
      const ancestors = ancestorsOf(response);
      if (ancestors !== null) {
        expect(ancestors, name).not.toContain(DECK);
      }
      const body = await response.text();
      expect(body, name).not.toContain("data-porthole-strict-parent");
      expect(body, name).not.toContain('"strictParent"');
    }
  });

  it("with framedBy, the pages that may say * are strict about their parent, and the shells' plans too", async () => {
    const answers = await everyAnswer(server());
    const strict = answers.filter(({ name }) =>
      [
        "shell's ticket used",
        "not found",
        "door",
        "door used",
        "url mode: the entry page",
      ].includes(name),
    );
    expect(strict.length).toBeGreaterThan(3);
    for (const { name, response } of strict) {
      expect(await response.text(), name).toContain("data-porthole-strict-parent");
    }
  });

  it("the helpers for a content Worker of its own: framedBy in frame-ancestors, the hosts alone told", async () => {
    for (const response of [
      doorResponse({ hostOrigins: [HOST], framedBy: [DECK] }),
      doorStatusResponse({ status: 401, reason: "session", hostOrigins: [HOST], framedBy: [DECK] }),
      statusPage({ status: 429, title: "t", detail: "d", hostOrigins: [HOST], framedBy: [DECK] }),
    ]) {
      expect(ancestorsOf(response)).toEqual([HOST, DECK]);
      const body = await response.text();
      expect(body).toContain(`data-porthole-hosts="[&#34;${HOST}&#34;]"`);
      expect(body).not.toContain("deck.example.net");
    }
    // The defaults are as before: the host origins alone.
    expect(ancestorsOf(doorResponse({ hostOrigins: [HOST] }))).toEqual([HOST]);
  });
});

describe("an outer page as the parent is never told, nor heard (P141, negative control)", () => {
  /** Runs a page's status script in a frame whose parent the engine names as `parent`. */
  async function statusSaid(strict: boolean, parent: string | undefined) {
    const posted: string[] = [];
    const path = strict ? STRICT_STATUS_SCRIPT_PATH : STATUS_SCRIPT_PATH;
    runInNewContext((await pageScript(path)?.text()) ?? "", {
      window: {
        parent: {
          postMessage: (_message: unknown, origin: string) => {
            if (origin !== "*" && !/^https?:\/\/[^/]+$/u.test(origin)) {
              throw new SyntaxError(`Invalid target origin '${origin}'`);
            }
            posted.push(origin);
          },
        },
      },
      document: {
        querySelector: () => ({
          dataset: {
            portholeHosts: JSON.stringify([HOST, DESKTOP]),
            portholeReason: "session",
            portholeStatus: "401",
            ...(strict ? { portholeStrictParent: "" } : {}),
          },
        }),
      },
      location: parent === undefined ? {} : { ancestorOrigins: [parent] },
    });
    return posted;
  }

  it("a strict page says * only to a parent named as a host origin: never to the outer page, never unnamed", async () => {
    expect(await statusSaid(true, DESKTOP)).toEqual([HOST, "*"]);
    expect(await statusSaid(true, HOST)).toEqual([HOST]);
    expect(await statusSaid(true, DECK)).toEqual([HOST]);
    expect(await statusSaid(true, "null")).toEqual([HOST]);
    expect(await statusSaid(true, undefined)).toEqual([HOST]);
    // The control: without strictness (frame-ancestors the host origins alone), an outer page as
    // the parent would have heard * (were it framable), as an unnamed parent still does.
    expect(await statusSaid(false, DECK)).toEqual([HOST, "*"]);
    expect(await statusSaid(false, undefined)).toEqual([HOST, "*"]);
  });

  it("a content Worker's door and status pages tell the hosts alone", async () => {
    const said = (
      await doorResponse({ hostOrigins: [HOST, DESKTOP], framedBy: [DECK] }).text()
    ).match(/data-porthole-[a-z-]+/gu);
    expect(said).toContain("data-porthole-strict-parent");
    expect(FRAME_STATUS_METHOD).toBe("porthole/notifications/frame-status");
  });
});

describe("the host kit passes framedBy on (P141)", () => {
  const kit = (framedBy?: readonly string[]) =>
    createContentHost<{ id: string }>({
      domain: DOMAIN,
      appOrigins: [HOST],
      ...(framedBy === undefined ? {} : { framedBy }),
      secret,
      configs: { artifact: configs.artifact },
      instance: () => null,
      access: () => null,
      entry: {
        at: () => null,
        handoff: { id: (viewer: { id: string }) => viewer.id, viewer: () => null },
      },
      name: { label: (scope: string) => `a-${scope}`, scopeOf: (label: string) => label.slice(2) },
    } as unknown as Parameters<typeof createContentHost<{ id: string }>>[0]);

  it("its content and its authorize route's pages may be framed below the outer page; the handoff stays the app's", async () => {
    const host = kit([DECK]);
    const page = await host.authorize(() => null)(
      new Request(`${HOST}/porthole/authorize?state=nope`, {
        headers: { "sec-fetch-dest": "iframe" },
      }),
    );
    expect(ancestorsOf(page)).toEqual([HOST, DECK]);
    expect(await page.text()).not.toContain("deck.example.net");
    const handoff = await host.handoff(() => ({ id: "ada" }))(
      new Request(`${HOST}/porthole/handoff`, { method: "POST", headers: { origin: DECK } }),
    );
    expect(handoff.status, "the outer page hands no viewer over").toBe(403);
    const own = await host.handoff(() => ({ id: "ada" }))(
      new Request(`${HOST}/porthole/handoff`, { method: "POST", headers: { origin: HOST } }),
    );
    expect(own.status, "the app's own page still does").toBe(204);
    const content = await host.fetch(ask(`https://a-x.${DOMAIN}/nothing`));
    expect(ancestorsOf(content!)).toEqual([HOST, DECK]);
  });

  it("refuses a bad one as it refuses a bad app origin", () => {
    expect(() => kit(["https://*.deck.example"])).toThrow(/framedBy/u);
    expect(() => kit([HOST])).toThrow(/host origin already/u);
    expect(() => kit([`${HOST}:443`])).toThrow(/host origin already/u);
  });
});

/**
 * 0.14.16's scripts, by their sha256 as a policy names them: the status, entry and door pages'
 * (`git show v0.14.16:packages/porthole/src/server/pages.ts`). 0.14.17 changed them
 * on every path, with a branch only `framedBy` takes (P144, after Ferryman's audit of
 * 0.14.18): without `framedBy` (and without embed, P143), every response that carries one of the
 * pages' scripts carries 0.14.16's again, byte for byte (the shell runtime served documents inline
 * is another matter: P145). The nested page's shell, pinned here until 0.15.3, went with nested
 * pages in 0.16.0 (P149).
 */
const V0_14_16 = {
  status: "'sha256-XB1Co2NQ5DJ8+kmWSugeVUXsldJaHiI7gXXoH+yitRw='",
  enter: "'sha256-Lzrcu1/YmcGN5E7MYSqe2IBdqoDfIZXsCiQn3fJclJY='",
  door: "'sha256-v9Jwr3GLqqhJUL7YFH0fgjsdZgRs8zIYdIvmchvGd3A='",
};
const PINNED_HOSTS = ["https://host.example", "ferry://app"];

const hashOf = (script: string): string =>
  `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
const scriptSrcOf = (response: Response): string =>
  /script-src ([^;]+)/u.exec(response.headers.get("content-security-policy") ?? "")?.[1] ?? "";
const inlineScriptOf = (html: string): string =>
  /<script>([\s\S]*)<\/script>/u.exec(html)?.[1] ?? "";

describe("without framedBy, the pages' scripts are 0.14.16's, byte for byte (P144)", () => {
  it("the status and entry pages' scripts", async () => {
    expect(hashOf((await pageScript(STATUS_SCRIPT_PATH)?.text()) ?? "")).toBe(V0_14_16.status);
    expect(hashOf((await pageScript(ENTER_SCRIPT_PATH)?.text()) ?? "")).toBe(V0_14_16.enter);
  });

  it("the door's, and the status script inline (a door that doesn't open, a relay's status page)", async () => {
    const door = doorResponse({ hostOrigins: PINNED_HOSTS });
    expect(scriptSrcOf(door)).toBe(V0_14_16.door);
    expect(hashOf(inlineScriptOf(await door.text()))).toBe(V0_14_16.door);
    for (const response of [
      doorStatusResponse({ hostOrigins: PINNED_HOSTS, status: 401, reason: "session" }),
      statusPage({ status: 404, title: "t", detail: "d", hostOrigins: PINNED_HOSTS }),
    ]) {
      expect(scriptSrcOf(response)).toBe(V0_14_16.status);
      expect(hashOf(inlineScriptOf(await response.text()))).toBe(V0_14_16.status);
    }
  });

  it("a server without framedBy answers with them: its pages load 0.14.16's scripts, its door carries them", async () => {
    const porthole = server({ framedBy: [] });
    const answers = await everyAnswer(porthole);
    const named = (name: string) => answers.find((each) => each.name === name)?.response;
    for (const name of ["shell's ticket used", "not found"]) {
      expect(await named(name)?.text(), name).toContain(`<script src="${STATUS_SCRIPT_PATH}">`);
    }
    expect(await named("url mode: the entry page")?.text()).toContain(
      `<script src="${ENTER_SCRIPT_PATH}">`,
    );
    const { origin } = await porthole.issue(
      { scope: "s9", document: { kind: "shell", preset: "inlineWidget" } },
      { viewer: "v" },
    );
    for (const [path, hash] of [
      [STATUS_SCRIPT_PATH, V0_14_16.status],
      [ENTER_SCRIPT_PATH, V0_14_16.enter],
    ] as const) {
      const served = await porthole.handle(ask(`${origin}${path}`, "script"));
      expect(hashOf((await served?.text()) ?? ""), path).toBe(hash);
    }
    for (const name of ["door", "door used"]) {
      const response = named(name);
      expect(response, name).toBeDefined();
      expect([V0_14_16.door, V0_14_16.status], name).toContain(scriptSrcOf(response!));
    }
  });

  it("with framedBy, the strict pages load scripts of their own, and the default paths still serve 0.14.16's", async () => {
    const porthole = server();
    const answers = await everyAnswer(porthole);
    const named = (name: string) => answers.find((each) => each.name === name)?.response;
    expect(await named("not found")?.text()).toContain(
      `<script src="${STRICT_STATUS_SCRIPT_PATH}">`,
    );
    expect(await named("url mode: the entry page")?.text()).toContain(
      `<script src="${STRICT_ENTER_SCRIPT_PATH}">`,
    );
    const { origin } = await porthole.issue(
      { scope: "s9", document: { kind: "shell", preset: "inlineWidget" } },
      { viewer: "v" },
    );
    for (const path of [STRICT_STATUS_SCRIPT_PATH, STRICT_ENTER_SCRIPT_PATH]) {
      const served = await porthole.handle(ask(`${origin}${path}`, "script"));
      expect(await served?.text(), path).toContain("portholeStrictParent");
    }
    const served = await porthole.handle(ask(`${origin}${STATUS_SCRIPT_PATH}`, "script"));
    expect(hashOf((await served?.text()) ?? "")).toBe(V0_14_16.status);
    const door = doorResponse({ hostOrigins: PINNED_HOSTS, framedBy: [DECK] });
    expect(scriptSrcOf(door)).not.toBe(V0_14_16.door);
    expect(hashOf(inlineScriptOf(await door.text()))).toBe(scriptSrcOf(door));
  });
});

/**
 * The shell runtime every served document inlines (a served shell, an artifact page, a file set's
 * pages, the MCP Apps proxy): not 0.14.16's. It carries P142's changes (0.14.18) and
 * P143's `hostless` branches (0.15.0), inert wherever the plan names a host. 0.15.0 said "the
 * default path is 0.14.16's again, byte for byte", which held for the four scripts above and every
 * header, not for this (Ferryman's audit of 0.15.0, P145). No hash covers it (`script-src` is
 * `'unsafe-inline'` for these documents), so it is pinned here: a change to its bytes fails this
 * test, and is said in the CHANGELOG, not assumed away (0.15.2: annotations', P147; 0.15.3: the
 * shell's, P148; 0.16.0: the shell's again, P149; 0.16.1: annotations', P150; 0.17.0:
 * annotations' again, P152; 0.17.1: annotations' again, P153; 0.17.2: the shell's, annotations'
 * and find's, where a frame's host's opener is heard too, P154; 0.18.0: the shell's and
 * annotations', where the page's place is told, P155). From
 * `git show v0.15.0:…/src/shell/*.ts` and `git show v0.14.16:…` (`SHELL_RUNTIME`,
 * `ANNOTATE_RUNTIME`, `FIND_RUNTIME`, `USE_RUNTIME`, `LEGACY_GLOBALS_RUNTIME`).
 */
const RUNTIME_V0_16_0 = {
  // 0.15.0's, and 0.15.2's, was 'sha256-kafLnuVV2E6YUJtxXEooMNi8MNwbMJRdYi+0PTOe1RA='; 0.15.3's
  // told a nested page's shell its real presses (P148: 'sha256-kWx9H3mLZTPs2MHT4fmpNuaZN9qIXLAVePeULjBsq/U=').
  // 0.16.0's is 0.15.2's less nine lines: the hook by which a nested page's shell renewed its
  // files' address, gone with nested pages (P149). `git diff v0.15.2 -- src/shell/runtime.ts`
  // shows those lines and no others. 0.16.0's to 0.17.1's was
  // 'sha256-RWgbBR8osnoAwlATYK0bglHOOpBB8KVrDa1OM6+gWRQ=': since, a message from the frame's
  // parent's opener is the host's too (P154): 0.17.2's was
  // 'sha256-caJHuetRkbA94i7oqCBmRQHt+twKw7mImfbFmZ/X7V8='. Since, a request a spliced runtime
  // answers itself is left to it (ownRequests, P155), as 0.18.0's CHANGELOG says.
  // 'sha256-5n++o5niQlBT2Ct3VftRQpwkcic7ckT4fCKM3yNVHSM=': 0.18.0–0.19.0 (ownRequests, P155).
  // 'sha256-15c6y8SD3nNCDA4qYg39k2Jq6iui9pACTZ6jbfiD+V8=': 0.20.0 (frame presses & unhandled Escapes, P157).
  // 'sha256-A5dS37XAP3cNcRXZ7qHkuVvvaDF+8qEhB1BIodrbWME=': 0.21.0–0.22.0 (host-controlled touch text-selection guard, P158).
  // 'sha256-kQ5exMLmmcQ0p1EgSV2+XqOQ1HLYneKjWcDURdnjpvo=': 0.23.0–0.23.1 (default non-selectable interactive controls, P160).
  // Since: external script preload/modulepreload ahead of runScripts's ordered execution loop (P161)
  // and no-churn same-bucket renewal in adopt/renew (P083 amendment).
  shell: "'sha256-iMchxtZ/4T/fXRURMLdCgGfp+hO+JY4oXvfF03qHMQQ='",
  // 0.15.0's was 'sha256-3PZMe4arifdWHJU1jS0laR49wiWc/uBWIFddGJPyf/w=': 0.15.2's marks ride the
  // document's scroll (P147). 0.16.0's was 'sha256-uQ77dZDXcY6pKRoTylHpGXY+ZhhCt4WZhB/qDTQJ6BE=':
  // 0.16.1's, where an element pick says where it was picked (P150), was
  // 'sha256-mEENXVKL++jLcp/UWE5v13gg234n9psEOCsXkq9eu9E='. 0.17.0's, where an anchor says where
  // it is in the page (P152), was 'sha256-yz31SX8KdgOpDylMsmeHkO0AM3pJ0ox6P3kb7BKROBM=': since, an
  // element holding its own heading is placed under it, and the page's only h1 is left out (P153):
  // 0.17.1's was 'sha256-Z1HU4ZHOiUc3K0TNNyW6bU5iKm3NF2+/nOBq5JpOdh8='. Since, annotations' and
  // find's hear the host's opener too (P154): find's, 0.15.0's to 0.17.1's, was
  // 'sha256-invvWJWqsN6Zv0kMLG2eeofMX6XmKNSqsvYydiElDGc='. 0.17.2's annotations' was
  // 'sha256-JkvA19tibKXHXxRa7RTO0gAU3BQaaP1Wkh+H4Z55Zv8=': since, every `selected` says where the
  // reader is in the page, and the host may ask it (P155). 0.18.0–0.21.0's was
  // 'sha256-HjgCD7pOdmrsiCS7nqbqoG5+Qm9WhmnLOfpmRUOCCYI=': since, text highlights paint via the
  // CSS Custom Highlight API and the annotation layer uses document-coordinate position:absolute
  // instead of a fixed scroll-timeline overlay (P159). 0.22.0–0.23.0's was
  // 'sha256-JGtLSvHHA6Jj2S0nYQMokrLVnEgHNZqt8FTdZjr/1B8=': since, draw() skips marks and held
  // highlights whose targets are hidden (display:none, visibility:hidden/collapse, opacity:0)
  // and redraws on attribute/transition/animation/form/hash changes so stacked slides never bleed
  // marks across inactive layers. `use` adds P162 comment draft images encoding; `legacy` is 0.15.0's.
  annotate: "'sha256-g8UXC7LrfZ/5vQ/u4s04F9dxx5vJEl9+GrVPM79aTXo='",
  find: "'sha256-NLUoejPE1efWJqyM2IR5DwbU0vnNoDzlwPhNpx4TOMA='",
  use: "'sha256-ZFMrgw3AMLk+6TQ0c1/uU+vg8mp+k+CtBVP5SYjI5lE='",
  legacy: "'sha256-ZEVJsezqV7n+Ho0m7Y92NYxAZqf8ynKq/rDdXrJUKp0='",
};
const RUNTIME_V0_14_16 = {
  shell: "'sha256-8svnEfnvxleYrCo6NIinDLSpcd5tu6++3CxlDUvma3Q='",
  annotate: "'sha256-jf7Z8UE3pAtdnMpM7kIfdpnLSs1sPrK8/4fE+jxbUqs='",
  find: "'sha256-Fim3NMYzFyomgFsW6tuOFuydk0Hwcy1az2ICGXj3fn4='",
  use: "'sha256-TJx7YF/WvrHHkz8iTPfUfH6GNUEgES6O+0+igLRmyPQ='",
  legacy: "'sha256-ZEVJsezqV7n+Ho0m7Y92NYxAZqf8ynKq/rDdXrJUKp0='",
};

describe("the served shell runtime is 0.16.0's (0.15.2's, less a nested page's files hook, P149), plus annotations' (P150, P152, P153, P159), the host's opener (P154), the page's place (P155), frame interactions (P157) and touch selection guard (P158), not 0.14.16's: pinned, so what the CHANGELOG says of it is checked (P145)", () => {
  const now = {
    shell: hashOf(SHELL_RUNTIME),
    annotate: hashOf(ANNOTATE_RUNTIME),
    find: hashOf(FIND_RUNTIME),
    use: hashOf(USE_RUNTIME),
    legacy: hashOf(LEGACY_GLOBALS_RUNTIME),
  };

  it("its bytes are pinned against unintended change (a change here is a change every served document carries: say it)", () => {
    expect(now).toEqual(RUNTIME_V0_16_0);
  });

  it("which are not 0.14.16's: the shell's, annotations', find's and use's differ (P142, P143, P162)", () => {
    expect(now.shell).not.toBe(RUNTIME_V0_14_16.shell);
    expect(now.annotate).not.toBe(RUNTIME_V0_14_16.annotate);
    expect(now.find).not.toBe(RUNTIME_V0_14_16.find);
    expect(now.use).not.toBe(RUNTIME_V0_14_16.use);
    expect(now.legacy).toBe(RUNTIME_V0_14_16.legacy);
  });

  it("on the default path its P143 branches are there and inert: the plan names its hosts", async () => {
    const porthole = server({ framedBy: [] });
    const page = await porthole.issue(
      { scope: "s-rt", document: { kind: "artifact", id: "page", version: "1" } },
      { viewer: "v" },
    );
    const html = (await (await porthole.handle(ask(page.url)))?.text()) ?? "";
    expect(html).toContain(
      "const hostless = Array.isArray(plan.origins) && plan.origins.length === 0;",
    );
    expect(html).toContain(`"origins":${JSON.stringify([HOST, DESKTOP])}`);
  });
});

describe("framedBy is compared with the host origins as browsers serialize origins (P144)", () => {
  const base = {
    content: { domain: DOMAIN, scheme: "https" as const },
    secret,
    configs: {},
  };

  it("normalOrigin lowercases and drops a default port", () => {
    expect(normalOrigin("https://app.example.com:443")).toBe("https://app.example.com");
    expect(normalOrigin("HTTPS://App.Example.COM")).toBe("https://app.example.com");
    expect(normalOrigin("http://localhost:80")).toBe("http://localhost");
    expect(normalOrigin("http://[::1]:80")).toBe("http://[::1]");
    expect(normalOrigin("https://app.example.com:8443")).toBe("https://app.example.com:8443");
    expect(normalOrigin("http://localhost:443")).toBe("http://localhost:443");
    expect(normalOrigin("Ferry://App")).toBe("ferry://app");
    expect(includesOrigin([HOST], `${HOST}:443`)).toBe(true);
    expect(includesOrigin([`${HOST}:443`], HOST)).toBe(true);
    expect(includesOrigin([HOST], `${HOST}:8443`)).toBe(false);
  });

  it("a host origin with or without its default port is a host origin already", () => {
    expect(() => createServer({ ...base, hostOrigins: [HOST], framedBy: [`${HOST}:443`] })).toThrow(
      /host origin already/u,
    );
    expect(() => createServer({ ...base, hostOrigins: [`${HOST}:443`], framedBy: [HOST] })).toThrow(
      /host origin already/u,
    );
    expect(() =>
      createServer({ ...base, hostOrigins: [HOST], framedBy: [`${HOST}:8443`] }),
    ).not.toThrow();
    expect(() =>
      createServer({
        ...base,
        hostOrigins: ["http://localhost:5173"],
        framedBy: ["http://localhost"],
      }),
    ).not.toThrow();
    expect(() =>
      createServer({
        ...base,
        hostOrigins: ["http://localhost"],
        framedBy: ["http://localhost:80"],
      }),
    ).toThrow(/host origin already/u);
  });

  it("the helpers a content Worker of its own answers with compare them so too", () => {
    expect(() => doorResponse({ hostOrigins: [HOST], framedBy: [`${HOST}:443`] })).toThrow(
      /host origin/u,
    );
    expect(() =>
      statusPage({
        status: 401,
        title: "t",
        detail: "d",
        hostOrigins: [`${HOST}:443`],
        framedBy: [HOST],
      }),
    ).toThrow(/host origin/u);
  });

  it("an outer page named twice, with and without its default port, is named once", () => {
    expect(
      ancestorsOf(doorResponse({ hostOrigins: [HOST], framedBy: [DECK, `${DECK}:443`] })),
    ).toEqual([HOST, DECK]);
    expect(
      ancestorsOf(
        statusPage({
          status: 404,
          title: "t",
          detail: "d",
          hostOrigins: [HOST],
          framedBy: [DECK, `${DECK}:443`],
        }),
      ),
    ).toEqual([HOST, DECK]);
  });
});

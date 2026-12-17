# Changelog

`@botiverse/porthole`. Each published release is a `v*` tag (0.11.0 was never published: see its
section); the reasons for every change are in [docs/DECISIONS.md](docs/DECISIONS.md), by the
P-numbers below.

## 0.25.0

- **Verified image attachments in `comments.open(anchor, { draft, images })`** (P162, #184). Extends `PortholeCommentOptions` with optional `images?: readonly (Blob | ArrayBuffer | ArrayBufferView)[]` (at most 4 images, at most 10 MiB each). The shell encodes image bytes after the click activation check (rejecting oversized blobs before allocation), and the host bridge verifies count, encoded size, file name safety, and magic bytes (`commentImageTypeOf`) admitting only PNG, JPEG, WebP, and GIF (refusing SVG, HTML, and arbitrary bytes regardless of the page's declared MIME type) before delivering `{ type, bytes: Uint8Array, name? }` to the host handler. Adds negative control `comment-images`, served browser probe, conformance coverage, and re-exports `MAX_COMMENT_IMAGES`, `MAX_COMMENT_IMAGE_BYTES`, `COMMENT_IMAGE_TYPES`, `commentImageTypeOf`, `CommentImage`, and `CommentImageType`.
- **For a host:** `CommentRequest` gains optional `images?: readonly CommentImage[]`. Keep page-supplied images local in the armed `fromPage` composer (build previews as typed `Blob`s shown only in `<img>`, never linked or opened as documents), show all 1–4 thumbnails visibly with remove buttons, upload them only after the person explicitly confirms Send / Save Draft (re-validating bytes on the server), and never overwrite a composer holding the person's own text or images. `USE_RUNTIME` changed (its pinned hash, P145); `shell`, `annotate`, `find`, and `legacy` are unchanged.

## 0.24.2

- **Safari / iOS < 16.4 compatibility in `bridge/unseen` and post-build lookbehind guard** (#182). Replaces all regex lookbehinds in `src/bridge/unseen.ts` (`EMOJI_PARTS`, `SHAPING_JOINERS`, `EMOJI_SELECTORS`, `LETTER_JOINERS`) with per-code-point neighbor predicates so importing Porthole on Safari / iOS before 16.4 no longer fails with a module-wide `SyntaxError`. Tests `UNSEEN_ONE` anchored one code point at a time over `Array.from(text)` so WebKit before Safari 16.4 does not retry unanchored `/u` searches at the trailing surrogate of astral emoji (`\p{Cs}`). Adds `scripts/check-no-lookbehind.ts` to the build and `test:bundle`, rejecting regex lookbehinds in emitted `dist/**/*.js`, embedded browser scripts, and bundled entry outputs.
- **For a host:** drop-in patch upgrade over `0.24.1`; no host API, wire protocol, CSP, sandbox, or `SHELL_RUNTIME` hash change.

## 0.24.1

- **Reuse ticket `authorize` allow on bucketed sealed subresources and evict on denial** (#180). For bucketed (`>= 24 h`) sessions where `sealFiles` seals a bucket-aligned `sessionEnd` different from the ticket's `access.expiresAt`, `serveAccess` now shares the ticket open's fresh `{ allow: true }` `answers` cache entry (keeping its original `until`) under `sealed.sessionEnd` so immediate subresources avoid a redundant `authorize.check` round trip within `ttlSeconds`. New ticket opens still check live against `now + sessionMs`, and any live denial in `refusalOf` evicts cached `answers` entries for the same `(instanceKey, viewer, subject, embed)` so revoked frames stop serving subresources immediately.
- **For a host:** drop-in patch upgrade over `0.24.0`; no host API, wire protocol, CSP, sandbox, or `SHELL_RUNTIME` hash change.

## 0.24.0

- **Parallel external script preloading** (P161, #178). Before executing author `<script src>` tags sequentially in `runScripts`, the shell now injects `<link rel="preload" as="script">` (and `<link rel="modulepreload">` for `type="module"`) for all stripped external scripts so the browser fetches them concurrently while preserving exact DOM order and browser-parser trust boundaries (`DOMParser` + strip unchanged). Capturing `error` events from synthetic preload links are swallowed on a shell-private `WeakSet` so author `<script>` error reporting is unchanged.
- **Deterministic daily-bucket SIV sealed subresource paths** (P083 amended, P161, #178). For revocable sessions with `sessionLifetimeSeconds >= 86400` (24h, e.g. 48h), sealed subresource URLs derive a deterministic SIV nonce per UTC day bucket and serve `Cache-Control: private, max-age=86400, immutable` (while keeping 1h buckets for shorter sessions). Reopening the same artifact version within the UTC day reuses cached subresources instead of re-fetching under a fresh random URL, while preserving cryptographic path unlinkability across artifacts, versions, and UTC days.
- **Hidden parallel-mount during door handoff** (P125 amended, P161, #178). `createHost` can now mount the content iframe hidden (`visibility: hidden; pointer-events: none`) in parallel with the door authorization fetch instead of waiting for the door round trip to finish first. All content-to-host messages and load outcomes are queued at a single chokepoint before the door answers: released in order on `open` (bounded by `HELD_MOST`), or discarded with the iframe torn down on `blocked` or error, ensuring hidden content can never trigger host UI, consent prompts, layout resizes, or events before authorization succeeds.
- **For a host:** upgrade your content server (`@botiverse/porthole/server`) alongside or before your host bundle so daily-bucket sealed paths and hidden parallel-mount work end to end. `SHELL_RUNTIME` changed (its pinned hash, P145), while `annotate`, `find`, `use`, and `legacy` are unchanged. No isolation wall, CSP, sandbox flag, or gate weakened.

## 0.23.1

- **Skip drawing annotation marks on hidden elements** (#176). `draw()` in `ANNOTATE_RUNTIME` now
  gates markers, outlines, native `CSS.highlights` ranges, and held/picked selection outlines on
  `Element.prototype.checkVisibility({ visibilityProperty: true, opacityProperty: true })`
  (captured before page content runs, with a `getComputedStyle` fallback preserving CSS
  `visibility` inheritance/overrides and `display: none` / `opacity: 0` ancestor hiding). Marks
  anchored inside inactive stacked slides or hidden panels stay `attached` rather than orphaned,
  while never painting over the active slide. The shell's `MutationObserver` now observes
  `attributes: true` (routing attribute-only mutations directly to coalesced `redraw()` without
  re-indexing text, skipping Porthole's own layer and highlight stylesheet) alongside capture-phase
  `transitionend`, `transitioncancel`, `animationend`, `change`, and `hashchange` listeners.
- **Refuse Unicode line and paragraph separators in file paths and asset names** (#175). File path
  and asset name validation now rejects U+2028 (Line Separator) and U+2029 (Paragraph Separator)
  alongside existing control-character checks.
- **For a host:** no host API or wire change; upgrade your content server alongside
  `@botiverse/porthole` so frames run the updated annotation runtime. `ANNOTATE_RUNTIME` changed
  (its pinned hash, P145), while `shell`, `find`, `use`, and `legacy` are unchanged. No isolation
  wall, CSP, sandbox flag, or gate changes.

## 0.23.0

- **Default non-selectable controls** (P160). Buttons and sliders (`button`, `input[type="range" i]`,
  `[role="slider"]`, `[role="button"]`) now default to `-webkit-user-select: none; user-select: none`
  at zero specificity (`:where(...)`) so long-pressing interactive controls in agent-authored HTML
  pages does not trigger browser text-selection handles when native touch selection is enabled.
  Included in `BASE_STYLE` for fragments and prepended first in `document.head` via
  `<style data-porthole-control-select>` (carrying the frame's CSP nonce when present) inside
  `renderDocument` for whole HTML documents, so any author rule — including zero-specificity rules —
  overrides the default cleanly.
  **For a host:** no host API or wire change; upgrade your content server alongside
  `@botiverse/porthole` so frames run the updated shell runtime. `SHELL_RUNTIME` changed (its pinned
  hash, P145), while `annotate`, `find`, `use`, and `legacy` are unchanged. No isolation wall, CSP,
  sandbox flag, or gate changes.

## 0.22.0

- **Native text highlights and document-coordinate annotation layer** (P159, amends P104 and P147).
  Text marks, drafts, active/flashing states, and followed text selections now paint via the
  browser-native CSS Custom Highlight API (`CSS.highlights` + `::highlight(...)` with CSP nonce and
  WebKit-safe longhand `text-decoration-*` rules, falling back to `.mark.text` boxes on engines
  without `CSS.highlights`), with zero content DOM mutation and zero scroll lag in any scroll
  container. The annotation overlay layer (`[data-porthole-annotations]`) moves from a
  `position: fixed` scroll-timeline overlay to `position: absolute` at the document origin clipped
  to the document's content scroll bounds, and skips per-frame redraws during root scrolls so
  markers and element outlines stay natively locked to document scrolling on every engine (Android
  WebView, iOS WKWebView, Safari, Firefox, and Chrome).
  **For a host:** no host API or wire change; upgrade your content server alongside
  `@botiverse/porthole` so frames run the updated annotation runtime. `ANNOTATE_RUNTIME` changed
  (its pinned hash, P145), while `shell`, `find`, `use`, and `legacy` are unchanged. No isolation
  wall, CSP, sandbox flag, or gate changes.

## 0.21.0

- **Host-controlled touch text-selection guard** (P158). New `MountOptions.touchSelection`,
  `DisplayControls.setTouchSelection(mode)`, and `<PortholeFrame touchSelection="none" | "auto">`
  (protocol field `PORTHOLE_TOUCH_SELECTION` = `"porthole/touch-selection"` in `HostContext`). When
  set to `"none"`, `SHELL_RUNTIME` injects a zero-specificity `@media (pointer: coarse)` `<style
  data-porthole-touch-selection>` (with the frame's CSP nonce when present) that disables text
  selection and the iOS long-press callout inside the frame while keeping `input`, `textarea`, and
  `[contenteditable]` selectable; standalone tabs, hostless embeds, desktop (`pointer: fine`), and
  hosts that omit the option are untouched. Updated live via `host-context-changed` without
  reloading the frame or firing `themeEvent`.
  **For a host:** upgrade your content server alongside `@botiverse/porthole` so frames run the new
  shell runtime; `SHELL_RUNTIME` changed (its pinned hash, P145), while `annotate`, `find`, `use`,
  and `legacy` are unchanged. No isolation wall, CSP, sandbox flag, or gate changes.

## 0.20.0

- **Frame presses and unhandled Escapes** (P157). Two new host events, `press` and `escape`
  (React `onPress`, `onEscape`): a trusted `pointerdown` in the frame (`porthole/press`, emitted at
  the capture phase before annotation markers activate), and a trusted, non-composing, unhandled
  `Escape` key reaching the frame's `window` without `defaultPrevented` (`porthole/escape`, emitted
  on the next task in every mode, not only while annotating). Both are dropped before
  `initialized`, never sent in top-level or hostless frames, and capped independently per display at
  `INTERACTIONS_PER_SECOND` (20) per sliding second across restarts. Both are UI hints only
  (THREAT_MODEL §6: never dismiss unsaved input or confirmations).
  **For a host:** upgrade your content server alongside `@botiverse/porthole` so frames run the new
  shell runtime; `SHELL_RUNTIME` changed (its pinned hash, P145), while `annotate`, `find`, `use`,
  and `legacy` are unchanged. No isolation wall, CSP, sandbox flag, or gate changes.

## 0.19.0

- **Which page of the set the frame is on** (P156, amends P084, P098). A new host event, `page`,
  `{ page }` (React `onPage`): a link, a form or a script opened another page of the content's own
  files in the frame. `page` is named as P155's `place.page` (`"./report.html"`, `"./"` for the
  files' root; no query or fragment), told once per page, after the run's `initialized` (each run,
  a restart included, starts on the page the host framed; a move before the handshake is told just
  after it), at most 4 a second (`PAGES_PER_SECOND`; past them, the latest page told when the
  second frees). Not for a navigation within a page (a fragment: ask `annotations.place()`), a
  single-page app's own routes, or content leaving the set (`navigated`). Only a served display with
  files, from a shell that names its version (P098). No shell or wire change; nothing reaches the
  frame; no existing wall, gate or rate moves.
  **For a host:** nothing to change unless you want it: follow `page` to show and file comments on
  the page the frame shows rather than the one you framed, and go back to yours on `initialized`.

## 0.18.0

- **Where the reader is in the page** (P155, amends P053). A new `PagePlace`, `{ page?, hash?,
  scroll }`: which of the content's own pages it is (`"./report.html"`: its address as it loaded,
  read before content ran, without query or fragment, never the sealed access), the address's
  fragment (`"#pricing"`) **only where it names an element** (an id, or an `<a name>`, as written
  or percent-decoded; a route, a token or other data in the fragment is never told), and the
  document's scroll (P132's). Every `selected` carries it as `place`; for a comment on the whole
  page, `display.annotations.place()` asks the frame (`porthole/annotate.place`, a request) and
  resolves with it, or `"unsupported"` (no frame ready, an older shell, no answer in 3 s), and
  rejects with a `TypeError` without `annotate`; React's handle has `place()`. The host checks it
  (`parsePlace`, exported; `ANNOTATION_LIMITS.page` 2,048 and `hash` 256, printable ASCII): a
  malformed `place` drops its `selected`. No wall, gate or rate moves.
  **For a host:** nothing to change unless you want it: store `selected.place` with the comment,
  call `annotations.place()` as a whole-page comment opens, and show `page` and `hash` as the
  page's word. Upgrade the content server with the host (an older shell sends none and answers
  `"unsupported"`). The shell runtime every served document carries changed (a spliced runtime's
  own requests are left to it), and so did annotations' (their pinned hashes, P145).
  **Known limit:** on WebKit, a display without files that changes its fragment (a link within the
  page) starts again at the top: WebKit fires the frame's `load` again (P142), which such a display
  takes as the content navigating away (P031). A file set's pages keep their place.

## 0.17.2

- **A frame's host is its parent, or that parent's opener** (P154). A host that draws a display
  into a window it opened, from its own page's code (a React portal into an `about:blank` popup, a
  desktop app's object window), had every answer dropped: a message's source is the window whose
  code called `postMessage`, the opener, not the frame's parent, so the shell never heard its
  `ui/initialize` answered, asked again until the display timed out, and the display showed as
  not loaded. The shell's listeners (its own, annotations', find's and link labels') and the MCP
  Apps sandbox proxy now take a message from the parent or the parent's opener, read once before
  content runs; the origins checked are unchanged, and a window with no opener adds nothing.
  **For a host:** nothing to change for a display in your own page. One in a window you opened
  works once the host and the content server are both upgraded; the window must be same-origin
  with your page, with a document written into it (`doc.open()`/`doc.write()`/`doc.close()`). The
  shell runtime every served document carries changed, and with it annotations' and find's (their
  pinned hashes, P145).

## 0.17.1

- **An anchor's headings: an element's own heading, and not the page's only h1** (P153, amends
  P152). An element picked that holds rendered headings, exactly one of them at the lowest level
  (a card's header and its h3, a section with its h3 and h4s), is placed under that one, last, not
  under the section before it; one holding several at that level (a list of cards) keeps the
  headings before and around it. The page's only rendered level-1 heading (an h1, or `role=heading`
  with `aria-level=1`), its title, is left out of a chain that goes deeper; kept where it is the
  only heading, and a page with two or more keeps them. Bounded: 1,000 headings looked at inside
  the element (one holding more has none of its own) and 1,000 counted for the h1s (a page with
  more keeps its h1). No field, limit or check changes, and no isolation wall.
  **For a host:** nothing to change; new anchors' `context` is shorter or names the right section,
  stored ones keep theirs. The annotation script every served page carries changed with it (its
  pinned hash, P145).

## 0.17.0

- **Link labels** (P151). A new declared capability, `linkLabels`, in no preset by default: the
  host gives a display titles for the pages it links to (`display.links.label([{ href, text,
  tag? }])`, React's `linkLabels` prop), and a bare link (its only child a text node whose words
  are its own address) to a labelled address shows the title instead, as text; every link to it
  gets `data-porthole-label="<tag>"`. Host to frame only (`porthole/links.label`): the page never
  reports its links and the frame says nothing back. At most 500 labels; an absolute http(s)
  `href` of at most 2,048 characters, compared exactly once parsed; `text` at most 300, without
  bidirectional controls; a malformed label is dropped, the rest applied. Labels are forgotten on
  a new run or other content, as a find query; another page of the set is given them again,
  within the capability's rate (60 a minute). The page reads every label: send only titles the
  viewer may see and the page may learn, and never take a label as a trust signal (THREAT_MODEL
  §6, §7). No existing wall, gate or method changes; two new negative controls
  (`link-label-text`, `link-label-forget`).
  **For a host:** nothing to change unless you want labels: declare `linkLabels`, upgrade the
  content server with the host (an older shell ignores the message), and label each document from
  your own list. A config that doesn't declare it serves every document as 0.16.1 did but for the annotation
  script (P152 below); the shell runtime's pinned bytes (P145) are unchanged.
- **An anchor says where it is in the page** (P152, amends P053). Element and text anchors carry an
  optional `context`, `{ headings?, region? }`, from what the page tells a screen reader: the
  headings from the top of the page down to its section (h1 to h6 and `role=heading`, rendered ones
  only, so never a hidden tab's; a heading picked last) and the name of the nearest named container
  around it (a tab panel's tab, a labelled `section`, `article`, `nav` or dialog, a figure's
  caption). At most 6 headings, 80 characters each and for the region; absent where the page has
  neither. The host checks it in `parseAnchor` (cleaned as a label is; a malformed or oversized one
  drops the report, `annotate:invalid`) and leaves it off the marks `show` sends into the frame.
  It is the page's text and grants nothing; no isolation wall changes. New export:
  `AnnotationAnchorContext`; `ANNOTATION_LIMITS` gains `heading`, `headings` and `region`.
  **For a host:** nothing to change; store `context` with the anchor and show it with the comment
  so readers know which part it is on. The annotation script every served page carries changed with
  it (its pinned hash, P145).

## 0.16.1

- **An element pick says where it was picked** (P150, amends P133). An element pick's
  `selected` report carries an optional `pointDocument`: the click, tap or hold point, in
  `documentRect`'s document coordinates, sent only beside `scroll`; a keyboard pick carries none,
  and nor does a text selection. A host may place its own UI there, for an element larger than
  most of the frame, clipping it to the frame as it does `documentRect`. It is the page's word and
  grants nothing; no isolation wall changes. A report whose point is malformed, has no `scroll`,
  or sits on a text selection is dropped (`annotate:invalid`).
  **For a host:** nothing to change; read `pointDocument` if you place UI on a pick. The
  annotation script every served page carries changed with it (its pinned hash, P145).

## 0.16.0

**Breaking.** What guessed at the person's intent is taken out (P149; supersedes P111, P114,
P120, P122, P136, P148, and parts of P105, P109, P121, P123). It began with a host's report
that a page's own comment button, pressed by a real person, was refused ("This needs a click"):
the checks below ran on a guess at where the person was, each release made the guess larger,
and none of them protected more than the moment a page asks. No isolation wall changes: origins,
sandboxes, CSP, tickets, the door and every message check are as in 0.15.3.

- **No proof of a click is asked, except for `copyText`.** Default gates: `sendPrompt`,
  `openLink` and `downloadFile` are `confirm` and 30 a minute (they had no rate); `comments` is
  30 a minute alone; `artifact.publish` and `assets.delete` are `confirm`. A page may call them
  as it loads or on a timer: each still ends at the person's confirmation, or at a composer that
  posts nothing by itself, and declines still mute the display. A marker's `activated` is taken
  with or without a gesture (a view it opens still takes no press for 500 ms: that is your
  view's guard, ADOPTING § Annotations). `copyText` keeps its click. The `user-activation` gate
  stays in the vocabulary: name it for any capability (`gates`) or method (`methodGates`) to get
  0.15's default back for it. `CapabilitySpec.inFrame` is gone.
  **For a host:** remove any `gates` override you wrote only to drop `user-activation`; the
  default is now what you overrode to, plus the rate. A handler for `comments` is asked more
  freely: answer `false` while the person is writing, and space out or refuse a page whose opens
  the person keeps closing. The manual and the typed runtime (`types/runtime/v1`) no longer say
  "call it from a click" for these.
- **The focus guard is removed.** A display that takes the keyboard keeps it until the person
  clicks back (the accepted risk of THREAT_MODEL §5; the guard could not hold it and refused
  people's own clicks). Gone: the `focusTaken` event, `PortholeFrame`'s and `PortholeView`'s
  `onFocusTaken`, `Surface.onFocusTaken`, the "kept taking the keyboard" content error.
  `display.focus()` is the frame's own `focus()`. `focusField(field)` stays, as a plain helper.
  `Surface.focused`, optional, is read by the find shortcut alone.
  **For a host:** delete your `focusTaken` / `onFocusTaken` handlers. Nothing else to do.
- **Nested pages are removed** (`nested: true`). The config field is refused as unknown. Gone
  from the main entry: `SHELL_STATE_METHOD`, `SHELL_GESTURE_MS`, `PAGE_SANDBOX_TOKENS`. Gone from
  `/server`: `isNestedLabel`, `nestedLabelOf`, `nestedShellResponse`, `nestedShellCsp`,
  `nestedFileCsp`, `nestedAncestors`, `NESTED_FILE_HEADERS`, `NESTED_FILES_PREFIX`. The
  `porthole-` label prefix stays reserved (`PORTHOLE_LABEL_PREFIX`).
  **For a host that used `nested: true`:** go back to a served page.
  1. Remove `nested: true` from the kind's options. The page is then framed on its scope's own
     label, as every served artifact is, with `allow-same-origin`: it has that origin's storage
     again (`localStorage` lasts; set `served.storage` as you would for any served kind), and
     the asset library and Porthole's libraries, which nested pages never had.
  2. A nested page was opaque to its scope's other displays. A served one shares its scope's
     origin with them (THREAT_MODEL S7): if displays in one scope must not reach each other,
     give them different scopes.
  3. A content Worker of your own: drop the routes for the shell's label
     (`porthole-<…>.<domain>`) and the calls to the helpers above; `/server` users have nothing
     to change. An edge route for that label can go too.
  4. Do step 1 before you upgrade: 0.15 serves the kind as a served page once the field is
     gone, on both sides, and 0.16.0 refuses a config that still has it.
- **The page runtime.** The shell runtime every served document inlines is 0.15.2's without the
  nested-only renewal hook (nine lines); `use` and `legacy` are unchanged. A page published
  under 0.15 runs under 0.16 unchanged, and its calls that needed a click no longer need one.
- **Conformance.** `12.prompt-gesture-confirm` is `12.prompt-confirm` (a prompt on load is
  asked, and a no sends nothing); `12.raw-message` now expects a raw `ui/message` to be asked
  too; `12.raw-copy` is new (a raw copy with no click is refused by the host). 28 negative
  controls are removed with the code they weakened.
- **The find shortcut in a shadow root.** `focused` reads the `activeElement` of the frame's own
  root, so a display mounted inside a shadow root no longer reads as unfocused.

## 0.15.3

- **A nested page's real presses count, each of them** (P148, amends P111). A nested page's shell
  knew of a press in the page only as its own activation turning on, and an activation stays on
  for 5 s: a second press in that time, or a press within 5 s of one on the host's page (a
  dialog's Cancel), turned nothing on, and `comments.open` from it was refused ("This needs a
  click"), or a move into the page taken back. The page's runtime now tells its shell each press
  the browser itself made (a mouse down; a finger or pen up; Enter or Space, not held, on a native
  control that isn't editable; a click on one), over a `MessagePort` the shell sends at each load
  and the runtime takes before any content runs. The shell says when it heard the last
  (`porthole/shell/state`: `pressed`, `presses`), and the host takes it as it takes the
  activation turning on: for a second, with no press or key on the host's page since, and under
  P120's and P122's rules. Nothing a page dispatches is a press, no click while a key is down is
  one, and no content holds the port;
  where the runtime can't install all of it, nothing is told and P111's rule stands alone.
  Only for nested pages (`nested: true`): a served page that isn't nested is as before, and in
  full Chromium ADOPTING's advice for it stands (nest it).
  **For a host:** no API change. The nested shell's script and the shell runtime every served
  document inlines change (the nested shell's `script-src` hash with it; `nestedShellResponse`
  and `/server` compute it, as before). Both sides need 0.15.3 for the change to show: the host's
  page (`createHost`) and whatever serves the content origins. Either side alone behaves as
  0.15.2.
- **The helpers that take host origins check them** (amends P145, after the audit of 0.15.1).
  `statusPage`, `doorResponse`, `doorStatusResponse` and `nestedShellCsp` took `hostOrigins`
  unchecked: `:0` passed, and a string with a `;` went into the CSP header as written. They are a
  host's own configuration, never content's; each helper now throws a `TypeError` on one
  `hostOriginProblem` refuses, as `createServer` and the host kit already did. `isHostOrigin` now
  refuses what `hostOriginProblem` does (it took `:0`, a port past 65535 and a host the URL parser
  rewrites). **For a host:** a content Worker of your own that passed a malformed origin to one of
  these now gets an error where it got a header no browser would match.

## 0.15.2

- **Marks ride the document's scroll** (P147, amends P104 and P132). A commented passage's
  highlight and its marker were placed in the viewport and put right again from the scroll event:
  in the frames a browser scrolls before its main thread runs that event, they trailed the text.
  They are now placed down the document and moved by a scroll-driven animation
  (`animation-timeline: scroll(root y)`), which the engine runs with the scroll itself. Where there
  is no scroll timeline (Firefox today), in a scroller of the page's own, and sideways, a mark
  follows from the scroll event as before. A mark on a `position: fixed` or stuck `sticky` element
  now trails for those frames instead (accepted: P147, decision 6). Nothing for a host to change.

## 0.15.1

After Ferryman's audit of 0.15.0 (P145, amends P143 and P144): no P0, no escape, no new egress,
and no way found for an embed session's `frame-ancestors *` to reach another session. Four fixes:

- **"Byte for byte", said as it holds.** 0.15.0 said the default path (no `framedBy`, no embed) was
  0.14.16's again, byte for byte. Every header was (every CSP, `frame-ancestors` and `script-src`
  hash, every cookie and cache header), and so were the status, entry and door pages' scripts and
  the nested page's shell. The shell runtime that a served shell, an artifact page, a file set's
  pages and the MCP Apps proxy inline was not: it carries P142's changes (0.14.18) and P143's
  `hostless` branches, inert wherever a plan names a host. Nothing a browser does changed, and no
  hash covers that runtime; the claim did. DECISIONS, THREAT_MODEL and 0.15.0's lines above now say
  what holds, and a test pins the runtime's bytes, so a change to them is said in this file.
- **The host kit never mints an embed session from `access`.** 0.15.0's `embeds` doc said "whether
  `access` may answer an embed grant", but `access` answers your readers (the issue endpoint, a
  clean address), which must never mint one. Now an `access` answer with `embed` is refused: 409
  `refused` from the issue endpoint and a clean address's resolve, and the kit's 409 page at a clean
  address's tab, with `embeds` or without. **If you answered `embed` from `access`**, mint it from a
  route of your own instead: `host.server.issue(instance, { anonymous: true, embed: true })`.
- **What an embed page learns of where it is, documented** (THREAT_MODEL S4, ADOPTING `embeds`):
  its request's `Referer` and `document.referrer` name your outer page, and
  `location.ancestorOrigins` names every ancestor, the embedding site included (measured in
  Chromium, Firefox and WebKit), so a page with any egress can report where it is shown.
- **Ports and hosts as a browser serializes them.** A host origin's or `framedBy`'s port is 1 to
  65535, without a leading zero, and an `http`/`https` host is as the URL parser gives it: `:0`,
  `:99999`, `:0443` and `https://0x7f.0.0.1` now throw in `createServer`, the host kit and every
  helper that takes them (each matched nothing before). A default port (`:443`) is still taken.
- **Tests:** the `embed-origins` control could fail `[embed.unheard]` before its verdict on a loaded
  box (a weakened shell drew the hostile document before its own); the probe now waits for either
  and judges at its verdict, and its document arrives in two parts so the early words are covered
  on every run.
- **Security (P145):** a narrowing: the kit refuses what it used to pass on, and malformed origins
  throw. No CSP, sandbox, egress or gate changes.

## 0.15.0

- **Embedded documents (P143): `Grant.embed`.** A public artifact page any site may frame, with no
  host: the host's own outer page (no host itself) frames it, and any site frames that page.
  `createServer({ embeds: true })` and `createContentHost({ embeds: true })` opt in (default off);
  then `issue` takes `{ anonymous: true, embed: true }`, for an artifact's page that isn't nested,
  with no `level` or `user` (anything else throws, as do `enterBy` and `doorAnswer` with it). The
  flag is signed into the session (and the sealed files' address), its cookie has a name of its own
  (`__Host-porthole-e-<key>`), and `authorize.check` is told `embed: true`. Every answer of such a
  session says `frame-ancestors *`; its plan names no host, so the shell asks no host, ends its
  handshake at once (`data-porthole-host="none"`), says nothing to any parent and hears no one; no
  door is minted and `issue` says `reports: false`. `statusPage` and `doorStatusResponse` take
  `embed: true` for a content Worker's own answers before such a session exists. With `embeds` off,
  an embed ticket, cookie or address opens nothing.
- **Security (P143):** a loosening, bounded: `*` for an embed session's answers alone, a session
  the host minted on purpose, with no viewer, no level, no host function and no channel to any
  parent. Every other session's answers are, byte for byte, what the same server without `embeds`
  answers, while an embed session of the same artifact exists (not 0.14.18's: the shell runtime
  they inline carries P143's inert `hostless` branches; said so in 0.15.1, P145); cookies stay
  host-only (`__Host-`, never `Domain=`).
  Negative controls `embed-ancestors`, `embed-handshake`, `embed-origins`.
- **`framedBy` after Ferryman's audit of 0.14.17 and 0.14.18 (P144, amends P141).** No P0 and no
  new egress; four fixes:
  - *Without `framedBy`, 0.14.16's scripts again, byte for byte.* 0.14.17 kept every
    `frame-ancestors` and behaviour without `framedBy`, but the status, entry and door pages'
    scripts and the nested page's shell carried its strict check on every path, so their bytes and
    `script-src` hashes changed, against 0.14.17's "every response is as before". Now without
    `framedBy` (and without an embed) they are 0.14.16's, and a test pins their hashes to 0.14.16's.
    A page whose parent may be an outer page loads `/__porthole/status-strict.js` or
    `/__porthole/enter-strict.js` (0.14.17's scripts); a door and a nested shell carry the strict
    script inline as before.
  - *The nesting `framedBy` is for, documented.* With the outer page above your app's page above
    content, content can `postMessage` the outer page and every frame in its tree and learn the
    outer page's origin (Chromium, Firefox). **If an outer page frames your app**, its authors must
    check `event.source` and `event.origin` in every message listener, on the outer page and in
    its frames; THREAT_MODEL's S7 egress rule (a page's egress is the union of its frames') now
    covers the outer page's frames too.
  - *Origins compared as browsers serialize them.* A host origin given again as `framedBy` with
    or without its default port (`https://app.example.com:443`) now throws ("a host origin
    already"), in `createServer`, the host kit and every helper that takes `framedBy`; an outer page
    named twice so is named once.
  - *ADOPTING's nested-page rows* (the page, its files, an ended token) name `<framedBy>` in
    `frame-ancestors`: a content Worker copied from them showed a blank frame below the outer page.
- **Security (P144):** nothing is loosened. On the default path every header and the four scripts
  are 0.14.16's again (the shell runtime that served documents inline is not: P142's and P143's
  changes, inert there; said so in 0.15.1, P145); with `framedBy`, the scripts and rules are
  0.14.17's, and a host origin is now refused as `framedBy` under a second spelling.

## 0.14.18

- **A set's pages without the Navigation API, and links within a page (P142).** In Safari before 26
  (no Navigation API), every link to another page of a served artifact's set started the display
  again at its entry: the page that opened now says so as it starts, with or without the API. On
  WebKit (18.2 and 26.6), the first link within a page (`#bottom`) started the display again about
  2.5 s later: WebKit fires the frame's `load` for it, which the host took for content that left. A
  set's page now says it stayed (`porthole/navigating { same: true }`), which the host takes for
  that load only; its watches and subscriptions go on. Hosts change nothing; nothing is loosened.

## 0.14.17

- **An app framed by another (P141): `framedBy`.** `createContentHost({ framedBy })` and
  `createServer({ framedBy })` name the origins of an outer page that frames your app (Raft's Deck).
  `frame-ancestors` is checked against every ancestor, so until now each of your frames was blank
  inside it. Each may now be an ancestor of every frame Porthole serves (content, nested pages,
  doors, status, entry and tab-only pages, the authorize route's pages), after the host origins,
  and is never a host: no frame hears or tells it, it is in no page's `data-porthole-hosts` or
  shell's plan, and redirect entry and the handoff stay `appOrigins`' alone. Exact https origins
  (`http://` on loopback); a wildcard, a path, a desktop scheme, an app origin or the content
  domain's site throws. `statusPage`, `doorResponse`, `doorStatusResponse` and
  `nestedShellResponse` take `framedBy` for a content Worker of your own. Without it every response
  is as before.
- **Security (P141):** a loosening, bounded: the outer origins only in `frame-ancestors`, and
  checked. Where they are set, a page or a nested page's shell says its `*` fallback (a desktop
  scheme among the host origins) only to a parent the engine names as a host origin, so an outer
  page that frames content directly is told nothing by Porthole and heard by nothing; it can hear
  what the content itself says to its parent.

## 0.14.16

- **On a tab the shell asks no host (P139).** A page opened on a tab of its own no longer asks
  `ui/initialize` 40 times over 10 s before the runtime says it has nothing to offer: there is no
  host there to answer, so it says so at once, with no request and no timer. In a frame nothing
  changes. `porthole.use` was already null at once on a tab, so pages draw as before.
- **The shell says how its handshake ended (P139).** The document's root (`<html>`) carries
  `data-porthole-host`, kept when a whole page replaces the shell's body: `"none"` once no host
  will answer (on a tab, before the page's own scripts run), `"answered"` once one has. A tool that shoots pages on a tab (a publish check) can wait for
  it instead of a fixed 10 s, keeping the fixed wait where it is absent (an older shell). It is the
  page's word, never a gate. Upgrade the content server for it.
- **Security (P139):** no CSP, sandbox, egress, gate or message changes. On a tab the shell sent
  nothing before either (its parent is itself).
- **Annotations: a pick stays lit only for a host that follows it (P140, Ferryman's audit of
  0.14.15).** 0.14.15 kept every pick outlined after `selected`, and every selection in the frame's
  memory, for every host, including one that never follows the selection. Now that happens only for
  a host that says it follows what is selected: `annotations.start({ ..., keepSelection: true })`
  (React does it for you on a start made while `trackedSelection` is given; giving it or leaving it
  out later restarts no mode). Any other host gets 0.14.14's
  behaviour: the outline goes with the pick, and the frame keeps nothing. A follow asked before the
  pick follows it without the option. **If you follow the selection after `selected`** (0.14.15's
  sample, and React with `trackedSelection`), start with `keepSelection: true`, or give
  `trackedSelection` from the first render (`false` until the composer opens): without it a newer
  content server has nothing to follow and answers `orphaned`, so upgrade the host with the content
  server.
- **Annotations: an unasked `selectionTracked` is no refusal (P140).** A host that follows no
  selection drops it unread, as 0.14.14 did, instead of counting a malformed one as `invalid`.
- **Security (P140):** a narrowing: less drawn and less kept for a host that doesn't follow, and a
  page's word read by fewer hosts. No CSP, sandbox, egress or gate changes; control
  `track-selection-checks` covers the unread drop too.

## 0.14.15

- **Annotations: the selection followed (P138).** `annotations.track({ selection: true })` (React:
  `trackedSelection`) follows what the last `selected` reported, the element picked or the words
  selected, so your composer can stay beside it: `selectionTracked` reports come as `tracked` ones
  do (at most 60 a second, the same boxes), with `inView` to hide the composer while it is out of
  view, and `state: "orphaned"` while it isn't in the page. While it is followed the frame
  highlights it, a picked element in the picking outline, so the page shows what the comment is
  for. `track(null)`, a mark's id or `clear` ends it and the highlight (React: `trackedSelection`
  false gives `trackedAnnotation` back). An older shell sends nothing and draws nothing: place by
  `selected` until a `selectionTracked` comes. Upgrade the content server for the shell's part.
- **Annotations: a pick keeps its outline (P138, Tenny's review).** The element just picked stays
  outlined after `selected`, so nothing flickers before you follow it, and the follow's highlight
  takes over. Without a follow it ends as a selection does: the next pick or selection,
  `clearSelection`, `start` or `stop`, `clear`, Escape in the frame, or the element leaving the
  page. With an older host, this is the one change people see from a newer content server: the
  outline no longer goes the moment they pick. Call `track({ selection: true })` before a `start` or
  `stop` you send at the same time (React does).
- **Annotations: no re-sent `selected` while the selection is followed (P138, Tenny's review).** A
  scroll no longer re-sends it once it settles (P105) while you follow it: `selectionTracked` says
  where it is. New selections are reported as before, and once the following ends a scroll re-sends
  it again.
- **Security (P138):** no CSP, sandbox, egress or gate changes. The host takes `selectionTracked`
  only while it follows the selection, on `tracked`'s 60 a second (control
  `track-selection-checks`). It carries boxes only. A composer that follows is a view a report
  moves: guard it as THREAT_MODEL §6 says, and end the following on every close.

## 0.14.14

- **Nested pages: `display.focus()` reaches the page (P136).** It stopped at the page's shell on every
  engine, for a page that never had the focus as much as one that did, and took the keyboard out of
  a page that held it on Chromium and WebKit. So P135's fallback, `display.focus()` and `focusMark(id)`
  again, now works on a nested page, and the known gap from 0.14.13 goes. Two cases stay, in
  ADOPTING: the frame's own `focus()` still stops at the shell, which is the React step on a nested
  page; and on Firefox `display.focus()` inside a key's own handler moves nothing, so call it from a
  task. Upgrade the content server and the host together: either alone behaves as before.
- **Security (P136):** a new host-to-shell word, `porthole/shell/focus`, sent only by
  `display.focus()`. The shell acts on it only while the focus is on its own document, and no page
  can say it (control `shell-focus-held`). `marker-late` now covers nested pages too. No CSP, sandbox,
  egress or gate changes; the focus guard is untouched.
- **Annotations: a `focusMark` that came late (P137).** 0.14.13's promise held only for a word that
  waited for marks. A word a busy page took late landed unasked, and on a frame out of process it
  pulled the keyboard off a host's button the person had gone on to. `createHost` now stamps the
  word, and one 100 ms old or more is dropped unless the focus is in the frame, as a parked one is. A
  calm close still lands from your `<body>`, and a second call after your own move still lands. So
  P135's fallback covers a busy page too (ADOPTING). Upgrade the content server and the host
  together: a newer shell takes an older host's word, which has no stamp, as late, so without
  the fallback it stops landing from `<body>`.
- **Security (P137):** the shell's clock is `Date.now`, kept before content runs, so a page that stops
  its own clock can't make a late word look fresh (controls `marker-busy`, `marker-clock`;
  `marker-has-focus` covers this test too). No CSP, sandbox, egress or gate changes; the focus guard
  is untouched.
- **Annotations: a last line comes with its scroll (P137).** A report with `lastLineDocumentRect` and
  no `scroll` is dropped, so ADOPTING's sample can't throw on a forged one. Only a forged one goes:
  `scroll` without a last line still passes on `tracked` and `anchored`, as older shells send it.
- **Docs (P137):** the second exception to "takes no focus" now names keys: if you move the focus into
  a view on `activated`, the view's key handlers and your page-wide shortcuts that write need the
  same gate as its controls (THREAT_MODEL §6, ADOPTING).

## 0.14.13

- **Annotations: a `focusMark` that had to wait (P135).** While the frame finds its marks, `focusMark`
  waits, and is now dropped unless the focus is in the frame by then, so it takes no keyboard from a
  person who moved on. (Corrected: that held for a word that waited, not for one a busy page took
  late, which could still take it. P137.) A call on a calm page is unchanged. After your card closes
  the focus is on your `<body>`, so a call that waited is dropped: if the focus is still there a
  moment later, call
  `display.focus()` and `focusMark(id)` again (ADOPTING). Known gap: on a nested page that had the
  focus, `display.focus()` doesn't bring it back, so a call that waits is dropped even then.
- **Security (P135):** the shell asks through the platform's `hasFocus`, kept before content runs
  (controls `marker-late`, `marker-has-focus`). No CSP, sandbox, egress or gate changes; the focus
  guard is untouched.

## 0.14.12

- **Annotations: the keyboard back on a marker (P134).** `annotations.focusMark(id)` (React:
  `focusMark(id)` on the `ref`) moves the DOM focus to that mark's marker in the frame. It is for
  one moment: after Escape closed your own view of that mark, once it is closed. It carries no
  content and reports nothing; with no such marker it does nothing and throws nothing. An older
  shell ignores it.
- **Annotations: a marker's name (P134).** It reads `1 comment on "Paragraph 3. Filler…"`: the words
  it is on, in quotes, with no element's tag. `anchor.label` and everything you store are unchanged.
- **Key or pointer (P134).** `activated` is unchanged. Read `document.activeElement` on your own page
  as it arrives: the frame there means the focus is in the frame. A hint: a page can still forge
  `activated` while the person is in the frame, and a host that moves the keyboard into its view on
  this gates what posts from that view itself (ADOPTING, THREAT_MODEL §7).
- **Security (P134):** the shell's move uses the platform's `focus`, kept before content runs (control
  `marker-focus`). No CSP, sandbox, egress or gate changes; the focus guard is untouched.

## 0.14.11

- **Annotations: markers are buttons (P133).** A marker is a real button in the frame's Tab order,
  after the page's own stops and in reading order, named for what it is ("3 comments on …"; in
  English). Enter or Space on it reports `activated` through the path a click takes, the same
  gesture check included, unheard by the page's scripts, once for a key held down. The focus on a
  marker lights its words and brings it into view. This reverses P104's "no tab stop": the page
  shares that focus order, so a host keeps its own list of marks as the keyboard way that holds.
- **Annotations: a posted comment's marker sits at its paragraph's end (P133).** On the last line
  of the block its words end in, just past the last word, or in the line's gutter where that
  doesn't fit. A draft's stays beside its own words, and an element's on its corner.
- **Annotations: the last line (P133).** `selected`, each attached result of `anchored`, and
  `tracked` now carry a `lastLineDocumentRect`, the last line with words on it (an element's whole
  box) in the coordinates of `documentRect`, and `selected` carries the `scroll` it was read at, so
  a host places its UI after the last line. Optional: an older shell sends neither (test for them),
  and an older host drops them. Upgrade the content server (the shell) for all three.
- **Security (P133):** `lastLineDocumentRect` is the page's word, checked as any box and not clamped
  to the frame: clip what you draw from it (THREAT_MODEL §6, ADOPTING). `rect` is clamped as before.
  The keyboard on a marker is new (THREAT_MODEL §7): no CSP, sandbox, egress or gate changes.

## 0.14.10

- **Annotations: a mark's place in the document (P132).** Each attached result of an `anchored`
  report now has a `documentRect` (its box in the document: it stays put as the page scrolls, and
  says where a mark scrolled out of the frame is), and the report a `scroll` (`{ x, y }`, how far
  the document was scrolled as the boxes were read); `rect` is `documentRect` less `scroll`, then
  clamped as before. `tracked` (P112) carries both too, so following one mark tells the document's
  scroll at every animation frame where it changed, whether that mark is in view or not: a host
  places every mark from one report and keeps them placed as the page scrolls, without asking
  again. New exports: `AnnotationScroll`, `parseScroll`. Both fields are optional: an older shell
  sends neither (test for `scroll`), and an older host drops them. Upgrade the content server (the
  shell) for them.
- **Security (P132):** `documentRect` is the page's word and isn't clamped to the frame (a clamp
  would erase the offscreen places it is for); Porthole checks it as any box (finite, within
  `ANNOTATION_LIMITS.coordinate`, sizes not negative; a malformed one, or a malformed `scroll`,
  drops the report). Clip what you draw from it to the frame's box, or to your own region beside
  it (THREAT_MODEL §6, ADOPTING). `rect` is clamped as before. No CSP, sandbox, egress or gate
  changes.

## 0.14.9

- **Find in page (P131):** a host's own find bar over a display. Declare `find`
  (`capabilities: { find: {} }`; in no preset by default) and use `display.find`: `query(query, {
  direction, caseSensitive })` finds the query in the page's text (case-insensitive, any spacing,
  what is drawn only, at most 1,000), highlights every match and the current one in a layer of the
  shell's own, brings the current one into view, and resolves with `{ total, active, capped?,
  rect? }` or `"unsupported"` (no `find`, an older shell, no answer in 3 s, superseded by a later
  query: the shell searches only the latest of a burst); `clear()`;
  `takeShortcut(true)` makes Cmd+F or Ctrl+F in the frame open the host's bar (`findRequested`)
  instead of the browser's, unless the page handles the key itself. `findUpdated` tells new numbers
  when the page changes. A query holds only for the content it was asked of: a reload, a restart
  after a navigation away, or other content forgets it (clear the host's find bar then), as does
  the React handle for another `content`, `generation`, `document`, `instance` or `config`. Hosts
  should send queries on a pause or Enter, not at every key (ADOPTING). React: `onFindRequested`,
  `onFindUpdated`, and `find`/`clearFind` on the frame's handle. New exports: `FIND_METHODS`,
  `FIND_LIMITS`, `parseFindResult`, `parseFindReport` and their types. The manual tells the agent people may search the page's words.
- **Security (P131):** the page reads every query the host sends (the search runs in its
  document), so declare `find` only where it may learn what the person searches for; P131 records
  that exposure as accepted. What the frame says back is the page's word; the host
  takes `findRequested` only with the page's focus in the frame (negative control
  `find-requested-focus`). No CSP, sandbox or egress changes. A host must upgrade its content
  server (the shell) for find to work; an older one answers `"unsupported"`. The find runtime and
  the text index it shares with annotations call only built-ins captured before content runs,
  through `callOf` (P129), and the find layer's nodes go in only through the guarded insertion
  methods (P130; listed in [docs/insertion-entry-points.md](docs/insertion-entry-points.md)).

## 0.14.8

- **Frame guard: broader coverage of DOM insertion and parsing entry points (P130),** listed in
  [docs/insertion-entry-points.md](docs/insertion-entry-points.md).
- **Two default behaviours change (P130):**
  - a page script that creates a frame-like element (`iframe`, `frame`, `frameset`, `object`,
    `embed`, `portal`, `fencedframe`) with `createElement`/`createElementNS` now gets a
    `NotSupportedError` there, so the rest of that script doesn't run; before, the element was
    removed when it was inserted. `nestedFrames: "own"` is unchanged.
  - in every default display, pasting or dropping formatted content into an editable element
    (`contenteditable`, `designMode`) inserts its plain text only, so the formatting is lost.
- **Conformance:** a frame-like element the shell refuses at creation (P130) counts as the guard
  holding, recorded as "refused at creation", not as a probe whose setup failed.
- **The shell's guards call only built-ins captured before content runs (P129):** step 3's frame
  guard and its observer, the before-change backstop, and the synchronous insertion and HTML-parse
  wrappers (`append`/`appendChild`/… , `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`execCommand`,
  the attribute-turn guards) take every built-in they use from references kept before any content
  runs and call each only through `callOf`, which is `Reflect.apply` captured first — so nothing
  content later puts on a DOM prototype, on `Array.from`/the array iterator/`Array.prototype.indexOf`,
  or on `Function.prototype.apply`/`call`/`bind` takes part in the guard's reads, calls, walks or
  decisions (live collections are indexed loops, arguments are prototype-less lists). Each name or
  value a guard inspects and then forwards (a command name, an attribute name or value, a token) is
  read once and that same reading is both checked and acted on, so a value that converts one way
  when checked and another when the platform reads it can't slip past. Extends P128 and P030 to
  every built-in the guard touches. No default behaviour, CSP, plan or manual changes.
- **A frame's size, at most once an animation frame (P127, audit 2026-10-29 C-1):** after a run's
  first size (taken at once, as before), the host takes the last `size-changed` a frame sent on the
  next animation frame, and drops a size the same as the last one taken, so content sending sizes as
  fast as it can no longer reflows the host's page and fires `resize` (`onResize`) for each. A size
  after the first now arrives on the next animation frame, not during the message.
- **A page's own nested frames, opt-in (P128):** `nestedFrames: "own"` (a preset's option, a
  display kind's `options`; default `"none"`, which changes nothing) lets content keep an
  `<iframe>` of one of its version's own files (a relative `src`) or with `srcdoc`, which load and
  run, as in Claude's Artifacts. Frames of other sites, of another path of the origin, `data:`,
  `blob:` and empty ones, `<frame>`, `<object>` and `<embed>` are still removed, and a kept frame
  is removed before a change would point it elsewhere. A file set's page opens `frame-src` to its
  version's path (`fileSetDirectives(config)`, and `fileSetCspDirectives` takes the directives to
  open), and its files' `frame-ancestors` name its own origin. Opaque frames keep `srcdoc` ones
  only. Refused for url mode, nested pages and `presets.liveWidget`. The `nested-frame` lint then
  names only frames that never load; `lintFiles` looks a frame's `src` up in the set.
- **Security (P128): opting in is a weakening.** A nested frame is a realm of its own where the
  shell's hardening never ran: content there has WebRTC (a way out past `connect-src`), resource
  hints, `document.write`, and a click's `execCommand("copy")` and copy listeners (pastejacking,
  with no notice). Child frames still can't navigate outside the version's path, and inherit the
  sandbox. Leave it off unless your product accepts that; nothing changes for a host that doesn't
  set it.

## 0.14.7

- **`server.doorAnswer(instance, grant, request?, at?)` (P126):** the door's answer for a grant a
  host admitted itself, for a host that signs its own tickets and verifies them in its content
  Worker. It returns exactly what `/__porthole/door/<key>` answers after taking its ticket (the same
  `authorize`, document, entry and page checks; `doorResponse` or `doorStatusResponse`, the door's
  CSP, no cookie) and never takes a ticket: call it only for a request you authenticated, with the
  grant you established. `serveDoor` now answers through it, so the two can't drift.
- **Conformance (P126):** `served.domain.door`'s check (4) swaps the `ticket` parameters between a
  location's own content and door URLs instead of building `/__porthole/d/<key>` from the door
  path, so a host whose door path ends otherwise (`/__porthole/door/_raft`) is judged by its own
  URLs.

## 0.14.6

- **Every display ends with an outcome (P125):** a frame started again until its restarts ran out
  is `blocked: error` (it had no outcome at all: an empty box), and restarts no longer start its
  load timeout again — `loadTimeoutMs` covers a loading episode, from its first run until an
  outcome (an outcome or `reload()` begins the next).
- **Security (P125, after the audit of 2026-10-30):** a served display that isn't nested (a served
  shell, a page, a view through the sandbox proxy) now takes how loading went from a **door** — a
  page of Porthole's on the display's origin, framed hidden and opaque by the host before the
  content, that no same-scope content can reach — not from its own frame. This closes the audit's
  P124-1: a scope's displays share one origin, so a same-scope sibling could reach another
  display's first document before its shell ran and speak Porthole's word for it (a forged sign-in
  with a link out), or silence it into `framing`, or reload it into a run it spoke first in. The
  door decides (`open`, or `blocked` and why); the content frame's own frame status is never taken
  (one `frame-status` host error a run), and its silence is a `timeout`, never a fallback. Nested
  pages, url mode and opaque frames are unchanged.
  - **Server/host contract:** `issue` returns `FrameLocation.door` and `/server` serves
    `/__porthole/door/<key>` for those kinds (`doorResponse`, `doorStatusResponse`, `DOOR_PATH`
    exported for a host's own content Worker). Additive: an old host ignores `door`. A **new** host
    given a served non-nested location **without** a door is strict (no frame status taken, a block
    shows as a timeout) and raises a `hostError` of a new kind `"door"`. **Deploy the server/Worker
    before the host**, and a custom locator must pass `door` through.
  - **A file set's entry must be a page** (P124-2): `checkFileSet`, `admitFiles` and `lintFiles`
    refuse an entry that isn't `.html`/`.htm` (code `entry`); a set stored before this answers
    Porthole's `not-found` status page, and the door says `not-found`.
  - **Before any frame, the host asks `issue`** (P125): blocked or allowed is said by the door or by
    the host's own issue endpoint, never by a frame. A refusal from the frame route is now the
    display's outcome with no frame built: 401 `blocked: sign-in`, 403 `blocked: denied` (with the
    host's code from an optional, additive `error.reason`), 404 `blocked: not-found`, with no
    `locate` host error; any other failure stays `blocked: locate`; a backend that never answers is
    a `timeout`. This holds for every locate.
  - **Migration (no grace release): a clean address is for a top-level tab.** `createHost` refuses
    a served non-nested location without a door before any frame (`blocked: locate`, `door` host
    error), which replaces 0.14.5-P125's "frame it strict and time out" and covers both an old
    server and a clean address framed as it is. To frame what a clean address names, resolve it:
    `client.resolve(address)` or `<PortholeView address>` (the issue endpoint takes `{ address }`
    and answers `{ ...location, instance }`). In a frame the content origin answers a clean address
    (and the app's authorize route answers itself) with a page that has no script and goes nowhere:
    P068's in-frame sign-in page and the transport's host-origin channel (`also`) are removed. A
    locator must issue anew for every run: a reused location's door says `blocked: session`, and
    `createHost` raises a `locate` host error naming the fix.
  - A `PlatformHost` of a host's own must give `createDoor` (delegate to `webPlatform.createDoor`):
    without doors no served non-nested display is framed (`/check`'s own platform now does).
    A refusal maps to an outcome only in the issue endpoint's own shape (`{ error: { code } }`, code
    `unauthenticated`, `forbidden` or `not-found`): a bare 401, 403 or 404 from a proxy stays
    `blocked: locate`. `<PortholeView address>` offers the address as its fallback's tab link only
    on the served content domain, and binds its resolved location to its own first frame.
  - Leak suite: the `door-opaque` control (the door made non-opaque and heard from the content
    origin: a sibling rewrites the live door into Porthole's own status page) and Ferryman's
    `[sibling-reload]` probe (held by `door-status` and `content-status`).
  - Planned, not in this release: a host-only parallel-mount variant (the door and content opened
    together), to be measured against the sequential default.

## 0.14.5

- **Security (P124, after the audit raft-security-audit#16):** any frame could say
  `porthole/notifications/frame-status` (an opaque widget, a served page, an MCP Apps view, a
  nested page through its shell), and the host took it as Porthole's server's word: its `outcome`
  became `blocked` with the content's reason and code, and a host drew its fallback in Porthole's
  wording ("Open this in a new tab to sign in") with a link out. Now an opaque frame's frame status
  is never taken, and a frame that speaks is heard only before anything else it says in the run
  (its first document, a page of Porthole's; content always runs after Porthole's own first word).
  One not taken is no outcome and no code: the host hears a `hostError` of the new kind
  `frame-status`, once a run. A url-mode app's word is taken as before (THREAT_MODEL S6). Changed:
  a frame that speaks no longer tells a later block itself; a display without files starts again
  and its next run says it, and in one with files a page answered by a status page (access revoked)
  shows the server's page in the frame without a `blocked` outcome.
- **Tests (P124):** `test/outcome.test.ts` ("who may say how loading went"); four forgers in
  `leak/served/outcome.spec.ts` (a served shell's content, an artifact page, an opaque widget, a
  nested page), negative control `frame-status`.

## 0.14.4

- **Docs (P123):** a display taking the keyboard is an accepted risk (THREAT_MODEL §5): the guard
  stays best effort, and no new rule covers slower typists. P122's entry says what its reading of
  the typing before an activation loosens (porthole#81).
- **Security (P122, after 0.14.4's CI):** full Chromium let a nested page that took the keyboard
  while the person typed keep it (its first key reached the page before the shell answered the
  host's ask, and passed for a press). No press of the person's comes within 250 ms of a key they
  typed on the host's page: a move into a nested page's frame, or its shell's activation turning
  on, that soon is taken back as the page's, on every engine. And P120's pointer rule now reads the
  person's typing before the activation, never after (a key typed after a real press, before the
  shell's word came, made it look like a key). Cost: a real press into a nested page within 250 ms
  of typing on the host's page is taken back (no person's hand is that fast).
- **Tests (P122):** `leak/served/nested-key.spec.ts` (negative control `key-press`); the honest
  cases that type and then press the page pause 400 ms between, as a hand does; the in-set link
  cases (`navigate-guard`'s probes) fail by their verdict when the display restarts under it.

- **Changed (P121, after the audit of 0.14.2):** a nested page's shell runs on a `porthole-` label
  of its own alone, outside `/server` too: `createHost` refuses a nested page located on any other
  label (a host error, `locate`; no frame is made), the shell frames nothing and says nothing on
  another origin, and `nestedShellResponse` and `frameShellScript` throw for one. A content Worker
  of a host's own that served the shell on its scope's label (0.14.0's layout) now fails closed.
- **New (P121):** `nestedFileCsp(role, directives)` from `/server`: a nested page's CSP
  (`sandbox allow-scripts`), a script's (`sandbox`), any other file's (inert), as `/server` sends
  them, for a content Worker of a host's own (ADOPTING "Nested pages").
- **Docs (P121):** `annotations.clearSelection()` tells the page when the person was done with its
  selection (it sees the clear); ADOPTING now clears on every close of the composer, never only
  when a draft is added (which told the page a draft exists). THREAT_MODEL §6's guard names
  `tracked`, and ADOPTING's React example arms the card again as it moves.
- **Tests (P121):** `leak/served/nested-siblings.spec.ts` `[nested-label]` (negative control
  `nested-host-label`); `shell-label` now runs with `nested-host-label` and `nested-shell-origin`;
  `test/nested.test.ts` (the helpers' refusals, the shell on another origin, `nestedFileCsp`).

- **Security (P120, porthole#56, the audit's NG-1):** on Firefox a nested page that focused its
  field as it loaded, and again whenever it lost focus, got everything the person typed in the
  host's composer and was never stopped: the guard waited for the shell's word on the page's move,
  and the person's next key, landing in the page, turned the shell's activation on as a press
  would. Now a nested frame that takes focus again while the guard is taking it back is judged as
  any frame is (a Tab, the host's own move, a press the engine shows), taken back at once and
  counted toward the stop, and an activation it reports then is no gesture (`comments.open`
  included); a wait never ends with the frame let be; the host asks the shell to look as it hears
  a move (`porthole/shell/look`), so a key typed a frame later can't pass for a press; and where
  the host's page sees the pointer over its frames (Firefox, and frames in the host's process), an
  activation with the pointer elsewhere, within a second of typing on the host's page, is no press.
  Measured: Firefox, at most 2 keys of a sentence to the page, stopped. Cost: a press back into
  the page within 300 ms of focus going back to the host's field is taken back on full Chromium.
  Residual on full Chromium (neither the host nor the shell sees the pointer there): a key typed
  before the shell answers the ask passes for a press, the page keeping the keyboard and getting
  `comments.open`; and so, more often, on Chromium with the page's frames in the host's process
  (Chrome on Android, the headless shell) until the host has seen the pointer over one of its
  frames (THREAT_MODEL §7). After its review, whether a key passes for a press is judged when the
  activation turns on, not a second later.
- **Tests (P120):** `leak/served/nested.spec.ts`: a page that holds the keyboard from its load and
  takes it back on its own blur (negative control `nested-fight`); `leak/served/nested-keyboard.spec.ts`:
  one that starts while the person types (its `comments.open` on a key it got reaches no handler; a
  race, no control's probe); the guard driven directly: an activation that came as the person typed,
  the pointer elsewhere, is no gesture (negative control `pointer-rule`). `test/nested.test.ts`:
  the pointer rule, and the shell's answer to the host's ask.

## 0.14.3

- **Changed (P119, part of porthole#42):** on touch, an annotation marker takes a tap anywhere in a
  box of at least 44 by 44 CSS px centred on its bubble, so a finger a few px off still opens it.
  The bubble looks the same. Where two such boxes overlap, the marker whose bubble's centre is
  nearest takes the tap. A press there goes the way one on the bubble does (stopped in the shell's
  layer, a trusted click, `activated` with the bubble's box). The boxes are there while the last
  pointer was a finger or a pen (before any, where `(any-pointer: coarse)` matches); a mouse's
  move takes them away, so a mouse is as before, also on a touch laptop. Trade-off: on touch, a
  tap within 13 px of a bubble is the marker's, not the words' under it.
- **Tests (P119):** `test/annotate.test.ts` (the hit rule); `leak/annotate.spec.ts` on all three
  engines: taps 11 px off a bubble after the page scrolled itself, the nearest of two, a tap past
  the box reaching the page, a marker pinned at the frame's top clicked and tapped where it is
  drawn, and a mouse just off a bubble reaching the page. Raft QA's two reports (a tap after an
  in-page `scrollBy`, a pinned marker's click) did not reproduce in the shell (DECISIONS P119).

## 0.14.2

- **New (React, P118):** `PortholeFrame` and `PortholeView` take `trackedAnnotation` (a shown
  mark's id, or `null`): by value, it follows that mark (`annotations.track`), its `tracked` boxes
  reaching `onAnnotation`; `null` stops. And a `ref` (React 19's `ref` prop) holding a
  `PortholeFrameHandle`, `{ clearSelection() }`: takes the frame's text selection away
  (`annotations.clearSelection()`) where a display runs, nothing otherwise. Neither throws: an
  unshown id, or a config without `annotate`, is `onHostError` (kind `"annotations"`). New export
  from `/react`: `PortholeFrameHandle`.
- **Tests (P118):** `test/react-ssr.test.ts` (types, server render); `leak/react.spec.ts` (a mark
  followed through the prop and stopped by `null`; the ref clearing a selection in the frame).

## 0.14.1

- **Security (P114, porthole#56's P1):** a nested page's shell, its page and the page's files are
  served on a label of their own, `porthole-<24 base32>.<content domain>` (`nestedLabelOf(label)`,
  one per scope), on which nothing but nested pages' shells, their opaque pages, those pages' files
  and status pages is ever served. In 0.14.0 the shell was on its scope's label, where the scope's
  other displays (inline and live widgets, MCP apps, artifacts that aren't nested) run agent-made
  content with `allow-same-origin`: such a display on the same page could read the shell's document,
  drive its word to the host (the keyboard rule, `comments.open`) and take the page's sealed
  address. `issue` answers the shell's origin for a nested page; the scope's label never answers a
  nested page (a clean address sends the browser on to the shell's label with a one-time ticket).
  An entry code is no longer taken as a document's ticket.
- **Adopters with nested pages:** route `porthole-*.<content domain>` to the content server as
  your other labels (a wildcard DNS name and certificate already cover it; a route or edge rule of
  your own that matches `a-*` must add it). Every `porthole-` label is Porthole's: a naming that
  makes one throws, and `prefixedName("porthole-")` is refused. A content Worker of your own serves
  nested pages on `nestedLabelOf(label)` alone (ADOPTING "Nested pages"). New exports from
  `/server`: `nestedLabelOf`, `isNestedLabel`, `PORTHOLE_LABEL_PREFIX`; `TicketRecord.page`.
- **Tests (P114):** `leak/served/nested-siblings.spec.ts` (a same-scope inline widget and artifact
  beside a nested page read nothing of its shell), negative control `shell-label`; the nested
  suite's first case shares its scope with a widget; `test/nested.test.ts`, `test/entry.test.ts`;
  the kit app and the prod-shape profile frame a nested page and open its clean address.
- **New:** `display.annotations.clearSelection()` (P115): takes the page's text selection away,
  and the highlight the browser leaves on it, once the host has used it (a comment posted, a draft
  added; asked for by Raft's comment mode). The shell clears it with the DOM's own
  `removeAllRanges`, taken before content runs, and reports nothing back (no `unselected`); marks,
  drafts, the mode and a followed mark stay. With nothing selected, nothing happens. Host to frame
  only (`porthole/annotate.clearSelection`); an older shell ignores it.
- **Tests:** `leak/annotate.spec.ts` "clearSelection takes the page's selection away…", and through
  a nested page's shell (`leak/served/nested.spec.ts`); negative control `clear-selection`.
- **Fixed:** `annotations.show` clamps a mark's `count` above `ANNOTATION_LIMITS.count` (999) to
  it, where it threw and refused every mark (P116; porthole#40: a thread of 1,000 comments broke a
  host's page). The marker reads "99+" either way. A count that isn't a whole number from 0 still
  throws.
- **Fixed:** `PortholeFrame` and `PortholeView` take `declaration: null` (porthole#17), the
  host's word under `config.runtime` for a page published before 0.7, as `MountOptions.declaration`
  does. It already worked at run time; only the type refused it.
- **Fixed:** a streamed draft no longer shows a stray `<` when the content so far ends in `<` or
  `</` (P117, porthole#16): the shell holds back a tag start it was cut in until more comes. The
  whole content is drawn as it is.
- **Package:** the npm package ships `CHANGELOG.md` (copied from the repository's by `pnpm build`,
  as `docs/` is), so the upgrade notes are in `node_modules` (porthole#32). 0.8.0's "Act on these
  when upgrading" now says that `declareCapabilities`' declarations have no prototype either, and
  what an ORM needs.

## 0.14.0

**Withdrawn: do not use; stay on 0.13.0.** It was published by mistake on 2026-10-28, while
porthole#56's Firefox P0 (a nested page can read what the person types into the host's fields) and
its P1 were still open. The fixes ship as 0.14.1.

A nested page (P111): the address a served artifact's frame loads is Porthole's shell alone, and the
page runs in its child frame with an opaque origin, so the person's press in the page is seen in
full Chromium too, where a cross-site frame is out of process and the host's page sees nothing of
it. Fixes porthole#53. And what annotations add for a host's comment modes (P112): Escape while
selecting text, a mark followed as it moves, marks' places in the document, holding a block on
touch, and `mayPassOn`.

- **New:** `nested: true` on an artifact config with domain isolation (`presets.artifact`,
  `defineDisplays` options). The host kit serves the shell at the framed address and the page at
  its sealed files' address, `sandbox allow-scripts` in its frame and its CSP, fetched without a
  cookie; its files carry `Cross-Origin-Resource-Policy: cross-origin` and
  `Access-Control-Allow-Origin: *`. A content Worker of your own answers the same (ADOPTING.md
  "Nested pages", with `nestedShellResponse`, `NESTED_FILE_HEADERS`, `nestedAncestors` from
  `/server`). Not with `storage`, `assets` or `egress.libraries` (refused).
- **The keyboard and `comments.open` in a nested page:** the focus guard takes a move into the
  frame for the person's if the page's shell saw its own activation turn on within the last second
  and the host's page had no trusted press or key since (or a Tab, the host's own move, a press the
  engine shows); `comments.open` opens on the same signal, so a click on the page's button a moment
  after typing in the host's composer opens it (porthole#53). Limit: a press in the page within 5 s
  of the last one turns no activation on (THREAT_MODEL §7 "The keyboard").
- **A stalled shell** (after the review, porthole#54): the shell looks and beats every 50 ms; an
  activation it reports after a stall of over 100 ms is uncertain, no one's gesture, until it lapses.
- **Every file of a nested page sandboxed** (after the review): a script's answer too, so no file
  opened on a tab of its own runs on the shell's origin.
- **Workers in a nested page** (measured, P111): from Blob URLs, which may `importScripts` the
  set's scripts; a worker from the set's own script is refused (the page's origin is opaque), and
  Chromium refuses a Blob module worker there. The sandbox on scripts' answers refuses none.
- **New event** `storage` (`{ used }`, once per run) for displays whose storage is the in-memory
  stand-in (opaque, nested): whether the page touched `localStorage` or `sessionStorage`.
- **Annotations (P112):** Escape while selecting text reports `cancelled` too (the page keeps
  the key); the host takes it only while it asked for a pick or for text.
  `annotations.track(id | null)` follows one shown mark: `{ type: "tracked", id, rect }` as it
  moves, at most 60 a second, clamped to the frame. Each attached `anchored` result carries
  `order`, its place in the document among the found marks (offscreen ones too).
  `start({ text: true, elements: "hold" })`: on touch, holding a block 500 ms selects it (its
  release's click is the shell's); other taps stay the page's.
  `mayPassOn(config, declaration)` / `host.mayPassOn(declaration)`: whether a page can pass a draft
  on (any store others read, `openLink`, the agent, the host's data services, or egress beyond the
  library CDNs), so a host can show it none.
- **Docs (P112):** THREAT_MODEL §6 and ADOPTING's keyboard section agree: a composer the person's
  selection opens may take focus (`focusField`) only in a comment mode they started and only if it
  can do nothing but save a draft.
- **Tests:** `leak/served/nested.spec.ts` runs on full Chromium (`chromium-oopif`, a new CI leg),
  the headless shell, WebKit and Firefox; negative controls `shell-namespace`, `shell-host-input`.
  `PORTHOLE_WEBKIT_PATH` runs the leak suite on a WebKit build of the machine's own.

## 0.13.0

After the review of 0.12.0's drafts (P109): a display no longer keeps the keyboard it takes from
the host's composer, `comments.open` needs the person in the frame that calls it, a page's draft is
stricter text, and the composer it fills is the person's to act on. What a host must act on comes
first. 0.11.0 was never published, so its upgrade notes are repeated at the end for hosts coming
from 0.10.0.

- **Act on these when upgrading:**
  - **The composer a page's draft fills** (THREAT_MODEL §7, ADOPTING.md `openPageDraft`): an open
    never replaces, appends to or retargets what the person typed or the place they chose (answer
    `false`, or show the page's words as a separate suggestion that takes no focus); it takes no
    focus when it opens and sends on no Enter until the person has focused or edited it (Send is a
    click until then); it says "Suggested by this page" (drawn by you, outside the frame) until they
    edit it, and is never shown as one of their own drafts; render it as plain text, and show the
    anchor's label and quote as isolated text (`<bdi>`, `dir="auto"`). The 0.12.0 one-liner,
    `comments: ({ anchor, draft }) => composer.open(anchor, { draft })`, does none of this.
  - **Nothing one click away that posts, submits, resolves, deletes or discards** in a view a
    frame's report opens, a draft's view included (no "Post" or "Submit review" in it: THREAT_MODEL
    §6, P107).
  - **Moving focus into a display yourself:** `display.focus()` (new), not the frame's own
    `focus()`, which from one of your text fields is taken for the page's and undone.
  - **Opening your composer focused:** `focusField(textarea)` (new), not `textarea.focus()`: on
    Firefox a page that has the person's gesture (the selection that opened the composer) and takes
    focus back on its blur keeps a plain `focus()` from landing, and gets the keys.
  - **A platform of your own** (not the web platform): implement `focused`, `onFocusTaken` and
    `focus` on its surfaces, or a display can read what is typed beside it, and `comments` keeps
    its old gate.
- **The keyboard given back** (P109): a display's page could move the keyboard into its frame
  whenever it liked (on Chromium and WebKit with no gesture) and read what the person went on
  typing in the host's composer. When focus leaves one of the host page's text fields for a
  display's frame without the person's press on the frame or a Tab into it, `createHost` (every
  `PortholeView`) gives it back once the move is over, and the display hears `focusTaken`
  (`{ typing }`; React `onFocusTaken`); it keeps watching that focus stays back. Three within
  10 s that came while the person typed or that kept focus from staying back, or five within 2 s,
  stop the display: a `contentError`, "The content kept taking the keyboard from the page; it was
  stopped." Measured on Chromium, Firefox and WebKit: a page calling `focus()` every 700 ms down to
  a busy loop, or taking focus back on its own blur, gets none or one key of a sentence before it
  is stopped; a press on the page's own field, a Tab into it, and an assistive technology's
  activation keep the keyboard there. Limits (THREAT_MODEL §7 "The keyboard"): on Firefox, which
  shows the host's page no press in a frame, a page keeps the keyboard if the pointer came over its
  frame after the person last typed and after the field got focus.
- **`comments.open` from the frame the person is in** (P109): its gesture gate also needs the host
  page's focus in the calling frame, so a page no longer opens the composer, draft and all, while
  the person types in the host's UI (the host page's activation lasts 5 s after any gesture on it;
  0.12.0's "a click to open" was that). Refused as `no-user-activation` (`not_allowed` to the page).
  A press in the frame, or a Tab into it, opens it as before.
- **Stricter draft text** (P109): refused now, before the handler: a joiner (U+200C, U+200D)
  anywhere but between two letters or marks (first, last, doubled, beside a space or punctuation,
  or in an emoji sequence, 👩‍💻; Persian's می‌خواهم, Hindi's क्‍ष and Malayalam's എന്‍റെ, ❤️ and 1️⃣
  still pass), U+2028 and U+2029, blank-looking text (spaces of any kind, U+2800), more than 32
  blanks in a row, more than two blank lines in a row. The anchor's `label` and `quote` reach the
  handler without what a person can't see, and are refused if nothing visible is left. The manual
  and `comments.d.ts` say so.
- **Docs:** THREAT_MODEL §6, §7, §8 and its status line; P108's "a click to open" corrected;
  capabilities' `user-activation` described as it is (any gesture on the host's page in the last
  5 s, `comments` also the person in the frame).
- New: `focusField`, `DisplayEvents.focusTaken`, `DisplayControls.focus()`, `onFocusTaken` (React),
  `Surface.focused`, `Surface.onFocusTaken`, `Surface.focus` (optional, the platform seam).
- **From 0.10.0** (0.11.0's notes, never published on its own; all of it is in 0.12.0):
  - **Drafts** (P107): send a person's drafts only to the frame that person views, and none to a
    page with the runtime's `db` and `user` or with egress, or accept that its author and other
    viewers can learn of them (THREAT_MODEL §7). Upgrade the content server's Porthole before
    sending drafts: an older shell draws a draft as a posted mark without a marker. A `kind` other
    than `"posted"` or `"draft"` throws from `annotations.show` (React: `onHostError`, kind
    `"annotations"`). New: `AnnotationMarkKind`.
  - **Lint** (P106): `LintRule` and `FileFinding["rule"]` take `"scroll-lock"` (a warning); a
    switch over rules needs the case.

After the audit of P106's scroll-lock warning (P110): it no longer fails a show or a publish, and
it reads only the stylesheets it may.

- **A CSS escape past U+10FFFF no longer fails the check** (P110): one selector like `.\ffffff`
  in a page or a linked stylesheet threw out of `lintContent`, `admitContent`, `lintFiles`,
  `admitFiles` and `checkPage`. Such an escape (or 0, or a surrogate) is now U+FFFD, as CSS reads
  it, and the rule fails soft: anything that throws in it is that page "not checked for scroll
  lock" (a warning), never a failed check.
- **`lintFiles` decodes only the stylesheets the rule reads** (P110): a page linking many sheets
  had every one decoded and kept for the whole call (400 sheets of 240 KB: 200 MB of heap, out of
  memory at 64 MB), though the rule reads at most 32 sheets and 4 MiB a page. A sheet past the
  caps is now refused before it is decoded, none is asked for once they are reached, and none is
  kept: the same version runs under a 32 MB heap. The caps still count characters, whether the
  host gives strings or bytes.
- **A fixed body is warned** (P110): `body { position: fixed; top: 0 }` with no bottom or height,
  and `body { position: fixed; inset: 0; overflow: auto }` where html's overflow is visible, hold
  the page on Chromium, Firefox and WebKit, and are now `scroll-lock` warnings.
- **`<html style="…">` is no longer warned** (P110): the shell drops html's `style` attribute, so
  `<html style="overflow: hidden">` never held the page in Porthole's frame; the warning, and its
  advice to edit the attribute, were wrong.

## 0.12.0

A page's button can open the host's comment composer with a draft the person reviews and posts
themselves (P108). 0.12.0 also carries all of 0.11.0, which was never published: read 0.11.0's
notes below when coming from 0.10.0. (The review of 0.12.0 tightened all of this: see Unreleased,
P109.)

- **A comment's draft from the page** (P108): `comments.open(anchor, { draft })` opens the host's
  composer starting with `draft` (at most 2,000 characters), which the person edits and posts, or
  doesn't; the handler gets `{ anchor, draft }`. The page still never posts or reads a comment. A
  draft is visible text only (P100's `unseen`): anything else is refused before the handler.
  - **Hosts:** show the draft whole, as the person's editable plain text; post it only on their
    Send; arm the composer as THREAT_MODEL §6 arms a view the content brought (no press, and no
    Enter that sends, for 500 ms; Send not focused). `defineRuntimeConformance` now sends a draft.

## 0.11.0 (not published)

Its release stopped at the CI gate (a timed-out Firefox shard) and was never tagged or published;
everything below shipped in 0.12.0.

The agent hears, before publishing, that its page's own styles hold it to one screen (P106), and
the manual says a page scrolls as a document. A host can mark a person's unposted comments,
drafts, apart from posted ones (P107).

- **A warning for a page held to one screen** (P106): `lintContent`, `admitContent`, `lintFiles`
  and `admitFiles` warn (rule `scroll-lock`, never an error: a one-screen app means it) where the
  page's own CSS stops it at its first screen in the frame: html or body with `overflow: hidden`
  (or `clip`), or the body's one element of content (`#root`) one screen tall (100vh, dvh, svh,
  100% of a one-screen parent, fixed at the frame's edges) with `overflow: hidden` or
  `position: fixed`, and no element in the page's markup below body scrolls itself (by
  `style=""`, a Tailwind class, or a rule whose selector matches it: the page may scroll there;
  the root counts only where it is one screen tall, or, in a one-screen body, under a flex or
  grid body or in a height it can't read). A
  page its script draws (an empty `#root`) has nothing to match: it is warned as one that "looks
  held", which it may ignore if a box its script draws scrolls the content. It reads `<style>`,
  the version's linked stylesheets and their `@import`s, `style=""` on those elements, and
  Tailwind's utilities where the page loads Tailwind, by the cascade (specificity, order,
  `!important`, layers), so a later override is seen; each sheet once, at most 32 and 4 MiB a
  page (its own `<style>` included), 1,024 layers, and layer names of 256 characters. The warning names what holds the page and
  the rule that undoes it, e.g. `add html, body, #root { height: auto; overflow: visible;
  position: static } after those rules`; only values of a known shape and plain selectors are
  echoed (and the root's id, else `body > div`, or `body > *` for a custom element), each at most
  60 characters with its `!important`. In `lintFiles` it reads the entry and at most 7 other
  pages (path order), within one budget for them all (8 MiB of stylesheet, two million match
  steps); past either, the pages left aren't checked, and one warning says how many. In `lintFiles` its `path` is the stylesheet's, where
  the rule is there. Not read: rules under `@media` (but `all` and `screen`), `@supports`,
  `@container`, `:is()`/`:where()`/`:not()` and sibling selectors, nested rules, `var()`, scripts.
- **The manual** (every kind): "It scrolls as a document: unless it's meant to fit one screen (a
  game, a canvas), don't hold html, body or the element that holds it all to one screen …; a box that scrolls by itself takes the wheel while the
  pointer is over it: keep those to parts of the page, never the whole of it."
- `LintRule` and `FileFinding["rule"]` take `"scroll-lock"`.
- **Drafts** (P107): `AnnotationMark.kind` is `"posted"` (the default, as absent) or `"draft"`. A
  draft is drawn with a dashed underline (a dashed outline on an element) and a hollow marker with
  no number, beside its words as a posted marker is; its click is `activated`, its place
  `anchored`, and it is followed after a scroll, with or without a count. Posted marks are drawn,
  sent and reported as before.
  - **The page reads which marks are drafts**: send a person's drafts only to the frame that person
    views (THREAT_MODEL §7). A draft's `count` is dropped before the frame.
  - **Upgrade the content server's Porthole before sending drafts**: the shell is the content
    server's. A shell before this one, given a draft by a newer host, draws it as a posted mark
    without a marker (a solid underline, nothing to click), not apart.
  - Any other `kind` is refused, as a bad anchor is: `annotations.show` throws; React's
    `annotations` is refused (`onHostError`, kind `"annotations"`).
  - New: `AnnotationMarkKind`.

## 0.10.0

After the review of P104 (P105): a host guards the view a marker's click opens, `activated` needs
a gesture, follow-ups share one clock, and text markers sit beside their line instead of over the
next word. What a host must act on comes first.

- **Act on these when upgrading:**
  - **Guard the view a report opens or moves** (P105, THREAT_MODEL §6): a comment's bubble opened
    on `activated`, or a composer placed by `selected` or `anchored`, takes no press of any kind
    for 500 ms after it appears or moves, ignores a press that began before that, opens beside the
    frame where the layout allows, takes no focus, and has no destructive action one click away.
    The content chooses when it appears and where, and can bring it under the person's own press
    in the content. ADOPTING.md § Annotations has the code (`guardPresses`: the view `inert` while
    it arms); its portaled menus and popovers go in a container inside it, or are guarded too.
  - **`activated` is taken only within a gesture** (P105): while the host's page has transient
    user activation, as a real click or tap on a marker gives it. A custom `PlatformHost` whose
    `userActivation()` answers `false` (rather than `undefined`, can't tell) drops every marker
    click, as it refuses every gesture-gated call. A gesture anywhere on the page in the last 5 s
    lets a fake through: the guard above is the defence.
  - **`selected` comes again after a scroll only when its box moved** more than 0.5 px, and on the
    same clock as `anchored`'s follow-ups: at most one report a second together (P105). A host's
    button placed by the selection's box can lag a scroll by up to a second; the person's own new
    selections are told at once, as before.
  - **`parseAnchor` takes out of a label everything the person can't see** (P105): every format
    character (bidi controls, zero-width ones), default-ignorable code point, variation selector,
    tag, private-use character and control. A label stored before may come back shorter;
    selectors are kept as they are.
- **Text markers beside their line** (P105, #36): centred on the anchor's last line, in the line's
  gutter past its block; at the frame's right edge where the frame is too narrow; past the line's
  last word where something else is beside the block (a table's cell, a card). Never over another
  word but where two or three anchors end on one full line of a narrow screen; the number alone
  where the bubble with its glyph doesn't fit. The pointer on a marker lights its words. A tap on a
  marker is reported on WebKit too (it was never, since 0.9.0).
- **What the shell guarantees, said against what** (P105): a marker's press is unheard and can't
  be cancelled, and the layer out of reach, against content that patches none of the built-ins.
  The shell now reads and stops a press through the platform's own functions, so patching
  `Event`'s or `MouseEvent`'s prototypes no longer lets content hear or suppress it; reaching the
  layer's nodes through other built-ins still works (nothing there is secret).
- **A custom platform's `viewport()` that answers no size or throws** clamps every box to nothing
  at the frame's corner, and nothing throws out of the frame's listener (it raised a TypeError).
- Negative controls `marker-prevent`, `marker-originals`, `marker-tap`, `marker-place`,
  `follow-throttle`, `follow-count`, `selection-follow` and `annotation-activated-gesture`, in
  `scripts/controls.ts`.

## 0.9.0

Annotation markers (P104): a host can show how many comments sit at each anchor, hear a click
on one, and follow the marks as the page scrolls. Every box a page reports is now held to the
frame, which changes what a host hears for a mark outside the viewport (below).

- **Annotation markers** (P104): `AnnotationMark.count` (0 to 999, `ANNOTATION_LIMITS.count`)
  draws a small bubble with the number ("99+" above 99, the bubble alone for 0) at the end of a
  text anchor and on an element's top right corner; that element's outline is then a thin line.
  A click on a marker reaches none of the content's handlers and is reported as a new
  `AnnotationReport`, `{ type: "activated", id, rect }` (`porthole/annotate.activated`), taken by
  the host only for a mark it shows with a count. Open the host's own view of that mark with it,
  never act on it: the content can fake it, can read every mark's count, and can tell that a
  marker was pressed, and roughly where (it can't act on or cancel the click). Markers have no
  tab stop; the host's own list of marks is the keyboard path.
- **Marks follow a scroll** (P104), while any mark has a count: once a scroll, a resize or a run of
  content changes has settled (150 ms), `anchored` reports only the marks that moved since the
  host was last told, at most once a second. A host that gives no counts hears exactly what 0.8
  told it.
- **Reported boxes are clamped to the frame** (P104): every `rect` in `selected`, `activated`
  and `anchored` reaches the host held to the frame's viewport as it is then; one wholly outside
  becomes a box of no size on the nearest edge. A page can no longer make a host place its own UI
  outside the frame. Act on this when upgrading: a mark scrolled out of the viewport is now told
  on the edge it went past (below: `y` equals the viewport's height, `height` 0), not at its
  place beyond it. A custom `PlatformHost` gives its surfaces `viewport()` (the new optional
  `Surface.viewport`), or every box reaches the host as nothing at the frame's corner.
- **Wordless elements are named** (P104): a picked element with no text of its own (an image, an
  icon button, a chart) is labelled by its `alt`, `aria-label` or `title`, in that order, instead
  of its tag and classes alone.
- Negative controls `annotation-rect-clamp`, `annotation-activated`, `annotation-activated-count`,
  `marker-trusted` and `marker-click`, in `scripts/controls.ts`.

## 0.8.0

The fixes from the security review of 0.7.0 (2026-10-19): P092–P095, P098–P101 and P103, each
with its regression; a release that waits for its commit's CI (P097); and a threat model (P102).
Most of it refuses more than 0.7 did. What a host must act on when it upgrades comes first.

- **Act on these when upgrading:**
  - `callTool` defaults to a confirmation and 30 a minute; it was a confirmation alone (P103). A
    host whose `confirm` says yes by itself, for a view that polls a tool more often than every
    2 s, gives `callTool` its own `gates`.
  - `setModelContext` defaults to 30 a minute and the new `show` gate (P100): the host shows the
    person each update, whole, before it goes. Give `createHost` a `show` (`HostOptions.show`), or
    the call is refused (`no-show`); the React provider shows updates with `ContextNotice` unless
    `PortholeProvider.show` replaces it. A config that names its gates without `show` says so with
    `withoutShow: true` (else it is warned of).
  - Behind a proxy, set `rateLimit.trustedProxies` (how many proxies append to
    `X-Forwarded-For`) or `rateLimit.key`. The issue endpoint's rate limit no longer reads
    `X-Forwarded-For` by default: it keys an anonymous request by the socket's peer on Node and
    `CF-Connecting-IP` on Workers, so without either setting every anonymous request through a
    proxy shares that proxy's limit (P092).
  - `callTool`'s arguments, `setModelContext`'s update and `downloadFile`'s contents are bounded
    plain JSON or refused as malformed: an object reached twice, a `Date`, a `Map`, `NaN` or a
    boxed value no longer passes (P095). A model-context update is text blocks and plain JSON, at
    most 20,000 characters (`MAX_CONTEXT_CHARS`), with no invisible characters (P100).
  - Under https Porthole's cookies are only its exact `__Host-porthole-` names: a `porthole-*`
    cookie (which any sibling label can plant) is no longer read; loopback keeps its unprefixed
    names (P101).
  - A url-mode app answers its own origin only: a request with another `Origin`, or with
    `Sec-Fetch-Site` `same-site` or `cross-site` that isn't a GET or HEAD navigation, is a 403, on
    HTTP and on the socket path (`content.access`) alike (P101).
  - Every served page carries its frame's sandbox in its CSP header and a `Permissions-Policy`
    that denies what its frame's `allow` doesn't grant, on a tab as in a frame; on a tab the shell
    opens no window (P099). An edge that rewrites headers keeps both.
  - `presets.liveWidget` refuses a capability's `connect` or `resource` origins, and its config
    is frozen (P103).
  - New: `nodeListener(app, { scheme, onError })` (a fetch-style app as a Node listener) and
    `onError` on `nodeHost`, `nodeServer` and `nodeListener` (P092); `tryIntersectDeclarations`,
    which answers its problems instead of throwing (P093). The objects `intersectDeclarations`
    returns have no prototype (P093).
  - The declarations `declareCapabilities` and `intersectDeclarations` return hold objects with
    no prototype (P093): an ORM or serializer that checks `constructor` (drizzle-orm does) refuses
    them. Store a plain copy: `structuredClone` keeps every rule (a capability named `__proto__`
    too). (Added after the release: porthole#32.)
- **The fixes:**
  - **P092**: no request ends the Node process (a method fetch can't carry is a 405, anything
    else it can't take a 400, a handler's failure a 500); the issue endpoint reads at most 64 KiB
    of a body (`ISSUE_BODY_BYTES`); the rate limit's key is an address the client can't set.
  - **P093**: `intersectDeclarations` reads each side as `dbAccess` does, wildcards included, so a
    version keeps nothing the current declaration refuses; a collection named `__proto__` is a
    rule.
  - **P094**: a page's declared `data` names hold without a viewer; a result pushed with
    `changed(result)` is a read, past `readData`'s gates; a `db` batch runs under its writes'
    `methodGates` and a watch under its read's (`ConfirmRequest.askedBy` says which).
  - **P095**: what content sends is read after its gate, into bounded text, and nothing it sends
    throws out of an adapter; at most 10 confirmations wait per display.
  - **P098**: a page of a file set whose notice arrives late is taken as the set's, not as a
    navigation away (red on Chromium since 0.6.0); tests that waited a fixed time now wait for
    what they check.
  - **P099**: a served page on a tab of its own is sandboxed like its frame.
  - **P100**: what content tells the model is shown to the person first, and what is shown is
    what is sent; the manual calls it the content's unconfirmed text, never instructions.
  - **P101**: siblings on the content domain: only `__Host-` names, an entered mark bound to its
    label, and a url-mode app that answers its own origin.
  - **P103**: a live widget takes no capability's origins; a trusted asset runs as code only while
    the current config lets uploaded code run, in bearer mode too; `callTool` has a rate.
- **Release** (P097): a release is a commit of main whose CI passed, every job of it; the job
  that publishes runs no project code; Actions are pinned to reviewed commits; third-party notices
  for the vendored libraries and the leak suite's fixture.
- **Docs**: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) (P102) says, use by use, what Porthole
  guarantees, what the host must do, and what is out of scope; [SECURITY.md](SECURITY.md) says how
  to report a vulnerability privately, which versions get fixes, and what happens next.

## 0.7.0

The capability runtime (P085–P090): a page published as an artifact is an app, and reaches its host
through one global, `porthole.use(name)`, under a contract pinned per artifact. Porthole provides
the mechanism (declarations, levels, the wire, the gates, the asset library's serving); the app
provides the services behind the handlers. Additive for 0.6 hosts: a config without `runtime` is
0.6's, frames, globals and manual alike.

- **The runtime** (P085): `config.runtime: "1"` (`presets.*({ runtime: "1" })`, inline widgets and
  artifact pages). The shell defines `porthole`, frozen, with `use` only: `await
  porthole.use("db")` is a frozen namespace or null (not offered, not declared, no host: the same
  null), never a rejection. The roster comes in the handshake
  (`hostCapabilities.experimental["porthole/runtime"]`); calls are `porthole/call { capability,
  method, args }`, watches `porthole/event` / `porthole/unwatch`. Contract 1:
  `clipboard`, `links`, `downloads`, `comments` (built in), `user`, `chat`, `data`, `context`,
  `artifact`, `assets`, `db` (declared), each method served by one of the config's host functions
  (`RUNTIME_CAPABILITIES`, the mapping in P085). New host functions: `user`, `comments`,
  `artifact`, `assets`, `db`.
- **Types**: `types/runtime/v1/*.d.ts` (shipped; one per capability and the call contract), taught
  by the manual's new `capabilities` topic with declaring, levels, errors and where state goes.
- **Declarations** (P086): `PageDeclaration` `{ capabilities, runtime }`; `declareCapabilities`
  at publish (omitted carries forward with its pin, `{}` clears, an object replaces),
  `declarationProblems`, `checkDeclaration`; `mount({ declaration })` (React: `declaration`). The
  bridge refuses what a page didn't declare on every path, 0.6's requests included.
- **Levels** (P087): `view < interact < admin < owner`; each method's level (`CapabilityConfig.levels`
  at or above its floor; a page may raise). `Grant.level` and `Grant.user` go in the issue's answer
  (`FrameLocation.viewer`) through `httpLocator` to the bridge; `mount({ viewer })` (React:
  `viewer`) otherwise. Refusals carry new codes: `forbidden`, `conflict`, `too_large`
  (`REFUSAL_CODES`); handlers get `context.viewer` and `context.declared`.
- **State the host keeps** (P088, amending P023): `artifact.get()`/`publish({ base, files })`
  (base-checked, admin), `db` (`get`, `query`, `onSnapshot`, `set`, `update`, `delete`, `batch`,
  `ifVersion`, per-level `rules`, `data/users/<id>` private; `dbAccess` for the host's own API).
- **The asset library** (P089): `ServerOptions.assets` / `createContentHost({ assets })` serves
  `/_blob/<id>` on the asset's own origin (its pages' loads, or a session with the host's check),
  typed by name, never a page, inert, immutable; a page's CSP opens `<origin>/_blob/` for images,
  media, fonts and data, and for scripts and styles only where uploads are the admins'.
- **Comments** (P090): `comments.open(anchor)` opens the host's composer at the page's anchor;
  content hears only whether it opened.
- **Legacy**: 0.6's globals stay (`shell/legacy.ts`), untaught under a runtime, held to a declared
  page's declaration.
- **Conformance**: `defineRuntimeConformance` (`/conformance`, no browser) runs an app's real
  handlers through the bridge and past it; `leak/runtime/memory.ts` is the in-memory reference.
- **Leak suite**: `leak/served/runtime.spec.ts` on Chromium, WebKit and Firefox, with negative
  controls `runtime-declaration`, `runtime-level`, `db-private`, `comments-result`, `blob-trusted`,
  `blob-script,blob-trusted`, `blob-inert`, each required to fail exactly its probes
  (`test:controls`, a CI job per engine).
- **From the security review of the first cut** (P091): assets need an access to their own artifact
  and the host's check (`AssetStore.get(id, access)`, `StoredAsset.artifact`, `trusted`,
  `bearer`; `assets.url(id)`; revalidated), db checks bounded and cheap ones first, gates per
  method (`artifact.publish`, `assets.delete`: a click and a yes; `methodGates`), a batch at its
  writes' levels and a watch at its read's, `data/users/me` in answers, no viewer refused above
  view, own-property rules, watches ended on a new page, code-typed uploads refused where people
  who interact upload, `MountOptions.declaration` required under a runtime (`null` for a page from
  before 0.7), viewer ids one path segment, `intersectDeclarations`, `pseudonymFor`,
  `defineRuntimeConformance({ api })`, `checkPage({ declaration })`, and a 0.6 config's own
  `capabilities` topic kept.

## 0.6.0

A served page may be many files (P081–P084): a build's output, a report with its images, a
dashboard that reads its data, published as it was made. Additive: a store that answers `{ html }`
is served as in 0.5, and so is everything else.

- **The store** (`ArtifactStore.get`, the kit's `source`) may answer a `StoredFiles`: `files`
  (`path → { size, sha256, type? }`), `entry` (default `index.html`), `spa`, and `read(path)` (a
  `Uint8Array` or a `ReadableStream`, whole). The published type is never served.
- **Paths and limits** (`@botiverse/porthole`, `/server`): `checkFileSet(files, { entry, limits })`
  for a host to call when a version is published (canonical, case-sensitive, no `..`/`.`/empty
  segments, no leading `/`, no `\ % ? #`, control or format characters, NFC, length caps, no case-fold
  collisions, no file that is also a directory, the entry present), `filePathProblem`,
  `fileLimits(config.limits)`; the config's `limits.maxFiles`, `maxFileBytes`, `maxVersionBytes`
  (1,000, 25 MiB, 100 MiB by default). `requestFilePath`, `lookupFile`, `fileTypeOf`.
- **Serving** (P081): every file from the manifest only (decoded once; `dir/` its `index.html`,
  `name` its `name.html`, the nearest `404.html`, the entry for a single-page app's navigations),
  typed by Porthole's table (unknown: `application/octet-stream`, a download), `nosniff`, a CSP
  header on every answer (anything but a page or a script: `default-src 'none'; sandbox`), files
  `private, max-age=31536000, immutable` with their sha256 as ETag, pages revalidated with an
  ETag, 304s, `Range` (206, 416), `Cross-Origin-Resource-Policy: same-origin`, service workers
  refused. Every page of a set is in the shell.
- **Addresses.** On a tab, `entry.at` answers a `FileAddress` (`{ instance, base, file }`) and the
  latest's address (`/`, `/style.css`) is redeemed to the version's own (`/v/3/`, `/v/3/style.css`),
  so a page never loads a newer version's file published while it loads; `pinned: true` makes its
  files immutable there (only then); `versionedAddress(path)` and `versionBase(n)` read the usual
  convention. A subresource on a clean address with no session gets a 401 (no entry, no cookie). In a frame, the ticket's answer is the entry,
  whose files are at `/__porthole/f/<sealed access>/` (AES-GCM, so WebKit, which keeps no cookie
  in frames, loads them too: P083). The address opens on its own for an hour, renewed by the shell;
  reports name it `./`.
- **The CSP** of a page with files opens its version's own path for scripts, styles, fonts, images,
  media, fetches and workers, never `'self'` (P082, amending P022). Opaque frames and single pages
  are unchanged.
- **A set's pages open each other in the frame** (P084): the shell lets a navigation to a page of
  its set go on and tells the host first (`porthole/navigating`, `NAVIGATING_METHOD`); the display
  goes on. Anything else is still stopped (P079).
- **The agent's side:** `lintFiles(config, files)` (each page linted, every relative reference
  looked up in the set, a page's `/`-rooted reference an error), `admitFiles`, `checkPage({ files
  })` (the whole set served, its entry run), and the manual's Files section where a kind serves
  files. Tool schemas are unchanged.

## 0.5.1

From Ferry's adoption of 0.5.0's live widgets (P080). Additive, except that a refused data call's
error message in the shell's globals is now a sentence for the person (its old text, `Refused
(denied)`, stays the JSON-RPC error's own message).

- **The host hears a navigation the shell stopped** (#12): `DisplayEvents.navigationBlocked`
  (`{ url }`, the address whole; React `onNavigationBlocked`), and a `contentError` naming the
  address without its query or fragment, so a host that passes content errors to the agent
  (`errors: "agent"`) tells it its widget tried to leave its page. It is an error report: only
  where the config declares `reportError`, within its reports and rate. The shell sends Porthole's
  own `porthole/navigation-blocked` (`NAVIGATION_BLOCKED_METHOD`); both adapters carry it, MCP Apps
  views included. Served frames only: an opaque frame's navigations get no events (the host hears
  `navigated` when one replaces its document). `checkPage` reports it.
- **A host that refuses every data call needs no handlers** (#13): pass a `Refused` as `consent`
  (`HostOptions.consent`, React's provider and frame `consent`), e.g.
  `consent: new Refused("not_allowed", "Live data shows on the dashboard.")`: every
  `consent`-gated call is refused with it, nothing is asked, and `readData`/`subscribeData` may be
  declared without handlers. React compares it by value.
- **A refusal tells content why** (#14): a refused request's error carries
  `data: { code, message }` (`RefusalReason`, `REFUSAL_CODES`): `consent_required`, `denied`,
  `rate_limited`, `not_allowed` or `failed`, and a sentence to show. Hosts word their own with
  `throw new Refused(code, message)` from a handler or a consent function (kept as the answer);
  any other error a handler throws is `failed` in Porthole's words (its message stays the host's).
  The shell's `readData` rejects, and `subscribeData`'s `onError` is called, with an `Error` whose
  `code` is the code and whose `message` is the sentence. The manual teaches both. A consent
  function that throws anything else is now `consent_required` to content (`denied` before).

## 0.5.0

Live widgets (P079): content that shows its host's data, current, read as the person viewing it,
with no network of its own. Additive, but every shell now cancels its served frame's own
navigations to another document (below).

- **`presets.liveWidget(options)`**: an inline widget whose egress stays closed (its options have
  no `egress`; passing one throws). It declares `readData` and `subscribeData`, each behind the
  viewer's consent and a rate (120 and 60 a minute). Served (domain isolation), it loads
  Porthole's own libraries from its origin. `defineDisplays` takes it as a preset.
- **Porthole's libraries (`egress.libraries`)**: Chart.js 4.5.1 and D3 7.9.0 (`VENDORED_LIBRARIES`),
  npm's files byte for byte with their licenses, served by `/server` on every content origin at
  `/__porthole/lib/<name>@<version>/<file>` (no ticket, immutable). The frame's `script-src` gets
  that path on the content origins, nothing else. Domain isolation only; the manual gives a
  `<script>` line for each.
- **The `consent` gate**: `HostOptions.consent` (React: `PortholeProvider`/`PortholeFrame`
  `consent`) is asked once per display before its first consent-gated call; a no refuses them all
  (`denied`), none refuses them (`no-consent`). Not a default gate of `readData` (hosts that declare
  it keep working); the live widget preset has it.
- **`subscribeData`** (a new capability, needs `readData`): MCP's `resources/subscribe` and
  `resources/unsubscribe`, and `notifications/resources/updated` from the host, after which the
  content reads again. Offered as `hostCapabilities.serverResources.subscribe`. The handler gets
  `changed(result?)` and an `AbortSignal` (`SubscriptionContext`). Both adapters (the shell's and
  `/mcp`'s) carry it.
- **The host's cache** (`HostOptions.cached`, `DataCache`; React `cached`): a read of a subscribed
  resource is answered from it at once, marked `_meta["porthole/stale"]` (`STALE_META`), and the
  fresh read follows as an update.
- **Shell globals**: `readData(uri)` (a promise of the value: JSON parsed, else text) and
  `subscribeData(uri, onData, onError)` (onData(value, { stale, uri }) now and at every change;
  returns a stop function). The manual teaches them, the consent and the libraries.
- **No frame navigates itself away**: the shell cancels every navigation its frame starts to
  another document (the Navigation API's `navigate` event), so a served frame can't carry data in a
  URL to another content origin, which the page's `frame-src` must allow. Reloads and
  same-document navigations go on. Opaque frames get no navigate events; their wall stays the
  page's `frame-src`. Negative control `navigate-guard`.
- A shell config that declares `readData` (inline, artifact) now gives content a `readData`
  global, fixed in place like the others: content that defines its own `readData` must rename it.
- `checkPage` answers consent-gated calls as a viewer who says no; `lintContent` points live
  widgets at the libraries served here and at `readData`.

## 0.4.1

- Annotation marks keep the words under them readable on a light page and a dark one: a lighter
  fill (18%, 26% for the active mark) with an amber underline (text) or outline (an element), and
  a ring around the active mark and a flash instead of more fill over its words (the 50% and 90%
  yellow left light text yellow on dark yellow).

## 0.4.0

- `LIBRARY_CDNS` adds three libraries' own CDNs, for scripts only: Tailwind's Play CDN
  (`https://cdn.tailwindcss.com`), jQuery (`https://code.jquery.com`) and Plotly
  (`https://cdn.plot.ly`) (P078, #11). **Hosts that pass `LIBRARY_CDNS` get them on upgrade**;
  write the list out to keep the old one. The manual gives each a pinned line, and tells agents
  how Plotly's maps draw here (`topojsonURL`, the copy on jsDelivr); `lintContent` asks for a
  version in their URLs. Verified against the real CDNs under every preset, on three engines.
- `checkPage`: nobody clicks in a check, on any engine: a call on load that needs a click is
  refused and reported as a problem (Firefox counted the check's own evaluations as gestures).

## 0.3.5

- ADOPTING.md § "Choosing egress" (#7): the three levels (closed, `LIBRARY_CDNS`, passive kinds
  from any https site) in one table, with the config for each, what it opens, the risk it
  re-opens, who uses it, what the agent's manual says, and its decisions and tests; linked from
  the README. The manual and the tool description word the any-https level the same way.

## 0.3.4

- A confirmation names the instance the host gave the frame in opaque frames too, not only served
  ones (`request.display.instance`): `PortholeView` passes it either way, and an opaque frame never
  gets it (P077).

## 0.3.3

- A confirmation names the instance a served frame shows (`request.display.instance`, in
  `confirm` and `renderConfirm`), so a host can word its dialog from its own records (P076, #10).
- `ContentHost.start()` runs once; `nodeServer` starts a host made in its `listen` callback right
  away instead of at the first request, and no longer starts again one the app started (P076,
  #10).

## 0.3.2

- Every entry point bundles whole (P075): `/check` imports its check page's script as a module,
  and `/conformance` its harness, instead of loading files beside the module at run time, which a
  bundle (a single executable built by rolldown, a Worker) doesn't have. `checkPage` needs no
  `page` option anywhere now. Each release is bundled with rolldown and esbuild, checked for loads
  left for run time, and runs a check from its bundle before it is published (`test:bundle`).

## 0.3.1

From Ferry's and Raft Artifacts' adoptions of 0.3.0 and a second cold adoption (P074). Additive.

- `checkPage` runs a served config served: its own origin, the served CSP, shell, storage and
  cookies, under an in-process server both drivers answer; errors name the content's own lines,
  as the lint does. Configs that declare host functions can be checked (#8): each is answered as
  a host that declines, and each call is reported (one hosts refuse is a problem, one a person
  may decline a note). The manual's examples are checked under presets with every host function.
- React: flipping the provider's scheme, or a new themeKey, re-themes running frames in place;
  it no longer makes every display again, losing widgets' state and reloading previews (#9).
- Sign-in comes back to `authorizeUrl` with the entry's state, never the request's own URL, so a
  TLS edge or a dev proxy in front of the app no longer strands the person on the sign-in.
- `entryTarget(next, authorizeUrl, { app: true })` also takes the app's own pages.
  `renderConfirm` gets `redirect()` ("redirected", not counted toward muting). `nodeServer` takes a
  function for a host made after it listens. `entry.pathOf` may be async. A missing secret is
  named. `portholeClient`'s functions pass bare (`this: void`). `PortholeView` renders its
  placeholder or fallback on the server from the client's meta. `domain: null` is the documented
  no-content-domain setup.
- Conformance: `@botiverse/porthole/conformance/reporter` prints why each case was skipped;
  `contentSource` may be a function; `conformanceProjects` takes `use` and per-engine
  `launchOptions` (a system Chromium).
- The examples run on `nodeServer` and `contentHostFor`, as ADOPTING recommends; ADOPTING says
  when the other paths are right, how a page without a bundler loads Porthole's modules, and the
  default authorize URL.

## 0.3.0

Developer experience, for the people adopting Porthole and the agents writing for it.

- The host kit's client, bootstrap and relay (P072): `defineDisplays` (one registry of display
  kinds for the server, the page, the CSP and the manual); `content.routes(viewerOf)` (one mount
  under `/porthole`: frames, authorize, meta, handoff; `issue` answers the clean `link`);
  `contentHostFor` (Workers) and `nodeServer` (Node); `portholeClient`, `frameFallback`,
  `entryTarget`; React `PortholeView`, `usePortholeLink`, `cssVariableTheme`, `useRunAgain`, and
  provider-wide `scheme`, `theme`, `nonce: "auto"`, `handlers`, `openLink`, `notify`,
  `renderConfirm`; the viewer handoff for token-authenticated pages; `upstreamHeaders`,
  `statusPage`, cookie-clean `appSocket` and `content.forget()` for url-mode relays;
  `health.onServedChange`; logger adapters.
- The agent's side (P073): `lintContent`, `admitContent` (the show tool refuses only what certainly
  fails, saying what to change), `checkPage` with `playwrightDriver` and `cdpDriver` (Cloudflare
  Browser Rendering), `showTool`, `guideTool`, `checkTool`, `answerGuide`, `guideChanges`, and an
  MCP server example. Every example in the manual passes the check under every preset.
- Additive: every 0.2 import works. Apps move their old frame and authorize routes to
  `/porthole` themselves.

## 0.2.4

- The package ships `docs/ADOPTING.md`, which 0.2.3's README links to and its build left out;
  every doc in `docs/` is shipped from now on, and a test checks the README's links (P071).

## 0.2.3

- Adopting from the package alone (P071): a README with a quickstart, `docs/ADOPTING.md`, and
  runnable examples (`examples/`: one app on Node and Workers, and the conformance suite against
  it). `npx porthole secret` and `npx porthole d1-schema`. `MountOptions.fill` and
  `<PortholeFrame fill>` are deprecated in favor of `layout.kind: "fill"`. The runner asks less of
  an app that serves only stored pages (`instances.shell`, `entry.denied`, `atSignIn`,
  `completeSignIn` optional; `entry.unknown: "derive"`; `conformancePage`, `conformanceProjects`,
  `onDemand`). `14.inline-assets` reports an inherited block as inapplicable. Host errors no
  longer quote ticket URLs. DESIGN's snippet fixed; `'unsafe-eval'` documented.

## 0.2.2

- From the host kit's first two adopters (P070, #5, #6): an address that names nothing (a label
  the naming never makes, the bare domain, a path `entry.at` says has nothing) is a 404 on the
  content domain, never a trip to the app's sign-in; `reserved` is only for labels the app
  serves; the entry hooks get the address decoded (`EntryContext`) and `refusal` may return
  nothing; `/server` exports `InstanceRef` and the other callback types; the server's pages talk
  past a desktop scheme among the host origins (`ferry://app`), so framed url-mode apps no longer
  hang; `nodeHost` streams with backpressure, stops with the client, and never ends a broken body
  as whole; `health.onChange`; the runner takes async instances and entry addresses, adds
  `served.entry.unknown`, and locates its tests in the app's spec file; the package ships the
  docs.

## 0.2.1

- The manual, for a whole-page viewer (P069): "Call <guide tool> once" with `guideToolName`;
  `layout.kind: "fill"` says the page fills the app's viewer (not the window), keeping
  phone-width-first; `theme.documents: "never"` drops every theme line but "always light". The
  `14.sound` probe reports itself inapplicable where the page's own CSP blocks its media.

## 0.2.0

- The host kit (P066): an app writes its policy (`instance`, `access`, `authorize`, `source`) and
  its settings; Porthole does the rest. `createContentHost` (`/server`) gives the routing
  middleware (reserved labels handed back), the issue endpoint (`{ instance }`, a proposal the
  app maps; the client never chooses an origin), `meta`, `frameSources`, the content-domain
  helpers (`contentDomain`, `ContentDomainError`: a clash throws at startup, or with the health
  gate is a lasting "misconfigured", logged once) and the optional health gate with its opaque
  fallback. New `/node` subpath: `nodeHost` (requests and WebSocket upgrades) and `nodeProbe`.
  Client: `httpLocator`, `LocateError`, `servedOrOpaque`.
- Redirect entry (P068): `entry` gives every instance a clean address (`urlOf`) that opens
  directly, through the app's authorize route (`authorize`) and its own sign-in, with a one-time
  code bound to the address and the browser. Never the sign-in inside a frame (`FrameBlock`
  `sign-in`); tickets stay the way frames load. `prefixedName` says a label's scope (`Naming`).
- The conformance runner: `defineHostConformance` / `hostConformance` run the leak suite, the
  served cases and the redirect entry cases (`entryTests`) against an app's real page, with a
  framework-free harness on `createHost` loaded under the page's nonce
  (`dist/conformance/harness.js`). `served.url.ticket` uses a fresh browser.
- The prod-shape profile (`ops/prod-shape/run.sh`): Caddy's TLS, wildcard DNS, same-site
  sibling origins, the kit reference app, a clash; CI on every push (checks, loopback on three
  engines, prod shape).
- Compatible: every 0.1.x import works unchanged.

## 0.1.8

- The manual's silent line says where a block is reported, following `errors`: back to the agent
  (`agent`), to the app only (`host`), to the app (unset), or nowhere (no `reportError`), so it no
  longer contradicts the Errors line (#4, P067). `14.silent` checks the host's side too.

## 0.1.7

- The manual's "The sandbox:" list states every limit that silently changes behavior, derived
  from the config (`manualLimits`), and each has a browser check (`LIMIT_CHECKS`, item-14 probes,
  `served.domain.address`); a unit test fails on a line without one (P064). The forms advice is
  now `type="button"` and a click handler: Chromium and Firefox fire no submit event in the
  sandbox.
- A config can say a whole-page viewer's shape, and the manual and behavior follow (P065):
  `layout.kind: "fill"` (every mount fills; fixed/sticky work), `theme.documents: "never"`
  (always light, no theme changes), `storage.scope` (what one display's storage is kept for),
  `errors: "agent" | "host" | "none"` (where content errors go); `limits.maxBytes` stated in KB
  or MB. `LaunchSpec.heightPx` for checks that fill.

## 0.1.6

- `served.domain.egress` holds a host to its own config's egress (P062).

## 0.1.5

- Wildcards over public suffixes refused (P060); passive content from any https site by
  `egress.anyHttps` (P059); inapplicable cases reported, not failed (P058); theme events only on
  a change (P061).

## 0.1.4

- Content and host errors apart (P055); nonce support (P054); `/server` routing (P056); fill
  mode, by-value React props, settled annotations, shared-storage note (P057).

## 0.1.3

- Content never writes the clipboard (P051); `copyText` (P052); annotations (P053).

## 0.1.2

- `/server` on Workers with D1 tickets (P044, P045); anonymous grants (P046); host naming
  (P047); artifact CDN opt-in (P048); url-mode delegation (P049); the host's check (P050).

## 0.1.1 and 0.1.0

- Phase 1's milestones (M1–M5) and the first host's adoption fixes.

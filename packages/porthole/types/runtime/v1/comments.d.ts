// Porthole capability runtime, contract 1: comments. Built in: never declare it.

/** Where a comment goes, in the page's own words. */
interface PortholeCommentAnchor {
  /** A stable name the page chose: "slide-3", "refs/a.md#L12" (at most 256 characters). */
  readonly name: string;
  /** What the app shows for it (at most 200; what a person can't see is taken out). */
  readonly label?: string;
  /** The text the comment is about (at most 2,000; what a person can't see is taken out). */
  readonly quote?: string;
}

/** How the composer opens. */
interface PortholeCommentOptions {
  /**
   * Text the composer starts with (at most 2,000 characters): a draft the person edits, posts
   * or discards in the app. It is never posted without them. Visible text only: new lines and
   * tabs are fine (at most 32 blanks in a row, two blank lines in a row), and so are U+200C and
   * U+200D between two letters or marks (Persian, the Indic scripts); a draft with zero-width
   * characters, a joiner anywhere else (an emoji joined with U+200D too; ❤️ is fine), bidi or tag
   * characters, or a line or paragraph separator (U+2028, U+2029) is refused.
   */
  readonly draft?: string;
  /**
   * Images the composer starts with (at most 4, each at most 10 MiB, PNG, JPEG, WebP or GIF):
   * the person sees every image in the app's composer and chooses whether to keep, drop, or
   * send them. Never uploaded or posted without the person acting. Each item is a Blob/File
   * (e.g. from paste or <input type="file">), an ArrayBuffer, or a typed array; the image's
   * type is verified from its bytes (SVG and other types are refused).
   */
  readonly images?: readonly (Blob | ArrayBuffer | ArrayBufferView)[];
}

interface PortholeComments {
  /**
   * Opens the app's comment composer at the anchor (a name alone is { name }), starting with
   * `options.draft` and/or `options.images` if given. The person edits, keeps or drops images,
   * and posts in the app. Resolves true if the composer opened, false if it didn't (the app may
   * refuse while the person is writing). Write-only: a page never reads comments. Level: view.
   */
  open(anchor: PortholeCommentAnchor | string, options?: PortholeCommentOptions): Promise<boolean>;
}

interface PortholeCapabilities {
  comments: PortholeComments;
}

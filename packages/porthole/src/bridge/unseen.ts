/**
 * What a person can't see in text that a model or a host's UI reads (P100; P105 for labels): one
 * definition, for the bridge's check of a model context update and the annotation labels' strip.
 */

/**
 * What a person can't see but a model reads (the review of P100): format characters (zero-width
 * ones, bidi controls, the tags U+E0000–E007F, a soft hyphen, a byte-order mark), variation
 * selectors (U+FE00–FE0F, U+E0100–E01EF), private-use characters, lone surrogates, every
 * default-ignorable code point (the re-check: U+034F, Mongolian's free variation selectors, the
 * Hangul fillers, Khmer's inherent vowels), and controls other than a new line and a tab. An update with any is refused, never escaped: an escaped one
 * reads to the model differently from what the person was shown.
 *
 * Tested one code point at a time, anchored: searched unanchored across a whole string, WebKit
 * before Safari 16.4 retries a failed `u` search at the second half of a surrogate pair, where
 * `\p{Cs}` matches every astral emoji and `withoutUnseen` would cut it in two.
 */
const UNSEEN_ONE =
  /^(?:[\p{Cf}\p{Co}\p{Cs}\p{Default_Ignorable_Code_Point}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}]|[^\P{Cc}\n\t])$/u;

const isUnseen = (codePoint: string): boolean => UNSEEN_ONE.test(codePoint);
const holdsUnseen = (text: string): boolean => Array.from(text).some(isUnseen);

/**
 * The scripts whose letters U+200C and U+200D shape (Unicode's notes on the joiners: the cursive
 * scripts, where they break or make a join, and the Indic ones and Myanmar, where they choose a
 * conjunct, a half form or a ligature), by Script_Extensions.
 */
const SHAPING_SCRIPTS = [
  "Arabic",
  "Syriac",
  "Nko",
  "Mongolian",
  "Devanagari",
  "Bengali",
  "Gurmukhi",
  "Gujarati",
  "Oriya",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
  "Sinhala",
  "Myanmar",
] as const;

const SHAPED = `[${SHAPING_SCRIPTS.map((name) => `\\p{scx=${name}}`).join("")}]`;

/**
 * Neighbor predicates for the code points allowed in place (emoji selectors/joiners and shaping
 * joiners). Written without regex lookbehind so modules parse and run on Safari / iOS before 16.4.
 */
const PICTOGRAPH = /^\p{Extended_Pictographic}$/u;
const KEYCAP_BASE = /^[0-9#*]$/u;
const SELECTOR_OR_SKIN = /^[\uFE0F\p{Emoji_Modifier}]$/u;
const LETTER_OR_MARK = /^[\p{L}\p{M}]$/u;
const SHAPED_LETTER = new RegExp(`^${SHAPED}$`, "u");

const is = (re: RegExp, codePoint: string | undefined): boolean =>
  codePoint !== undefined && re.test(codePoint);
const isSelector = (codePoint: string | undefined): boolean =>
  codePoint === "\uFE0E" || codePoint === "\uFE0F";
const isJoiner = (codePoint: string | undefined): boolean =>
  codePoint === "\u200C" || codePoint === "\u200D";

/**
 * A variation selector where an emoji has one (the re-review of P100): U+FE0E or U+FE0F directly
 * after a pictograph, or after a keycap base (`[0-9#*]`) that U+20E3 follows.
 */
const emojiSelectorAt = (codePoints: readonly string[], index: number): boolean =>
  isSelector(codePoints[index]) &&
  (is(PICTOGRAPH, codePoints[index - 1]) ||
    (is(KEYCAP_BASE, codePoints[index - 1]) && codePoints[index + 1] === "\u20E3"));

/**
 * An emoji joiner where an emoji sequence has one: U+200D between two pictographs, with an
 * optional U+FE0F or skin tone modifier after the first. Each carries at most one choice beside a
 * visible emoji, never letters a model would read. Tag characters stay refused: subdivision flags
 * too.
 */
const emojiJoinerAt = (codePoints: readonly string[], index: number): boolean =>
  codePoints[index] === "\u200D" &&
  (is(PICTOGRAPH, codePoints[index - 1]) ||
    (is(SELECTOR_OR_SKIN, codePoints[index - 1]) && is(PICTOGRAPH, codePoints[index - 2]))) &&
  is(PICTOGRAPH, codePoints[index + 1]);

const shapedLetterOrMark = (codePoint: string | undefined): boolean =>
  is(LETTER_OR_MARK, codePoint) && is(SHAPED_LETTER, codePoint);

/**
 * A joiner or non-joiner between two letters or marks of `SHAPING_SCRIPTS` (Persian's می‌خواهم, a
 * Hindi half form): the shape it chooses is what the person sees. One at a letter boundary, never
 * doubled, first or last, or beside a letter of another script.
 */
const shapingJoinerAt = (codePoints: readonly string[], index: number): boolean =>
  isJoiner(codePoints[index]) &&
  shapedLetterOrMark(codePoints[index - 1]) &&
  shapedLetterOrMark(codePoints[index + 1]);

/**
 * A joiner or non-joiner with a letter or mark on each side (P109): how Persian separates its
 * letters (می‌خواهم) and the Indic scripts choose a half form or a conjunct (क्‍ष, എന്‍റെ). Never
 * first or last, doubled, beside a space, punctuation or a pictograph: there it shapes nothing, and
 * hides text or makes a blank-looking draft.
 */
const letterJoinerAt = (codePoints: readonly string[], index: number): boolean =>
  isJoiner(codePoints[index]) &&
  is(LETTER_OR_MARK, codePoints[index - 1]) &&
  is(LETTER_OR_MARK, codePoints[index + 1]);

/** `text` without each code point `drop` names, decided against the code points of `text`. */
const without = (
  text: string,
  drop: (codePoints: readonly string[], index: number) => boolean,
): string => {
  const codePoints = Array.from(text);
  return codePoints.filter((_, index) => !drop(codePoints, index)).join("");
};

/** What may be invisible alone and is allowed where it is seen: one pass, on the text as sent. */
const seenInPlaceAt = (codePoints: readonly string[], index: number): boolean =>
  emojiSelectorAt(codePoints, index) ||
  emojiJoinerAt(codePoints, index) ||
  shapingJoinerAt(codePoints, index);

/** Whether `text` holds what a person can't see, the parts of emoji and shaped letters aside. */
export const unseen = (text: string): boolean => holdsUnseen(without(text, seenInPlaceAt));

/**
 * `text` without anything a person can't see (P105), for text Porthole only shows, never matches,
 * as a wordless element's label is (an `alt`, `aria-label` or `title` the person never sees on the
 * page): every format character (bidi controls and the zero-width ones among them), every
 * default-ignorable code point, variation selector, private-use character and lone surrogate, and
 * every control but a new line and a tab. No exceptions: not the parts of emoji, nor the joiners
 * between shaped letters that `unseen` lets by, whose surroundings a page can fake (the review of
 * P105: a Mongolian variation selector beside each joiner carried 48 of them through, a payload
 * of six bytes). An emoji may lose its joiners (a family shows as its faces). Nothing `unseen`
 * refuses is left.
 */
export function withoutUnseen(text: string): string {
  return Array.from(text)
    .filter((codePoint) => !isUnseen(codePoint))
    .join("");
}

/**
 * Whether `text` holds what a person can't see, for text a page puts in the person's own words (a
 * comment's draft, P109): `unseen`'s list, with only a joiner or non-joiner between two letters or
 * marks let by (in any script: a person's text needs them, and one that draws as nothing there is
 * a bit at most), and a variation selector right after a pictograph or in a keycap (❤️, 1️⃣). A
 * joiner between pictographs (an emoji sequence) is refused: it can join any two.
 */
export const unseenStrict = (text: string): boolean =>
  holdsUnseen(without(without(text, letterJoinerAt), emojiSelectorAt));

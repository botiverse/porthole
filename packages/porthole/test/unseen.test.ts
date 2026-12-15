import { describe, expect, test } from "vitest";
import { unseen, unseenStrict, withoutUnseen } from "../src/bridge/unseen.ts";

/**
 * Reference implementation using the original regex lookbehind patterns, used only in tests to
 * prove the lookbehind-free implementation in `src/bridge/unseen.ts` agrees on every input.
 */
const REF_UNSEEN =
  /[\p{Cf}\p{Co}\p{Cs}\p{Default_Ignorable_Code_Point}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}]|[^\P{Cc}\n\t]/u;
const REF_UNSEEN_EACH = new RegExp(REF_UNSEEN.source, "gu");
const REF_SHAPING_SCRIPTS = [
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
const REF_SHAPED = `[${REF_SHAPING_SCRIPTS.map((name) => `\\p{scx=${name}}`).join("")}]`;
const REF_EMOJI_PARTS =
  "(?<=\\p{Extended_Pictographic})[\\uFE0E\\uFE0F]|(?<=[0-9#*])[\\uFE0E\\uFE0F](?=\\u20E3)|(?<=\\p{Extended_Pictographic}[\\uFE0F\\p{Emoji_Modifier}]?)\\u200D(?=\\p{Extended_Pictographic})";
const REF_SHAPING_JOINERS = `(?<=[\\p{L}\\p{M}])(?<=${REF_SHAPED})[\\u200C\\u200D](?=[\\p{L}\\p{M}])(?=${REF_SHAPED})`;
const REF_SEEN_IN_PLACE = new RegExp(`${REF_EMOJI_PARTS}|${REF_SHAPING_JOINERS}`, "gu");
const REF_EMOJI_SELECTORS = new RegExp(
  "(?<=\\p{Extended_Pictographic})[\\uFE0E\\uFE0F]|(?<=[0-9#*])[\\uFE0E\\uFE0F](?=\\u20E3)",
  "gu",
);
const REF_LETTER_JOINERS = /(?<=[\p{L}\p{M}])[\u200C\u200D](?=[\p{L}\p{M}])/gu;

const refUnseen = (text: string): boolean => REF_UNSEEN.test(text.replace(REF_SEEN_IN_PLACE, ""));
const refWithoutUnseen = (text: string): string => text.replace(REF_UNSEEN_EACH, "");
const refUnseenStrict = (text: string): boolean =>
  REF_UNSEEN.test(text.replace(REF_LETTER_JOINERS, "").replace(REF_EMOJI_SELECTORS, ""));

describe("unseen / withoutUnseen / unseenStrict without lookbehind", () => {
  test("handles astral emoji, lone surrogates, reversed surrogate pairs, and allowed controls", () => {
    // Valid astral emoji (surrogate pairs) must never be flagged or stripped.
    const emojiText = "Hello 😀🚀🎉👨‍👩‍👧‍👦👩🏽‍💻🏳️‍🌈❤️‍🔥1️⃣\n\tOK";
    expect(unseen(emojiText)).toBe(false);
    expect(withoutUnseen("Hello 😀🚀🎉\n\tOK")).toBe("Hello 😀🚀🎉\n\tOK");

    // Lone high, lone low, and reversed surrogate pair are all unseen and stripped.
    for (const bad of ["\uD800", "\uDC00", "\uD83D", "\uDE00", "\uDE00\uD83D", "a\uD83Db"]) {
      expect(unseen(bad), JSON.stringify(bad)).toBe(true);
      expect(unseenStrict(bad), JSON.stringify(bad)).toBe(true);
      expect(withoutUnseen(bad), JSON.stringify(bad)).toBe(refWithoutUnseen(bad));
    }

    // Valid emoji beside a lone surrogate keeps the valid emoji and strips only the lone surrogate.
    expect(withoutUnseen("😀\uD800🚀\uDC00")).toBe("😀🚀");
    expect(unseen("😀\uD800🚀")).toBe(true);
  });

  test("matches lookbehind reference across targeted edge cases", () => {
    const cases = [
      "",
      "plain text\n\twith tabs",
      "a\rb",
      "a\u0000b",
      "☀️",
      "☀︎",
      "❤️",
      "👨‍👩‍👧",
      "👩🏽‍💻",
      "🏳️‍🌈",
      "❤️‍🔥",
      "👁️‍🗨️",
      "1️⃣ #️⃣ *️⃣ 0⃣",
      "1\uFE0F",
      "a\uFE0F",
      "😀\uFE0F\uFE0F",
      "😀\uFE0E\u200D😀",
      "😀\u200D\u200D😀",
      "\u200D😀",
      "😀\u200D",
      "😀\u200C😀",
      "می\u200Cخواهم",
      "می\u200C\u200Cخواهم",
      "क्\u200Dष",
      "क्\u200Cष",
      "ܐ\u200Dܒ",
      "ߊ\u200Dߋ",
      "ᠠ\u200Dᠡ",
      "ന്\u200Dറ",
      "ශ්\u200Dර",
      "က\u200Cခ",
      "র\u200D্য",
      "a\u200Cb",
      "a\u200Db",
      "a\u200C\u200Db",
      "ی\u200Cb",
      "a\u200Dक",
      "α\u200Cβ",
      "۱\u200C۲",
      // Multi-pass interaction in unseenStrict: letter joiner removed before selector check.
      "a\u200C\uFE0F",
      "1\u200C\uFE0F\u20E3",
      "😀\u200C\uFE0F",
      "م\u200D\uFE0F",
      "co\u00ADoperate",
      "a\u200Bb",
      "a\u202Eb",
      "a\u180Bb",
      "a\u{E0049}b",
      "a\u{E0100}b",
      "a\uE000b",
      "a\u{F0000}b",
    ];

    for (const text of cases) {
      expect(unseen(text), `unseen(${JSON.stringify(text)})`).toBe(refUnseen(text));
      expect(withoutUnseen(text), `withoutUnseen(${JSON.stringify(text)})`).toBe(
        refWithoutUnseen(text),
      );
      expect(unseenStrict(text), `unseenStrict(${JSON.stringify(text)})`).toBe(
        refUnseenStrict(text),
      );
    }
  });

  test("agrees with lookbehind reference across 20,000 generated inputs", () => {
    const alphabet = [
      "😀",
      "❤",
      "👩",
      "🏽",
      "🏳",
      "a",
      "b",
      "α",
      "م",
      "ی",
      "क",
      "्",
      "ष",
      "0",
      "1",
      "#",
      "*",
      " ",
      "\n",
      "\t",
      "\r",
      "\uFE0E",
      "\uFE0F",
      "\u20E3",
      "\u200C",
      "\u200D",
      "\u200B",
      "\u180B",
      "\uD800",
      "\uDC00",
    ];
    let state = 20_261_215;
    const next = (): number => {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      return state;
    };

    for (let i = 0; i < 20_000; i += 1) {
      const length = 1 + (next() % 12);
      let text = "";
      for (let j = 0; j < length; j += 1) {
        text += alphabet[next() % alphabet.length];
      }
      expect(unseen(text), `unseen(${JSON.stringify(text)})`).toBe(refUnseen(text));
      expect(withoutUnseen(text), `withoutUnseen(${JSON.stringify(text)})`).toBe(
        refWithoutUnseen(text),
      );
      expect(unseenStrict(text), `unseenStrict(${JSON.stringify(text)})`).toBe(
        refUnseenStrict(text),
      );
    }
  });
});

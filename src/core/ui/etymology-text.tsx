import type { CSSProperties } from "react";
import { PREFIX_HIGHLIGHT_STYLE, STANDALONE_STEM_HIGHLIGHT_STYLE } from "./german-word-split";

/**
 * Matches German/Latin prefix tokens in etymology notes along with optional
 * parenthetical meaning, e.g.:
 *   'ver-' (αλλαγή, συχνά προς το λάθος)
 *   gegenüber- (απέναντι)
 *   'be-'
 * Avoids matching suffixes (-voll, -keit) or hyphenated compounds (παλαιά-νορβηγική).
 */
const ETYMOLOGY_PREFIX_RE =
  /(?<![A-Za-zÄÖÜäöüßΑ-Ωα-ωάέήίόύώ-])(['‘’"«]?[A-Za-zÄÖÜäöüß]{2,15}-['‘’"»]?(?:\s*\([^()]{1,90}\))?)(?![A-Za-zÄÖÜäöüßΑ-Ωα-ωάέήίόύώ])/g;

/**
 * Matches quoted stem/base tokens appearing directly after '+' in prefix+base etymology splits,
 * e.g. "+ 'sprechen' (μιλώ)" or "+ 'faran' (ταξιδεύω)".
 */
const ETYMOLOGY_BASE_AFTER_PLUS_RE =
  /^(\s*\+\s*)(['‘’"«]?[A-Za-zÄÖÜäöüß]{2,24}['‘’"»]?(?:\s*\([^()]{1,90}\))?)/;

export interface EtymologyTextProps {
  text: string;
  tone?: "dark" | "light";
}

export function EtymologyText({ text, tone = "light" }: EtymologyTextProps) {
  if (!text) return null;

  const prefixStyle: CSSProperties =
    tone === "dark"
      ? {
          color: "#F0D5A0",
          background: "rgba(216, 183, 128, 0.16)",
          border: "1px solid rgba(216, 183, 128, 0.36)",
          borderRadius: 6,
          padding: "0.5px 5px",
          fontWeight: 600,
        }
      : {
          ...PREFIX_HIGHLIGHT_STYLE,
          borderRadius: 5,
          padding: "0.5px 4px",
        };

  const stemStyle: CSSProperties =
    tone === "dark"
      ? {
          color: "#E8CB97",
          background: "rgba(184, 147, 82, 0.16)",
          border: "1px solid rgba(216, 183, 128, 0.28)",
          borderRadius: 6,
          padding: "0.5px 5px",
          fontWeight: 500,
        }
      : STANDALONE_STEM_HIGHLIGHT_STYLE;

  const parts: Array<{ value: string; kind: "plain" | "prefix" | "stem" }> = [];
  let lastIndex = 0;
  for (const match of text.matchAll(ETYMOLOGY_PREFIX_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push({ value: text.slice(lastIndex, idx), kind: "plain" });
    }
    parts.push({ value: match[0], kind: "prefix" });
    lastIndex = idx + match[0].length;

    // Highlight complementary base right after '+' if present
    const remaining = text.slice(lastIndex);
    const plusBase = ETYMOLOGY_BASE_AFTER_PLUS_RE.exec(remaining);
    if (plusBase && plusBase[2] && !plusBase[2].replace(/['‘’"«»]/g, "").startsWith("-")) {
      parts.push({ value: plusBase[1]!, kind: "plain" });
      parts.push({ value: plusBase[2]!, kind: "stem" });
      lastIndex += plusBase[0].length;
    }
  }
  if (lastIndex < text.length) {
    parts.push({ value: text.slice(lastIndex), kind: "plain" });
  }

  return (
    <>
      {parts.map((part, i) =>
        part.kind === "prefix" ? (
          <span key={i} data-etym-prefix="true" style={prefixStyle}>
            {part.value}
          </span>
        ) : part.kind === "stem" ? (
          <span key={i} data-etym-stem="true" style={stemStyle}>
            {part.value}
          </span>
        ) : (
          <span key={i}>{part.value}</span>
        ),
      )}
    </>
  );
}

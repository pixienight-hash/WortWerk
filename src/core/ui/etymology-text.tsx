import type { CSSProperties } from "react";
import {
  PREFIX_HIGHLIGHT_STYLE,
  STANDALONE_STEM_HIGHLIGHT_STYLE,
  SUFFIX_HIGHLIGHT_STYLE,
} from "./german-word-split";
import { useMorphologyColors } from "./morphology-context";

/**
 * Matches German/Latin prefix or suffix tokens in etymology notes along with optional
 * parenthetical meaning, e.g.:
 *   'ver-' (αλλαγή, συχνά προς το λάθος)
 *   gegenüber- (απέναντι)
 *   '-end' (μετοχή)
 */
const ETYMOLOGY_MORPHEME_RE =
  /(?<![A-Za-zÄÖÜäöüßΑ-Ωα-ωάέήίόύώ-])(['‘’"«]?(?:[A-Za-zÄÖÜäöüß]{2,15}-|-[A-Za-zÄÖÜäöüß]{2,10})['‘’"»]?(?:\s*\([^()]{1,90}\))?)(?![A-Za-zÄÖÜäöüßΑ-Ωα-ωάέήίόύώ])/g;

/**
 * Matches quoted stem/base tokens appearing directly after '+' in prefix+base etymology splits,
 * e.g. "+ 'sprechen' (μιλώ)" or "+ 'faran' (ταξιδεύω)".
 */
const ETYMOLOGY_BASE_AFTER_PLUS_RE =
  /^(\s*\+\s*)(['‘’"«]?[A-Za-zÄÖÜäöüß]{2,24}['‘’"»]?(?:\s*\([^()]{1,90}\))?)/;

export interface EtymologyTextProps {
  text: string;
  tone?: "dark" | "light";
  showMorphology?: boolean | undefined;
}

export function EtymologyText({ text, tone = "light", showMorphology }: EtymologyTextProps) {
  const { enabled: sharedEnabled } = useMorphologyColors();
  if (!text) return null;
  if (!(showMorphology ?? sharedEnabled)) {
    return <>{text}</>;
  }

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

  const suffixStyle: CSSProperties =
    tone === "dark"
      ? {
          color: "#9CCAC8",
          background: "rgba(42, 88, 90, 0.28)",
          border: "1px solid rgba(156, 202, 200, 0.34)",
          borderRadius: 6,
          padding: "0.5px 5px",
          fontWeight: 600,
        }
      : {
          ...SUFFIX_HIGHLIGHT_STYLE,
          borderRadius: 5,
          padding: "0.5px 4px",
        };

  const parts: Array<{ value: string; kind: "plain" | "prefix" | "stem" | "suffix" }> = [];
  let lastIndex = 0;
  for (const match of text.matchAll(ETYMOLOGY_MORPHEME_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push({ value: text.slice(lastIndex, idx), kind: "plain" });
    }
    const cleanToken = match[0].replace(/^['‘’"«]/, "");
    const isSuffix = cleanToken.startsWith("-");
    parts.push({ value: match[0], kind: isSuffix ? "suffix" : "prefix" });
    lastIndex = idx + match[0].length;

    if (!isSuffix) {
      // Highlight complementary base right after '+' if present
      const remaining = text.slice(lastIndex);
      const plusBase = ETYMOLOGY_BASE_AFTER_PLUS_RE.exec(remaining);
      if (plusBase && plusBase[2] && !plusBase[2].replace(/['‘’"«»]/g, "").startsWith("-")) {
        parts.push({ value: plusBase[1]!, kind: "plain" });
        parts.push({ value: plusBase[2]!, kind: "stem" });
        lastIndex += plusBase[0].length;
      }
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
        ) : part.kind === "suffix" ? (
          <span key={i} data-etym-suffix="true" style={suffixStyle}>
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


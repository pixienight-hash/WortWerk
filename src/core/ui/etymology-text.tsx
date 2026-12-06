import type { CSSProperties } from "react";

/**
 * Matches German/Latin prefix tokens in etymology notes along with their optional
 * parenthetical meaning explanation, e.g.:
 *   'ver-' (αλλαγή, συχνά προς το λάθος)
 *   auf- (πάνω)
 *   'be-'
 * Avoids matching suffixes (-voll, -keit) or hyphenated compounds (παλαιά-νορβηγική).
 */
const ETYMOLOGY_PREFIX_RE =
  /(?<![A-Za-zÄÖÜäöüßΑ-Ωα-ωάέήίόύώ-])(['‘’"«]?[A-Za-zÄÖÜäöüß]{2,9}-['‘’"»]?(?:\s*\([^()]{1,90}\))?)(?![A-Za-zÄÖÜäöüßΑ-Ωα-ωάέήίόύώ])/g;

export interface EtymologyTextProps {
  text: string;
  tone?: "dark" | "light";
}

export function EtymologyText({ text, tone = "light" }: EtymologyTextProps) {
  if (!text) return null;

  const highlightStyle: CSSProperties =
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
          color: "#6E242B",
          background: "rgba(110, 36, 43, 0.09)",
          borderRadius: 5,
          padding: "0.5px 4px",
          fontWeight: 700,
        };

  const parts: Array<{ value: string; isPrefix: boolean }> = [];
  let lastIndex = 0;
  for (const match of text.matchAll(ETYMOLOGY_PREFIX_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push({ value: text.slice(lastIndex, idx), isPrefix: false });
    }
    parts.push({ value: match[0], isPrefix: true });
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ value: text.slice(lastIndex), isPrefix: false });
  }

  return (
    <>
      {parts.map((part, i) =>
        part.isPrefix ? (
          <span key={i} data-etym-prefix="true" style={highlightStyle}>
            {part.value}
          </span>
        ) : (
          <span key={i}>{part.value}</span>
        ),
      )}
    </>
  );
}

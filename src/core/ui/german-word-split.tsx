import type { CSSProperties, ReactNode } from "react";
import { useMorphologyColors } from "./morphology-context";

/**
 * Canonical uniform palette for German prefix, base/root & suffix visual separation:
 * - Prefix: Signature Oxblood Burgundy (#6E242B) across ALL prefixes everywhere
 * - Base / Stem: Complementary Antique Bronze (#784A10)
 * - Suffix: Deep Slate Teal (#2A585A) so derivational/participle endings stand out cleanly
 */
export const PREFIX_HIGHLIGHT_STYLE: CSSProperties = {
  color: "#6E242B",
  background: "rgba(110, 36, 43, 0.10)",
  borderBottom: "1.5px solid rgba(110, 36, 43, 0.42)",
  borderRadius: "5px 0 0 5px",
  padding: "0.5px 2px 0.5px 4px",
  fontWeight: 700,
};

export const STEM_HIGHLIGHT_STYLE: CSSProperties = {
  color: "#784A10",
  background: "rgba(154, 107, 47, 0.10)",
  borderBottom: "1.5px solid rgba(154, 107, 47, 0.40)",
  borderRadius: "0 5px 5px 0",
  padding: "0.5px 4px 0.5px 2px",
  fontWeight: 600,
};

export const STANDALONE_STEM_HIGHLIGHT_STYLE: CSSProperties = {
  color: "#784A10",
  background: "rgba(154, 107, 47, 0.11)",
  borderBottom: "1.5px solid rgba(154, 107, 47, 0.42)",
  borderRadius: 5,
  padding: "0.5px 4px",
  fontWeight: 600,
};

export const SUFFIX_HIGHLIGHT_STYLE: CSSProperties = {
  color: "#2A585A",
  background: "rgba(42, 88, 90, 0.11)",
  borderBottom: "1.5px solid rgba(42, 88, 90, 0.42)",
  borderRadius: "0 5px 5px 0",
  padding: "0.5px 4px 0.5px 2px",
  fontWeight: 700,
};

const KNOWN_SUFFIXES = [
  "igkeit",
  "schaft",
  "keit",
  "heit",
  "tion",
  "sion",
  "ment",
  "tät",
  "ung",
  "ling",
  "nis",
  "tum",
  "lich",
  "isch",
  "haft",
  "voll",
  "sam",
  "bar",
  "los",
  "end",
  "ig",
] as const;

const NON_SUFFIX_WORDS = new Set([
  "ding",
  "ring",
  "essig",
  "honig",
  "könig",
  "käfig",
  "teppich",
  "pfirsich",
  "rettich",
  "wenig",
  "ewig",
  "fertig",
  "richtig",
  "wichtig",
  "günstig",
  "billig",
  "traurig",
  "abend",
  "jugend",
  "tugend",
  "tausend",
  "moment",
  "element",
  "talent",
  "datum",
  "zentrum",
  "museum",
  "nation",
  "station",
  "person",
  "tension",
  "pension",
]);

function splitSuffixToken(
  token: string,
  hasPrefix: boolean,
): { base: string; suffix: string } | null {
  const lower = token.toLowerCase();
  if (!hasPrefix && NON_SUFFIX_WORDS.has(lower)) return null;
  for (const suf of KNOWN_SUFFIXES) {
    if (!lower.endsWith(suf)) continue;
    const minBase = suf.length === 2 ? 4 : hasPrefix ? 3 : 4;
    if (token.length < suf.length + minBase) continue;
    // Only split "-end" on clearly participial words with stem >= 4 + vowel
    if (suf === "end" && NON_SUFFIX_WORDS.has(lower)) continue;
    const base = token.slice(0, token.length - suf.length);
    if (!/[aeiouyäöü]/i.test(base)) continue;
    return {
      base,
      suffix: token.slice(token.length - suf.length),
    };
  }
  return null;
}

const KNOWN_PREFIXES = [
  "auseinander",
  "gegenüber",
  "zusammen",
  "entgegen",
  "voraus",
  "zurück",
  "wieder",
  "hinauf",
  "heraus",
  "herein",
  "herum",
  "hervor",
  "hinter",
  "unter",
  "durch",
  "wider",
  "über",
  "nach",
  "fort",
  "fest",
  "teil",
  "miss",
  "dar",
  "bei",
  "aus",
  "auf",
  "ein",
  "ent",
  "ver",
  "zer",
  "mit",
  "vor",
  "weg",
  "her",
  "hin",
  "ab",
  "an",
  "be",
  "er",
  "ge",
  "um",
  "zu",
  "un",
  "ur",
] as const;

const MULTI_CHAR_UNAMBIGUOUS = new Set([
  "auseinander",
  "gegenüber",
  "zusammen",
  "entgegen",
  "voraus",
  "zurück",
  "wieder",
  "hinauf",
  "heraus",
  "herein",
  "herum",
  "hervor",
  "hinter",
  "unter",
  "durch",
  "wider",
  "über",
  "nach",
  "fort",
  "fest",
  "teil",
  "miss",
  "aus",
  "auf",
  "ein",
  "ent",
  "ver",
  "zer",
  "mit",
  "vor",
  "weg",
  "bei",
  "dar",
]);

const NON_PREFIX_WORDS = new Set([
  "aber",
  "abend",
  "abenteuer",
  "abonnieren",
  "alter",
  "ampel",
  "amts",
  "andere",
  "anderer",
  "anderes",
  "anders",
  "angst",
  "anker",
  "antwort",
  "apfel",
  "arbeit",
  "arbeiten",
  "arbeiter",
  "armut",
  "artikel",
  "arzt",
  "asche",
  "augenblick",
  "auto",
  "autor",
  "becher",
  "beide",
  "beinahe",
  "beispiel",
  "berg",
  "beruf",
  "berufserfahrung",
  "besonders",
  "besser",
  "besserwisser",
  "bestimmt",
  "bett",
  "beutel",
  "biene",
  "bild",
  "bildung",
  "billig",
  "birne",
  "bisher",
  "bitte",
  "bitter",
  "eindrucks",
  "einzel",
  "einzeln",
  "einzig",
  "eisen",
  "eltern",
  "ende",
  "endlich",
  "energie",
  "engel",
  "enkel",
  "ente",
  "erde",
  "erfolg",
  "ernst",
  "ernte",
  "erste",
  "erstens",
  "erwachsen",
  "essen",
  "essig",
  "gegen",
  "gegend",
  "gegner",
  "geheim",
  "geheimnis",
  "gehirn",
  "geist",
  "gelb",
  "geld",
  "gelee",
  "gemeinsam",
  "gemüse",
  "genau",
  "general",
  "generation",
  "genie",
  "genug",
  "gerade",
  "gerät",
  "gericht",
  "gern",
  "geruch",
  "gesamt",
  "geschäft",
  "geschenk",
  "geschichte",
  "geschmack",
  "gesetz",
  "gesicht",
  "gespräch",
  "gestalten",
  "gestern",
  "gesund",
  "gesundheit",
  "getränk",
  "gewalt",
  "gewehr",
  "gewicht",
  "gewinn",
  "gewiss",
  "gewitter",
  "gewohnheit",
  "gewürz",
  "herbst",
  "herr",
  "herrschen",
  "herz",
  "himmel",
  "hinter",
  "hinweis",
  "mitte",
  "mittel",
  "mittag",
  "mittwoch",
  "mutter",
  "nachbar",
  "nachts",
  "umsonst",
  "unten",
  "unter",
  "unser",
  "urlaub",
  "ursache",
  "urteil",
  "verein",
  "verkehr",
  "vernunft",
  "verrückt",
  "verstand",
  "vertrag",
  "vertrauen",
  "vorher",
  "vorne",
  "weg",
  "wegen",
  "wert",
  "wichtig",
  "wiederum",
  "zucker",
  "zuerst",
  "zufall",
  "zugang",
  "zukunft",
  "zuletzt",
  "zumindest",
  "zunge",
  "zusammen",
  "zustand",
  "zuverlässig",
  "zwang",
  "zweck",
  "zwei",
  "zweifel",
  "zwiebel",
  "zwischen",
  "zyklus",
]);

export interface SplitWordResult {
  lead: string;
  prefix: string;
  stem: string;
  tail: string;
}

export function splitGermanWordPrefixStem(
  rawWord: string,
  explicitPrefix?: string | null,
  explicitStem?: string | null,
): SplitWordResult | null {
  const input = String(rawWord || "");
  if (!input.trim()) return null;

  // Separate leading article / reflexive pronoun ("der ", "die ", "das ", "sich ")
  const leadMatch = /^(\s*(?:der|die|das|ein|eine|sich)\s+)(.+)$/i.exec(input);
  const lead = leadMatch ? leadMatch[1]! : "";
  const rest = leadMatch ? leadMatch[2]! : input;

  // Skip multi-word expressions / sentences (except single main token + punctuation)
  const coreMatch = /^([A-Za-zÄÖÜäöüß-]+)(.*)$/.exec(rest.trimStart());
  if (!coreMatch) return null;
  const leadingSpaces = rest.slice(0, rest.length - rest.trimStart().length);
  const token = coreMatch[1]!;
  const tail = coreMatch[2] || "";
  if (tail.trim() && !/^[.,!?;:)\]]+$/.test(tail.trim())) {
    // Contains additional words -> keep flat unless single word
    return null;
  }

  const lower = token.toLowerCase();
  if (NON_PREFIX_WORDS.has(lower)) return null;

  // 1. Explicit prefix (e.g. from WordFamily / prefixFamily entries)
  const cleanExpPref = String(explicitPrefix || "")
    .trim()
    .replace(/-+$/, "")
    .toLowerCase();
  if (cleanExpPref && cleanExpPref !== "-" && lower.startsWith(cleanExpPref) && token.length > cleanExpPref.length + 1) {
    return {
      lead: lead + leadingSpaces,
      prefix: token.slice(0, cleanExpPref.length),
      stem: token.slice(cleanExpPref.length),
      tail,
    };
  }

  // 2. Explicit stem (from vocab-core.json word.stem)
  const cleanStem = String(explicitStem || "")
    .trim()
    .replace(/^(?:der|die|das|sich)\s+/i, "")
    .toLowerCase();
  if (cleanStem && cleanStem.length >= 3 && lower !== cleanStem && lower.endsWith(cleanStem)) {
    const prefLen = token.length - cleanStem.length;
    const candidatePref = lower.slice(0, prefLen);
    if (prefLen >= 2 && KNOWN_PREFIXES.includes(candidatePref as (typeof KNOWN_PREFIXES)[number])) {
      return {
        lead: lead + leadingSpaces,
        prefix: token.slice(0, prefLen),
        stem: token.slice(prefLen),
        tail,
      };
    }
  }

  // 3. Morphological detection for unambiguous prefixes
  for (const pref of KNOWN_PREFIXES) {
    if (!lower.startsWith(pref)) continue;
    const restStem = token.slice(pref.length);
    const minStemLen = MULTI_CHAR_UNAMBIGUOUS.has(pref) ? 4 : 5;
    if (restStem.length < minStemLen) continue;
    if (!/^[A-Za-zÄÖÜäöüß]/.test(restStem)) continue;
    if (NON_PREFIX_WORDS.has(lower)) return null;
    // Require vowel in remainder so consonant clusters aren't split strangely
    if (!/[aeiouyäöü]/i.test(restStem)) continue;
    // Skip uppercase non-compound short words for ambiguous short prefixes
    if (!MULTI_CHAR_UNAMBIGUOUS.has(pref) && !explicitStem && !explicitPrefix) {
      // Only allow short 2-letter prefixes if verb-like (-en / -eln / -ern) or known derived noun (-ung / -heit / -keit)
      const isVerbOrDerived = /(?:en|eln|ern|ung|heit|keit|nis|schaft|tum)$/i.test(lower);
      if (!isVerbOrDerived) continue;
    }
    return {
      lead: lead + leadingSpaces,
      prefix: token.slice(0, pref.length),
      stem: restStem,
      tail,
    };
  }

  return null;
}

function splitStandaloneStemSuffix(
  rawWord: string,
): { lead: string; base: string; suffix: string; tail: string } | null {
  const input = String(rawWord || "");
  if (!input.trim()) return null;
  const leadMatch = /^(\s*(?:der|die|das|ein|eine|sich)\s+)(.+)$/i.exec(input);
  const lead = leadMatch ? leadMatch[1]! : "";
  const rest = leadMatch ? leadMatch[2]! : input;
  const coreMatch = /^([A-Za-zÄÖÜäöüß-]+)(.*)$/.exec(rest.trimStart());
  if (!coreMatch) return null;
  const leadingSpaces = rest.slice(0, rest.length - rest.trimStart().length);
  const token = coreMatch[1]!;
  const tail = coreMatch[2] || "";
  if (tail.trim() && !/^[.,!?;:)\]]+$/.test(tail.trim())) return null;
  const suf = splitSuffixToken(token, false);
  if (!suf) return null;
  return {
    lead: lead + leadingSpaces,
    base: suf.base,
    suffix: suf.suffix,
    tail,
  };
}

export interface GermanWordSplitProps {
  word: string;
  prefix?: string | null | undefined;
  stem?: string | null | undefined;
  prefixStyle?: CSSProperties | undefined;
  stemStyle?: CSSProperties | undefined;
  suffixStyle?: CSSProperties | undefined;
  leadNode?: ReactNode | undefined;
  /** Explicitly overrides the shared morphology setting when false. */
  showMorphology?: boolean | undefined;
}

export function GermanWordSplit({
  word,
  prefix,
  stem,
  prefixStyle,
  stemStyle,
  suffixStyle,
  leadNode,
  showMorphology,
}: GermanWordSplitProps) {
  const { enabled: sharedEnabled } = useMorphologyColors();
  const active = showMorphology ?? sharedEnabled;

  if (!active) {
    return (
      <>
        {leadNode}
        {word}
      </>
    );
  }

  const split = splitGermanWordPrefixStem(word, prefix, stem);
  if (!split) {
    const standalone = splitStandaloneStemSuffix(word);
    if (!standalone) {
      return (
        <>
          {leadNode}
          {word}
        </>
      );
    }
    return (
      <>
        {leadNode}
        {standalone.lead}
        <span
          data-word-stem="true"
          style={{
            ...STANDALONE_STEM_HIGHLIGHT_STYLE,
            borderRadius: "5px 0 0 5px",
            padding: "0.5px 2px 0.5px 4px",
            ...stemStyle,
          }}
        >
          {standalone.base}
        </span>
        <span data-word-suffix="true" style={{ ...SUFFIX_HIGHLIGHT_STYLE, ...suffixStyle }}>
          {standalone.suffix}
        </span>
        {standalone.tail}
      </>
    );
  }

  const suffixPart = splitSuffixToken(split.stem, true);

  return (
    <>
      {leadNode}
      {split.lead}
      <span data-word-prefix="true" style={{ ...PREFIX_HIGHLIGHT_STYLE, ...prefixStyle }}>
        {split.prefix}
      </span>
      <span
        data-word-stem="true"
        style={{
          ...STEM_HIGHLIGHT_STYLE,
          padding: suffixPart ? "0.5px 0 0.5px 2px" : STEM_HIGHLIGHT_STYLE.padding,
          ...stemStyle,
        }}
      >
        {suffixPart ? (
          <>
            {suffixPart.base}
            <span data-word-suffix="true" style={{ ...SUFFIX_HIGHLIGHT_STYLE, ...suffixStyle }}>
              {suffixPart.suffix}
            </span>
          </>
        ) : (
          split.stem
        )}
      </span>
      {split.tail}
    </>
  );
}


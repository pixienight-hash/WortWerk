import { SINGLE_ARTICLE_RE, coreFormDe, normalizedWord, type Word } from "@/core";

export type GermanCase = "nominativ" | "akkusativ" | "dativ" | "genitiv";
export type GermanGender = "masculine" | "feminine" | "neuter" | "plural";
export type DefiniteArticleForm = "der" | "die" | "das" | "den" | "dem" | "des";

export const DEFINITE_ARTICLE_FORMS: readonly DefiniteArticleForm[] = [
  "der",
  "die",
  "das",
  "den",
  "dem",
  "des",
] as const;

const DEFINITE_ARTICLE_SET = new Set<string>(DEFINITE_ARTICLE_FORMS);

const DEFINITE_PARADIGM: Record<GermanGender, Record<GermanCase, DefiniteArticleForm>> = {
  masculine: {
    nominativ: "der",
    akkusativ: "den",
    dativ: "dem",
    genitiv: "des",
  },
  feminine: {
    nominativ: "die",
    akkusativ: "die",
    dativ: "der",
    genitiv: "der",
  },
  neuter: {
    nominativ: "das",
    akkusativ: "das",
    dativ: "dem",
    genitiv: "des",
  },
  plural: {
    nominativ: "die",
    akkusativ: "die",
    dativ: "den",
    genitiv: "der",
  },
};

/** Preposition + definite article contractions in German. */
const CONTRACTION_ARTICLE_MAP: Record<
  string,
  { prep: string; article: DefiniteArticleForm; cases: GermanCase[] }
> = {
  am: { prep: "an", article: "dem", cases: ["dativ"] },
  ans: { prep: "an", article: "das", cases: ["akkusativ"] },
  aufs: { prep: "auf", article: "das", cases: ["akkusativ"] },
  beim: { prep: "bei", article: "dem", cases: ["dativ"] },
  durchs: { prep: "durch", article: "das", cases: ["akkusativ"] },
  fürs: { prep: "für", article: "das", cases: ["akkusativ"] },
  hinterm: { prep: "hinter", article: "dem", cases: ["dativ"] },
  hinters: { prep: "hinter", article: "das", cases: ["akkusativ"] },
  im: { prep: "in", article: "dem", cases: ["dativ"] },
  ins: { prep: "in", article: "das", cases: ["akkusativ"] },
  überm: { prep: "über", article: "dem", cases: ["dativ"] },
  übers: { prep: "über", article: "das", cases: ["akkusativ"] },
  ums: { prep: "um", article: "das", cases: ["akkusativ"] },
  unterm: { prep: "unter", article: "dem", cases: ["dativ"] },
  unters: { prep: "unter", article: "das", cases: ["akkusativ"] },
  vom: { prep: "von", article: "dem", cases: ["dativ"] },
  vorm: { prep: "vor", article: "dem", cases: ["dativ"] },
  vors: { prep: "vor", article: "das", cases: ["akkusativ"] },
  zum: { prep: "zu", article: "dem", cases: ["dativ"] },
  zur: { prep: "zu", article: "der", cases: ["dativ"] },
};

const RELATIVE_CLAUSE_PREPOSITIONS = new Set([
  "in",
  "an",
  "auf",
  "aus",
  "bei",
  "mit",
  "nach",
  "von",
  "vor",
  "zu",
  "für",
  "durch",
  "gegen",
  "ohne",
  "um",
  "über",
  "unter",
  "neben",
  "hinter",
  "zwischen",
  "seit",
  "trotz",
  "wegen",
  "während",
  "gegenüber",
]);

const ADJECTIVE_DEGREE_ADVERBS = new Set([
  "sehr",
  "ganz",
  "wirklich",
  "besonders",
  "ziemlich",
  "extrem",
  "völlig",
  "relativ",
  "äußerst",
  "etwas",
  "recht",
  "so",
  "zu",
  "noch",
  "immer",
  "meist",
  "eher",
  "fast",
  "kaum",
  "höchst",
  "überaus",
  "durchaus",
  "weitgehend",
  "teilweise",
  "möglichst",
  "nicht",
  "echt",
  "total",
  "wahrscheinlich",
  "offenbar",
  "angeblich",
  "sozusagen",
  "quasi",
  "weniger",
  "besonders",
  "stark",
  "tief",
]);

/** Lowercase words ending in -e/-en/-er/-es/-em that are NOT attributive adjectives. */
const NON_ADJECTIVE_WORDS = new Set([
  // Pronouns & determiners
  "ich",
  "du",
  "er",
  "sie",
  "es",
  "wir",
  "ihr",
  "mich",
  "dich",
  "sich",
  "uns",
  "euch",
  "ihm",
  "ihnen",
  "mir",
  "dir",
  "man",
  "wer",
  "wen",
  "wem",
  "was",
  "alles",
  "etwas",
  "nichts",
  "jemand",
  "niemand",
  "einer",
  "eine",
  "einen",
  "einem",
  "eines",
  "keiner",
  "keine",
  "keinen",
  "keinem",
  "keines",
  "meiner",
  "meine",
  "meinen",
  "meinem",
  "meines",
  "deiner",
  "deine",
  "deinen",
  "deinem",
  "deines",
  "seiner",
  "seine",
  "seinen",
  "seinem",
  "seines",
  "ihrer",
  "ihre",
  "ihren",
  "ihrem",
  "ihres",
  "unserer",
  "unsere",
  "unseren",
  "unserem",
  "unseres",
  "eurer",
  "eure",
  "euren",
  "eurem",
  "eures",
  "dieser",
  "diese",
  "diesen",
  "diesem",
  "dieses",
  "jener",
  "jene",
  "jenen",
  "jenem",
  "jenes",
  "jeder",
  "jede",
  "jeden",
  "jedem",
  "jedes",
  "welcher",
  "welche",
  "welchen",
  "welchem",
  "welches",
  "deren",
  "dessen",
  "denen",
  // Prepositions & conjunctions & adverbs
  "aber",
  "oder",
  "denn",
  "sondern",
  "dass",
  "weil",
  "obwohl",
  "wenn",
  "während",
  "bevor",
  "nachdem",
  "damit",
  "sodass",
  "falls",
  "gegen",
  "ohne",
  "über",
  "unter",
  "hinter",
  "neben",
  "zwischen",
  "wegen",
  "gegenüber",
  "außer",
  "heute",
  "gestern",
  "morgen",
  "immer",
  "gerne",
  "wieder",
  "zusammen",
  "weiter",
  "dagegen",
  "daneben",
  "darüber",
  "darunter",
  "dazwischen",
  // Common finite verbs / auxiliaries / infinitives ending in -e/-en/-er/-es/-em
  "habe",
  "haben",
  "hatte",
  "hatten",
  "hätte",
  "hätten",
  "werde",
  "werden",
  "wurde",
  "wurden",
  "würde",
  "würden",
  "wäre",
  "wären",
  "waren",
  "können",
  "konnte",
  "konnten",
  "könnte",
  "könnten",
  "müssen",
  "musste",
  "mussten",
  "müsste",
  "müssten",
  "wollen",
  "wollte",
  "wollten",
  "sollen",
  "sollte",
  "sollten",
  "dürfen",
  "durfte",
  "durften",
  "dürfte",
  "dürften",
  "mögen",
  "möchte",
  "möchten",
  "lasse",
  "lassen",
  "sehe",
  "sehen",
  "sahen",
  "gebe",
  "geben",
  "gäbe",
  "mache",
  "machen",
  "machte",
  "nehme",
  "nehmen",
  "trage",
  "tragen",
  "brauche",
  "brauchen",
  "brauchte",
  "bleibe",
  "bleiben",
  "komme",
  "kommen",
  "gehe",
  "gehen",
  "stehe",
  "stehen",
  "liege",
  "liegen",
  "finde",
  "finden",
  "zeige",
  "zeigen",
  "zeigte",
  "helfe",
  "helfen",
  "suche",
  "suchen",
  "suchte",
  "kaufe",
  "kaufen",
  "kaufte",
  "lese",
  "lesen",
  "schreibe",
  "schreiben",
  "spiele",
  "spielen",
  "arbeite",
  "arbeiten",
  "lerne",
  "lernen",
  "kenne",
  "kennen",
  "kannte",
  "denke",
  "denken",
  "glaube",
  "glauben",
  "höre",
  "hören",
  "spreche",
  "sprechen",
  "verliere",
  "verlieren",
  "bekomme",
  "bekommen",
  "erhalte",
  "erhalten",
  "übernehme",
  "übernehmen",
  "verbinde",
  "verbinden",
  "sammle",
  "sammeln",
  "führe",
  "führen",
  "warte",
  "warten",
  "wartete",
  "repariere",
  "reparieren",
  "vermeide",
  "vermeiden",
  "bezeichne",
  "bezeichnen",
  "bezeichnete",
  "hinterlassen",
  "treffe",
  "treffen",
  "frage",
  "fragen",
  "hole",
  "holen",
  "vergesse",
  "vergessen",
  "danke",
  "danken",
  "folge",
  "folgen",
  "gehöre",
  "gehören",
  "antworte",
  "antworten",
  "vertraue",
  "vertrauen",
  "gefalle",
  "gefallen",
  "liebe",
  "lieben",
  "besuche",
  "besuchen",
  "lobe",
  "loben",
  "halte",
  "halten",
  "trinke",
  "trinken",
  "esse",
  "essen",
]);

const DATIV_PREPOSITIONS = new Set([
  "mit",
  "nach",
  "aus",
  "zu",
  "von",
  "bei",
  "seit",
  "gegenüber",
  "außer",
]);

const GENITIV_PREPOSITIONS = new Set([
  "wegen",
  "trotz",
  "während",
  "statt",
  "anstatt",
  "aufgrund",
  "innerhalb",
  "außerhalb",
  "oberhalb",
  "unterhalb",
  "infolge",
  "mithilfe",
]);

const AKKUSATIV_PREPOSITIONS = new Set(["für", "durch", "gegen", "ohne", "um", "bis"]);

const DATIV_VERBS = new Set([
  "helfe",
  "hilfst",
  "hilft",
  "helfen",
  "half",
  "geholfen",
  "danke",
  "dankst",
  "dankt",
  "danken",
  "dankte",
  "folge",
  "folgst",
  "folgt",
  "folgen",
  "folgte",
  "gehöre",
  "gehörst",
  "gehört",
  "gehören",
  "gehörte",
  "antworte",
  "antwortest",
  "antwortet",
  "antworten",
  "vertraue",
  "vertraust",
  "vertraut",
  "vertrauen",
  "gefalle",
  "gefällst",
  "gefällt",
  "gefallen",
  "schade",
  "schadet",
  "schaden",
  "gratuliere",
  "gratuliert",
  "gratulieren",
  "begegne",
  "begegnet",
  "begegnen",
]);

const AKKUSATIV_VERBS = new Set([
  "sehe",
  "siehst",
  "sieht",
  "sehen",
  "sah",
  "gesehen",
  "habe",
  "hast",
  "hat",
  "haben",
  "hatte",
  "brauche",
  "brauchst",
  "braucht",
  "brauchen",
  "suche",
  "suchst",
  "sucht",
  "suchen",
  "kaufe",
  "kaufst",
  "kauft",
  "kaufen",
  "kenne",
  "kennst",
  "kennt",
  "kennen",
  "lese",
  "liest",
  "lesen",
  "nehme",
  "nimmst",
  "nimmt",
  "nehmen",
  "trage",
  "trägst",
  "trägt",
  "tragen",
  "finde",
  "findest",
  "findet",
  "finden",
  "übernehme",
  "übernimmst",
  "übernimmt",
  "übernehmen",
  "treffe",
  "triffst",
  "trifft",
  "treffen",
  "verliere",
  "verlierst",
  "verliert",
  "verlieren",
  "frage",
  "fragst",
  "fragt",
  "fragen",
  "liebe",
  "liebst",
  "liebt",
  "lieben",
  "besuche",
  "besuchst",
  "besucht",
  "besuchen",
  "lobe",
  "lobst",
  "lobt",
  "loben",
  "vermeide",
  "vermeidet",
  "vermeiden",
  "hole",
  "holst",
  "holt",
  "holen",
  "führe",
  "führst",
  "führt",
  "führen",
  "mache",
  "machst",
  "macht",
  "machen",
  "streichle",
  "streichelt",
  "streicheln",
]);

export function isDefiniteArticle(s: unknown): s is DefiniteArticleForm {
  return DEFINITE_ARTICLE_SET.has(String(s ?? "").trim().toLowerCase());
}

/**
 * Extracts a leading German definite article (Nominativ, Akkusativ, Dativ, or Genitiv:
 * der / die / das / den / dem / des) when followed by whitespace and at least one token.
 */
export function extractLeadingGermanArticle(s: unknown): DefiniteArticleForm | "" {
  const m = String(s ?? "")
    .trim()
    .match(/^(der|die|das|den|dem|des)\s+\S/i);
  return (m?.[1]?.toLowerCase() as DefiniteArticleForm) || "";
}

/**
 * Strips any leading German definite article (der/die/das/den/dem/des) followed by whitespace.
 * Leaves standalone articles intact so article-only answers are never emptied.
 */
export function stripLeadingGermanArticle(s: unknown): string {
  const trimmed = String(s ?? "").trim();
  const m = trimmed.match(/^(?:(?:der|die|das|den|dem|des)\s+)+(.+)$/i);
  return m?.[1]?.trim() ?? trimmed;
}

/**
 * Core form comparison helper that strips ALL definite article forms (der/die/das/den/dem/des)
 * when a noun follows, while preserving standalone articles.
 */
export function coreNounFormDe(s: unknown): string {
  const stripped = stripLeadingGermanArticle(s);
  return coreFormDe(stripped);
}

export function genderFromBaseArticle(
  article: unknown,
  isPlural = false,
): GermanGender | null {
  if (isPlural) return "plural";
  const a = String(article ?? "").trim().toLowerCase();
  if (a === "der") return "masculine";
  if (a === "die") return "feminine";
  if (a === "das") return "neuter";
  return null;
}

export function getDefiniteArticle(
  gender: GermanGender,
  gramCase: GermanCase,
): DefiniteArticleForm {
  return DEFINITE_PARADIGM[gender][gramCase];
}

export function possibleCasesForDefiniteArticle(
  form: DefiniteArticleForm,
  gender: GermanGender,
): GermanCase[] {
  const row = DEFINITE_PARADIGM[gender];
  return (["nominativ", "akkusativ", "dativ", "genitiv"] as GermanCase[]).filter(
    (c) => row[c] === form,
  );
}

export function isValidDefiniteArticleFor(
  form: string,
  gender: GermanGender,
  gramCase?: GermanCase,
): boolean {
  const low = String(form || "").trim().toLowerCase();
  if (!isDefiniteArticle(low)) return false;
  if (gramCase) return DEFINITE_PARADIGM[gender][gramCase] === low;
  return possibleCasesForDefiniteArticle(low, gender).length > 0;
}

export interface WordGenderVariant {
  noun: string;
  article: DefiniteArticleForm | "";
}

/**
 * Extracts all plural noun base forms (without leading definite articles) from `word.plural`,
 * supporting slash-separated plurals such as "die Arbeitnehmer / Arbeitnehmerinnen".
 */
export function extractPluralForms(word?: Word): string[] {
  const raw = typeof word?.plural === "string" ? word.plural.trim() : "";
  if (!raw) return [];
  const parts = raw
    .split("/")
    .map((p) => stripLeadingGermanArticle(p).trim())
    .map((p) => p.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim())
    .filter((p) => p.length >= 2 && !p.startsWith("-"));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const key = normalizedWord(part);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(part);
  }
  return out;
}

/**
 * Extracts singular (or listed) noun forms paired with their grammatical article from `word.word`.
 * Handles "der/die Einheimische", "der Arbeitnehmer / die Arbeitnehmerin", and single nouns.
 */
export function extractSingularBaseForms(word?: Word): WordGenderVariant[] {
  const raw = typeof word?.word === "string" ? word.word.trim() : "";
  if (!raw) return [];
  const rawArt = String(word?.article || "").trim().toLowerCase();
  const singleFallbackArt = SINGLE_ARTICLE_RE.test(rawArt)
    ? (rawArt as DefiniteArticleForm)
    : "";

  const clean = (s: string) =>
    s
      .trim()
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s*\+\s*(?:dat|akk|gen|nom)\.?(?=\s|$|[.,;)])/gi, "")
      .replace(/\s+/g, " ")
      .replace(/[.,;:!?]+$/g, "")
      .trim();

  const out: WordGenderVariant[] = [];
  const seen = new Set<string>();
  const push = (noun: string, article: DefiniteArticleForm | "") => {
    const n = clean(noun);
    if (!n) return;
    const key = `${article}|${normalizedWord(n)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ noun: n, article });
  };

  const dualArtMatch = raw.match(/^(der|die|das)\s*\/\s*(der|die|das)\s+(.+)$/i);
  if (dualArtMatch) {
    const a1 = dualArtMatch[1]!.toLowerCase() as DefiniteArticleForm;
    const a2 = dualArtMatch[2]!.toLowerCase() as DefiniteArticleForm;
    const rest = clean(dualArtMatch[3]!);
    push(rest, a1);
    push(rest, a2);
    return out;
  }

  if (raw.includes("/") && !/ob\s*\/\s*wie/i.test(raw)) {
    const parts = raw.split("/").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      for (const part of parts) {
        const partArt = extractLeadingGermanArticle(part);
        const noun = stripLeadingGermanArticle(part);
        if (noun) {
          push(noun, partArt);
        }
      }
      if (out.length) return out;
    }
  }

  const baseArt = extractLeadingGermanArticle(raw) || singleFallbackArt;
  const baseNoun = stripLeadingGermanArticle(raw);
  if (baseNoun) push(baseNoun, baseArt);
  return out;
}

export function isLikelyPluralNounForm(nounForm: string, word?: Word): boolean {
  const cleaned = normalizedWord(stripLeadingGermanArticle(nounForm));
  if (!cleaned) return false;
  const plForms = extractPluralForms(word);
  if (!plForms.length) return false;

  const plSet = new Set(plForms.map((p) => normalizedWord(p)).filter(Boolean));
  const sgForms = extractSingularBaseForms(word);
  const primarySgSet = new Set<string>();
  for (const s of sgForms) {
    const sn = normalizedWord(s.noun);
    if (!sn) continue;
    if (
      sgForms.length > 1 &&
      plSet.has(sn) &&
      s.article === "die" &&
      sgForms.some((o) => !plSet.has(normalizedWord(o.noun)))
    ) {
      continue;
    }
    primarySgSet.add(sn);
  }
  if (!primarySgSet.size && word?.word) {
    primarySgSet.add(normalizedWord(stripLeadingGermanArticle(word.word)));
  }

  if (/\s+und\s+/i.test(cleaned)) {
    const undParts = cleaned
      .split(/\s+und\s+/i)
      .map((p) => p.trim())
      .filter(Boolean);
    if (
      undParts.length >= 2 &&
      undParts.every((p) => plSet.has(p) || (p.endsWith("n") && plSet.has(p.slice(0, -1)))) &&
      undParts.some((p) => !primarySgSet.has(p) || (p.endsWith("n") && plSet.has(p.slice(0, -1))))
    ) {
      return true;
    }
  }

  for (const plBase of plSet) {
    if (cleaned === plBase || cleaned === `${plBase}n`) {
      // Only treat as plural if plural differs from singular, OR if it ends in dative -n (e.g. Kindern)
      if (!primarySgSet.has(plBase) || cleaned === `${plBase}n`) return true;
    }
  }
  return false;
}

export function isWordPluralOnly(word?: Word): boolean {
  const raw = String(word?.word || "").trim();
  const art = String(word?.article || "").trim().toLowerCase();
  if (word?.isPlural === true || word?.number === "plural") return true;
  if (art === "die" && /\(pl\.?\)/i.test(raw)) return true;
  return false;
}

interface RawToken {
  text: string;
  lower: string;
  isComma: boolean;
  isCapitalized: boolean;
}

function tokenizeBeforeTarget(segment: string): RawToken[] {
  // Trim everything before the last hard clause boundary (except comma, which we inspect structurally)
  const hardMatch = segment.match(/[^.!?;:—–()„“"«»]*$/);
  const tail = (hardMatch ? hardMatch[0] : segment).trim();
  if (!tail) return [];
  const matches = tail.match(/,|[A-Za-zÄÖÜäöüß0-9-]+/g) || [];
  return matches.map((text) => ({
    text,
    lower: text.toLocaleLowerCase("de"),
    isComma: text === ",",
    isCapitalized: /^[A-ZÄÖÜ]/.test(text),
  }));
}

function isLikelyAttributiveAdjective(tok: RawToken): boolean {
  if (tok.isComma || tok.isCapitalized) return false;
  if (tok.lower.length < 3) return false;
  if (DEFINITE_ARTICLE_SET.has(tok.lower)) return false;
  if (tok.lower in CONTRACTION_ARTICLE_MAP) return false;
  if (NON_ADJECTIVE_WORDS.has(tok.lower)) return false;
  return /(?:e|en|er|es|em)$/.test(tok.lower);
}

interface NPScanResult {
  visible: boolean;
  determiner: string;
  article: DefiniteArticleForm | "";
  kind: "definite_article" | "contraction" | null;
  contractionCases?: GermanCase[];
  isRelativePronoun: boolean;
}

/**
 * Walks backward through tokens immediately preceding a target noun or noun blank,
 * respecting German NP boundaries, capitalized nouns, finite verbs, contractions,
 * coordinated attributive adjectives, and relative/demonstrative pronouns.
 */
function scanPrecedingNounPhrase(beforeSegment: string): NPScanResult {
  const tokens = tokenizeBeforeTarget(beforeSegment);
  if (!tokens.length) {
    return {
      visible: false,
      determiner: "",
      article: "",
      kind: null,
      isRelativePronoun: false,
    };
  }

  let idx = tokens.length - 1;
  let skippedAdjectives = 0;
  let steps = 0;
  const MAX_NP_STEPS = 7;

  while (idx >= 0 && steps < MAX_NP_STEPS) {
    const tok = tokens[idx]!;
    steps++;

    // 1. Check definite article (der / die / das / den / dem / des)
    if (isDefiniteArticle(tok.lower)) {
      // Relative pronoun guard:
      // If there are NO intervening attributive adjectives between this token and the blank/noun,
      // check whether it introduces a relative clause (", die ..." or ", in dem ...") after a noun/pronoun.
      if (skippedAdjectives === 0) {
        const prev1 = idx >= 1 ? tokens[idx - 1] : undefined;
        const prev2 = idx >= 2 ? tokens[idx - 2] : undefined;
        const prev3 = idx >= 3 ? tokens[idx - 3] : undefined;

        const isDirectRelative =
          prev1?.isComma &&
          prev2 != null &&
          (prev2.isCapitalized ||
            ["alles", "etwas", "nichts", "jemand", "niemand", "das", "die", "der"].includes(
              prev2.lower,
            ));

        const isPrepRelative =
          prev1 != null &&
          !prev1.isComma &&
          RELATIVE_CLAUSE_PREPOSITIONS.has(prev1.lower) &&
          prev2?.isComma &&
          prev3 != null &&
          (prev3.isCapitalized ||
            ["alles", "etwas", "nichts", "jemand", "niemand"].includes(prev3.lower));

        if (isDirectRelative || isPrepRelative) {
          return {
            visible: false,
            determiner: "",
            article: "",
            kind: null,
            isRelativePronoun: true,
          };
        }
      }

      return {
        visible: true,
        determiner: tok.text,
        article: tok.lower,
        kind: "definite_article",
        isRelativePronoun: false,
      };
    }

    // 2. Check preposition + definite article contraction (im, ins, am, ans, zum, zur, vom, beim, ...)
    const contraction = CONTRACTION_ARTICLE_MAP[tok.lower];
    if (contraction) {
      return {
        visible: true,
        determiner: tok.text,
        article: contraction.article,
        kind: "contraction",
        contractionCases: contraction.cases,
        isRelativePronoun: false,
      };
    }

    // 3. Check valid prenominal modifiers inside the NP
    if (isLikelyAttributiveAdjective(tok)) {
      skippedAdjectives++;
      idx--;
      continue;
    }

    if (skippedAdjectives > 0 && ADJECTIVE_DEGREE_ADVERBS.has(tok.lower) && !tok.isCapitalized) {
      idx--;
      continue;
    }

    if (
      skippedAdjectives > 0 &&
      (tok.isComma || tok.lower === "und" || tok.lower === "oder" || tok.lower === "sowie")
    ) {
      const beforeConn = idx >= 1 ? tokens[idx - 1] : undefined;
      if (beforeConn && isLikelyAttributiveAdjective(beforeConn)) {
        idx--;
        continue;
      }
      break;
    }

    // Any other token (capitalized noun, finite verb, pronoun, preposition, etc.) terminates the NP!
    break;
  }

  return {
    visible: false,
    determiner: "",
    article: "",
    kind: null,
    isRelativePronoun: false,
  };
}

function inferCaseFromClause(
  beforeSegment: string,
  followingNounForm: string,
  gender: GermanGender | null,
): GermanCase | null {
  const tokens = tokenizeBeforeTarget(beforeSegment);

  // 1. Check immediate governing preposition
  if (tokens.length > 0) {
    const last = tokens[tokens.length - 1]!;
    if (DATIV_PREPOSITIONS.has(last.lower)) return "dativ";
    if (GENITIV_PREPOSITIONS.has(last.lower)) return "genitiv";
    if (AKKUSATIV_PREPOSITIONS.has(last.lower)) return "akkusativ";

    // Genitive noun modifier directly after another noun (e.g. "Das Haus ___ Hundes.")
    if (
      last.isCapitalized &&
      (gender === "masculine" || gender === "neuter") &&
      /(?:es|s)$/i.test(followingNounForm)
    ) {
      return "genitiv";
    }
    if (last.isCapitalized && (gender === "feminine" || gender === "plural")) {
      // e.g. "Die Tür ___ Wohnung" / "Das Spiel ___ Kinder"
      return "genitiv";
    }
  }

  // 2. Sentence-initial NP before verb (e.g. "___ Hund ist groß.") -> Nominativ
  if (tokens.length === 0) return "nominativ";

  // 3. Inspect the nearest finite verb in the clause before the blank
  for (let i = tokens.length - 1; i >= 0; i--) {
    const low = tokens[i]!.lower;
    if (DATIV_VERBS.has(low)) return "dativ";
    if (AKKUSATIV_VERBS.has(low)) return "akkusativ";
    if (["ist", "sind", "war", "waren", "wird", "werden", "bleibt", "bleiben"].includes(low)) {
      return "nominativ";
    }
  }

  // 4. Dative plural noun morphology ending in -n (e.g. "Kindern") when after a verb
  if (gender === "plural" && /n$/i.test(followingNounForm)) {
    return "dativ";
  }

  return null;
}

function findTargetNounSliceInFullSentence(
  sentence: string,
  word?: Word,
): { before: string; matchedNoun: string } | null {
  if (!sentence || !word?.word) return null;
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const candidates: string[] = [];
  for (const pl of extractPluralForms(word)) {
    candidates.push(`${pl}n`, pl);
  }
  for (const sg of extractSingularBaseForms(word)) {
    const baseNoun = sg.noun.trim();
    if (baseNoun) {
      candidates.push(`${baseNoun}es`, `${baseNoun}s`, `${baseNoun}en`, `${baseNoun}n`, baseNoun);
    }
  }
  const uniq = Array.from(new Set(candidates.filter((c) => c.length >= 2)));
  for (const cand of uniq) {
    const re = new RegExp(`(?<![A-Za-zÄÖÜäöüß])${esc(cand)}(?![A-Za-zÄÖÜäöüß])`, "i");
    const m = sentence.match(re);
    if (m && typeof m.index === "number") {
      return { before: sentence.slice(0, m.index), matchedNoun: m[0] };
    }
  }
  return null;
}

export type ArticleExerciseRole =
  | "article_only_blank"
  | "article_and_noun_blank"
  | "noun_blank"
  | "full_sentence"
  | "recall_no_prompt";

export interface ArticleContextAnalysis {
  role: ArticleExerciseRole;
  /** True when the target noun's definite article (or contraction) is already visibly shown in the prompt. */
  articleVisibleInPrompt: boolean;
  /** True when the article itself is hidden inside the blank (either alone or with the noun). */
  articleHiddenByBlank: boolean;
  /** True when this exercise should evaluate the article. */
  shouldEvaluateArticle: boolean;
  /** True when FillQ should display its separate Nominativ der/die/das selector dropdown. */
  showArticleSelector: boolean;
  /** The visible definite article/contraction text found governing the target noun, if any. */
  visibleDeterminer: string;
  visibleDeterminerKind: "definite_article" | "contraction" | null;
  /** Normalized definite article form detected in prompt (e.g. "den", "dem", "des", "der", "die", "das"). */
  detectedArticle: DefiniteArticleForm | "";
  /** Expected definite article to grade against (respects case & plural when applicable). */
  expectedArticle: DefiniteArticleForm | "";
  /** Expected or inferred grammatical case, when determinable. */
  expectedCase: GermanCase | null;
  /** Detected grammatical case(s) of a visible article, when determinable. */
  detectedCases: GermanCase[];
  gender: GermanGender | null;
  isPlural: boolean;
  /** Word immediately following the blank, if any (e.g. "Hund" in "Ich sehe ___ Hund."). */
  followingToken: string;
  /** True when a definite-article token right before the blank was identified as a relative pronoun. */
  ignoredRelativePronoun: boolean;
}

export interface AnalyzeArticleContextOptions {
  sentence?: string | undefined;
  target?: string | undefined;
  word?: Word | undefined;
  requireContextArticle?: boolean | undefined;
  explicitArticlePractice?: boolean | undefined;
  expectedCase?: GermanCase | undefined;
  isPlural?: boolean | undefined;
}

const BLANK_RE = /_{3,}/;

export function analyzeArticleContext(opts: AnalyzeArticleContextOptions): ArticleContextAnalysis {
  const sentence = String(opts.sentence ?? "").trim();
  const target = String(opts.target ?? "").trim();
  const word = opts.word;
  const explicit = opts.explicitArticlePractice === true;

  const singularForms = extractSingularBaseForms(word);
  const pluralFormsSet = new Set(extractPluralForms(word).map((p) => normalizedWord(p)).filter(Boolean));
  const hasBlank = BLANK_RE.test(sentence);
  let beforeBlank = "";
  let afterBlank = "";
  if (hasBlank) {
    const split = sentence.split(BLANK_RE);
    beforeBlank = split[0] ?? "";
    afterBlank = split.slice(1).join(" ");
  }
  const followingToken = (afterBlank.trim().match(/^([A-Za-zÄÖÜäöüß]+)/)?.[1] || "").trim();
  const probeNounClean = normalizedWord(stripLeadingGermanArticle(target || followingToken));

  const matchedSingular = probeNounClean
    ? singularForms.find((s) => normalizedWord(s.noun) === probeNounClean && s.article)
    : undefined;

  const baseArtRaw =
    matchedSingular?.article ||
    extractLeadingGermanArticle(word?.word) ||
    (SINGLE_ARTICLE_RE.test(String(word?.article || "").trim())
      ? (String(word?.article).trim().toLowerCase() as DefiniteArticleForm)
      : "");

  const preBlankTokens = hasBlank ? tokenizeBeforeTarget(beforeBlank) : [];
  const preBlankScan = hasBlank ? scanPrecedingNounPhrase(beforeBlank) : null;
  const STRICT_PLURAL_QUANTIFIERS = new Set([
    "viele",
    "alle",
    "einige",
    "mehrere",
    "wenige",
    "beide",
    "zahlreiche",
    "zahllose",
    "verschiedene",
    "diverse",
    "zwei",
    "drei",
    "vier",
    "fünf",
    "sechs",
    "sieben",
    "acht",
    "neun",
    "zehn",
  ]);
  const hasPluralQuantifierInNp =
    probeNounClean !== "" &&
    pluralFormsSet.has(probeNounClean) &&
    preBlankTokens.some((tok, idx) => {
      if (!STRICT_PLURAL_QUANTIFIERS.has(tok.lower) && !/^\d+$/.test(tok.lower)) return false;
      // Ensure no noun/comma boundary separates the quantifier from the blank
      return preBlankTokens
        .slice(idx + 1)
        .every((later) => isLikelyAttributiveAdjective(later) || ADJECTIVE_DEGREE_ADVERBS.has(later.lower));
    });
  const hasPluralDieBeforeSgMasc =
    probeNounClean !== "" &&
    pluralFormsSet.has(probeNounClean) &&
    preBlankScan?.visible === true &&
    preBlankScan.article === "die" &&
    !singularForms.some((s) => normalizedWord(s.noun) === probeNounClean && s.article === "die");

  // Determine plural / gender
  const pluralFlag =
    opts.isPlural === true ||
    isWordPluralOnly(word) ||
    isLikelyPluralNounForm(target, word) ||
    isLikelyPluralNounForm(followingToken, word) ||
    hasPluralQuantifierInNp ||
    hasPluralDieBeforeSgMasc;
  const gender = genderFromBaseArticle(baseArtRaw, pluralFlag);

  // Case 1: No sentence provided (e.g. RecallQ or bare diagnoseTyped call)
  if (!sentence) {
    const targetIsOnlyArt = isDefiniteArticle(target);
    const targetLeadArt = extractLeadingGermanArticle(target);
    if (targetIsOnlyArt) {
      const exp = (
        opts.expectedCase && gender
          ? getDefiniteArticle(gender, opts.expectedCase)
          : target.toLowerCase()
      ) as DefiniteArticleForm;
      return {
        role: "article_only_blank",
        articleVisibleInPrompt: false,
        articleHiddenByBlank: true,
        shouldEvaluateArticle: true,
        showArticleSelector: false,
        visibleDeterminer: "",
        visibleDeterminerKind: null,
        detectedArticle: "",
        expectedArticle: exp,
        expectedCase: opts.expectedCase ?? null,
        detectedCases: [],
        gender,
        isPlural: pluralFlag,
        followingToken: "",
        ignoredRelativePronoun: false,
      };
    }
    if (targetLeadArt) {
      const exp =
        opts.expectedCase && gender
          ? getDefiniteArticle(gender, opts.expectedCase)
          : targetLeadArt;
      return {
        role: "article_and_noun_blank",
        articleVisibleInPrompt: false,
        articleHiddenByBlank: true,
        shouldEvaluateArticle: true,
        showArticleSelector: false,
        visibleDeterminer: "",
        visibleDeterminerKind: null,
        detectedArticle: "",
        expectedArticle: exp,
        expectedCase: opts.expectedCase ?? null,
        detectedCases: [],
        gender,
        isPlural: pluralFlag,
        followingToken: "",
        ignoredRelativePronoun: false,
      };
    }
    const exp =
      opts.expectedCase && gender
        ? getDefiniteArticle(gender, opts.expectedCase)
        : pluralFlag
          ? "die"
          : (baseArtRaw as DefiniteArticleForm | "");
    const shouldEval = Boolean(exp && (opts.requireContextArticle || explicit));
    return {
      role: target ? "noun_blank" : "recall_no_prompt",
      articleVisibleInPrompt: false,
      articleHiddenByBlank: false,
      shouldEvaluateArticle: shouldEval,
      showArticleSelector: Boolean(shouldEval && target),
      visibleDeterminer: "",
      visibleDeterminerKind: null,
      detectedArticle: "",
      expectedArticle: exp,
      expectedCase: opts.expectedCase ?? (exp ? "nominativ" : null),
      detectedCases: [],
      gender,
      isPlural: pluralFlag,
      followingToken: "",
      ignoredRelativePronoun: false,
    };
  }

  // Case 2: Sentence WITH a blank
  if (hasBlank) {
    const targetIsOnlyArt = isDefiniteArticle(target);
    const targetLeadArt = extractLeadingGermanArticle(target);

    // 2A: Explicit article-only blank (e.g. "___ Hund ist groß." target "der", or "Ich sehe ___ Hund." target "den",
    // OR target omitted while blank directly precedes the target noun!)
    const blankDirectlyBeforeTargetNoun =
      !target &&
      followingToken !== "" &&
      /^[A-ZÄÖÜ]/.test(followingToken) &&
      (word?.word
        ? normalizedWord(followingToken).startsWith(
            normalizedWord(stripLeadingGermanArticle(word.word)).slice(0, 3),
          ) || isLikelyPluralNounForm(followingToken, word)
        : true);

    if (targetIsOnlyArt || blankDirectlyBeforeTargetNoun) {
      const inferredCase =
        opts.expectedCase ?? inferCaseFromClause(beforeBlank, followingToken, gender);
      let exp: DefiniteArticleForm | "" = "";
      if (opts.expectedCase && gender) {
        exp = getDefiniteArticle(gender, opts.expectedCase);
      } else if (targetIsOnlyArt) {
        exp = target.toLowerCase() as DefiniteArticleForm;
      } else if (inferredCase && gender) {
        exp = getDefiniteArticle(gender, inferredCase);
      } else if (baseArtRaw) {
        exp = baseArtRaw;
      }
      return {
        role: "article_only_blank",
        articleVisibleInPrompt: false,
        articleHiddenByBlank: true,
        shouldEvaluateArticle: Boolean(exp),
        showArticleSelector: false,
        visibleDeterminer: "",
        visibleDeterminerKind: null,
        detectedArticle: "",
        expectedArticle: exp,
        expectedCase: inferredCase,
        detectedCases: [],
        gender,
        isPlural: pluralFlag,
        followingToken,
        ignoredRelativePronoun: false,
      };
    }

    // 2B: Article + noun inside the blank (e.g. "Ich sehe ______." target "den Hund",
    // "Er verbindet gern ______ mit dem Angenehmen." target "das Nützliche")
    if (targetLeadArt) {
      const inferredCase =
        opts.expectedCase ??
        inferCaseFromClause(beforeBlank, stripLeadingGermanArticle(target), gender);
      const exp =
        opts.expectedCase && gender
          ? getDefiniteArticle(gender, opts.expectedCase)
          : targetLeadArt;
      return {
        role: "article_and_noun_blank",
        articleVisibleInPrompt: false,
        articleHiddenByBlank: true,
        shouldEvaluateArticle: true,
        showArticleSelector: false,
        visibleDeterminer: "",
        visibleDeterminerKind: null,
        detectedArticle: "",
        expectedArticle: exp,
        expectedCase: inferredCase,
        detectedCases: [],
        gender,
        isPlural: pluralFlag,
        followingToken,
        ignoredRelativePronoun: false,
      };
    }

    // 2C: Noun-only blank (e.g. "Ich sehe den ______.", "Der Mann sieht ______.", "Die Frau, die ______ sucht")
    const scan = scanPrecedingNounPhrase(beforeBlank);
    const detectedCases =
      scan.article && gender
        ? scan.contractionCases?.length
          ? scan.contractionCases
          : possibleCasesForDefiniteArticle(scan.article, gender)
        : scan.contractionCases || [];

    const expectedArt =
      opts.expectedCase && gender
        ? getDefiniteArticle(gender, opts.expectedCase)
        : pluralFlag
          ? getDefiniteArticle("plural", detectedCases[0] || "nominativ")
          : (baseArtRaw as DefiniteArticleForm | "");

    // Core Rule: If the article is ALREADY visible in the prompt, do NOT evaluate it again,
    // UNLESS explicitArticlePractice is explicitly enabled!
    const shouldEval = Boolean(
      expectedArt && (explicit || (opts.requireContextArticle && !scan.visible)),
    );

    return {
      role: "noun_blank",
      articleVisibleInPrompt: scan.visible,
      articleHiddenByBlank: false,
      shouldEvaluateArticle: shouldEval,
      showArticleSelector: shouldEval,
      visibleDeterminer: scan.determiner,
      visibleDeterminerKind: scan.kind,
      detectedArticle: scan.article,
      expectedArticle: expectedArt,
      expectedCase: opts.expectedCase ?? (detectedCases[0] || (expectedArt ? "nominativ" : null)),
      detectedCases,
      gender,
      isPlural: pluralFlag,
      followingToken,
      ignoredRelativePronoun: scan.isRelativePronoun,
    };
  }

  // Case 3: Complete sentence without a blank (e.g. "Der Hund ist groß.", "Ich sehe den Hund.")
  const nounMatch = findTargetNounSliceInFullSentence(sentence, word);
  const fullSentencePlural =
    pluralFlag || (nounMatch ? isLikelyPluralNounForm(nounMatch.matchedNoun, word) : false);
  const fullSentenceGender = genderFromBaseArticle(baseArtRaw, fullSentencePlural);
  const scan =
    nounMatch !== null
      ? scanPrecedingNounPhrase(nounMatch.before)
      : {
          visible: false,
          determiner: "",
          article: "" as DefiniteArticleForm | "",
          kind: null,
          isRelativePronoun: false,
        };
  const detectedCases =
    scan.article && fullSentenceGender
      ? scan.contractionCases?.length
        ? scan.contractionCases
        : possibleCasesForDefiniteArticle(scan.article, fullSentenceGender)
      : scan.contractionCases || [];
  const expectedArt =
    opts.expectedCase && fullSentenceGender
      ? getDefiniteArticle(fullSentenceGender, opts.expectedCase)
      : fullSentencePlural
        ? getDefiniteArticle("plural", detectedCases[0] || "nominativ")
        : (baseArtRaw as DefiniteArticleForm | "");
  const shouldEval = Boolean(expectedArt && (explicit || (!scan.visible && opts.requireContextArticle)));

  return {
    role: "full_sentence",
    articleVisibleInPrompt: scan.visible,
    articleHiddenByBlank: false,
    shouldEvaluateArticle: shouldEval,
    showArticleSelector: false,
    visibleDeterminer: scan.determiner,
    visibleDeterminerKind: scan.kind,
    detectedArticle: scan.article,
    expectedArticle: expectedArt,
    expectedCase: opts.expectedCase ?? (detectedCases[0] || null),
    detectedCases,
    gender: fullSentenceGender,
    isPlural: fullSentencePlural,
    followingToken: "",
    ignoredRelativePronoun: scan.isRelativePronoun,
  };
}

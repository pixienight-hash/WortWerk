import { getLanguageOverlay, getLoadedLanguagePack } from "./loader";
import { normalizeLangCode } from "./registry";
import type {
  LanguagePackV1,
  PhraseTranslationPayload,
  PrefixTranslationPayload,
  WordTranslationPayload,
} from "./types";

const GREEK_SCRIPT_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;

export function hasGreekText(value: string | null | undefined): boolean {
  return typeof value === "string" && GREEK_SCRIPT_RE.test(value);
}

export type BilingualTextField =
  | string
  | {
      greek?: string | undefined;
      english?: string | undefined;
      el?: string | undefined;
      en?: string | undefined;
      [lang: string]: string | undefined;
    };

export interface WordLike {
  id?: string | number | undefined;
  aliasIds?: Array<string | number> | undefined;
  word?: string | undefined;
  cefr?: string | undefined;
  type?: string | undefined;
  usage?: BilingualTextField | undefined;
  usageEn?: string | undefined;
  memoryHook?: BilingualTextField | undefined;
  memoryHookEn?: string | undefined;
  etymology?: BilingualTextField | undefined;
  etymologyEn?: string | undefined;
  funFact?: BilingualTextField | undefined;
  funFactEn?: string | undefined;
  synonyms?: string[] | undefined;
  antonyms?: string[] | undefined;
  examples?: ExampleLike[] | undefined;
  prefixFamily?: FamilyItemLike[] | undefined;
  family?: {
    verbs?: FamilyItemLike[] | undefined;
    nouns?: FamilyItemLike[] | undefined;
    adjectives?: FamilyItemLike[] | undefined;
  } | null | undefined;
  meaning?: {
    greek?: string[] | undefined;
    english?: string[] | undefined;
    [lang: string]: string[] | undefined;
  } | undefined;
  translations?: Record<string, WordTranslationPayload> | undefined;
}

export interface ExampleLike {
  de?: string | undefined;
  el?: string | undefined;
  en?: string | undefined;
  [lang: string]: string | undefined;
}

export interface FamilyItemLike {
  word?: string | undefined;
  prefix?: string | undefined;
  separable?: boolean | undefined;
  article?: string | undefined;
  meaning?: BilingualTextField | undefined;
  meaningEn?: string | undefined;
  translations?: Record<string, string> | undefined;
}

export interface SentenceMeaningLike {
  id?: string | undefined;
  sentence?: string | undefined;
  cefr?: string | undefined;
  usage?: BilingualTextField | undefined;
  usageEn?: string | undefined;
  memoryHook?: BilingualTextField | undefined;
  memoryHookEn?: string | undefined;
  examples?: ExampleLike[] | undefined;
  meaning?: {
    el?: string | undefined;
    en?: string | undefined;
    [lang: string]: string | undefined;
  } | undefined;
  translations?: Record<string, PhraseTranslationPayload> | undefined;
}

function readInlineBilingualValue(raw: unknown, code: string): string {
  if (typeof raw === "string") return raw.trim();
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if (code === "el") {
      const val = obj["greek"] ?? obj["el"];
      return typeof val === "string" ? val.trim() : "";
    }
    if (code === "en") {
      const val = obj["english"] ?? obj["en"];
      return typeof val === "string" ? val.trim() : "";
    }
    const val = obj[code];
    return typeof val === "string" ? val.trim() : "";
  }
  return "";
}

function getWordPackEntry(
  word: WordLike | null | undefined,
  lang: string,
): { overlay?: WordTranslationPayload; pack?: WordTranslationPayload } {
  if (!word) return {};
  const code = normalizeLangCode(lang);
  const candidateIds = [
    word.id != null ? String(word.id) : "",
    ...(Array.isArray(word.aliasIds) ? word.aliasIds.map((x) => String(x)) : []),
  ].filter(Boolean);

  const ov = getLanguageOverlay(code)?.vocab;
  const pk = getLoadedLanguagePack(code)?.vocab;
  let overlay: WordTranslationPayload | undefined;
  let pack: WordTranslationPayload | undefined;

  for (const cid of candidateIds) {
    if (!overlay && ov?.[cid]) overlay = ov[cid];
    if (!pack && pk?.[cid]) pack = pk[cid];
    if (overlay && pack) break;
  }
  return {
    ...(overlay ? { overlay } : {}),
    ...(pack ? { pack } : {}),
  };
}

function getPhrasePackEntry(
  entry: SentenceMeaningLike | null | undefined,
  lang: string,
): { overlay?: PhraseTranslationPayload; pack?: PhraseTranslationPayload } {
  if (!entry || !entry.id) return {};
  const code = normalizeLangCode(lang);
  const id = String(entry.id);
  const overlay = getLanguageOverlay(code)?.phrases?.[id];
  const pack = getLoadedLanguagePack(code)?.phrases?.[id];
  return {
    ...(overlay ? { overlay } : {}),
    ...(pack ? { pack } : {}),
  };
}

function pickExplicitInlineField(
  elRaw: unknown,
  enRaw: unknown,
  lang: string,
): string {
  const code = normalizeLangCode(lang);
  const el = readInlineBilingualValue(elRaw, "el");
  const objEn = readInlineBilingualValue(elRaw, "en");
  const en = readInlineBilingualValue(enRaw, "en") || objEn;
  if (code === "en") {
    return en && !hasGreekText(en) ? en : "";
  }
  if (code === "el") {
    return el;
  }
  const other = readInlineBilingualValue(elRaw, code);
  return other;
}

function pickFallbackEnInlineField(elRaw: unknown, lang: string): string {
  const code = normalizeLangCode(lang);
  if (code !== "en") return "";
  if (typeof elRaw !== "string") {
    const en = readInlineBilingualValue(elRaw, "en");
    return en && !hasGreekText(en) ? en : "";
  }
  const el = elRaw.trim();
  return el && !hasGreekText(el) ? el : "";
}

function resolveWordTextField(
  word: WordLike | null | undefined,
  lang: string,
  field: "usage" | "memoryHook" | "etymology" | "funFact",
): string {
  if (!word) return "";
  const code = normalizeLangCode(lang);
  const { overlay, pack } = getWordPackEntry(word, code);

  const fromOverlay = overlay?.[field]?.trim();
  if (fromOverlay) {
    if (code !== "en" || !hasGreekText(fromOverlay)) return fromOverlay;
  }
  const fromInlineGeneric = word.translations?.[code]?.[field]?.trim();
  if (fromInlineGeneric) {
    if (code !== "en" || !hasGreekText(fromInlineGeneric)) return fromInlineGeneric;
  }

  const elRaw = word[field];
  const enRaw =
    field === "usage"
      ? word.usageEn
      : field === "memoryHook"
        ? word.memoryHookEn
        : field === "etymology"
          ? word.etymologyEn
          : word.funFactEn;

  const fromExplicitInline = pickExplicitInlineField(elRaw, enRaw, code);
  if (fromExplicitInline) return fromExplicitInline;

  const fromPack = pack?.[field]?.trim();
  if (fromPack) {
    if (code !== "en" || !hasGreekText(fromPack)) return fromPack;
  }

  return pickFallbackEnInlineField(elRaw, code);
}

export function wordPrimaryMeanings(word: WordLike | null | undefined, lang: string): string[] {
  if (!word) return [];
  const code = normalizeLangCode(lang);
  const { overlay, pack } = getWordPackEntry(word, code);

  const filterClean = (arr: unknown): string[] => {
    if (!Array.isArray(arr)) return [];
    const cleaned = arr.map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean);
    return code === "en" ? cleaned.filter((m) => !hasGreekText(m)) : cleaned;
  };

  const ovMeanings = filterClean(overlay?.meanings);
  if (ovMeanings.length > 0) return ovMeanings;

  const genericMeanings = filterClean(word.translations?.[code]?.meanings);
  if (genericMeanings.length > 0) return genericMeanings;

  const explicitInline =
    code === "el"
      ? filterClean(word.meaning?.greek ?? word.meaning?.el)
      : code === "en"
        ? filterClean(word.meaning?.english ?? word.meaning?.en)
        : filterClean(word.meaning?.[code]);
  if (explicitInline.length > 0) return explicitInline;

  return filterClean(pack?.meanings);
}

export function wordSecondaryMeanings(
  _word: WordLike | null | undefined,
  _lang: string,
): string[] {
  // Strict language isolation: translations from other languages never mix into the active language view.
  return [];
}

export function wordUsage(word: WordLike | null | undefined, lang: string): string {
  return resolveWordTextField(word, lang, "usage");
}

export function wordMemoryHook(word: WordLike | null | undefined, lang: string): string {
  return resolveWordTextField(word, lang, "memoryHook");
}

export function wordEtymology(word: WordLike | null | undefined, lang: string): string {
  return resolveWordTextField(word, lang, "etymology");
}

export function wordFunFact(word: WordLike | null | undefined, lang: string): string {
  return resolveWordTextField(word, lang, "funFact");
}

export function wordExampleTranslation(
  word: WordLike | null | undefined,
  exampleIndex: number,
  ex: ExampleLike | null | undefined,
  lang: string,
): string {
  const code = normalizeLangCode(lang);
  const key = String(exampleIndex);
  const { overlay, pack } = getWordPackEntry(word, code);
  const ovTr = overlay?.exampleTranslations?.[key]?.trim();
  if (ovTr && (code !== "en" || !hasGreekText(ovTr))) return ovTr;
  const trGeneric = word?.translations?.[code]?.exampleTranslations?.[key]?.trim();
  if (trGeneric && (code !== "en" || !hasGreekText(trGeneric))) return trGeneric;

  const explicitInline =
    code === "el" || code === "en"
      ? pickExplicitInlineField(ex?.el, ex?.en, code)
      : typeof ex?.[code] === "string"
        ? ex[code]!.trim()
        : "";
  if (explicitInline) return explicitInline;

  const pkTr = pack?.exampleTranslations?.[key]?.trim();
  if (pkTr && (code !== "en" || !hasGreekText(pkTr))) return pkTr;
  return pickFallbackEnInlineField(ex?.el, code);
}

export function exampleTranslation(ex: ExampleLike | null | undefined, lang: string): string {
  if (!ex) return "";
  const code = normalizeLangCode(lang);
  if (code === "el" || code === "en") {
    return (
      pickExplicitInlineField(ex.el, ex.en, code) || pickFallbackEnInlineField(ex.el, code)
    );
  }
  const custom = ex[code];
  return typeof custom === "string" ? custom.trim() : "";
}

export function wordFamilyMemberMeaning(
  word: WordLike | null | undefined,
  item: FamilyItemLike | null | undefined,
  lang: string,
  group?: "verbs" | "nouns" | "adjectives" | "prefixFamily",
  index?: number,
): string {
  const code = normalizeLangCode(lang);
  const { overlay, pack } = getWordPackEntry(word, code);
  const idxKey = index != null ? String(index) : "";

  if (group === "prefixFamily") {
    const ov = idxKey ? overlay?.prefixFamilyMeanings?.[idxKey] : undefined;
    if (ov && (code !== "en" || !hasGreekText(ov))) return ov.trim();
  } else if (group && idxKey) {
    const ov = overlay?.familyMeanings?.[group]?.[idxKey];
    if (ov && (code !== "en" || !hasGreekText(ov))) return ov.trim();
  }

  const inlineExplicit =
    item?.translations?.[code]?.trim() ||
    pickExplicitInlineField(item?.meaning, item?.meaningEn, code);
  if (inlineExplicit) return inlineExplicit;

  if (group === "prefixFamily") {
    const pk = idxKey ? pack?.prefixFamilyMeanings?.[idxKey] : undefined;
    if (pk && (code !== "en" || !hasGreekText(pk))) return pk.trim();
  } else if (group && idxKey) {
    const pk = pack?.familyMeanings?.[group]?.[idxKey];
    if (pk && (code !== "en" || !hasGreekText(pk))) return pk.trim();
  }

  // Fallback by matching member word across family maps in overlay/pack
  const targetWord = item?.word?.trim().toLowerCase();
  if (targetWord && word) {
    if (Array.isArray(word.prefixFamily)) {
      const pfIdx = word.prefixFamily.findIndex((p) => p?.word?.trim().toLowerCase() === targetWord);
      if (pfIdx > -1) {
        const pfVal =
          overlay?.prefixFamilyMeanings?.[String(pfIdx)] ||
          pack?.prefixFamilyMeanings?.[String(pfIdx)];
        if (pfVal && (code !== "en" || !hasGreekText(pfVal))) return pfVal.trim();
      }
    }
    if (word.family && typeof word.family === "object") {
      for (const grp of ["verbs", "nouns", "adjectives"] as const) {
        const list = word.family[grp];
        if (!Array.isArray(list)) continue;
        const gIdx = list.findIndex((p) => p?.word?.trim().toLowerCase() === targetWord);
        if (gIdx > -1) {
          const gVal =
            overlay?.familyMeanings?.[grp]?.[String(gIdx)] ||
            pack?.familyMeanings?.[grp]?.[String(gIdx)];
          if (gVal && (code !== "en" || !hasGreekText(gVal))) return gVal.trim();
        }
      }
    }
  }

  return pickFallbackEnInlineField(item?.meaning, code);
}

export function familyItemMeaning(item: FamilyItemLike | null | undefined, lang: string): string {
  if (!item) return "";
  const code = normalizeLangCode(lang);
  const custom = item.translations?.[code]?.trim();
  if (custom) return custom;
  return (
    pickExplicitInlineField(item.meaning, item.meaningEn, code) ||
    pickFallbackEnInlineField(item.meaning, code)
  );
}

export function wordSynonymOrAntonymText(
  word: WordLike | null | undefined,
  rawTerm: string,
  index: number,
  kind: "synonyms" | "antonyms",
  lang: string,
): string {
  const code = normalizeLangCode(lang);
  const { overlay, pack } = getWordPackEntry(word, code);
  const key = String(index);
  const note =
    kind === "synonyms"
      ? (overlay?.synonymNotes?.[key] ?? pack?.synonymNotes?.[key])
      : (overlay?.antonymNotes?.[key] ?? pack?.antonymNotes?.[key]);

  if (note !== undefined && !GREEK_SCRIPT_RE.test(rawTerm)) {
    return `${rawTerm}${note}`;
  }
  return localizeInlineNote(rawTerm, code);
}

export function wordTypeLabel(type: string | undefined, lang: string): string {
  const code = normalizeLangCode(lang);
  const overlayMap = getLanguageOverlay(code)?.wordTypes;
  const packMap = getLoadedLanguagePack(code)?.wordTypes;

  if (type) {
    if (overlayMap?.[type]) return overlayMap[type];
    if (packMap?.[type]) return packMap[type];
  }

  if (code === "en") {
    const enFallback: Record<string, string> = {
      Nomen: "Noun",
      Verb: "Verb",
      Adjektiv: "Adj.",
      Adverb: "Adverb",
      Ausdruck: "Expression",
      Präposition: "Preposition",
      Konjunktion: "Conjunction",
      Partikel: "Particle",
      Nomenverbindung: "Noun collocation",
      Verbverbindung: "Verb collocation",
      "Adjektivische Verbindung": "Adjective phrase",
      Sonstiges: "Other",
    };
    return (type && enFallback[type]) || type || packMap?.["default"] || "Word";
  }

  if (code === "el") {
    const deFallback: Record<string, string> = {
      Nomen: "Nomen",
      Verb: "Verb",
      Adjektiv: "Adj.",
    };
    return (type && deFallback[type]) || type || "Wort";
  }

  return type || getUiString("wordTypes.default", code, undefined, type || "Wort");
}

export const typeLabel = wordTypeLabel;

export function phraseTypeLabel(type: string, lang: string, fallbackDe?: string): string {
  const code = normalizeLangCode(lang);
  const ov = getLanguageOverlay(code)?.phraseTypes?.[type];
  if (ov) return ov;
  const pk = getLoadedLanguagePack(code)?.phraseTypes?.[type];
  if (pk) return pk;
  const uiVal = getLanguageOverlay(code)?.ui?.[`phraseTypes.${type}`] ||
    getLoadedLanguagePack(code)?.ui?.[`phraseTypes.${type}`];
  if (uiVal) return uiVal;
  return fallbackDe || type;
}

export function prefixMeaning(prefix: string | undefined, lang: string): PrefixTranslationPayload | null {
  if (!prefix) return null;
  const code = normalizeLangCode(lang);
  const ov = getLanguageOverlay(code)?.prefixes?.[prefix];
  if (ov) return ov;
  const pk = getLoadedLanguagePack(code)?.prefixes?.[prefix];
  if (pk) return pk;
  return null;
}

export function prefixMeaningTable(lang: string): Record<string, PrefixTranslationPayload> {
  const code = normalizeLangCode(lang);
  const pk = getLoadedLanguagePack(code)?.prefixes || {};
  const ov = getLanguageOverlay(code)?.prefixes || {};
  return { ...pk, ...ov };
}

export function getUiString(
  key: string,
  lang: string,
  vars?: Record<string, string | number>,
  fallback?: string,
): string {
  const code = normalizeLangCode(lang);
  const ov = getLanguageOverlay(code)?.ui?.[key];
  const pk = getLoadedLanguagePack(code)?.ui?.[key];
  let raw = ov ?? pk ?? fallback ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      raw = raw.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
    }
  }
  return raw;
}

export function sentencePrimaryMeaning(
  entry: SentenceMeaningLike | null | undefined,
  lang: string,
): string {
  if (!entry) return "";
  const code = normalizeLangCode(lang);
  const { overlay, pack } = getPhrasePackEntry(entry, code);
  const ovVal = overlay?.meaning?.trim();
  if (ovVal && (code !== "en" || !hasGreekText(ovVal))) return ovVal;
  const trVal = entry.translations?.[code]?.meaning?.trim();
  if (trVal && (code !== "en" || !hasGreekText(trVal))) return trVal;

  const explicitInline =
    code === "el" || code === "en"
      ? pickExplicitInlineField(entry.meaning?.el, entry.meaning?.en, code)
      : typeof entry.meaning?.[code] === "string"
        ? entry.meaning[code]!.trim()
        : "";
  if (explicitInline) return explicitInline;

  const pkVal = pack?.meaning?.trim();
  if (pkVal && (code !== "en" || !hasGreekText(pkVal))) return pkVal;

  return pickFallbackEnInlineField(entry.meaning?.el, code);
}

export function sentenceSecondaryMeaning(
  _entry: SentenceMeaningLike | null | undefined,
  _lang: string,
): string {
  return "";
}

export function sentenceUsage(
  entry: SentenceMeaningLike | null | undefined,
  lang: string,
): string {
  if (!entry) return "";
  const code = normalizeLangCode(lang);
  const { overlay, pack } = getPhrasePackEntry(entry, code);
  const ovVal = overlay?.usage?.trim();
  if (ovVal && (code !== "en" || !hasGreekText(ovVal))) return ovVal;
  const trVal = entry.translations?.[code]?.usage?.trim();
  if (trVal && (code !== "en" || !hasGreekText(trVal))) return trVal;

  if (code === "el" || code === "en") {
    const explicitInline = pickExplicitInlineField(entry.usage, entry.usageEn, code);
    if (explicitInline) return explicitInline;
  }

  const pkVal = pack?.usage?.trim();
  if (pkVal && (code !== "en" || !hasGreekText(pkVal))) return pkVal;

  return pickFallbackEnInlineField(entry.usage, code);
}

export function sentenceMemoryHook(
  entry: SentenceMeaningLike | null | undefined,
  lang: string,
): string {
  if (!entry) return "";
  const code = normalizeLangCode(lang);
  const { overlay, pack } = getPhrasePackEntry(entry, code);
  const ovVal = overlay?.memoryHook?.trim();
  if (ovVal && (code !== "en" || !hasGreekText(ovVal))) return ovVal;
  const trVal = entry.translations?.[code]?.memoryHook?.trim();
  if (trVal && (code !== "en" || !hasGreekText(trVal))) return trVal;

  if (code === "el" || code === "en") {
    const explicitInline = pickExplicitInlineField(entry.memoryHook, entry.memoryHookEn, code);
    if (explicitInline) return explicitInline;
  }

  const pkVal = pack?.memoryHook?.trim();
  if (pkVal && (code !== "en" || !hasGreekText(pkVal))) return pkVal;

  return pickFallbackEnInlineField(entry.memoryHook, code);
}

export function phraseExampleTranslation(
  entry: SentenceMeaningLike | null | undefined,
  exampleIndex: number,
  ex: ExampleLike | null | undefined,
  lang: string,
): string {
  const code = normalizeLangCode(lang);
  const key = String(exampleIndex);
  const { overlay, pack } = getPhrasePackEntry(entry, code);
  const ovTr = overlay?.exampleTranslations?.[key]?.trim();
  if (ovTr && (code !== "en" || !hasGreekText(ovTr))) return ovTr;
  const trVal = entry?.translations?.[code]?.exampleTranslations?.[key]?.trim();
  if (trVal && (code !== "en" || !hasGreekText(trVal))) return trVal;

  const explicitInline =
    code === "el" || code === "en"
      ? pickExplicitInlineField(ex?.el, ex?.en, code)
      : typeof ex?.[code] === "string"
        ? ex[code]!.trim()
        : "";
  if (explicitInline) return explicitInline;

  const pkTr = pack?.exampleTranslations?.[key]?.trim();
  if (pkTr && (code !== "en" || !hasGreekText(pkTr))) return pkTr;
  return pickFallbackEnInlineField(ex?.el, code);
}

export function localizeInlineNote(text: string, lang: string): string {
  const code = normalizeLangCode(lang);
  if (code === "el" || !text) return text;
  let out = text
    .replace(/\(ανάλογα με τα συμφραζόμενα\)/g, code === "en" ? "(depending on context)" : "")
    .replace(/\(σε αρνητικά συμφραζόμενα\)/g, code === "en" ? "(in negative contexts)" : "")
    .trim();
  const dashMatch = out.match(/^(.+?)\s+[–—-]\s+(.+)$/);
  if (dashMatch && dashMatch[1] && dashMatch[2] && hasGreekText(dashMatch[2]) && !hasGreekText(dashMatch[1])) {
    out = dashMatch[1].trim();
  }
  return out;
}

/**
 * Reconstructs a full legacy-shaped Word view by composing Core fields with one or more Language Packs.
 * Used for backward compatibility (e.g., full backup export, legacy search, lossless round-trip tests).
 */
export function composeWordWithPacks<T extends WordLike>(
  coreWord: T,
  elPack?: Partial<LanguagePackV1> | null,
  enPack?: Partial<LanguagePackV1> | null,
): T {
  const id = coreWord.id != null ? String(coreWord.id) : "";
  const elLoaded = elPack ?? getLoadedLanguagePack("el");
  const enLoaded = enPack ?? getLoadedLanguagePack("en");
  const elOv = getLanguageOverlay("el");
  const enOv = getLanguageOverlay("en");

  const elT = id ? { ...(elLoaded?.vocab?.[id] || {}), ...(elOv?.vocab?.[id] || {}) } : undefined;
  const enT = id ? { ...(enLoaded?.vocab?.[id] || {}), ...(enOv?.vocab?.[id] || {}) } : undefined;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any = { ...coreWord };
  const existingElMeanings = Array.isArray(out.meaning?.greek) ? out.meaning.greek : [];
  const existingEnMeanings = Array.isArray(out.meaning?.english) ? out.meaning.english : [];

  const elMeanings = elT?.meanings?.length ? elT.meanings : existingElMeanings;
  const enMeanings = enT?.meanings?.length ? enT.meanings : existingEnMeanings;

  if (elMeanings.length || enMeanings.length) {
    out.meaning = {
      ...(out.meaning || {}),
      greek: elMeanings,
      english: enMeanings,
    };
  }

  if (!out.usage && elT?.usage) out.usage = elT.usage;
  if (!out.usageEn && enT?.usage) out.usageEn = enT.usage;
  if (!out.memoryHook && elT?.memoryHook) out.memoryHook = elT.memoryHook;
  if (!out.memoryHookEn && enT?.memoryHook) out.memoryHookEn = enT.memoryHook;
  if (!out.etymology && elT?.etymology) out.etymology = elT.etymology;
  if (!out.etymologyEn && enT?.etymology) out.etymologyEn = enT.etymology;
  if (!out.funFact && elT?.funFact) out.funFact = elT.funFact;
  if (!out.funFactEn && enT?.funFact) out.funFactEn = enT.funFact;

  if (Array.isArray(out.synonyms) && elT?.synonymNotes) {
    out.synonyms = out.synonyms.map((s: string, idx: number) =>
      !GREEK_SCRIPT_RE.test(s) && elT.synonymNotes?.[String(idx)]
        ? `${s}${elT.synonymNotes[String(idx)]}`
        : s,
    );
  }
  if (Array.isArray(out.antonyms) && elT?.antonymNotes) {
    out.antonyms = out.antonyms.map((a: string, idx: number) =>
      !GREEK_SCRIPT_RE.test(a) && elT.antonymNotes?.[String(idx)]
        ? `${a}${elT.antonymNotes[String(idx)]}`
        : a,
    );
  }

  if (Array.isArray(out.examples)) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    out.examples = out.examples.map((ex: any, idx: number) => {
      const k = String(idx);
      const nextEx = { ...ex };
      if (!nextEx.el && elT?.exampleTranslations?.[k] !== undefined) {
        nextEx.el = elT.exampleTranslations[k];
      }
      if (!nextEx.en && enT?.exampleTranslations?.[k] !== undefined) {
        nextEx.en = enT.exampleTranslations[k];
      }
      return nextEx;
    });
  }

  if (Array.isArray(out.prefixFamily)) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    out.prefixFamily = out.prefixFamily.map((pf: any, idx: number) => {
      const k = String(idx);
      const nextPf = { ...pf };
      if (!nextPf.meaning && elT?.prefixFamilyMeanings?.[k] !== undefined) {
        nextPf.meaning = elT.prefixFamilyMeanings[k];
      }
      if (!nextPf.meaningEn && enT?.prefixFamilyMeanings?.[k] !== undefined) {
        nextPf.meaningEn = enT.prefixFamilyMeanings[k];
      }
      return nextPf;
    });
  }

  if (out.family && typeof out.family === "object") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nextFamily: Record<string, any> = { ...out.family };
    for (const grp of ["verbs", "nouns", "adjectives"] as const) {
      if (!Array.isArray(nextFamily[grp])) continue;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      nextFamily[grp] = nextFamily[grp].map((it: any, idx: number) => {
        const k = String(idx);
        const nextIt = { ...it };
        if (!nextIt.meaning && elT?.familyMeanings?.[grp]?.[k] !== undefined) {
          nextIt.meaning = elT.familyMeanings[grp][k];
        }
        if (!nextIt.meaningEn && enT?.familyMeanings?.[grp]?.[k] !== undefined) {
          nextIt.meaningEn = enT.familyMeanings[grp][k];
        }
        return nextIt;
      });
    }
    out.family = nextFamily;
  }

  return out as T;
}

export function composePhraseWithPacks<T extends SentenceMeaningLike>(
  corePhrase: T,
  elPack?: Partial<LanguagePackV1> | null,
  enPack?: Partial<LanguagePackV1> | null,
): T {
  const id = corePhrase.id != null ? String(corePhrase.id) : "";
  const elLoaded = elPack ?? getLoadedLanguagePack("el");
  const enLoaded = enPack ?? getLoadedLanguagePack("en");
  const elOv = getLanguageOverlay("el");
  const enOv = getLanguageOverlay("en");

  const elT = id ? { ...(elLoaded?.phrases?.[id] || {}), ...(elOv?.phrases?.[id] || {}) } : undefined;
  const enT = id ? { ...(enLoaded?.phrases?.[id] || {}), ...(enOv?.phrases?.[id] || {}) } : undefined;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any = { ...corePhrase };
  const elMeaning = out.meaning?.el || elT?.meaning || "";
  const enMeaning = out.meaning?.en || enT?.meaning || "";
  if (elMeaning || enMeaning || out.meaning) {
    out.meaning = {
      ...(out.meaning || {}),
      el: elMeaning,
      en: enMeaning,
    };
  }
  if (!out.usage && elT?.usage) out.usage = elT.usage;
  if (!out.usageEn && enT?.usage) out.usageEn = enT.usage;
  if (!out.memoryHook && elT?.memoryHook) out.memoryHook = elT.memoryHook;
  if (!out.memoryHookEn && enT?.memoryHook) out.memoryHookEn = enT.memoryHook;

  if (Array.isArray(out.examples)) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    out.examples = out.examples.map((ex: any, idx: number) => {
      const k = String(idx);
      return {
        ...ex,
        ...(!ex.el && elT?.exampleTranslations?.[k] !== undefined ? { el: elT.exampleTranslations[k] } : {}),
        ...(!ex.en && enT?.exampleTranslations?.[k] !== undefined ? { en: enT.exampleTranslations[k] } : {}),
      };
    });
  }
  return out as T;
}

/**
 * Extracts per-language WordTranslationPayloads from an incoming mixed DE+EL+EN record.
 */
export function extractWordTranslationsByLang(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rawWord: any,
): Record<string, WordTranslationPayload> {
  const result: Record<string, WordTranslationPayload> = {};
  if (!rawWord || typeof rawWord !== "object") return result;

  const ensureLang = (lang: string): WordTranslationPayload => {
    const code = normalizeLangCode(lang);
    if (!result[code]) result[code] = {};
    return result[code]!;
  };

  // Explicit generic `translations` map if present
  if (rawWord.translations && typeof rawWord.translations === "object") {
    for (const [k, v] of Object.entries(rawWord.translations)) {
      if (v && typeof v === "object") {
        result[normalizeLangCode(k)] = { ...(v as WordTranslationPayload) };
      }
    }
  }

  // Extract EL & EN meanings
  if (rawWord.meaning && typeof rawWord.meaning === "object") {
    for (const [k, v] of Object.entries(rawWord.meaning)) {
      if (!Array.isArray(v) || !v.length) continue;
      const clean = v.map((x) => String(x || "").trim()).filter(Boolean);
      if (!clean.length) continue;
      const code = k === "greek" ? "el" : k === "english" ? "en" : normalizeLangCode(k);
      if (!code) continue;
      const target = ensureLang(code);
      target.meanings = Array.from(new Set([...(target.meanings || []), ...clean]));
    }
  }

  for (const [elKey, enKey, targetField] of [
    ["usage", "usageEn", "usage"],
    ["memoryHook", "memoryHookEn", "memoryHook"],
    ["etymology", "etymologyEn", "etymology"],
    ["funFact", "funFactEn", "funFact"],
  ] as const) {
    const rawVal = rawWord[elKey];
    const elVal = readInlineBilingualValue(rawVal, "el");
    const enVal = readInlineBilingualValue(rawWord[enKey], "en") || readInlineBilingualValue(rawVal, "en");
    if (elVal) ensureLang("el")[targetField] = elVal;
    if (enVal) ensureLang("en")[targetField] = enVal;
  }

  if (Array.isArray(rawWord.examples)) {
    rawWord.examples.forEach((ex: Record<string, unknown>, idx: number) => {
      if (!ex || typeof ex !== "object") return;
      for (const [k, val] of Object.entries(ex)) {
        if (k === "de" || k === "target" || typeof val !== "string" || !val.trim()) continue;
        const code = k === "greek" ? "el" : k === "english" ? "en" : normalizeLangCode(k);
        if (!code) continue;
        const t = ensureLang(code);
        t.exampleTranslations = t.exampleTranslations || {};
        t.exampleTranslations[String(idx)] = val.trim();
      }
    });
  }

  if (Array.isArray(rawWord.prefixFamily)) {
    rawWord.prefixFamily.forEach((pf: Record<string, unknown>, idx: number) => {
      if (!pf || typeof pf !== "object") return;
      const elMean = readInlineBilingualValue(pf["meaning"], "el");
      const enMean =
        readInlineBilingualValue(pf["meaningEn"], "en") || readInlineBilingualValue(pf["meaning"], "en");
      if (elMean) {
        const t = ensureLang("el");
        t.prefixFamilyMeanings = t.prefixFamilyMeanings || {};
        t.prefixFamilyMeanings[String(idx)] = elMean;
      }
      if (enMean) {
        const t = ensureLang("en");
        t.prefixFamilyMeanings = t.prefixFamilyMeanings || {};
        t.prefixFamilyMeanings[String(idx)] = enMean;
      }
    });
  }

  if (rawWord.family && typeof rawWord.family === "object") {
    for (const grp of ["verbs", "nouns", "adjectives"] as const) {
      const items = rawWord.family[grp];
      if (!Array.isArray(items)) continue;
      items.forEach((it: Record<string, unknown>, idx: number) => {
        if (!it || typeof it !== "object") return;
        const elMean = readInlineBilingualValue(it["meaning"], "el");
        const enMean =
          readInlineBilingualValue(it["meaningEn"], "en") || readInlineBilingualValue(it["meaning"], "en");
        if (elMean) {
          const t = ensureLang("el");
          t.familyMeanings = t.familyMeanings || {};
          t.familyMeanings[grp] = t.familyMeanings[grp] || {};
          t.familyMeanings[grp]![String(idx)] = elMean;
        }
        if (enMean) {
          const t = ensureLang("en");
          t.familyMeanings = t.familyMeanings || {};
          t.familyMeanings[grp] = t.familyMeanings[grp] || {};
          t.familyMeanings[grp]![String(idx)] = enMean;
        }
      });
    }
  }

  return result;
}

export function extractPhraseTranslationsByLang(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rawPhrase: any,
): Record<string, PhraseTranslationPayload> {
  const result: Record<string, PhraseTranslationPayload> = {};
  if (!rawPhrase || typeof rawPhrase !== "object") return result;

  const ensureLang = (lang: string): PhraseTranslationPayload => {
    const code = normalizeLangCode(lang);
    if (!result[code]) result[code] = {};
    return result[code]!;
  };

  if (rawPhrase.translations && typeof rawPhrase.translations === "object") {
    for (const [k, v] of Object.entries(rawPhrase.translations)) {
      if (v && typeof v === "object") {
        result[normalizeLangCode(k)] = { ...(v as PhraseTranslationPayload) };
      }
    }
  }

  if (rawPhrase.meaning && typeof rawPhrase.meaning === "object") {
    for (const [k, val] of Object.entries(rawPhrase.meaning)) {
      if (typeof val !== "string" || !val.trim()) continue;
      const code = k === "greek" ? "el" : k === "english" ? "en" : normalizeLangCode(k);
      if (code) ensureLang(code).meaning = val.trim();
    }
  }

  const uEl = readInlineBilingualValue(rawPhrase.usage, "el");
  const uEn = readInlineBilingualValue(rawPhrase.usageEn, "en") || readInlineBilingualValue(rawPhrase.usage, "en");
  if (uEl) ensureLang("el").usage = uEl;
  if (uEn) ensureLang("en").usage = uEn;
  const hEl = readInlineBilingualValue(rawPhrase.memoryHook, "el");
  const hEn =
    readInlineBilingualValue(rawPhrase.memoryHookEn, "en") ||
    readInlineBilingualValue(rawPhrase.memoryHook, "en");
  if (hEl) ensureLang("el").memoryHook = hEl;
  if (hEn) ensureLang("en").memoryHook = hEn;

  if (Array.isArray(rawPhrase.examples)) {
    rawPhrase.examples.forEach((ex: Record<string, unknown>, idx: number) => {
      if (!ex || typeof ex !== "object") return;
      for (const [k, val] of Object.entries(ex)) {
        if (k === "de" || typeof val !== "string" || !val.trim()) continue;
        const code = k === "greek" ? "el" : k === "english" ? "en" : normalizeLangCode(k);
        if (!code) continue;
        const t = ensureLang(code);
        t.exampleTranslations = t.exampleTranslations || {};
        t.exampleTranslations[String(idx)] = val.trim();
      }
    });
  }

  return result;
}

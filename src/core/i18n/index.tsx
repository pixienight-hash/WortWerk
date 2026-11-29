import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { STORAGE_KEYS } from "@/core/storage";

export type AppLang = "el" | "en";

export const APP_LANG_STORAGE_KEY = STORAGE_KEYS.APP_LANG;

export interface AppLanguageContextValue {
  lang: AppLang;
  isEn: boolean;
  setLang: (next: AppLang) => void;
  t: (el: string, en: string) => string;
}

const DEFAULT_CONTEXT: AppLanguageContextValue = {
  lang: "el",
  isEn: false,
  setLang: () => {},
  t: (el: string) => el,
};

const AppLanguageContext = createContext<AppLanguageContextValue>(DEFAULT_CONTEXT);

function readInitialLang(): AppLang {
  if (typeof window === "undefined") return "el";
  try {
    const stored = window.localStorage.getItem(APP_LANG_STORAGE_KEY);
    if (stored === "en" || stored === "el") return stored;
  } catch {
    // Ignore storage read errors
  }
  return "el";
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => readInitialLang());

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(APP_LANG_STORAGE_KEY, next);
      } catch {
        // Ignore storage write errors
      }
    }
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const value = useMemo<AppLanguageContextValue>(
    () => ({
      lang,
      isEn: lang === "en",
      setLang,
      t: (el: string, en: string) => (lang === "en" ? en : el),
    }),
    [lang, setLang],
  );

  return <AppLanguageContext.Provider value={value}>{children}</AppLanguageContext.Provider>;
}

export function useAppLang(): AppLanguageContextValue {
  return useContext(AppLanguageContext);
}

const GREEK_SCRIPT_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;

export function hasGreekText(value: string | null | undefined): boolean {
  return typeof value === "string" && GREEK_SCRIPT_RE.test(value);
}

function pickLocalizedField(elRaw: string | undefined, enRaw: string | undefined, lang: AppLang): string {
  const el = elRaw?.trim() || "";
  const en = enRaw?.trim() || "";
  if (lang === "en") {
    if (en && !hasGreekText(en)) return en;
    // Allow non-Greek neutral/German grammatical notation in base field if *En is absent,
    // but NEVER silently display Greek explanations in English mode.
    if (!en && el && !hasGreekText(el)) return el;
    return "";
  }
  return el || en;
}

export interface WordLike {
  word?: string;
  cefr?: string;
  type?: string;
  usage?: string;
  usageEn?: string;
  memoryHook?: string;
  memoryHookEn?: string;
  etymology?: string;
  etymologyEn?: string;
  funFact?: string;
  funFactEn?: string;
  synonyms?: string[];
  antonyms?: string[];
  examples?: ExampleLike[];
  prefixFamily?: FamilyItemLike[];
  family?: {
    verbs?: FamilyItemLike[];
    nouns?: FamilyItemLike[];
    adjectives?: FamilyItemLike[];
  } | null;
  meaning?: {
    greek?: string[];
    english?: string[];
  };
}

export interface ExampleLike {
  de?: string | undefined;
  el?: string | undefined;
  en?: string | undefined;
}

export interface FamilyItemLike {
  word?: string | undefined;
  meaning?: string | undefined;
  meaningEn?: string | undefined;
}

export function wordPrimaryMeanings(word: WordLike | null | undefined, lang: AppLang): string[] {
  const greek = (word?.meaning?.greek || []).filter(Boolean);
  const english = (word?.meaning?.english || []).filter((m) => Boolean(m) && !hasGreekText(m));
  if (lang === "en") {
    return english;
  }
  return greek.length > 0 ? greek : (word?.meaning?.english || []).filter(Boolean);
}

export function wordSecondaryMeanings(word: WordLike | null | undefined, lang: AppLang): string[] {
  const greek = (word?.meaning?.greek || []).filter(Boolean);
  const english = (word?.meaning?.english || []).filter(Boolean);
  if (lang === "en") {
    // Do not display Greek translations by default when app language is English.
    return [];
  }
  return greek.length > 0 ? english : [];
}

export function wordUsage(word: WordLike | null | undefined, lang: AppLang): string {
  return pickLocalizedField(word?.usage, word?.usageEn, lang);
}

export function wordMemoryHook(word: WordLike | null | undefined, lang: AppLang): string {
  return pickLocalizedField(word?.memoryHook, word?.memoryHookEn, lang);
}

export function wordEtymology(word: WordLike | null | undefined, lang: AppLang): string {
  return pickLocalizedField(word?.etymology, word?.etymologyEn, lang);
}

export function wordFunFact(word: WordLike | null | undefined, lang: AppLang): string {
  return pickLocalizedField(word?.funFact, word?.funFactEn, lang);
}

export function exampleTranslation(ex: ExampleLike | null | undefined, lang: AppLang): string {
  return pickLocalizedField(ex?.el, ex?.en, lang);
}

export function familyItemMeaning(item: FamilyItemLike | null | undefined, lang: AppLang): string {
  return pickLocalizedField(item?.meaning, item?.meaningEn, lang);
}

export function wordTypeLabel(type: string | undefined, lang: AppLang): string {
  if (lang === "en") {
    const enMap: Record<string, string> = {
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
    return (type && enMap[type]) || type || "Word";
  }
  const deMap: Record<string, string> = {
    Nomen: "Nomen",
    Verb: "Verb",
    Adjektiv: "Adj.",
  };
  return (type && deMap[type]) || type || "Wort";
}

export const typeLabel = wordTypeLabel;

export interface SentenceMeaningLike {
  id?: string | undefined;
  sentence?: string | undefined;
  cefr?: string | undefined;
  usage?: string | undefined;
  usageEn?: string | undefined;
  memoryHook?: string | undefined;
  memoryHookEn?: string | undefined;
  examples?: ExampleLike[] | undefined;
  meaning?: {
    el?: string | undefined;
    en?: string | undefined;
  } | undefined;
}

export function sentencePrimaryMeaning(
  entry: SentenceMeaningLike | null | undefined,
  lang: AppLang,
): string {
  return pickLocalizedField(entry?.meaning?.el, entry?.meaning?.en, lang);
}

export function sentenceSecondaryMeaning(
  entry: SentenceMeaningLike | null | undefined,
  lang: AppLang,
): string {
  const el = entry?.meaning?.el?.trim() || "";
  const en = entry?.meaning?.en?.trim() || "";
  if (lang === "en") return "";
  return el && en ? en : "";
}

export function sentenceUsage(
  entry: SentenceMeaningLike | null | undefined,
  lang: AppLang,
): string {
  return pickLocalizedField(entry?.usage, entry?.usageEn, lang);
}

export function sentenceMemoryHook(
  entry: SentenceMeaningLike | null | undefined,
  lang: AppLang,
): string {
  return pickLocalizedField(entry?.memoryHook, entry?.memoryHookEn, lang);
}

export function localizeInlineNote(text: string, lang: AppLang): string {
  if (lang !== "en" || !text) return text;
  let out = text
    .replace(/\(ανάλογα με τα συμφραζόμενα\)/g, "(depending on context)")
    .replace(/\(σε αρνητικά συμφραζόμενα\)/g, "(in negative contexts)");
  // Strip trailing " – <Greek gloss>" annotations in English mode while preserving German term
  const dashMatch = out.match(/^(.+?)\s+[–—-]\s+(.+)$/);
  if (dashMatch && dashMatch[1] && dashMatch[2] && hasGreekText(dashMatch[2]) && !hasGreekText(dashMatch[1])) {
    out = dashMatch[1].trim();
  }
  return out;
}

export type WordEnglishMissingField =
  | "meaning.english"
  | "usageEn"
  | "memoryHookEn"
  | "etymologyEn"
  | "funFactEn"
  | "examples.en"
  | "prefixFamily.meaningEn"
  | "family.meaningEn"
  | "synonyms"
  | "antonyms";

export interface WordLocalizationAudit {
  word: string;
  cefr: string;
  missingFields: WordEnglishMissingField[];
  hasMissingTranslations: boolean;
}

export interface VocabLocalizationAuditSummary {
  totalWords: number;
  affectedWords: number;
  missingByField: Record<WordEnglishMissingField, number>;
  affectedByCefr: Record<string, number>;
  entries: WordLocalizationAudit[];
}

export function auditWordEnglishLocalization(
  word: WordLike | null | undefined,
): WordLocalizationAudit {
  const missing: WordEnglishMissingField[] = [];
  const label = String(word?.word || "");
  const cefr = String(word?.cefr || "unknown");

  const greekMeanings = (word?.meaning?.greek || []).filter(Boolean);
  const enMeanings = (word?.meaning?.english || []).filter((m) => Boolean(m) && !hasGreekText(m));
  if (greekMeanings.length > 0 && enMeanings.length === 0) {
    missing.push("meaning.english");
  }

  const checkPair = (
    elVal: string | undefined,
    enVal: string | undefined,
    field: WordEnglishMissingField,
  ) => {
    const el = elVal?.trim() || "";
    const en = enVal?.trim() || "";
    if (el && hasGreekText(el) && (!en || hasGreekText(en))) {
      missing.push(field);
    }
  };

  checkPair(word?.usage, word?.usageEn, "usageEn");
  checkPair(word?.memoryHook, word?.memoryHookEn, "memoryHookEn");
  checkPair(word?.etymology, word?.etymologyEn, "etymologyEn");
  checkPair(word?.funFact, word?.funFactEn, "funFactEn");

  if (
    Array.isArray(word?.examples) &&
    word.examples.some((ex) => {
      const el = ex?.el?.trim() || "";
      const en = ex?.en?.trim() || "";
      return Boolean(el && hasGreekText(el) && (!en || hasGreekText(en)));
    })
  ) {
    missing.push("examples.en");
  }

  if (
    Array.isArray(word?.prefixFamily) &&
    word.prefixFamily.some((pf) => {
      const el = pf?.meaning?.trim() || "";
      const en = pf?.meaningEn?.trim() || "";
      return Boolean(el && hasGreekText(el) && (!en || hasGreekText(en)));
    })
  ) {
    missing.push("prefixFamily.meaningEn");
  }

  if (word?.family && typeof word.family === "object") {
    const groups = [
      ...(Array.isArray(word.family.verbs) ? word.family.verbs : []),
      ...(Array.isArray(word.family.nouns) ? word.family.nouns : []),
      ...(Array.isArray(word.family.adjectives) ? word.family.adjectives : []),
    ];
    if (
      groups.some((it) => {
        const el = it?.meaning?.trim() || "";
        const en = it?.meaningEn?.trim() || "";
        return Boolean(el && hasGreekText(el) && (!en || hasGreekText(en)));
      })
    ) {
      missing.push("family.meaningEn");
    }
  }

  if (
    Array.isArray(word?.synonyms) &&
    word.synonyms.some((s) => hasGreekText(localizeInlineNote(String(s || ""), "en")))
  ) {
    missing.push("synonyms");
  }

  if (
    Array.isArray(word?.antonyms) &&
    word.antonyms.some((a) => hasGreekText(localizeInlineNote(String(a || ""), "en")))
  ) {
    missing.push("antonyms");
  }

  return {
    word: label,
    cefr,
    missingFields: missing,
    hasMissingTranslations: missing.length > 0,
  };
}

export function auditVocabEnglishLocalization(
  words: readonly WordLike[],
): VocabLocalizationAuditSummary {
  const missingByField: Record<WordEnglishMissingField, number> = {
    "meaning.english": 0,
    usageEn: 0,
    memoryHookEn: 0,
    etymologyEn: 0,
    funFactEn: 0,
    "examples.en": 0,
    "prefixFamily.meaningEn": 0,
    "family.meaningEn": 0,
    synonyms: 0,
    antonyms: 0,
  };
  const affectedByCefr: Record<string, number> = {};
  const entries: WordLocalizationAudit[] = [];

  for (const w of words) {
    const audit = auditWordEnglishLocalization(w);
    if (audit.hasMissingTranslations) {
      entries.push(audit);
      affectedByCefr[audit.cefr] = (affectedByCefr[audit.cefr] || 0) + 1;
      for (const f of audit.missingFields) {
        missingByField[f] += 1;
      }
    }
  }

  return {
    totalWords: words.length,
    affectedWords: entries.length,
    missingByField,
    affectedByCefr,
    entries,
  };
}

export type SentenceEnglishMissingField =
  | "meaning.en"
  | "usageEn"
  | "memoryHookEn"
  | "examples.en";

export interface SentenceLocalizationAudit {
  id: string;
  sentence: string;
  cefr: string;
  missingFields: SentenceEnglishMissingField[];
  hasMissingTranslations: boolean;
}

export function auditSentenceEnglishLocalization(
  entries: readonly SentenceMeaningLike[],
): {
  total: number;
  affected: number;
  missingByField: Record<SentenceEnglishMissingField, number>;
  items: SentenceLocalizationAudit[];
} {
  const missingByField: Record<SentenceEnglishMissingField, number> = {
    "meaning.en": 0,
    usageEn: 0,
    memoryHookEn: 0,
    "examples.en": 0,
  };
  const items: SentenceLocalizationAudit[] = [];

  for (const entry of entries) {
    const missing: SentenceEnglishMissingField[] = [];
    const elMeaning = entry?.meaning?.el?.trim() || "";
    const enMeaning = entry?.meaning?.en?.trim() || "";
    if (elMeaning && hasGreekText(elMeaning) && (!enMeaning || hasGreekText(enMeaning))) {
      missing.push("meaning.en");
    }
    const elUsage = entry?.usage?.trim() || "";
    const enUsage = entry?.usageEn?.trim() || "";
    if (elUsage && hasGreekText(elUsage) && (!enUsage || hasGreekText(enUsage))) {
      missing.push("usageEn");
    }
    const elHook = entry?.memoryHook?.trim() || "";
    const enHook = entry?.memoryHookEn?.trim() || "";
    if (elHook && hasGreekText(elHook) && (!enHook || hasGreekText(enHook))) {
      missing.push("memoryHookEn");
    }
    if (
      Array.isArray(entry?.examples) &&
      entry.examples.some((ex) => {
        const el = ex?.el?.trim() || "";
        const en = ex?.en?.trim() || "";
        return Boolean(el && hasGreekText(el) && (!en || hasGreekText(en)));
      })
    ) {
      missing.push("examples.en");
    }

    if (missing.length > 0) {
      items.push({
        id: String(entry?.id || ""),
        sentence: String(entry?.sentence || ""),
        cefr: String(entry?.cefr || "unknown"),
        missingFields: missing,
        hasMissingTranslations: true,
      });
      for (const f of missing) missingByField[f] += 1;
    }
  }

  return {
    total: entries.length,
    affected: items.length,
    missingByField,
    items,
  };
}

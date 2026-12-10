import { getLanguageDescriptor, normalizeLangCode } from "./registry";
import { getLanguageOverlay, getLoadedLanguagePack } from "./loader";
import {
  familyItemMeaning,
  hasGreekText,
  phraseExampleTranslation,
  prefixMeaning,
  sentenceMemoryHook,
  sentencePrimaryMeaning,
  sentenceUsage,
  wordEtymology,
  wordExampleTranslation,
  wordFamilyMemberMeaning,
  wordFunFact,
  wordMemoryHook,
  wordPrimaryMeanings,
  wordSynonymOrAntonymText,
  wordUsage,
  type SentenceMeaningLike,
  type WordLike,
} from "./resolvers";
import type { LanguageCompletenessReport } from "./types";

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

  const greekMeanings = wordPrimaryMeanings(word, "el");
  const enMeanings = wordPrimaryMeanings(word, "en").filter((m) => !hasGreekText(m));
  if (greekMeanings.length > 0 && enMeanings.length === 0) {
    missing.push("meaning.english");
  }

  const checkPair = (
    elVal: string,
    enVal: string,
    field: WordEnglishMissingField,
  ) => {
    const el = elVal.trim();
    const en = enVal.trim();
    if (el && hasGreekText(el) && (!en || hasGreekText(en))) {
      missing.push(field);
    }
  };

  checkPair(wordUsage(word, "el"), wordUsage(word, "en"), "usageEn");
  checkPair(wordMemoryHook(word, "el"), wordMemoryHook(word, "en"), "memoryHookEn");
  checkPair(wordEtymology(word, "el"), wordEtymology(word, "en"), "etymologyEn");
  checkPair(wordFunFact(word, "el"), wordFunFact(word, "en"), "funFactEn");

  if (
    Array.isArray(word?.examples) &&
    word.examples.some((ex, idx) => {
      const el = wordExampleTranslation(word, idx, ex, "el");
      const en = wordExampleTranslation(word, idx, ex, "en");
      return Boolean(el && hasGreekText(el) && (!en || hasGreekText(en)));
    })
  ) {
    missing.push("examples.en");
  }

  if (
    Array.isArray(word?.prefixFamily) &&
    word.prefixFamily.some((pf, idx) => {
      const el = wordFamilyMemberMeaning(word, pf, "el", "prefixFamily", idx);
      const en = wordFamilyMemberMeaning(word, pf, "en", "prefixFamily", idx);
      return Boolean(el && hasGreekText(el) && (!en || hasGreekText(en)));
    })
  ) {
    missing.push("prefixFamily.meaningEn");
  }

  if (word?.family && typeof word.family === "object") {
    let missingFam = false;
    for (const grp of ["verbs", "nouns", "adjectives"] as const) {
      const list = word.family[grp];
      if (!Array.isArray(list)) continue;
      if (
        list.some((it, idx) => {
          const el = wordFamilyMemberMeaning(word, it, "el", grp, idx);
          const en = wordFamilyMemberMeaning(word, it, "en", grp, idx);
          return Boolean(el && hasGreekText(el) && (!en || hasGreekText(en)));
        })
      ) {
        missingFam = true;
        break;
      }
    }
    if (missingFam) missing.push("family.meaningEn");
  }

  if (
    Array.isArray(word?.synonyms) &&
    word.synonyms.some((s, idx) =>
      hasGreekText(wordSynonymOrAntonymText(word, String(s || ""), idx, "synonyms", "en")),
    )
  ) {
    missing.push("synonyms");
  }

  if (
    Array.isArray(word?.antonyms) &&
    word.antonyms.some((a, idx) =>
      hasGreekText(wordSynonymOrAntonymText(word, String(a || ""), idx, "antonyms", "en")),
    )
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
    const elMeaning = sentencePrimaryMeaning(entry, "el");
    const enMeaning = sentencePrimaryMeaning(entry, "en");
    if (elMeaning && hasGreekText(elMeaning) && (!enMeaning || hasGreekText(enMeaning))) {
      missing.push("meaning.en");
    }
    const elUsage = sentenceUsage(entry, "el");
    const enUsage = sentenceUsage(entry, "en");
    if (elUsage && hasGreekText(elUsage) && (!enUsage || hasGreekText(enUsage))) {
      missing.push("usageEn");
    }
    const elHook = sentenceMemoryHook(entry, "el");
    const enHook = sentenceMemoryHook(entry, "en");
    if (elHook && hasGreekText(elHook) && (!enHook || hasGreekText(enHook))) {
      missing.push("memoryHookEn");
    }
    if (
      Array.isArray(entry?.examples) &&
      entry.examples.some((ex, idx) => {
        const el = phraseExampleTranslation(entry, idx, ex, "el");
        const en = phraseExampleTranslation(entry, idx, ex, "en");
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

/**
 * Dynamic translation completeness audit across vocab, phrases, prefixes, and UI keys
 * for any registered or custom language.
 */
export function auditLanguagePackCompleteness(
  lang: string,
  coreVocab: readonly WordLike[],
  corePhrases: readonly SentenceMeaningLike[],
  prefixKeys: readonly string[],
  referenceUiCount?: number,
): LanguageCompletenessReport {
  const code = normalizeLangCode(lang);
  const pack = getLoadedLanguagePack(code);
  const overlay = getLanguageOverlay(code);

  let vocabMeanings = 0;
  let vocabUsage = 0;
  let vocabMemoryHook = 0;
  let vocabEtymology = 0;
  let vocabFunFact = 0;
  let examplesTotal = 0;
  let examplesTranslated = 0;
  let prefixFamilyTotal = 0;
  let prefixFamilyTranslated = 0;
  let familyTotal = 0;
  let familyTranslated = 0;

  for (const w of coreVocab) {
    if (wordPrimaryMeanings(w, code).length > 0) vocabMeanings++;
    if (wordUsage(w, code)) vocabUsage++;
    if (wordMemoryHook(w, code)) vocabMemoryHook++;
    if (wordEtymology(w, code)) vocabEtymology++;
    if (wordFunFact(w, code)) vocabFunFact++;

    if (Array.isArray(w.examples)) {
      w.examples.forEach((ex, idx) => {
        examplesTotal++;
        if (wordExampleTranslation(w, idx, ex, code)) examplesTranslated++;
      });
    }

    if (Array.isArray(w.prefixFamily)) {
      w.prefixFamily.forEach((pf, idx) => {
        prefixFamilyTotal++;
        if (
          wordFamilyMemberMeaning(w, pf, code, "prefixFamily", idx) ||
          familyItemMeaning(pf, code)
        ) {
          prefixFamilyTranslated++;
        }
      });
    }

    if (w.family && typeof w.family === "object") {
      for (const grp of ["verbs", "nouns", "adjectives"] as const) {
        const list = w.family[grp];
        if (!Array.isArray(list)) continue;
        list.forEach((it, idx) => {
          familyTotal++;
          if (wordFamilyMemberMeaning(w, it, code, grp, idx) || familyItemMeaning(it, code)) {
            familyTranslated++;
          }
        });
      }
    }
  }

  let phraseMeaning = 0;
  let phraseUsage = 0;
  let phraseHook = 0;
  let phraseExTotal = 0;
  let phraseExTranslated = 0;

  for (const p of corePhrases) {
    if (sentencePrimaryMeaning(p, code)) phraseMeaning++;
    if (sentenceUsage(p, code)) phraseUsage++;
    if (sentenceMemoryHook(p, code)) phraseHook++;
    if (Array.isArray(p.examples)) {
      p.examples.forEach((ex, idx) => {
        phraseExTotal++;
        if (phraseExampleTranslation(p, idx, ex, code)) phraseExTranslated++;
      });
    }
  }

  let prefixesTranslated = 0;
  for (const key of prefixKeys) {
    const entry = prefixMeaning(key, code);
    if (entry && entry.meaning) prefixesTranslated++;
  }

  const mergedUi = { ...(pack?.ui || {}), ...(overlay?.ui || {}) };
  const uiKeysCount = Object.keys(mergedUi).filter((k) => Boolean(mergedUi[k]?.trim())).length;
  const elUiCount = referenceUiCount ?? Math.max(uiKeysCount, Object.keys(getLoadedLanguagePack("el")?.ui || {}).length, 1);

  const totalVocab = coreVocab.length;
  const totalPhrases = corePhrases.length;
  const totalPrefixes = prefixKeys.length;
  const desc = getLanguageDescriptor(code);
  const safeCode = desc?.code || code;

  return {
    lang: safeCode,
    totalVocab,
    vocabTranslated: vocabMeanings,
    vocabPct: totalVocab ? Math.round((vocabMeanings / totalVocab) * 100) : 100,
    vocabFields: {
      meanings: vocabMeanings,
      usage: vocabUsage,
      memoryHook: vocabMemoryHook,
      etymology: vocabEtymology,
      funFact: vocabFunFact,
      examplesTotal,
      examplesTranslated,
      prefixFamilyTotal,
      prefixFamilyTranslated,
      familyTotal,
      familyTranslated,
    },
    totalPhrases,
    phrasesTranslated: phraseMeaning,
    phrasesPct: totalPhrases ? Math.round((phraseMeaning / totalPhrases) * 100) : 100,
    phraseFields: {
      meaning: phraseMeaning,
      usage: phraseUsage,
      memoryHook: phraseHook,
      examplesTotal: phraseExTotal,
      examplesTranslated: phraseExTranslated,
    },
    totalPrefixes,
    prefixesTranslated,
    uiKeysCount,
    uiPct: elUiCount ? Math.min(100, Math.round((uiKeysCount / elUiCount) * 100)) : 100,
  };
}

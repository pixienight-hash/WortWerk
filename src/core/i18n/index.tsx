import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { STORAGE_KEYS } from "@/core/storage";
import {
  ensureLanguagePackLoaded,
  getLanguageEngineRevision,
  getLanguageOverlay,
  getLoadedLanguagePack,
  getRegisteredLanguages,
  getUiString,
  isLanguagePackLoaded,
  isRegisteredLanguage,
  normalizeLangCode,
  subscribeLanguageEngine,
  type LanguageDescriptor,
} from "@/core/language-engine";

export type AppLang = string;

export const APP_LANG_STORAGE_KEY = STORAGE_KEYS.APP_LANG;

export interface AppLanguageContextValue {
  lang: AppLang;
  isEn: boolean;
  isLoadingPack: boolean;
  packRevision: number;
  availableLanguages: LanguageDescriptor[];
  setLang: (next: AppLang) => void;
  t: (el: string, en: string, varsOrKey?: Record<string, string | number> | string) => string;
  tPack: (
    key: string,
    vars?: Record<string, string | number>,
    fallbackEl?: string,
    fallbackEn?: string,
  ) => string;
}

const DEFAULT_CONTEXT: AppLanguageContextValue = {
  lang: "el",
  isEn: false,
  isLoadingPack: false,
  packRevision: 0,
  availableLanguages: getRegisteredLanguages(),
  setLang: () => {},
  t: (el: string) => el,
  tPack: (key: string, _vars?: Record<string, string | number>, fallbackEl?: string) =>
    fallbackEl ?? key,
};

const AppLanguageContext = createContext<AppLanguageContextValue>(DEFAULT_CONTEXT);

function readInitialLang(): AppLang {
  if (typeof window === "undefined") return "el";
  try {
    const stored = window.localStorage.getItem(APP_LANG_STORAGE_KEY);
    if (stored) {
      const code = normalizeLangCode(stored);
      // Hydrate custom pack registry lazily by touching getLoadedLanguagePack before checking registry
      getLoadedLanguagePack(code);
      if (code && isRegisteredLanguage(code)) return code;
    }
  } catch {
    // Ignore storage read errors
  }
  return "el";
}

function interpolateVars(raw: string, vars?: Record<string, string | number>): string {
  if (!vars) return raw;
  let out = raw;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
  }
  return out;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => readInitialLang());
  const [packRevision, setPackRevision] = useState<number>(() => getLanguageEngineRevision());
  const [isLoadingPack, setIsLoadingPack] = useState<boolean>(
    () => !isLanguagePackLoaded(readInitialLang()),
  );

  useEffect(() => {
    return subscribeLanguageEngine(() => {
      setPackRevision(getLanguageEngineRevision());
    });
  }, []);

  useEffect(() => {
    let active = true;
    if (isLanguagePackLoaded(lang)) {
      setIsLoadingPack(false);
    } else {
      setIsLoadingPack(true);
      void ensureLanguagePackLoaded(lang).finally(() => {
        if (active) setIsLoadingPack(false);
      });
    }
    return () => {
      active = false;
    };
  }, [lang, packRevision]);

  const setLang = useCallback((next: AppLang) => {
    const code = normalizeLangCode(next) || "el";
    setLangState(code);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(APP_LANG_STORAGE_KEY, code);
      } catch {
        // Ignore storage write errors
      }
    }
    void ensureLanguagePackLoaded(code);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const availableLanguages = useMemo(() => {
    // Recompute when packRevision bumps (e.g. a new custom pack was imported dynamically)
    void packRevision;
    return getRegisteredLanguages();
  }, [packRevision]);

  const value = useMemo<AppLanguageContextValue>(() => {
    const tPack = (
      key: string,
      vars?: Record<string, string | number>,
      fallbackEl?: string,
      fallbackEn?: string,
    ): string => {
      const ovVal = getLanguageOverlay(lang)?.ui?.[key];
      const pkVal = getLoadedLanguagePack(lang)?.ui?.[key];
      if (ovVal !== undefined) return interpolateVars(ovVal, vars);
      if (pkVal !== undefined) return interpolateVars(pkVal, vars);
      const fb = lang === "el" ? (fallbackEl ?? fallbackEn ?? key) : (fallbackEn ?? fallbackEl ?? key);
      return interpolateVars(fb, vars);
    };

    const t = (
      el: string,
      en: string,
      varsOrKey?: Record<string, string | number> | string,
    ): string => {
      if (typeof varsOrKey === "string") {
        return getUiString(varsOrKey, lang, undefined, lang === "en" ? en : el);
      }
      if (lang === "en") return interpolateVars(en, varsOrKey);
      if (lang === "el") return interpolateVars(el, varsOrKey);
      // Future custom language packs can supply UI strings by explicit `ui[en]` or `ui[el]`
      const uiMap = {
        ...(getLoadedLanguagePack(lang)?.ui || {}),
        ...(getLanguageOverlay(lang)?.ui || {}),
      };
      const hit = uiMap[en] ?? uiMap[el];
      return interpolateVars(hit ?? en, varsOrKey);
    };

    return {
      lang,
      isEn: lang === "en",
      isLoadingPack,
      packRevision,
      availableLanguages,
      setLang,
      t,
      tPack,
    };
  }, [lang, isLoadingPack, packRevision, availableLanguages, setLang]);

  return <AppLanguageContext.Provider value={value}>{children}</AppLanguageContext.Provider>;
}

export function useAppLang(): AppLanguageContextValue {
  return useContext(AppLanguageContext);
}

// Re-export all Central Language Engine resolvers & audit helpers for backward compatibility
export {
  hasGreekText,
  wordPrimaryMeanings,
  wordSecondaryMeanings,
  wordUsage,
  wordMemoryHook,
  wordEtymology,
  wordFunFact,
  wordExampleTranslation,
  exampleTranslation,
  wordFamilyMemberMeaning,
  familyItemMeaning,
  wordSynonymOrAntonymText,
  wordTypeLabel,
  typeLabel,
  phraseTypeLabel,
  prefixMeaning,
  prefixMeaningTable,
  getUiString,
  sentencePrimaryMeaning,
  sentenceSecondaryMeaning,
  sentenceUsage,
  sentenceMemoryHook,
  phraseExampleTranslation,
  localizeInlineNote,
  composeWordWithPacks,
  composePhraseWithPacks,
  extractWordTranslationsByLang,
  extractPhraseTranslationsByLang,
  auditWordEnglishLocalization,
  auditVocabEnglishLocalization,
  auditSentenceEnglishLocalization,
  auditLanguagePackCompleteness,
  type WordLike,
  type ExampleLike,
  type FamilyItemLike,
  type SentenceMeaningLike,
  type WordEnglishMissingField,
  type WordLocalizationAudit,
  type VocabLocalizationAuditSummary,
  type SentenceEnglishMissingField,
  type SentenceLocalizationAudit,
} from "@/core/language-engine";

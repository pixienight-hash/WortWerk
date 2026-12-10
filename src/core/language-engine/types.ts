// Central Language Engine contracts & Language Pack schemas for WortWerk.

export const LANGUAGE_PACK_FORMAT = "wortwerk-language-pack" as const;
export const LANGUAGE_PACK_SCHEMA_VERSION = 1 as const;

export interface WordTranslationPayload {
  meanings?: string[] | undefined;
  usage?: string | undefined;
  memoryHook?: string | undefined;
  etymology?: string | undefined;
  funFact?: string | undefined;
  exampleTranslations?: Record<string, string> | undefined;
  prefixFamilyMeanings?: Record<string, string> | undefined;
  familyMeanings?: {
    verbs?: Record<string, string> | undefined;
    nouns?: Record<string, string> | undefined;
    adjectives?: Record<string, string> | undefined;
  } | undefined;
  synonymNotes?: Record<string, string> | undefined;
  antonymNotes?: Record<string, string> | undefined;
}

export interface PhraseTranslationPayload {
  meaning?: string | undefined;
  usage?: string | undefined;
  memoryHook?: string | undefined;
  exampleTranslations?: Record<string, string> | undefined;
}

export interface PrefixTranslationPayload {
  label: string;
  meaning: string;
}

export interface LanguagePackV1 {
  format: typeof LANGUAGE_PACK_FORMAT;
  schemaVersion: typeof LANGUAGE_PACK_SCHEMA_VERSION;
  lang: string;
  nativeName: string;
  shortLabel: string;
  version?: string | undefined;
  updatedAt?: string | undefined;
  wordTypes: Record<string, string>;
  phraseTypes: Record<string, string>;
  prefixes: Record<string, PrefixTranslationPayload>;
  ui: Record<string, string>;
  vocab: Record<string, WordTranslationPayload>;
  phrases: Record<string, PhraseTranslationPayload>;
}

export interface LanguageDescriptor {
  code: string;
  nativeName: string;
  shortLabel: string;
  builtin: boolean;
  load?: (() => Promise<LanguagePackV1>) | undefined;
}

export interface LanguageCompletenessReport {
  lang: string;
  totalVocab: number;
  vocabTranslated: number;
  vocabPct: number;
  vocabFields: {
    meanings: number;
    usage: number;
    memoryHook: number;
    etymology: number;
    funFact: number;
    examplesTotal: number;
    examplesTranslated: number;
    prefixFamilyTotal: number;
    prefixFamilyTranslated: number;
    familyTotal: number;
    familyTranslated: number;
  };
  totalPhrases: number;
  phrasesTranslated: number;
  phrasesPct: number;
  phraseFields: {
    meaning: number;
    usage: number;
    memoryHook: number;
    examplesTotal: number;
    examplesTranslated: number;
  };
  totalPrefixes: number;
  prefixesTranslated: number;
  uiKeysCount: number;
  uiPct: number;
}

export interface PackValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  pack?: LanguagePackV1 | undefined;
  stats: {
    lang: string;
    vocabEntries: number;
    matchedVocabIds: number;
    unknownVocabIds: string[];
    phraseEntries: number;
    matchedPhraseIds: number;
    unknownPhraseIds: string[];
    prefixesCount: number;
    uiKeysCount: number;
  };
}

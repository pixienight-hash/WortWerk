// Shared phrase/sentence/expression data models, partition constants, and non-destructive localStorage adapter.
// Preserves 100% compatibility with existing `wortwerk-sentences-list` and `wortwerk-sentences-meta` keys.
import {
  extractPhraseTranslationsByLang,
  type LanguagePackV1,
  type PhraseTranslationPayload,
} from "@/core/language-engine";

export type SentenceType =
  | "everyday_expression"
  | "polite_request"
  | "polite_question"
  | "idiom"
  | "fixed_expression"
  | "sentence"
  | "sentence_pattern"
  | "professional_expression";

export type ExpressionType =
  | "everyday_expression"
  | "idiom"
  | "fixed_expression"
  | "professional_expression";

export type SentenceOnlyType =
  | "sentence"
  | "sentence_pattern"
  | "polite_request"
  | "polite_question";

export type SentenceCefr = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export type SentenceMasteryStatus = "new" | "learning" | "consolidating" | "mastered" | "retained";

export type SentenceExerciseMode =
  | "bedeutung"
  | "erinnern"
  | "lueckentext"
  | "situation"
  | "schreiben"
  | "flashcard";

export type SentenceAnswerVerdict = "exact" | "typo" | "wrong";

export interface SentenceExample {
  de: string;
  el?: string | undefined;
  en?: string | undefined;
  [lang: string]: string | undefined;
}

export interface SentenceMeaning {
  el: string;
  en: string;
  [lang: string]: string | undefined;
}

export interface SentenceEvidence {
  id: string;
  mode: SentenceExerciseMode;
  timestamp: number;
  correct: boolean;
  exact: boolean;
  verdict: SentenceAnswerVerdict;
  hintUsed: boolean;
  promptKey: string;
}

export interface SentenceLearning {
  status: SentenceMasteryStatus;
  timesSeen: number;
  timesCorrect: number;
  confidence: number;
  nextReview: number | null;
  lastReviewed?: number | null | undefined;
}

export interface SentenceEntry {
  id: string;
  sentence: string;
  type: SentenceType;
  cefr: SentenceCefr;
  meaning: SentenceMeaning;
  usage: string;
  usageEn?: string | undefined;
  context: string;
  grammar: string;
  structure: string;
  examples: SentenceExample[];
  alternatives: string[];
  synonyms: string[];
  memoryHook: string;
  memoryHookEn?: string | undefined;
  tags: string[];
  translations?: Record<string, {
    meaning?: string | undefined;
    usage?: string | undefined;
    memoryHook?: string | undefined;
    exampleTranslations?: Record<string, string> | undefined;
  }> | undefined;
  learning: SentenceLearning;
  evidence: SentenceEvidence[];
  dateAdded: string;
}

export interface SentenceDailyLogEntry {
  attempts: number;
  correct: number;
  uniqueIds: string[];
}

export interface SentenceMeta {
  streak: number;
  lastDate: string;
  dailyLog: Record<string, SentenceDailyLogEntry>;
  deletedKeys: string[];
}

export interface SentenceImportReviewRow {
  entry: SentenceEntry;
  isDuplicate: boolean;
  duplicateSource: "existing" | "batch" | null;
  duplicateMatch: SentenceEntry | null;
  action: "add" | "skip" | "replace";
}

export interface SentenceDiffToken {
  expected: string;
  actual: string;
  status: "match" | "typo" | "wrong" | "missing" | "extra";
}

export interface SentenceEvalResult {
  verdict: SentenceAnswerVerdict;
  correct: boolean;
  exact: boolean;
  matchedAlternative: string | null;
  feedback: string;
  wordDiff: SentenceDiffToken[];
}

export interface SentenceMasteryReport {
  status: SentenceMasteryStatus;
  activeSuccesses: number;
  writtenRecalls: number;
  activeModesCount: number;
  activeDaysCount: number;
  delayedSteps: number;
  masteryTimestamp: number | null;
  hasRetentionProof: boolean;
  requirements: {
    activeSuccesses: boolean;
    writtenRecall: boolean;
    twoActiveModes: boolean;
    delayedChain: boolean;
    noRecentFailure: boolean;
    retainedCheck: boolean;
  };
}

export interface SentenceScheduleState {
  stage: "learning" | "delay_1" | "delay_2" | "retention" | "maintained";
  inWindow: boolean;
  daysUntilDue: number;
  daysLeftInWindow: number | null;
  targetDays: number;
}

export interface SentenceStatsSummary {
  total: number;
  byStatus: Record<SentenceMasteryStatus, number>;
  reviewedCount: number;
  dueCount: number;
  totalAttempts: number;
  totalCorrect: number;
  successRate: number | null;
  todayAttempts: number;
  todayCorrect: number;
  todayUnique: number;
  todayAccuracy: number | null;
  streak: number;
  byCefr: Record<SentenceCefr, { total: number; mastered: number }>;
  byType: Record<SentenceType, number>;
}

export interface SentenceQuestionOption {
  id: string;
  label: string;
  sublabel?: string | undefined;
  isCorrect: boolean;
}

export interface SentenceClozeBlank {
  index: number;
  answer: string;
  prefix: string;
  suffix: string;
}

export interface SentencePracticeQuestion {
  key: string;
  mode: Exclude<SentenceExerciseMode, "flashcard">;
  entry: SentenceEntry;
  promptLanguage?: string | undefined;
  options?: SentenceQuestionOption[] | undefined;
  clozeTokens?: Array<{ text: string; blankIndex: number | null }> | undefined;
  blanks?: SentenceClozeBlank[] | undefined;
  situationPrompt?: {
    context: string;
    usage: string;
    meaningCue: string;
  } | undefined;
}

export const SENTENCES_STORAGE_KEY = "wortwerk-sentences-list";
export const SENTENCES_META_KEY = "wortwerk-sentences-meta";
export const PHRASES_MULTILINGUAL_MIGRATED_KEY = "wortwerk-phrases-migrated-v1";
export const SENTENCE_DAY_MS = 24 * 60 * 60 * 1000;

export const SENTENCE_TYPES: readonly SentenceType[] = [
  "everyday_expression",
  "polite_request",
  "polite_question",
  "idiom",
  "fixed_expression",
  "sentence",
  "sentence_pattern",
  "professional_expression",
] as const;

export const SENTENCE_ONLY_TYPES: readonly SentenceOnlyType[] = [
  "sentence",
  "sentence_pattern",
  "polite_request",
  "polite_question",
] as const;

export const EXPRESSION_ONLY_TYPES: readonly ExpressionType[] = [
  "everyday_expression",
  "idiom",
  "fixed_expression",
  "professional_expression",
] as const;

const EXPRESSION_TYPE_SET = new Set<string>(EXPRESSION_ONLY_TYPES);
const SENTENCE_ONLY_TYPE_SET = new Set<string>(SENTENCE_ONLY_TYPES);

export function isExpressionType(type: SentenceType | string): type is ExpressionType {
  return EXPRESSION_TYPE_SET.has(type);
}

export function isSentenceOnlyType(type: SentenceType | string): type is SentenceOnlyType {
  return SENTENCE_ONLY_TYPE_SET.has(type);
}

export function isExpressionEntry(entry: Pick<SentenceEntry, "type">): boolean {
  return isExpressionType(entry.type);
}

export function isSentenceOnlyEntry(entry: Pick<SentenceEntry, "type">): boolean {
  return isSentenceOnlyType(entry.type);
}

export const SENTENCE_CEFR_LEVELS: readonly SentenceCefr[] = [
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
] as const;

export const SENTENCE_TYPE_LABELS: Record<
  SentenceType,
  { de: string; el: string; en: string; color: string; bg: string }
> = {
  everyday_expression: {
    de: "Alltagsausdruck",
    el: "Καθημερινή έκφραση",
    en: "Everyday expression",
    color: "#2F5E45",
    bg: "rgba(47,94,69,0.13)",
  },
  polite_request: {
    de: "Höfliche Bitte",
    el: "Ευγενικό αίτημα",
    en: "Polite request",
    color: "#2A4B6C",
    bg: "rgba(42,75,108,0.13)",
  },
  polite_question: {
    de: "Höfliche Frage",
    el: "Ευγενική ερώτηση",
    en: "Polite question",
    color: "#3B5F7A",
    bg: "rgba(59,95,122,0.13)",
  },
  idiom: {
    de: "Redewendung",
    el: "Ιδιωματισμός",
    en: "Idiom",
    color: "#A63428",
    bg: "rgba(166,52,40,0.13)",
  },
  fixed_expression: {
    de: "Feste Wendung",
    el: "Σταθερή έκφραση",
    en: "Fixed expression",
    color: "#9A6B2F",
    bg: "rgba(154,107,47,0.16)",
  },
  sentence: {
    de: "Satz",
    el: "Πρόταση",
    en: "Sentence",
    color: "#5C5149",
    bg: "rgba(92,81,73,0.13)",
  },
  sentence_pattern: {
    de: "Satzmuster",
    el: "Μοτίβο πρότασης",
    en: "Sentence pattern",
    color: "#6E242B",
    bg: "rgba(110,36,43,0.12)",
  },
  professional_expression: {
    de: "Beruf & Formell",
    el: "Επαγγελματική έκφραση",
    en: "Professional expression",
    color: "#2A4B6C",
    bg: "rgba(42,75,108,0.13)",
  },
};

export const SENTENCE_STATUS_LABELS: Record<
  SentenceMasteryStatus,
  { label: string; de: string; color: string; bg: string }
> = {
  new: { label: "New", de: "Neu", color: "#5C5149", bg: "rgba(92,81,73,0.13)" },
  learning: { label: "Learning", de: "Lernend", color: "#9A6B2F", bg: "rgba(154,107,47,0.16)" },
  consolidating: {
    label: "Consolidating",
    de: "Festigend",
    color: "#2A4B6C",
    bg: "rgba(42,75,108,0.14)",
  },
  mastered: { label: "Mastered", de: "Beherrscht", color: "#2F5E45", bg: "rgba(47,94,69,0.14)" },
  retained: { label: "Retained", de: "Verankert", color: "#6E242B", bg: "rgba(110,36,43,0.14)" },
};

export const DEFAULT_SENTENCE_META: SentenceMeta = {
  streak: 0,
  lastDate: "",
  dailyLog: {},
  deletedKeys: [],
};

export function readPhraseStorageItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePhraseStorageItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota errors
  }
}

export function readStoredPhraseMeta(): SentenceMeta {
  const rawMeta = readPhraseStorageItem(SENTENCES_META_KEY);
  if (!rawMeta) return { ...DEFAULT_SENTENCE_META };
  try {
    const parsed = JSON.parse(rawMeta) as Partial<SentenceMeta>;
    return {
      streak: typeof parsed.streak === "number" ? parsed.streak : 0,
      lastDate: typeof parsed.lastDate === "string" ? parsed.lastDate : "",
      dailyLog: parsed.dailyLog && typeof parsed.dailyLog === "object" ? parsed.dailyLog : {},
      deletedKeys: Array.isArray(parsed.deletedKeys) ? parsed.deletedKeys : [],
    };
  } catch {
    return { ...DEFAULT_SENTENCE_META };
  }
}

export function readStoredPhraseList(): SentenceEntry[] | null {
  const raw = readPhraseStorageItem(SENTENCES_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SentenceEntry[]) : null;
  } catch {
    return null;
  }
}

export function writeStoredPhraseList(entries: readonly SentenceEntry[]): void {
  writePhraseStorageItem(SENTENCES_STORAGE_KEY, JSON.stringify(entries));
}

export function writeStoredPhraseMeta(meta: SentenceMeta): void {
  writePhraseStorageItem(SENTENCES_META_KEY, JSON.stringify(meta));
}

export function speakGerman(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "de-DE";
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors in unsupported environments
  }
}

export function phraseHasInlineTranslations(entry: SentenceEntry): boolean {
  if (!entry || typeof entry !== "object") return false;
  if (entry.meaning?.el || entry.meaning?.en) return true;
  if (entry.usage || entry.usageEn || entry.memoryHook || entry.memoryHookEn) return true;
  if (entry.translations && Object.keys(entry.translations).length > 0) return true;
  if (
    Array.isArray(entry.examples) &&
    entry.examples.some((ex) => Boolean(ex && (ex.el || ex.en)))
  ) {
    return true;
  }
  return false;
}

export function stripPhraseTranslations(entry: SentenceEntry): SentenceEntry {
  if (!entry || typeof entry !== "object") return entry;
  const {
    usageEn: _uEn,
    memoryHookEn: _mEn,
    translations: _tr,
    ...rest
  } = entry;
  return {
    ...rest,
    meaning: { el: "", en: "" },
    usage: "",
    memoryHook: "",
    examples: Array.isArray(entry.examples)
      ? entry.examples.map((ex) => ({ de: ex.de }))
      : [],
  };
}

function diffPhrasePayloadAgainstPack(
  incoming: PhraseTranslationPayload,
  packEntry: PhraseTranslationPayload | undefined,
): PhraseTranslationPayload | null {
  if (!packEntry) return incoming;
  const diff: PhraseTranslationPayload = {};
  if (incoming.meaning && incoming.meaning !== (packEntry.meaning || "")) {
    diff.meaning = incoming.meaning;
  }
  if (incoming.usage && incoming.usage !== (packEntry.usage || "")) {
    diff.usage = incoming.usage;
  }
  if (incoming.memoryHook && incoming.memoryHook !== (packEntry.memoryHook || "")) {
    diff.memoryHook = incoming.memoryHook;
  }
  if (incoming.exampleTranslations) {
    const exDiff: Record<string, string> = {};
    for (const [k, v] of Object.entries(incoming.exampleTranslations)) {
      if (v && v !== (packEntry.exampleTranslations?.[k] || "")) exDiff[k] = v;
    }
    if (Object.keys(exDiff).length) diff.exampleTranslations = exDiff;
  }
  return Object.keys(diff).length ? diff : null;
}

export function migrateStoredPhrasesToMultilingual(
  phrases: SentenceEntry[],
  coreSeed: readonly { id?: string }[],
  packsByLang: Record<string, Partial<LanguagePackV1> | null | undefined>,
): {
  phrases: SentenceEntry[];
  overlayUpdates: Record<string, Record<string, PhraseTranslationPayload>>;
  changed: boolean;
} {
  const coreIds = new Set(coreSeed.map((p) => String(p.id || "")).filter(Boolean));
  const overlayUpdates: Record<string, Record<string, PhraseTranslationPayload>> = {};
  let changed = false;

  const nextPhrases = phrases.map((entry) => {
    const extracted = extractPhraseTranslationsByLang(entry);
    const id = String(entry.id || "");
    const isCore = coreIds.has(id);

    for (const [lang, payload] of Object.entries(extracted)) {
      const packEntry = isCore ? packsByLang[lang]?.phrases?.[id] : undefined;
      const delta = diffPhrasePayloadAgainstPack(payload, packEntry);
      if (delta && id) {
        overlayUpdates[lang] = overlayUpdates[lang] || {};
        overlayUpdates[lang]![id] = delta;
      }
    }

    const stripped = stripPhraseTranslations(entry);
    if (JSON.stringify(stripped) !== JSON.stringify(entry)) {
      changed = true;
    }
    return stripped;
  });

  return { phrases: nextPhrases, overlayUpdates, changed };
}


// Shared phrase/sentence/expression data models, partition constants, and non-destructive localStorage adapter.
// Preserves 100% compatibility with existing `wortwerk-sentences-list` and `wortwerk-sentences-meta` keys.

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
}

export interface SentenceMeaning {
  el: string;
  en: string;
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
  promptLanguage?: "el" | "en" | undefined;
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
    color: "#2B6E47",
    bg: "rgba(43,110,71,0.13)",
  },
  polite_request: {
    de: "Höfliche Bitte",
    el: "Ευγενικό αίτημα",
    en: "Polite request",
    color: "#246E62",
    bg: "rgba(36,110,98,0.13)",
  },
  polite_question: {
    de: "Höfliche Frage",
    el: "Ευγενική ερώτηση",
    en: "Polite question",
    color: "#2A627D",
    bg: "rgba(42,98,125,0.13)",
  },
  idiom: {
    de: "Redewendung",
    el: "Ιδιωματισμός",
    en: "Idiom",
    color: "#9B411E",
    bg: "rgba(155,65,30,0.13)",
  },
  fixed_expression: {
    de: "Feste Wendung",
    el: "Σταθερή έκφραση",
    en: "Fixed expression",
    color: "#8A5B1A",
    bg: "rgba(203,145,70,0.18)",
  },
  sentence: {
    de: "Satz",
    el: "Πρόταση",
    en: "Sentence",
    color: "#4A5663",
    bg: "rgba(74,86,99,0.13)",
  },
  sentence_pattern: {
    de: "Satzmuster",
    el: "Μοτίβο πρότασης",
    en: "Sentence pattern",
    color: "#5A4999",
    bg: "rgba(90,73,153,0.13)",
  },
  professional_expression: {
    de: "Beruf & Formell",
    el: "Επαγγελματική έκφραση",
    en: "Professional expression",
    color: "#244D6B",
    bg: "rgba(36,77,107,0.13)",
  },
};

export const SENTENCE_STATUS_LABELS: Record<
  SentenceMasteryStatus,
  { label: string; de: string; color: string; bg: string }
> = {
  new: { label: "New", de: "Neu", color: "#57524A", bg: "rgba(87,82,74,0.13)" },
  learning: { label: "Learning", de: "Lernend", color: "#8A5B1A", bg: "rgba(203,145,70,0.18)" },
  consolidating: {
    label: "Consolidating",
    de: "Festigend",
    color: "#246E62",
    bg: "rgba(36,110,98,0.14)",
  },
  mastered: { label: "Mastered", de: "Beherrscht", color: "#2B6E47", bg: "rgba(43,110,71,0.14)" },
  retained: { label: "Retained", de: "Verankert", color: "#5A4999", bg: "rgba(90,73,153,0.14)" },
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

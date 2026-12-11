import { DAY } from "@/core/types";

export const MASTERY_MIN_CONTEXTS = 3;
export const MASTERY_MIN_SUCCESSES = 3;
export const MASTERY_MIN_ACTIVITIES = 3;
export const MASTERY_MIN_ACTIVE_ACTIVITIES = 2;
export const MASTERY_MIN_DAYS = 3;
export const MASTERY_DELAYED_WINDOWS: readonly [number, number][] = [
  [2, Number.POSITIVE_INFINITY],
  [5, Number.POSITIVE_INFINITY],
];
export const MASTERY_LONG_GAP_DAYS = 14;
export const MASTERY_RETAINED_DAYS = 20;

export const MASTERY_TARGET_STEP_DAYS: readonly number[] = [3, 7];
export const MASTERY_RETENTION_CHECK_DAYS: readonly number[] = [3, 14, 20, 30];
export const MASTERY_RETENTION_TARGET_DAYS = 21;
export const MASTERY_RETAINED_MAINTENANCE_DAYS = 30;

// Scheduling stages (confidence 0-5) -> days until next review: 1, 3, 7, 10, 15, then 30d maintenance
export const STAGE_DAYS = [1, 3, 7, 10, 15, 30] as const;
export const INTERVALS = STAGE_DAYS.map((d) => d * DAY);
export const MASTERED_STAGE = STAGE_DAYS.length - 1;
export const MAINTENANCE_MIN_GAP = 20 * DAY;

export const TODAY_WORD_PASS_TARGET = 2;

export const PREVIOUSLY_KNOWN_STATUS = "previously_known" as const;
export const ACQUIRED_STATUS = "acquired" as const;
export const PREVIOUSLY_KNOWN_TEST_RATIO = 0.1;
export const PREVIOUSLY_KNOWN_DEMOTE_THRESHOLD = 2;

export type WordAcquisitionState =
  | "retained"
  | "mastered"
  | "acquired"
  | "previously_known"
  | "recognized"
  | "learning"
  | "new";

export interface OverallVocabProgress {
  total: number;
  mastered: number;
  known: number;
  recognized: number;
  learning: number;
  covered: number;
  effectivePoints: number;
  pct: number;
}

export type MasteryLevel =
  | "New"
  | "Learning"
  | "Consolidating"
  | "Provisionally mastered"
  | "Retained";

export interface MasteryRequirements {
  contexts: boolean;
  successes: boolean;
  activities: boolean;
  days: boolean;
  typed: boolean;
  novel: boolean;
  delayed: boolean;
  review: boolean;
}

export interface MasteryTriadState {
  flashcard: boolean;
  mc: boolean;
  typed: boolean;
  postMasteryChecks: number;
  weakened: boolean;
}

export interface MasteryReport {
  level: MasteryLevel;
  mastered: boolean;
  contexts: number;
  activeContexts: number;
  successes: number;
  activities: number;
  days: number;
  delayed: number;
  typed: boolean;
  novel: boolean;
  failed: boolean;
  requirements: MasteryRequirements;
  triad: MasteryTriadState;
}

export type MasteryScheduleStage =
  | "needs_active"
  | "awaiting_step_1"
  | "awaiting_step_2"
  | "awaiting_step_3"
  | "needs_criteria"
  | "awaiting_retention"
  | "retention_ready"
  | "retained";

export interface MasteryScheduleState {
  stage: MasteryScheduleStage;
  inWindow: boolean;
  daysLeftInWindow: number | null;
  elapsedInWindow?: number | undefined;
  recommendedDays: number;
  chainStep: number;
}

export interface TodayWordStatus {
  attempts: number;
  pct: number;
  cleanPasses: number;
  activePasses: number;
  streak: number;
  target: number;
}

export interface WordHistorySummary {
  totalAttempts: number;
  recordedAttempts: number;
  scoredAttempts: number;
  correctAnswers: number;
  distinctEncounters: number;
  activeContexts: number;
  successfulUses: number;
  totalSuccessfulUses: number;
  knowledgeState: WordAcquisitionState;
  lastReviewed: number | null;
}

export const WORD_MASTERY_STAGES = [
  "new",
  "introduced",
  "recognition",
  "recall",
  "production",
  "mastered",
] as const;

export type WordMasteryStage = (typeof WORD_MASTERY_STAGES)[number];

export interface WordSixStageBreakdown {
  new: number;
  introduced: number;
  recognition: number;
  recall: number;
  production: number;
  mastered: number;
  knownExternal: number;
  total: number;
}

export const DIAGNOSTIC_DIMENSIONS = [
  "meaningRecognition",
  "meaningRecall",
  "article",
  "spelling",
  "grammarSyntax",
  "semanticUse",
] as const;

export type DiagnosticDimensionKey = (typeof DIAGNOSTIC_DIMENSIONS)[number];

export interface DiagnosticDimensionMetric {
  key: DiagnosticDimensionKey;
  attempts: number;
  correct: number;
  accuracyPct: number | null;
}

export const FLASHCARD_RATING_CODES = {
  DONT_KNOW: "dont_know",
  MODERATE: "moderate",
  WELL: "well",
  PERFECT: "perfect",
} as const;

export type FlashcardRatingCode =
  (typeof FLASHCARD_RATING_CODES)[keyof typeof FLASHCARD_RATING_CODES];

export interface ApplyAnswerOptions {
  mode?: string | undefined;
  timestamp?: number | undefined;
  neutral?: boolean | undefined;
  status?: string | undefined;
  reason?: string | undefined;
  exact?: boolean | undefined;
  typed?: boolean | undefined;
  hintUsed?: boolean | undefined;
  articleCorrect?: boolean | undefined;
  responseTime?: number | null | undefined;
  sessionId?: string | undefined;
  selfRating?: string | null | undefined;
  newContext?: boolean | undefined;
  verified?: boolean | undefined;
  contextId?: string | undefined;
  context?: string | undefined;
  prompt?: string | undefined;
  answer?: string | undefined;
  id?: string | undefined;
}

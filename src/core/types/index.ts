// Shared TypeScript models, types, and foundational constants for WortWerk Core.
// Legacy vocabulary records retain flexible fields for 100% localStorage compatibility.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Word = any;

export const MAX_JSON_BYTES = 10 * 1024 * 1024;
export const MAX_WORDS = 10000;
export const DAY = 24 * 60 * 60 * 1000;

export const CONFIDENCE_COLORS = [
  "#A63428",
  "#B85A3A",
  "#B88635",
  "#9A6B2F",
  "#587A4F",
  "#2F5E45",
] as const;

export type PracticeScope = "all" | "b1" | "b2";
export type DailyPlanStepId = "reviews" | "newWords" | "masteryBoost";
export type PracticeGame = "flashcard" | "mc" | "fill" | "context" | "recall";
export const ALL_PRACTICE_GAMES: readonly PracticeGame[] = [
  "flashcard",
  "mc",
  "fill",
  "context",
  "recall",
];

export type PracticeQuestion = {
  word: Word;
  type: PracticeGame;
  newContext?: boolean;
  context?: string;
  helpUsed?: boolean;
  explicitArticlePractice?: boolean;
  expectedCase?: "nominativ" | "akkusativ" | "dativ" | "genitiv";
};

export type TypedDiagnosis = {
  status: "empty" | "exact" | "near" | "article" | "synonym" | "wrong";
  note?: "article";
  reason?:
    | "umlaut"
    | "eszett"
    | "typo"
    | "article_missing"
    | "article_wrong"
    | "lemma"
    | "synonym";
  article?: string;
  inputArticle?: string;
  isReflexiveMissing?: boolean;
};

export type AppTab = "home" | "vocab" | "learn" | "families" | "stats";
export type TopModule = "woerter" | "saetze" | "ausdruecke";

export interface SessionLog {
  date: string;
  mode?: string;
  kind?: string;
  scope?: PracticeScope;
  correct?: number;
  total?: number;
  xp?: number;
  durationMs?: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export interface ProgressMeta {
  streak: number;
  lastPlayDate: string | null;
  xp: number;
  sessionLogs: SessionLog[];
  totalStudyTimeMs: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  testLogs: any[];
  newPerDay: number;
  lastActivation: string;
  deletedKeys: string[];
  dailyWordGoal?: number;
  dailyBonus?: {
    day: string;
    extra: number;
  };
  activeFocus?: {
    scope: PracticeScope;
    categoryId?: string | null;
    weekId?: string | null;
  };
  morphologyColors?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export const DEFAULT_META: ProgressMeta = {
  streak: 0,
  lastPlayDate: null,
  xp: 0,
  sessionLogs: [],
  totalStudyTimeMs: 0,
  testLogs: [],
  newPerDay: 10,
  lastActivation: "",
  deletedKeys: [],
  morphologyColors: true,
};

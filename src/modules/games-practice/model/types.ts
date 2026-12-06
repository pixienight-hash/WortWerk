import type { PracticeGame, PracticeQuestion, PracticeScope, Word } from "@/core/types";

export interface PracticeQuestionItem extends PracticeQuestion {
  helpUsed?: boolean;
}

export interface AnswerInfo {
  typed?: boolean | undefined;
  exact?: boolean | undefined;
  status?: string | undefined;
  reason?: string | undefined;
  neutral?: boolean | undefined;
  mode?: PracticeGame | string | undefined;
  selfRating?: string | undefined;
  prompt?: string | undefined;
  answer?: string | undefined;
  hintUsed?: boolean | undefined;
  articleCorrect?: boolean | undefined;
  responseTime?: number | undefined;
  newContext?: boolean | undefined;
}

export type OnAnswerFn = (correct: boolean, boost: number, info?: AnswerInfo) => void;

export interface SessionOutcome {
  word: Word;
  status: string;
  exact: boolean;
  ok: boolean;
  reason?: string | undefined;
  userAnswer?: string | undefined;
}

export interface VocabSessionResult {
  total: number;
  exposures: number;
  exposuresGood?: number;
  correct: number;
  elapsedMs: number;
  outcomes: SessionOutcome[];
}

export interface IntensiveSessionResult {
  elapsedMs: number;
  masteredCount: number;
  total: number;
}

export interface TestMissedItem {
  word: Word;
  status: string;
  answer?: string | undefined;
  game?: PracticeGame | undefined;
}

export interface TestSessionResult {
  total: number;
  scored: number;
  questionsTotal: number;
  exposures: number;
  exposuresGood?: number;
  exact: number;
  near: number;
  synonym: number;
  wrong: number;
  missed: TestMissedItem[];
  synonymWords: Word[];
  scope: PracticeScope;
  elapsedMs: number;
}

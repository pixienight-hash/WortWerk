import {
  EXPRESSION_ONLY_TYPES,
  SENTENCE_TYPE_LABELS,
  type ExpressionType,
  type SentenceAnswerVerdict,
  type SentenceCefr,
  type SentenceEntry,
  type SentenceMasteryStatus,
  type SentenceMeta,
} from "@/core/storage/phrase-store";

export type { ExpressionType, SentenceAnswerVerdict, SentenceCefr, SentenceEntry, SentenceMasteryStatus, SentenceMeta };

export const EXPRESSION_TYPES = EXPRESSION_ONLY_TYPES;

export const EXPRESSION_TYPE_LABELS: Record<
  ExpressionType,
  { de: string; el: string; en: string; color: string; bg: string }
> = {
  everyday_expression: SENTENCE_TYPE_LABELS.everyday_expression,
  idiom: SENTENCE_TYPE_LABELS.idiom,
  fixed_expression: SENTENCE_TYPE_LABELS.fixed_expression,
  professional_expression: SENTENCE_TYPE_LABELS.professional_expression,
};

export type ExpressionSubTab = "list" | "add" | "practice" | "stats";

export type ExpressionPracticeMode = "bedeutung" | "erinnern" | "situation" | "schreiben";

export interface ExpressionQuestionOption {
  id: string;
  label: string;
  isCorrect: boolean;
}

export interface ExpressionPracticeQuestion {
  key: string;
  mode: ExpressionPracticeMode;
  entry: SentenceEntry;
  options?: ExpressionQuestionOption[] | undefined;
}

export interface ExpressionEvalResult {
  verdict: SentenceAnswerVerdict;
  correct: boolean;
  exact: boolean;
  feedback: string;
}

export interface ExpressionStatsSummary {
  total: number;
  byStatus: Record<SentenceMasteryStatus, number>;
  reviewedCount: number;
  dueCount: number;
  totalAttempts: number;
  totalCorrect: number;
  successRate: number | null;
  byCefr: Record<SentenceCefr, { total: number; mastered: number }>;
  byType: Record<ExpressionType, number>;
}

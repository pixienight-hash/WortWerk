import { useMemo } from "react";
import { ArrowRight, Check, Flame } from "lucide-react";
import { useAppLang } from "@/core/i18n";
import { now } from "@/core/utils";
import type { AppTab, DailyPlanStepId, PracticeScope, ProgressMeta, Word } from "@/core/types";
import { hasWorkedOnWord, isKnownOrAcquired } from "@/modules/mastery-engine";
import {
  buildDailyStudyPlan,
  HEUTE_LERNEN_BONUS_STEP,
  HEUTE_LERNEN_GOAL_OPTIONS,
  resolveDailyWordGoal,
  type DailyStudyPlan,
  type DailyStudyPlanStepStatus,
} from "@/modules/games-practice";
import { HomeProgressOverview } from "./HomeProgressOverview";

export interface HomeFocusOption {
  id: string;
  scope: PracticeScope;
  categoryId: string | null;
  label: string;
  remainingCount: number;
}

export interface HomeScreenProps {
  vocab: Word[];
  meta: ProgressMeta;
  goTo: (tab: AppTab) => void;
  onStartDaily: () => void;
  onOpenB2Practice?: () => void;
  onSetDailyGoal?: (goal: number) => void;
  onAddDailyBonus?: () => void;
  focusOptions?: HomeFocusOption[];
  activeFocusId?: string;
  studyPlan?: DailyStudyPlan;
  onSelectFocus?: (scope: PracticeScope, categoryId: string | null) => void;
  onStartPlanStep?: (stepId: DailyPlanStepId) => void;
}

interface RecommendedChoice {
  id: DailyPlanStepId;
  title: string;
  subtitle: string;
  durationLabel: string;
  status: DailyStudyPlanStepStatus;
  disabled: boolean;
}

export function HomeScreen({
  vocab,
  meta,
  goTo,
  onStartDaily,
  onSetDailyGoal,
  onAddDailyBonus,
  focusOptions = [],
  activeFocusId,
  studyPlan,
  onSelectFocus,
  onStartPlanStep,
}: HomeScreenProps) {
  const { t } = useAppLang();
  const dailyGoal = useMemo(() => resolveDailyWordGoal(meta, now()), [meta]);
  const b2Vocab = useMemo(
    () => vocab.filter((w) => /^b2(\b|[.\s/+-]|$)/i.test(String(w?.cefr || "").trim())),
    [vocab],
  );

  const practicedCount = useMemo(
    () => vocab.filter((w) => !isKnownOrAcquired(w) && hasWorkedOnWord(w)).length,
    [vocab],
  );

  const plan = useMemo(
    () =>
      studyPlan ??
      buildDailyStudyPlan({
        allVocab: vocab,
        b2Vocab,
        focusVocab: vocab,
        focusScope: "all",
        focusCategoryId: null,
        focusLabel: t("Όλες οι λέξεις", "All words"),
        meta,
        nowTs: now(),
      }),
    [studyPlan, vocab, b2Vocab, meta, t],
  );

  const heutePlan = plan.heutePlan;
  const canAddBonus = plan.canAddBonus;
  const baselineMin = plan.pace.baselineMin;

  const todayTotalWords = plan.reviews.totalCount + plan.newWords.totalCount;
  const todayCompletedWords = plan.reviews.completedCount + plan.newWords.completedCount;
  const todayPct =
    todayTotalWords > 0
      ? Math.min(100, Math.round((todayCompletedWords / todayTotalWords) * 100))
      : heutePlan.pct;

  const reviewsChoice: RecommendedChoice = {
    id: "reviews",
    title:
      plan.focusScope === "b2"
        ? t("Επαναλήψεις B2", "B2 Spaced Reviews")
        : t("Επαναλήψεις", "Spaced Reviews"),
    subtitle:
      plan.reviews.status === "done"
        ? t(
            `${plan.reviews.completedCount}/${plan.reviews.totalCount} ολοκληρώθηκαν`,
            `${plan.reviews.completedCount}/${plan.reviews.totalCount} completed`,
          )
        : plan.reviews.status === "active"
          ? t(
              `${plan.reviews.remaining.length} λέξεις προς επανάληψη`,
              `${plan.reviews.remaining.length} words due for review`,
            )
          : plan.hasLearnedWords
            ? t("Καμία εκκρεμότητα σήμερα", "Nothing due today")
            : t("Μετά τις πρώτες σου λέξεις", "After your first words"),
    durationLabel: plan.reviews.status === "active" ? `~${plan.reviews.estMin}′` : "",
    status: plan.reviews.status,
    disabled: plan.reviews.status !== "active",
  };

  const newWordsChoice: RecommendedChoice = {
    id: "newWords",
    title: t(`Νέες λέξεις · ${plan.focusLabel}`, `New words · ${plan.focusLabel}`),
    subtitle:
      plan.newWords.status === "done"
        ? t(
            `${plan.newWords.completedCount}/${plan.newWords.totalCount} ολοκληρώθηκαν`,
            `${plan.newWords.completedCount}/${plan.newWords.totalCount} completed`,
          )
        : plan.newWords.status === "active"
          ? t(
              `${plan.newWords.remaining.length} λέξεις${heutePlan.addedTodayCount > 0 ? ` · ${heutePlan.addedTodayCount} νέες` : ""}`,
              `${plan.newWords.remaining.length} words${heutePlan.addedTodayCount > 0 ? ` · ${heutePlan.addedTodayCount} new` : ""}`,
            )
          : t("Ενότητα ολοκληρωμένη", "Module complete"),
    durationLabel: plan.newWords.status === "active" ? `~${plan.newWords.estMin}′` : "",
    status: plan.newWords.status,
    disabled: plan.newWords.status !== "active",
  };

  const masteryChoice: RecommendedChoice = {
    id: "masteryBoost",
    title: t("Κλείδωμα Κατάκτησης", "Mastery Lock-in"),
    subtitle:
      plan.masteryBoost.status === "done"
        ? t("Ολοκληρώθηκε σήμερα", "Completed today")
        : plan.masteryBoost.status === "active"
          ? t(
              `${plan.masteryBoost.totalCount} λέξεις κοντά στο Mastered`,
              `${plan.masteryBoost.totalCount} words near Mastery`,
            )
          : t("Μόλις πλησιάσουν το Mastered", "Once words near Mastery"),
    durationLabel: plan.masteryBoost.status === "active" ? `~${plan.masteryBoost.estMin}′` : "",
    status: plan.masteryBoost.status,
    disabled: plan.masteryBoost.status !== "active",
  };

  // Always order so "1ο" is the recommended next action, followed by "2ο" and "3ο".
  const orderedChoices: RecommendedChoice[] = [reviewsChoice, newWordsChoice, masteryChoice].sort(
    (a, b) => {
      const rank = (c: RecommendedChoice) =>
        c.status === "active" ? 0 : c.status === "done" ? 1 : 2;
      return rank(a) - rank(b);
    },
  );

  const ordinalLabels = [t("1ο", "1st"), t("2ο", "2nd"), t("3ο", "3rd")];

  const handleStepLaunch = (stepId: DailyPlanStepId) => {
    if (onStartPlanStep) {
      onStartPlanStep(stepId);
    } else {
      onStartDaily();
    }
  };

  const timelineText = (() => {
    const parts: string[] = [];
    if (plan.focusCategoryId && plan.pace.focusDaysEst > 0) {
      parts.push(
        t(
          `${plan.focusLabel} ~${plan.pace.focusDaysEst} ημ.`,
          `${plan.focusLabel} ~${plan.pace.focusDaysEst}d`,
        ),
      );
    }
    if (plan.pace.b2WeeksEst > 0) {
      parts.push(
        t(`Όλο το B2 ~${plan.pace.b2WeeksEst} εβδ.`, `Full B2 ~${plan.pace.b2WeeksEst}w`),
      );
    }
    return parts.join(" · ");
  })();

  const visibleFocusOptions = focusOptions.slice(0, 3);

  return (
    <div className="mx-auto w-full max-w-[768px] px-5 pb-6 pt-5">
      <div className="mb-5">
        <div className="ww-mono text-[11px] uppercase tracking-[0.08em] text-[#5E584F]">
          {t("Mein Wortschatz", "My Vocabulary")}
        </div>
        <h1 className="ww-display mt-1 text-[38px] font-bold leading-none text-[#211F1C]">
          WortWerk
        </h1>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="ww-tag-card flex flex-col justify-between p-4">
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="ww-display text-[28px] font-bold leading-none text-[#211F1C]">
              {practicedCount}
            </span>
            <span className="ww-mono text-xs text-[#6B655B]">/ {vocab.length}</span>
          </div>
          <div className="mt-1.5 text-xs font-medium text-[#57524A]">
            {t("Εξασκημένες λέξεις", "Words practiced")}
          </div>
        </div>

        <div className="ww-tag-card flex flex-col justify-between p-4">
          <div className="flex items-center gap-2 tabular-nums">
            <Flame size={20} color="#C1543C" aria-hidden="true" />
            <span className="ww-display text-[28px] font-bold leading-none text-[#211F1C]">
              {meta.streak || 0}
            </span>
          </div>
          <div className="mt-1.5 text-xs font-medium text-[#57524A]">
            {t("Σερί ημερών", "Day streak")}
          </div>
        </div>
      </div>

      {/* Daily Study Plan — Warm Editorial Light Card with 3 Identical Recommended Choices */}
      <section
        aria-label={t("Πρόγραμμα Ημέρας", "Daily Study Plan")}
        className="ww-tag-card mb-6 p-5 sm:p-6"
      >
        {/* Clean Header Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="ww-display text-[21px] font-bold leading-tight text-[#211F1C]">
              {t("Πρόγραμμα Ημέρας", "Daily Study Plan")}
            </h2>
            <p className="mt-0.5 text-xs tabular-nums text-[#6B655B]">
              ~{baselineMin}′{timelineText ? ` · ${timelineText}` : ""}
            </p>
          </div>

          {onSetDailyGoal && (
            <div
              role="group"
              aria-label={t("Ημερήσιος στόχος λέξεων", "Daily word goal")}
              className="flex shrink-0 items-center gap-1 text-xs"
            >
              {HEUTE_LERNEN_GOAL_OPTIONS.map((opt) => {
                const active = dailyGoal.baseGoal === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSetDailyGoal(opt)}
                    className={`ww-mono min-h-[32px] min-w-[32px] rounded-lg px-2 text-[11.5px] font-bold tabular-nums transition-colors ${
                      active
                        ? "bg-[#211F1C] text-[#F5F0E6]"
                        : "bg-transparent text-[#6B655B] hover:bg-[#F5F0E6] hover:text-[#211F1C]"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Clean 3-Option Focus Switcher */}
        {visibleFocusOptions.length > 1 && onSelectFocus && (
          <div
            role="group"
            aria-label={t("Ενεργή ενότητα μελέτης", "Active study focus")}
            className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-[#F4EFE4] p-1"
          >
            {visibleFocusOptions.map((opt) => {
              const isSelected = opt.id === activeFocusId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectFocus(opt.scope, opt.categoryId)}
                  className={`min-h-[38px] w-full truncate rounded-[10px] px-2 text-center text-xs transition-all ${
                    isSelected
                      ? "bg-[#FFFFFF] font-bold text-[#211F1C] shadow-[0_1px_3px_rgba(33,31,28,0.10)]"
                      : "bg-transparent font-medium text-[#6B655B] hover:text-[#211F1C]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* 3 Identical Symmetrical Recommended Action Buttons (1st -> 2nd -> 3rd) */}
        <div className="mt-4 flex flex-col gap-2.5">
          {orderedChoices.map((choice, idx) => {
            const isRecommended = plan.nextStep === choice.id && choice.status === "active";
            const isDone = choice.status === "done";
            const isLocked = choice.status === "locked";
            const ordinal = ordinalLabels[idx] ?? `${idx + 1}`;

            return (
              <button
                key={choice.id}
                type="button"
                disabled={choice.disabled}
                onClick={() => handleStepLaunch(choice.id)}
                className={`group flex min-h-[72px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all ${
                  isRecommended
                    ? "border-[#4FA091]/60 bg-[#F2FAF8] shadow-[0_2px_10px_rgba(36,110,98,0.08)] hover:border-[#246E62]/70 active:scale-[0.99]"
                    : isDone
                      ? "border-[#4FA091]/35 bg-[#F6FBF9]"
                      : isLocked
                        ? "cursor-default border-[#ECE4D3] bg-[#FAF7F0]"
                        : "border-[#E6DEC9] bg-[#FAF7F0] hover:border-[#CFC4AA] hover:bg-[#F5F0E6] active:scale-[0.99]"
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <span
                    className={`ww-mono inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold tabular-nums ${
                      isRecommended
                        ? "bg-[#246E62] text-[#FFFFFF]"
                        : isDone
                          ? "bg-[#4FA091] text-[#FFFFFF]"
                          : "bg-[#ECE4D3] text-[#4A453D]"
                    }`}
                  >
                    {isDone ? <Check size={16} strokeWidth={2.75} aria-hidden="true" /> : ordinal}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`truncate text-[14.5px] font-bold leading-snug ${
                          isLocked ? "text-[#6B655B]" : "text-[#211F1C]"
                        }`}
                      >
                        {choice.title}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs leading-snug tabular-nums text-[#57524A]">
                      {isRecommended ? (
                        <>
                          <span className="font-semibold text-[#246E62]">
                            {t("Προτείνεται", "Recommended")}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{choice.subtitle}</span>
                        </>
                      ) : isDone ? (
                        <span className="font-medium text-[#246E62]">{choice.subtitle}</span>
                      ) : (
                        <span className={isLocked ? "text-[#7A7368]" : "text-[#57524A]"}>
                          {choice.subtitle}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  {choice.durationLabel && (
                    <span className="ww-mono text-xs font-semibold tabular-nums text-[#57524A] whitespace-nowrap">
                      {choice.durationLabel}
                    </span>
                  )}

                  {isDone ? (
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#4FA091]/15 text-[#246E62]">
                      <Check size={15} strokeWidth={2.75} aria-hidden="true" />
                    </span>
                  ) : isLocked ? (
                    <span className="ww-mono inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECE4D3]/60 text-xs font-bold text-[#7A7368]">
                      —
                    </span>
                  ) : (
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform group-hover:translate-x-0.5 ${
                        isRecommended
                          ? "bg-[#211F1C] text-[#F5F0E6]"
                          : "bg-[#ECE4D3] text-[#211F1C]"
                      }`}
                    >
                      <ArrowRight size={15} aria-hidden="true" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Minimal Progress Bar Footer */}
        {todayTotalWords > 0 && (
          <div className="mt-4 flex items-center gap-3">
            <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-[#ECE4D3]">
              <div
                className="h-full rounded-full bg-[#4FA091] transition-[width] duration-300"
                style={{ width: `${todayPct}%` }}
              />
            </div>
            <span className="ww-mono shrink-0 text-[11px] font-semibold tabular-nums text-[#57524A]">
              {todayCompletedWords}/{todayTotalWords}
            </span>
          </div>
        )}

        {plan.nextStep === "complete" && canAddBonus && onAddDailyBonus && (
          <button
            type="button"
            onClick={onAddDailyBonus}
            className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#211F1C] px-4 text-sm font-bold text-[#F5F0E6] transition-opacity hover:opacity-95 active:scale-[0.99]"
          >
            <span>
              {t(
                `Συνέχισε με +${HEUTE_LERNEN_BONUS_STEP} λέξεις`,
                `Continue with +${HEUTE_LERNEN_BONUS_STEP} words`,
              )}
            </span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        )}
      </section>

      <HomeProgressOverview vocab={vocab} meta={meta} onOpenStats={() => goTo("stats")} />
    </div>
  );
}

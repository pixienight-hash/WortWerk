import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, BookMarked, BookOpen, Info, Layers, X } from "lucide-react";
import libraryHeroArtwork from "@/assets/images/library_hero_artwork_1796394507570.jpg";
import todayWeakeningArt from "@/assets/images/today_weakening_study_1796630729435.jpg";
import todayReviewArt from "@/assets/images/today_review_hourglass_1796630730358.jpg";
import todayNewArt from "@/assets/images/today_new_discovery_1796630730663.jpg";
import {
  ArchivalDivider,
  BrassFleuronArrow,
  CompletionWaxSeal,
  GoalClaspMedallion,
  GoalLockSealIcon,
  LitLanternIcon,
  OrnateCorners,
  ReturningHourglassIcon,
  WeakeningEmberIcon,
} from "@/core";
import { useAppLang } from "@/core/i18n";
import type { AppTab, PracticeScope, ProgressMeta, Word } from "@/core/types";
import { now } from "@/core/utils";
import {
  buildModuleLearningPlan,
  getTodayStudyBriefing,
} from "@/modules/games-practice/services/study-planner";
import {
  computeOverallVocabProgress,
  getWordFamiliarity,
  type WordFamiliarityLevel,
} from "@/modules/mastery-engine";
import {
  HomeScopeWordList,
  type ModuleExerciseMode,
  type QuickEvalOutcome,
} from "./HomeScopeWordList";

export interface HomeModuleOption {
  id: string | null;
  label: string;
  words: Word[];
}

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
  selectedLevel: "b1" | "b2";
  selectedB2CategoryId: string | null;
  selectedWeekId?: string | null;
  b2ModuleOptions: HomeModuleOption[];
  b1Vocab: Word[];
  b2Vocab: Word[];
  onSelectLevel: (level: "b1" | "b2") => void;
  onSwitchLevel?: () => void;
  onSelectB2Module: (categoryId: string | null) => void;
  onSelectWeek?: (weekId: string | null) => void;
  onStartTest: (words: Word[], label: string, count: number) => void;
  onStartModuleMastery?: (words: Word[], label: string) => void;
  onStartPractice?: (
    words: Word[],
    label: string,
    mode?: ModuleExerciseMode | "intensive",
    opts?: { modulePool?: Word[]; waveCurrent?: number; waveTotal?: number },
  ) => void;
  onOpenLearn: () => void;
  onChangeWordFamiliarity?: (wordId: string, level: WordFamiliarityLevel) => void;
  onQuickEvaluateWord?: (word: Word, typed: string) => QuickEvalOutcome;
}

const FIXED_TEST_WORD_COUNT = 20;

function formatChapterIndex(n: number): string {
  return String(n).padStart(2, "0");
}

export function HomeScreen({
  meta,
  selectedLevel,
  selectedB2CategoryId,
  b2ModuleOptions,
  b1Vocab,
  b2Vocab,
  onSwitchLevel,
  onSelectB2Module,
  onStartTest,
  onStartModuleMastery,
  onStartPractice,
  onOpenLearn,
  onChangeWordFamiliarity,
  onQuickEvaluateWord,
}: HomeScreenProps) {
  const { t } = useAppLang();
  const [isModuleModalOpen, setIsModuleModalOpen] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const [failedTodayArt, setFailedTodayArt] = useState<Record<string, boolean>>({});
  const [showRepetitionInfo, setShowRepetitionInfo] = useState(false);

  useEffect(() => {
    if (!isModuleModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsModuleModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isModuleModalOpen]);

  const activeB2Module = useMemo(() => {
    if (selectedLevel !== "b2") return null;
    return (
      b2ModuleOptions.find((m) => m.id === selectedB2CategoryId) ||
      b2ModuleOptions[0] ||
      null
    );
  }, [selectedLevel, b2ModuleOptions, selectedB2CategoryId]);

  const isSingleModuleSelected = Boolean(
    selectedLevel === "b2" && activeB2Module && activeB2Module.id !== null,
  );

  const levelWords = useMemo(
    () => (selectedLevel === "b1" ? b1Vocab : b2Vocab),
    [selectedLevel, b1Vocab, b2Vocab],
  );

  const activeTargetWords = useMemo(() => {
    if (selectedLevel === "b1") return b1Vocab;
    return activeB2Module ? activeB2Module.words : b2Vocab;
  }, [selectedLevel, b1Vocab, activeB2Module, b2Vocab]);

  const levelProgress = useMemo(() => computeOverallVocabProgress(levelWords), [levelWords]);
  const activeProgress = useMemo(
    () => computeOverallVocabProgress(activeTargetWords),
    [activeTargetWords],
  );

  const familiarityStats = useMemo(() => {
    let unknown = 0;
    let recognized = 0;
    let perfect = 0;
    for (const w of activeTargetWords) {
      const f = getWordFamiliarity(w);
      if (f === "perfect") perfect++;
      else if (f === "recognized") recognized++;
      else unknown++;
    }
    return { unknown, recognized, perfect };
  }, [activeTargetWords]);

  const activeLabel = useMemo(() => {
    const parts: string[] = [selectedLevel.toUpperCase()];
    if (selectedLevel === "b2" && activeB2Module && activeB2Module.id !== null) {
      parts.push(activeB2Module.label);
    }
    return parts.join(" · ");
  }, [selectedLevel, activeB2Module]);

  const todayBriefing = useMemo(
    () => getTodayStudyBriefing(activeTargetWords, now()),
    [activeTargetWords],
  );

  const b1Plan = useMemo(
    () => (selectedLevel === "b1" ? buildModuleLearningPlan(b1Vocab, b1Vocab, now()) : null),
    [selectedLevel, b1Vocab],
  );

  const effectiveTestCount = Math.min(FIXED_TEST_WORD_COUNT, activeTargetWords.length);

  const heroSubtitle = useMemo(() => {
    const w = todayBriefing.weakening.length;
    const r = todayBriefing.returning.length;
    if (w > 0 || r > 0) {
      const partsEl: string[] = [];
      const partsEn: string[] = [];
      if (w > 0) {
        partsEl.push(`${w} ${w === 1 ? "λέξη για υπενθύμιση" : "λέξεις για υπενθύμιση"}`);
        partsEn.push(`${w} ${w === 1 ? "word" : "words"} to recall`);
      }
      if (r > 0) {
        partsEl.push(`${r} ${r === 1 ? "λέξη για ενίσχυση" : "λέξεις για ενίσχυση"}`);
        partsEn.push(`${r} ${r === 1 ? "word" : "words"} to reinforce`);
      }
      return t(
        `Το τεστ γνώσεων δίνει προτεραιότητα σε ${partsEl.join(" & ")} μαζί με το λεξιλόγιο της ενότητας.`,
        `The knowledge test prioritizes ${partsEn.join(" & ")} alongside the active module's vocabulary.`,
      );
    }
    return t(
      "Ελεγχόμενο τεστ 20 λέξεων για να διαπιστώσετε τι θυμάστε με σιγουριά στο επιλεγμένο επίπεδο.",
      "Controlled 20-word knowledge check to evaluate your recall in the selected level.",
    );
  }, [todayBriefing.weakening.length, todayBriefing.returning.length, t]);

  // Step order strictly 1 -> 2 -> 3:
  // 1) Μάθετε 10 νέες λέξεις
  // 2) Θυμηθείτε έως 10 λέξεις
  // 3) Ενίσχυση γνωστών λέξεων
  const goalSteps = useMemo(() => {
    return [
      {
        id: "newToday" as const,
        stepNumber: "01",
        title: t("Μάθετε 10 νέες λέξεις", "Learn 10 new words"),
        subtitle: t(
          `Νέο υλικό της ενότητας (${todayBriefing.allRemainingToLearnCount} υπόλοιπες)`,
          `Fresh study material (${todayBriefing.allRemainingToLearnCount} left)`,
        ),
        completedText: t(
          "Ολοκληρώσατε τις 10 νέες λέξεις για σήμερα — κλειδώθηκε έως αύριο.",
          "You completed today's 10 new words — locked until tomorrow.",
        ),
        clearText: t("Όλες οι νέες λέξεις της ενότητας έχουν μελετηθεί.", "All new words in this module are studied."),
        words: todayBriefing.newToLearnToday,
        completedToday: todayBriefing.completedNewToday,
        targetToday: todayBriefing.newTargetToday,
        allExhausted: todayBriefing.allRemainingToLearnCount === 0,
        artwork: todayNewArt,
        fallbackBg: "linear-gradient(145deg, #254131 0%, #375E47 100%)",
        icon: LitLanternIcon,
        accentText: "text-[#2F5E45]",
      },
      {
        id: "weakening" as const,
        stepNumber: "02",
        title: t("Θυμηθείτε έως 10 λέξεις", "Recall up to 10 words"),
        subtitle: t(
          "Λέξεις που αρχίζετε να ξεχνάτε και χρειάζονται φρεσκάρισμα",
          "Words starting to fade that need a quick refresher",
        ),
        completedText: t(
          "Φρεσκάρατε τις λέξεις που σας δυσκόλεψαν σήμερα.",
          "You refreshed today's fading words.",
        ),
        clearText: t("Καμία λέξη δεν χρειάζεται υπενθύμιση τώρα.", "No fading words need recalling right now."),
        words: todayBriefing.weakening,
        completedToday: todayBriefing.completedWeakeningToday,
        targetToday: todayBriefing.weakeningTargetToday,
        allExhausted: false,
        artwork: todayWeakeningArt,
        fallbackBg: "linear-gradient(145deg, #4B1D23 0%, #6A2830 100%)",
        icon: WeakeningEmberIcon,
        accentText: "text-[#6E242B]",
      },
      {
        id: "returning" as const,
        stepNumber: "03",
        title: t("Ενίσχυση γνωστών λέξεων", "Reinforce known words"),
        subtitle: t(
          "Λέξεις που έχετε μάθει (επανάληψη 1, 3, 7+ ημερών)",
          "Words you have learned (1, 3, 7+ day spacing)",
        ),
        completedText: t(
          "Ολοκληρώσατε την ενίσχυση γνωστών λέξεων για σήμερα.",
          "You reinforced today's known words.",
        ),
        clearText: t("Δεν υπάρχουν προγραμματισμένες ενισχύσεις για σήμερα.", "No scheduled reinforcements for today."),
        words: todayBriefing.returning,
        completedToday: todayBriefing.completedReviewToday,
        targetToday: todayBriefing.reviewTargetToday,
        allExhausted: false,
        artwork: todayReviewArt,
        fallbackBg: "linear-gradient(145deg, #5C3D19 0%, #7C5525 100%)",
        icon: ReturningHourglassIcon,
        accentText: "text-[#8A6128]",
      },
    ];
  }, [todayBriefing, t]);

  const primaryStepId = useMemo(() => {
    const firstActive = goalSteps.find((s) => s.words.length > 0);
    return firstActive ? firstActive.id : null;
  }, [goalSteps]);

  const goalStats = useMemo(() => {
    const activeToday = goalSteps.filter((s) => s.words.length > 0 || s.completedToday > 0);
    const doneToday = activeToday.filter((s) => s.words.length === 0 && s.completedToday > 0);
    const allRemainingZero = goalSteps.every((s) => s.words.length === 0);
    const isDayComplete =
      allRemainingZero && (todayBriefing.completedTodayCount > 0 || activeTargetWords.length > 0);

    return {
      totalGoals: Math.max(activeToday.length, 1),
      completedGoals: doneToday.length,
      pct:
        activeToday.length > 0
          ? Math.round((doneToday.length / activeToday.length) * 100)
          : allRemainingZero
            ? 100
            : 0,
      isDayComplete,
    };
  }, [goalSteps, todayBriefing.completedTodayCount, activeTargetWords.length]);

  const dailyPlanSentence = useMemo(() => {
    const n = todayBriefing.newToLearnToday.length;
    const w = todayBriefing.weakening.length;
    const r = todayBriefing.returning.length;

    if (n > 0 && w > 0 && r > 0) {
      return t(
        `Ξεκινήστε με τις ${n} νέες λέξεις, συνεχίστε με ${w} για υπενθύμιση και ολοκληρώστε ενισχύοντας ${r} γνωστές.`,
        `Start with ${n} new words, continue by recalling ${w} words, and finish by reinforcing ${r} known words.`,
      );
    }
    if (n > 0 && (w > 0 || r > 0)) {
      const rest = w > 0 ? `${w} για υπενθύμιση` : `${r} για ενίσχυση`;
      const restEn = w > 0 ? `${w} to recall` : `${r} to reinforce`;
      return t(
        `Ξεκινήστε από το Βήμα 1 (${n} νέες λέξεις) και στη συνέχεια προχωρήστε με ${rest}.`,
        `Begin with Step 1 (${n} new words), then continue with ${restEn}.`,
      );
    }
    if (n > 0) {
      return t(
        `Σημερινός στόχος: ξεκινήστε από το Βήμα 1 και μάθετε ${n} ${n === 1 ? "νέα λέξη" : "νέες λέξεις"}.`,
        `Today's focus: begin with Step 1 and learn ${n} new ${n === 1 ? "word" : "words"}.`,
      );
    }
    if (w > 0 && r > 0) {
      return t(
        `Συνεχίστε με ${w} ${w === 1 ? "λέξη" : "λέξεις"} που αρχίζετε να ξεχνάτε και έπειτα ενισχύστε ${r} γνωστές.`,
        `Continue by recalling ${w} fading ${w === 1 ? "word" : "words"}, then reinforce ${r} known words.`,
      );
    }
    if (w > 0) {
      return t(
        `Για να ολοκληρώσετε τη μέρα, θυμηθείτε ${w === 1 ? "την 1 λέξη" : `τις ${w} λέξεις`} στο Βήμα 2.`,
        `To finish today's goals, recall the ${w} ${w === 1 ? "word" : "words"} in Step 2.`,
      );
    }
    if (r > 0) {
      return t(
        `Απομένει το Βήμα 3: ενισχύστε ${r} ${r === 1 ? "γνωστή λέξη" : "γνωστές λέξεις"} για να κλείσετε τη μέρα.`,
        `One step left: reinforce ${r} known ${r === 1 ? "word" : "words"} in Step 3 to complete today.`,
      );
    }
    return t(
      "Ολοκληρώσατε τους στόχους της ημέρας! Για περισσότερη εξάσκηση, επισκεφθείτε την Αίθουσα ελεύθερης εξάσκησης ή κάντε το Τεστ γνώσεων.",
      "You have completed today's goals! For additional practice, visit the Free Practice Hall or take the Knowledge Test.",
    );
  }, [
    todayBriefing.newToLearnToday.length,
    todayBriefing.weakening.length,
    todayBriefing.returning.length,
    t,
  ]);

  function launchModuleMastery(modWords: Word[], modLabel: string) {
    setIsModuleModalOpen(false);
    if (onStartModuleMastery) {
      onStartModuleMastery(modWords, modLabel);
      return;
    }
    const remaining = modWords.filter((w) => getWordFamiliarity(w) !== "perfect");
    const targetPool = remaining.length > 0 ? remaining : modWords;
    onStartTest(targetPool, modLabel, Math.max(1, Math.min(FIXED_TEST_WORD_COUNT, targetPool.length)));
  }

  return (
    <div className="mx-auto w-full max-w-[780px] px-4 pb-10 pt-3.5 sm:px-6">
      {/* Whisper-quiet Archival Colophon Bar with Level Switch */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD4C0]/75 px-0.5 pb-2 text-[11px] tabular-nums text-[#6B5F57]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="ww-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7A5D3A]">
            BIBLIOTHEK · {selectedLevel.toUpperCase()}
          </span>
          {onSwitchLevel && (
            <>
              <span aria-hidden="true" className="text-[#B89352]">·</span>
              <button
                type="button"
                onClick={onSwitchLevel}
                className="inline-flex items-center gap-1 rounded-md border border-[#D4C3A3] bg-[#FCF8EE] px-2 py-0.5 text-[10.5px] font-semibold text-[#6E242B] transition-colors hover:border-[#B89352] hover:bg-[#F3E9D6]"
              >
                <ArrowLeftRight size={10.5} aria-hidden="true" />
                <span>{t("Αλλαγή επιπέδου", "Change level")}</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span>
            <strong className="font-semibold text-[#211B18]">{levelProgress.covered}</strong> / {levelWords.length}{" "}
            Master · {levelProgress.pct}%
          </span>
          <span aria-hidden="true" className="text-[#B89352]">·</span>
          <span>
            <strong className="font-semibold text-[#6E242B]">{meta.streak || 0}</strong>{" "}
            {t("ημ. σερί", "day streak")}
          </span>
        </div>
      </div>

      {/* 1. Daily Goals Section ("Στόχοι ημέρας") — Two-Tone Archival Folio */}
      <section
        aria-label={t("Στόχοι ημέρας", "Daily goals")}
        className="overflow-hidden rounded-[20px] border border-[#C9B38C] bg-gradient-to-b from-[#EFE3CC] to-[#E9DBC2] shadow-[0_14px_34px_rgba(58,18,23,0.10),inset_0_1px_0_rgba(255,255,255,0.72)]"
      >
        {/* Burgundy & Gold Header Band (mirrors WortWerk leather folio palette) */}
        <div className="relative overflow-hidden border-b border-[#B89352]/45 bg-gradient-to-br from-[#4B1D23] via-[#5E232B] to-[#3B151A] px-6 py-5 text-[#FAF5EB] sm:px-7 sm:py-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2.5 rounded-[13px] border border-[#E8CB97]/22"
          />
          <OrnateCorners tone="gold-light" />

          <div className="relative z-10">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#E8CB97]/20 pb-3.5">
              <div>
                <span className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.15em] text-[#E8CB97]">
                  {activeLabel} · {t("ΗΜΕΡΗΣΙΟ ΠΛΑΝΟ", "DAILY STUDY PLAN")}
                </span>
                <div className="mt-0.5 flex items-center gap-2">
                  <h1 className="ww-display text-[25px] font-semibold leading-tight text-[#FAF5EB] sm:text-[27px]">
                    {t("Στόχοι ημέρας", "Daily goals")}
                  </h1>
                  <button
                    type="button"
                    aria-label={t("Επεξήγηση επαναλήψεων", "Why words repeat")}
                    aria-expanded={showRepetitionInfo}
                    onClick={() => setShowRepetitionInfo((v) => !v)}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                      showRepetitionInfo
                        ? "border-[#F3DCAD] bg-[#FAF5EB] text-[#5B1C23]"
                        : "border-[#E8CB97]/45 bg-[#3B1116]/65 text-[#E8CB97] hover:border-[#F3DCAD] hover:bg-[#FAF5EB]/15 hover:text-[#FAF5EB]"
                    }`}
                  >
                    <Info size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="ww-mono text-xs font-semibold tabular-nums text-[#F3DCAD]">
                  {goalStats.isDayComplete
                    ? t("Ολοκληρώθηκαν για σήμερα", "Completed for today")
                    : t(
                        `${goalStats.completedGoals} από ${goalStats.totalGoals} στόχους`,
                        `${goalStats.completedGoals} of ${goalStats.totalGoals} goals`,
                      )}
                </span>
              </div>
            </div>

            {/* Collapsible Repetition Explanation (on clicking ⓘ) */}
            {showRepetitionInfo && (
              <div
                role="note"
                className="ww-pop mt-3.5 flex items-start justify-between gap-3 rounded-[13px] border border-[#E8CB97]/55 bg-[#FFFDF8] px-4 py-3 text-[12.5px] leading-relaxed text-[#4E433B] shadow-md"
              >
                <div>
                  <strong className="font-semibold text-[#6E242B]">
                    {t("Γιατί επιστρέφουν οι λέξεις;", "Why do words return?")}
                  </strong>{" "}
                  {t(
                    "Κάθε λέξη που μαθαίνετε προγραμματίζεται αυτόματα για επανάληψη μετά από 1, 3, 7, 14 και 30 ημέρες, ανάλογα με το πόσο σίγουρα τη θυμάστε — έτσι περνάει από τη βραχυπρόθεσμη στη μόνιμη μνήμη.",
                    "Every word you study returns automatically after 1, 3, 7, 14, and 30 days depending on how confidently you recall it, moving from short-term to lasting memory.",
                  )}
                </div>
                <button
                  type="button"
                  aria-label={t("Κλείσιμο επεξήγησης", "Close explanation")}
                  onClick={() => setShowRepetitionInfo(false)}
                  className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#7A6B5D] transition-colors hover:bg-[#EAE0CE] hover:text-[#211B18]"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Integrated Daily Guidance Strip inside Header (when not complete) */}
            {!goalStats.isDayComplete && (
              <div
                aria-label={t("Πρόταση ημέρας", "Today's plan")}
                className="mt-3.5 rounded-[13px] border border-[#E8CB97]/28 bg-[#2C0F13]/45 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="ww-mono inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#E8CB97]">
                    <span aria-hidden="true" className="text-[#F3DCAD]">◆</span>
                    <span>{t("Καθοδήγηση ημέρας", "Today's guidance")}</span>
                  </span>
                  <span className="ww-mono text-[11px] font-semibold tabular-nums text-[#F3DCAD]">
                    {goalStats.pct}%
                  </span>
                </div>
                <p className="mt-1 text-[13px] font-medium leading-relaxed text-[#FAF5EB]">
                  {dailyPlanSentence}
                </p>
                <div
                  aria-hidden="true"
                  className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#FAF5EB]/16"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D8B780] to-[#F3DCAD] transition-[width] duration-300"
                    style={{ width: `${Math.max(goalStats.pct, 4)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Warm Recessed Sandstone-Vellum Tray for Seal + 3 Goal Cards */}
        <div className="p-4 sm:p-5">
          {goalStats.isDayComplete && (
            <div
              aria-label={t("Στόχος ολοκλήρωσης ημέρας", "Daily completion seal")}
              className="mb-3.5 rounded-[15px] border border-[#C9A052]/85 bg-gradient-to-br from-[#FFFDF7] via-[#FBF1DA] to-[#F3E2BD] px-4 py-4 text-[#211B18] shadow-[inset_0_1px_0_rgba(255,255,255,0.96),0_6px_16px_rgba(122,82,22,0.10)] sm:px-5"
            >
              <div className="flex flex-col items-center gap-3.5 text-center sm:flex-row sm:items-center sm:text-left">
                <CompletionWaxSeal
                  size={78}
                  className="ww-seal-enter shrink-0 drop-shadow-[0_6px_12px_rgba(91,48,15,0.22)]"
                />

                <div className="min-w-0 flex-1">
                  <div className="ww-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#784A10]">
                    {t(`ΣΦΡΑΓΙΔΑ ΗΜΕΡΑΣ · ${activeLabel}`, `DAILY SEAL · ${activeLabel}`)}
                  </div>
                  <h2 className="ww-display mt-0.5 text-[20px] font-semibold leading-snug text-[#211B18]">
                    {t("Ολοκληρώσατε τους στόχους της ημέρας!", "You completed today's study goals!")}
                  </h2>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-[#4E433B]">
                    {dailyPlanSentence}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 3 Ordered Daily Goal Cards (Step 1 -> Step 2 -> Step 3) */}
          <div
            role="group"
            aria-label={t("Κατηγορίες σημερινής μελέτης", "Today's study goals")}
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {goalSteps.map((step) => {
              const Icon = step.icon;
              const count = step.words.length;
              const isLockedDone = count === 0 && (step.completedToday > 0 || step.allExhausted);
              const isClear = count === 0 && !isLockedDone;
              const isRecommended = step.id === primaryStepId && count > 0;
              const playLabel = `${step.title} · ${activeLabel}`;
              const countUnit = count === 1 ? t("λέξη", "word") : t("λέξεις", "words");
              const imgBroken = Boolean(failedTodayArt[step.id]);

              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={count === 0}
                  onClick={() => {
                    if (count === 0) return;
                    if (step.id === "newToday") {
                      const plan = buildModuleLearningPlan(activeTargetWords, levelWords, now());
                      onStartPractice?.(step.words, playLabel, "intensive", {
                        modulePool: activeTargetWords,
                        waveCurrent: plan.currentWave,
                        waveTotal: plan.totalWavesToday,
                      });
                    } else {
                      onStartPractice?.(step.words, playLabel, "intensive");
                    }
                  }}
                  className={`group ww-folio-card relative flex flex-row overflow-hidden p-0 text-left transition-all duration-150 sm:flex-col ${
                    count > 0
                      ? "hover:-translate-y-[2px] hover:border-[#B89352] hover:shadow-[0_14px_28px_rgba(75,29,35,0.14)] active:translate-y-0 active:scale-[0.99]"
                      : isLockedDone
                        ? "cursor-default border-[#CBB47C] bg-gradient-to-b from-[#FCF9F0] to-[#F1F5EE]"
                        : "cursor-default border-[#D8CEBC] bg-[#F7F1E5]/95 opacity-90"
                  }`}
                >
                  {/* Framed Illustrated Bookplate Artwork */}
                  <div
                    aria-hidden="true"
                    className="relative w-28 shrink-0 overflow-hidden border-r border-[#D8CBB4] bg-[#2D1D1A] sm:h-28 sm:w-full sm:border-r-0 sm:border-b"
                  >
                    {!imgBroken ? (
                      <img
                        src={step.artwork}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedTodayArt((prev) => ({ ...prev, [step.id]: true }))
                        }
                        className={`h-full w-full scale-[1.15] object-cover transition-transform duration-300 ${
                          count > 0 ? "group-hover:scale-[1.20]" : "opacity-75"
                        }`}
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center"
                        style={{ background: step.fallbackBg }}
                      >
                        <Icon size={28} className="text-[#E8CB97]/90" />
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#190E0C]/84 via-[#190E0C]/18 to-[#190E0C]/12" />
                    <div className="pointer-events-none absolute inset-1.5 rounded-[8px] border border-[#FAF5EB]/26" />

                    <span className="ww-mono absolute top-2 left-2.5 text-[10.5px] font-bold tracking-[0.1em] text-[#F5E4BE]/92 drop-shadow">
                      {step.stepNumber}
                    </span>

                    {isRecommended && (
                      <span className="ww-mono absolute top-2 right-2 rounded-md border border-[#E8CB97]/65 bg-[#46161C]/92 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-[#F7E5BF] shadow-sm">
                        {t("Πρώτο", "Next")}
                      </span>
                    )}

                    {isLockedDone && (
                      <span className="ww-mono absolute top-2 right-2 inline-flex items-center gap-1 rounded-md border border-[#E8CB97]/75 bg-gradient-to-b from-[#4C221F]/95 to-[#2D1412]/95 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-[#F9E8BE] shadow-sm">
                        <GoalLockSealIcon size={10} className="text-[#E8C06E]" />
                        <span>{t("Κλειστό", "Locked")}</span>
                      </span>
                    )}

                    <span className="ww-mono absolute bottom-2 left-2.5 text-[11px] font-bold tabular-nums text-[#FAF5EB] drop-shadow">
                      {count > 0
                        ? `${count} ${countUnit}`
                        : isLockedDone && step.targetToday > 0
                          ? `${step.targetToday}/${step.targetToday}`
                          : `0 ${t("λέξεις", "words")}`}
                    </span>
                  </div>

                  {/* Vellum Plate Title & Locked/Active Action */}
                  <div className="relative flex flex-1 flex-col justify-between gap-2.5 p-3.5 sm:p-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Icon
                          size={14}
                          className={`shrink-0 ${
                            count > 0
                              ? step.accentText
                              : isLockedDone
                                ? "text-[#2F5E45]"
                                : "text-[#84776D]"
                          }`}
                        />
                        <h3 className="ww-display truncate text-[14.5px] font-semibold leading-snug text-[#211B18]">
                          {step.title}
                        </h3>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[#5C5149]">
                        {count > 0
                          ? step.subtitle
                          : isLockedDone
                            ? step.completedText
                            : step.clearText}
                      </p>
                    </div>

                    <div className="flex items-center justify-end border-t border-[#EAE0CE]/80 pt-2 sm:justify-stretch">
                      {count > 0 ? (
                        <span className="inline-flex w-full items-center justify-between gap-2 rounded-[10px] border border-[#CBB58D]/80 bg-gradient-to-b from-[#FFFDF7] to-[#EFE2CA] px-3 py-1.5 text-[11.5px] font-semibold tracking-[0.03em] text-[#5B1C23] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_3px_rgba(33,27,24,0.07)] transition-all duration-150 group-hover:border-[#6E242B] group-hover:from-[#792A32] group-hover:to-[#5B1C23] group-hover:text-[#FAF5EB] group-hover:shadow-[inset_0_1px_0_rgba(248,228,188,0.24),0_4px_10px_rgba(91,28,35,0.20)]">
                          <span>{t("Παίξτε τώρα", "Play now")}</span>
                          <span
                            aria-hidden="true"
                            className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#6E242B]/25 bg-[#6E242B] text-[#F5E4BE] transition-all duration-150 group-hover:translate-x-0.5 group-hover:border-[#E8CB97]/60 group-hover:bg-[#46161C]"
                          >
                            <BrassFleuronArrow size={11} />
                          </span>
                        </span>
                      ) : isLockedDone ? (
                        <span className="inline-flex w-full items-center justify-between gap-2 rounded-[10px] border border-[#C9A65B]/75 bg-gradient-to-r from-[#F9F2DF] via-[#F2E6C7] to-[#EAEFE7] px-3 py-1.5 text-[11px] font-semibold text-[#2A4B38] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
                          <span className="flex flex-col leading-tight text-left">
                            <span>{t("Ολοκληρώθηκε", "Completed")}</span>
                            <span className="ww-mono text-[9px] font-medium uppercase tracking-[0.06em] text-[#785322]">
                              {t("Κλειδωμένο έως αύριο", "Sealed for today")}
                            </span>
                          </span>
                          <GoalClaspMedallion size={24} className="shrink-0" />
                        </span>
                      ) : isClear ? (
                        <span className="flex w-full items-center justify-between gap-2 text-[11px] font-medium text-[#7A6E63]">
                          <span className="ww-mono uppercase tracking-[0.06em]">
                            {t("Τακτοποιημένο", "Clear")}
                          </span>
                          <span
                            aria-hidden="true"
                            className="ww-seal-medallion flex h-6 w-6 shrink-0 items-center justify-center text-[#84776D] opacity-75"
                          >
                            <Icon size={12} />
                          </span>
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <ArchivalDivider className="my-5 px-4" />

      {/* 2. Module Selection Shelf — Clicking a volume opens the Archival Module Modal */}
      {selectedLevel === "b2" && b2ModuleOptions.length > 0 ? (
        <section
          aria-label={t("Επιλογή ενότητας B2", "B2 module selection")}
          className="ww-folio-card relative overflow-hidden p-5 sm:p-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2 rounded-[13px] border border-[#C9A86A]/28"
          />
          <OrnateCorners tone="brass" />

          <div className="relative z-10">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
              <div>
                <span className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A5D3A]">
                  {t("Τόμοι B2 · Ενότητες", "B2 Volumes · Modules")}
                </span>
                <p className="mt-0.5 text-xs text-[#5C5149]">
                  {t(
                    "Πατήστε ένα module για εκμάθηση σε κύματα 10 λέξεων και ευρετήριο λέξεων.",
                    "Select a module for 10-word wave learning and vocabulary ledger.",
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModuleModalOpen(true)}
                className="ww-btn-secondary inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-xs font-semibold text-[#6E242B]"
              >
                <Layers size={13} aria-hidden="true" />
                <span>{t("Άνοιγμα ενότητας", "Open module")}</span>
              </button>
            </div>

            <div
              role="group"
              aria-label={t("Επιλογή ενότητας B2", "Select B2 module")}
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
            >
              {b2ModuleOptions.map((mod, modIdx) => {
                const active = activeB2Module?.id === mod.id;
                const modProgress = computeOverallVocabProgress(mod.words);
                const modPct = modProgress.pct;
                return (
                  <button
                    key={mod.id ?? "all-b2"}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onSelectB2Module(mod.id);
                      setIsModuleModalOpen(true);
                    }}
                    className={`group relative flex items-center justify-between gap-3 overflow-hidden rounded-[13px] border py-3 pl-4 pr-3.5 text-left transition-all duration-150 sm:flex-col sm:items-stretch sm:justify-between sm:gap-2.5 sm:py-3.5 ${
                      active
                        ? "border-[#E8CB97]/75 bg-gradient-to-br from-[#6F242B] via-[#591B22] to-[#43141A] text-[#FAF5EB] shadow-[inset_0_1px_0_rgba(248,228,188,0.24),inset_0_0_0_1px_rgba(232,203,151,0.16),0_8px_20px_rgba(91,28,35,0.24)]"
                        : "border-[#D4C3A6] bg-gradient-to-b from-[#FFFDF7] to-[#F3E9D6] text-[#211B18] shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_2px_6px_rgba(33,27,24,0.04)] hover:-translate-y-[1px] hover:border-[#B89352] hover:to-[#EDE0C8] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_14px_rgba(91,28,35,0.09)] active:translate-y-0"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-2.5 left-1.5 w-px ${
                        active
                          ? "bg-gradient-to-b from-transparent via-[#E8CB97]/45 to-transparent"
                          : "bg-gradient-to-b from-transparent via-[#B89352]/35 to-transparent"
                      }`}
                    />
                    <div className="flex min-w-0 items-center gap-2.5 sm:flex-col sm:items-start sm:gap-2">
                      <span
                        aria-hidden="true"
                        className={`ww-display inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11.5px] font-semibold tabular-nums transition-colors ${
                          active
                            ? "border-[#E8CB97]/65 bg-[#3B1116]/80 text-[#E8CB97] shadow-[inset_0_1px_0_rgba(232,203,151,0.22)]"
                            : "border-[#CBB690] bg-gradient-to-b from-[#FFFDF8] to-[#EDE1CA] text-[#8A6128] group-hover:border-[#B89352]"
                        }`}
                      >
                        {formatChapterIndex(modIdx + 1)}
                      </span>
                      <span className="ww-display truncate text-[15.5px] font-semibold leading-snug">
                        {mod.label}
                      </span>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5 sm:w-full sm:items-stretch">
                      <span
                        className={`ww-mono text-xs font-medium tabular-nums ${
                          active ? "text-[#F2E6D5]" : "text-[#5C5149]"
                        }`}
                      >
                        {modProgress.covered}/{mod.words.length} · {modPct}%
                      </span>
                      <span
                        className={`hidden h-1.5 w-full overflow-hidden rounded-full sm:block ${
                          active ? "bg-[#FAF5EB]/18" : "bg-[#E2D6C0]"
                        }`}
                        aria-hidden="true"
                      >
                        <span
                          className={`block h-full rounded-full transition-[width] duration-300 ${
                            active ? "bg-[#E8CB97]" : "bg-[#9A6B2F]"
                          }`}
                          style={{ width: `${Math.max(modPct, 4)}%` }}
                        />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-label={t("Επιλογή λίστας λέξεων B1", "B1 word list")}
          className="ww-folio-card relative overflow-hidden p-5 sm:p-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-2 rounded-[13px] border border-[#C9A86A]/28"
          />
          <OrnateCorners tone="brass" />

          <div className="relative z-10 flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <span className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A5D3A]">
                B1 · {t("ΚΥΜΑΤΑ 10 ΛΕΞΕΩΝ", "10-WORD WAVES")}
              </span>
              <p className="mt-1 text-[13px] leading-snug text-[#4E433B]">
                {b1Plan && b1Plan.allMastered
                  ? t(
                      `Όλες οι ${b1Vocab.length} λέξεις B1 είναι ήδη Master.`,
                      `All ${b1Vocab.length} B1 words are already Mastered.`,
                    )
                  : b1Plan && b1Plan.dailyLimitReached && b1Plan.dueOrWeakCount === 0
                    ? t(
                        `Έφτασες τις 30 νέες λέξεις σήμερα · ${b1Plan.remainingToLearnCount} απομένουν (~${b1Plan.estimatedDays} ημ.). Κάνε επανάληψη ή συνέχισε αύριο.`,
                        `You reached 30 new words today · ${b1Plan.remainingToLearnCount} left (~${b1Plan.estimatedDays}d). Review or continue tomorrow.`,
                      )
                    : b1Plan
                      ? t(
                          `${b1Plan.remainingToLearnCount} από ${b1Vocab.length} λέξεις απομένουν (~${Math.max(1, b1Plan.estimatedDays)} ημ. με 20–30/ημέρα) · Σήμερα ${b1Plan.newCompletedToday}/30.`,
                          `${b1Plan.remainingToLearnCount} of ${b1Vocab.length} words left (~${Math.max(1, b1Plan.estimatedDays)}d at 20–30/day) · Today ${b1Plan.newCompletedToday}/30.`,
                        )
                      : t(
                          `Ενεργό λεξιλόγιο ${b1Vocab.length} λέξεων B1.`,
                          `${b1Vocab.length} active B1 vocabulary words.`,
                        )}
              </p>
              <div className="mt-2.5 flex max-w-[360px] items-center gap-2.5">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E2D6C0]">
                  <div
                    className="h-full rounded-full bg-[#9A6B2F] transition-[width] duration-300"
                    style={{ width: `${Math.max(activeProgress.pct, 3)}%` }}
                  />
                </div>
                <span className="ww-mono shrink-0 text-[11px] font-semibold tabular-nums text-[#5C5149]">
                  {activeProgress.covered}/{b1Vocab.length} · {activeProgress.pct}%
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={b1Vocab.length === 0}
                onClick={() => launchModuleMastery(b1Vocab, "B1")}
                className="ww-btn-primary group inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap px-4 py-2 text-[13px] font-semibold"
              >
                <span>
                  {b1Plan && (b1Plan.allMastered || (b1Plan.dailyLimitReached && b1Plan.dueOrWeakCount === 0))
                    ? t("Επανάληψη B1", "Review B1")
                    : t("Εκμάθηση B1", "Learn B1")}
                </span>
                <BrassFleuronArrow size={12} />
              </button>
              <button
                type="button"
                aria-expanded={isModuleModalOpen}
                onClick={() => setIsModuleModalOpen(true)}
                className="ww-btn-secondary inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap px-3.5 text-xs font-semibold"
              >
                <BookOpen size={13} aria-hidden="true" />
                <span>{t("Προβολή λίστας B1", "Inspect B1 word list")}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      <ArchivalDivider className="my-5 px-4" />

      {/* 3. Hero Leather-Bound Library Cover Card — Knowledge Test + Free Practice Hall */}
      <section
        aria-label={t("Εξώφυλλο μελέτης WortWerk", "WortWerk study cover")}
        className="relative overflow-hidden rounded-[20px] border border-[#D8B780]/40 bg-[#4B1D23] text-[#FAF5EB] shadow-[0_18px_40px_rgba(58,18,23,0.28),0_4px_10px_rgba(33,27,24,0.14)]"
      >
        {!heroImgError ? (
          <img
            src={libraryHeroArtwork}
            alt={t(
              "Ατμοσφαιρική γερμανική βιβλιοθήκη με δερματόδετα βιβλία και ζεστό φως ανάγνωσης",
              "Atmospheric classical library with leather-bound volumes and warm reading lamp light",
            )}
            referrerPolicy="no-referrer"
            onError={() => setHeroImgError(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-85"
          />
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-end bg-gradient-to-br from-[#4B1D23] via-[#64252D] to-[#3D191E] pr-8 opacity-90"
          >
            <BookMarked size={96} className="text-[#D8B780]/25" strokeWidth={1.1} />
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(102deg, rgba(56, 20, 25, 0.96) 0%, rgba(75, 29, 35, 0.87) 48%, rgba(40, 21, 20, 0.44) 100%)",
          }}
        />
        {/* Sculpted Leather Spine Hinge & Gilded Spine Bands */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-[#23090C]/80 via-[#3D1318]/35 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-3.5 left-[8px] w-px bg-gradient-to-b from-transparent via-[#E8CB97]/40 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[22%] left-0 h-px w-3.5 bg-gradient-to-r from-[#E8CB97]/55 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-0 h-px w-3.5 bg-gradient-to-r from-[#E8CB97]/55 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[78%] left-0 h-px w-3.5 bg-gradient-to-r from-[#E8CB97]/55 to-transparent"
        />
        {/* Double Gold-Tooled Book Cover Rule */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-[13px] border border-[#D8B780]/30 shadow-[inset_0_0_0_1px_rgba(232,203,151,0.09)]"
        />
        <OrnateCorners tone="gold-light" />

        <div className="relative z-10 px-6 py-6 sm:px-9 sm:py-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#E8CB97]">
              {activeLabel} · {t("ΤΕΣΤ ΓΝΩΣΕΩΝ", "KNOWLEDGE TEST")}
            </span>
            <span className="ww-mono text-[11px] font-semibold tabular-nums text-[#E8CB97]/90">
              {activeProgress.pct}% {t("πρόοδος", "progress")}
            </span>
          </div>

          <h2
            className="ww-display mt-2.5 text-[34px] font-semibold leading-[1.03] text-[#FAF5EB] sm:text-[40px]"
            style={{ textWrap: "balance" }}
          >
            WortWerk
          </h2>

          <div
            aria-hidden="true"
            className="mt-3 h-px w-16 bg-gradient-to-r from-[#E8CB97]/80 via-[#D8B780]/35 to-transparent"
          />

          <p className="mt-3 max-w-[46ch] text-[13.5px] leading-relaxed text-[#F1E7D8]">
            {heroSubtitle}
          </p>

          {/* Hairline Brass Progress Rule + Unboxed Literary Metrics */}
          <div className="mt-4 max-w-[460px]">
            <div
              aria-hidden="true"
              className="h-1 w-full overflow-hidden rounded-full bg-[#FAF5EB]/14"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D8B780] to-[#F3DCAD] transition-[width] duration-300"
                style={{ width: `${activeProgress.pct}%` }}
              />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums text-[#E5D7C3]">
              <span>
                <strong className="font-semibold text-[#FAF5EB]">
                  {familiarityStats.perfect}/{activeTargetWords.length}
                </strong>{" "}
                Master
              </span>
              <span aria-hidden="true" className="text-[#D8B780]/60">·</span>
              <span>
                {familiarityStats.recognized} {t("αναγνωρίσιμες", "recognizable")}
              </span>
              <span aria-hidden="true" className="text-[#D8B780]/60">·</span>
              <span>
                {familiarityStats.unknown} {t("άγνωστες", "unknown")}
              </span>
            </div>
          </div>

          {/* Primary Knowledge Test + Free Practice Hall */}
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3.5">
            <button
              type="button"
              disabled={activeTargetWords.length === 0}
              onClick={() => onStartTest(activeTargetWords, activeLabel, Math.max(1, effectiveTestCount))}
              className="ww-btn-ivory group inline-flex min-h-[48px] items-center justify-center gap-3 whitespace-nowrap px-5 py-2.5 text-[14.5px] font-semibold"
            >
              <span>
                {t(
                  `Τεστ γνώσεων (${effectiveTestCount})`,
                  `Knowledge Test (${effectiveTestCount})`,
                )}
              </span>
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8CB97]/50 bg-gradient-to-b from-[#7E2C35] to-[#561920] text-[#F7E7C4] shadow-[inset_0_1px_0_rgba(248,228,188,0.28)] transition-transform duration-150 group-hover:translate-x-0.5"
              >
                <BrassFleuronArrow size={14} />
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenLearn}
              className="ww-btn-ghost-dark inline-flex min-h-[48px] items-center justify-center whitespace-nowrap px-4.5 py-2.5 text-[13px] font-medium tracking-[0.01em]"
            >
              {t(
                "Αίθουσα ελεύθερης εξάσκησης →",
                "Open free practice hall →",
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Archival Pop-up Modal for Module Selection, Single Module Mastery & Word Ledger */}
      {isModuleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(`Επιλογή ενότητας · ${activeLabel}`, `Module dialog · ${activeLabel}`)}
          onClick={() => setIsModuleModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0D0F]/65 p-3 backdrop-blur-[3px] sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`ww-pop relative flex max-h-[88vh] w-full max-w-[780px] flex-col overflow-hidden rounded-[22px] border border-[#D4B886]/70 bg-gradient-to-b from-[#FCF9F2] to-[#F4ECE0] text-[#211B18] shadow-[0_28px_70px_rgba(24,10,12,0.50),inset_0_1px_0_rgba(255,255,255,0.95)] ${
              isSingleModuleSelected || selectedLevel !== "b2"
                ? "border-t-[3px] border-t-[#6E242B]"
                : ""
            }`}
          >
            <OrnateCorners tone="brass" />

            {/* Modal Sticky Archival Header: full switcher only when inspecting all B2; clean close strip when a Module (or B1) is already selected */}
            {selectedLevel === "b2" && !isSingleModuleSelected && b2ModuleOptions.length > 0 ? (
              <div className="relative z-10 shrink-0 border-b border-[#DED2BE] border-t-[3px] border-t-[#6E242B] bg-gradient-to-b from-[#FAF4E8] to-[#F3E9D7] px-4 py-3.5 sm:px-6 sm:py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="ww-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7A5D3A]">
                      {t("ΕΠΙΛΟΓΗ MODULE & ΕΥΡΕΤΗΡΙΟ", "MODULE SELECTION & LEXICON")}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <h2 className="ww-display text-[22px] font-semibold leading-tight text-[#211B18]">
                        {activeLabel}
                      </h2>
                      <span className="ww-mono text-xs font-medium tabular-nums text-[#6B5F57]">
                        {familiarityStats.perfect}/{activeTargetWords.length} Master · {activeProgress.pct}%
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={t("Κλείσιμο παραθύρου", "Close modal")}
                    onClick={() => setIsModuleModalOpen(false)}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#CBB690] bg-[#FFFDF8] px-3 text-xs font-semibold text-[#5C5149] shadow-sm transition-colors hover:border-[#6E242B] hover:text-[#6E242B]"
                  >
                    <X size={14} aria-hidden="true" />
                    <span className="hidden sm:inline">{t("Κλείσιμο", "Close")}</span>
                  </button>
                </div>

                {/* Quick Module Switcher inside Modal (when inspecting All B2) */}
                <div
                  role="group"
                  aria-label={t("Εναλλαγή ενότητας B2", "Switch B2 module")}
                  className="ww-tray mt-3 grid max-h-[148px] grid-cols-1 gap-1 overflow-y-auto p-1 sm:max-h-none sm:grid-cols-3"
                >
                  {b2ModuleOptions.map((mod) => {
                    const active = activeB2Module?.id === mod.id;
                    const modProg = computeOverallVocabProgress(mod.words);
                    return (
                      <button
                        key={mod.id ?? "all-b2-modal"}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSelectB2Module(mod.id)}
                        className={`flex min-h-[36px] items-center justify-between gap-2 rounded-[9px] px-3 text-xs font-semibold transition-all duration-150 ${
                          active
                            ? "ww-tray-tab-active text-[#6E242B]"
                            : "border border-transparent text-[#5C5149] hover:text-[#211B18]"
                        }`}
                      >
                        <span className="truncate">{mod.label}</span>
                        <span className="ww-mono shrink-0 text-[11px] font-medium tabular-nums opacity-80">
                          {modProg.pct}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="relative z-10 flex shrink-0 items-center justify-end px-4 pt-3.5 pb-1 sm:px-6 sm:pt-4">
                <button
                  type="button"
                  aria-label={t("Κλείσιμο παραθύρου", "Close modal")}
                  onClick={() => setIsModuleModalOpen(false)}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border border-[#CBB690] bg-[#FFFDF8] px-3 text-xs font-semibold text-[#5C5149] shadow-sm transition-colors hover:border-[#6E242B] hover:text-[#6E242B]"
                >
                  <X size={14} aria-hidden="true" />
                  <span>{t("Κλείσιμο", "Close")}</span>
                </button>
              </div>
            )}

            {/* Modal Scrollable Lexicon Body */}
            <div
              className={`relative z-10 flex-1 overflow-y-auto ${
                selectedLevel === "b2" && !isSingleModuleSelected && b2ModuleOptions.length > 0
                  ? "p-3.5 sm:p-5"
                  : "px-3.5 pb-4 pt-1.5 sm:px-5 sm:pb-5 sm:pt-2"
              }`}
            >
              <HomeScopeWordList
                key={`${selectedLevel}:${activeB2Module?.id ?? "all"}:modal`}
                title={activeLabel}
                words={activeTargetWords}
                levelVocab={levelWords}
                isModuleScoped={isSingleModuleSelected || selectedLevel === "b1"}
                bannerTitle={
                  selectedLevel === "b1"
                    ? t("ΕΚΜΑΘΗΣΗ B1 · ΚΥΜΑΤΑ 10 ΛΕΞΕΩΝ", "B1 LEARNING · 10-WORD WAVES")
                    : undefined
                }
                learnLabel={selectedLevel === "b1" ? t("Εκμάθηση B1", "Learn B1") : undefined}
                reviewLabel={selectedLevel === "b1" ? t("Επανάληψη B1", "Review B1") : undefined}
                onChangeFamiliarity={(wordId, level) => onChangeWordFamiliarity?.(wordId, level)}
                onQuickEvaluateWord={onQuickEvaluateWord}
                onStartModuleMastery={(modWords, modLabel) =>
                  launchModuleMastery(modWords, modLabel)
                }
                onStartModulePractice={
                  onStartPractice && !isSingleModuleSelected && selectedLevel !== "b1"
                    ? (modWords, modLabel, modMode) => {
                        setIsModuleModalOpen(false);
                        onStartPractice(modWords, modLabel, modMode);
                      }
                    : undefined
                }
                onStartModuleTest={
                  !isSingleModuleSelected && selectedLevel !== "b1"
                    ? (modWords, modLabel, modCount) => {
                        setIsModuleModalOpen(false);
                        onStartTest(modWords, modLabel, modCount);
                      }
                    : undefined
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

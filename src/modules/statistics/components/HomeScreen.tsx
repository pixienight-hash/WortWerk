import { useMemo, useRef, useState } from "react";
import { BookMarked } from "lucide-react";
import libraryHeroArtwork from "@/assets/images/library_hero_artwork_1796394507570.jpg";
import {
  BrassFleuronArrow,
  LitLanternIcon,
  OrnateCorners,
  ReturningHourglassIcon,
  WeakeningEmberIcon,
} from "@/core";
import { useAppLang } from "@/core/i18n";
import type { AppTab, PracticeScope, ProgressMeta, Word } from "@/core/types";
import { now } from "@/core/utils";
import { getTodayStudyBriefing } from "@/modules/games-practice/services/study-planner";
import {
  computeOverallVocabProgress,
  getWordFamiliarity,
  type WordFamiliarityLevel,
} from "@/modules/mastery-engine";
import { HomeScopeWordList } from "./HomeScopeWordList";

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
  onSelectB2Module: (categoryId: string | null) => void;
  onSelectWeek?: (weekId: string | null) => void;
  onStartTest: (words: Word[], label: string, count: number) => void;
  onOpenLearn: () => void;
  onChangeWordFamiliarity?: (wordId: string, level: WordFamiliarityLevel) => void;
}

type HomeLedgerView = "none" | "scope" | "weakening" | "returning" | "newToday";

const FIXED_TEST_WORD_COUNT = 20;

function formatChapterIndex(n: number): string {
  return String(n).padStart(2, "0");
}

function previewWordsText(words: Word[], limit = 3): string {
  if (!words.length) return "";
  const head = words.slice(0, limit).map((w) => w.word);
  return words.length > limit ? `${head.join(" · ")} +${words.length - limit}` : head.join(" · ");
}

export function HomeScreen({
  vocab,
  meta,
  selectedLevel,
  selectedB2CategoryId,
  b2ModuleOptions,
  b1Vocab,
  b2Vocab,
  onSelectLevel,
  onSelectB2Module,
  onStartTest,
  onOpenLearn,
  onChangeWordFamiliarity,
}: HomeScreenProps) {
  const { t } = useAppLang();
  const [ledgerView, setLedgerView] = useState<HomeLedgerView>("none");
  const [heroImgError, setHeroImgError] = useState(false);
  const wordLedgerRef = useRef<HTMLDivElement>(null);

  const totalProgress = useMemo(() => computeOverallVocabProgress(vocab), [vocab]);
  const b1Progress = useMemo(() => computeOverallVocabProgress(b1Vocab), [b1Vocab]);
  const b2Progress = useMemo(() => computeOverallVocabProgress(b2Vocab), [b2Vocab]);

  const activeB2Module = useMemo(() => {
    if (selectedLevel !== "b2") return null;
    return (
      b2ModuleOptions.find((m) => m.id === selectedB2CategoryId) ||
      b2ModuleOptions[0] ||
      null
    );
  }, [selectedLevel, b2ModuleOptions, selectedB2CategoryId]);

  const activeTargetWords = useMemo(() => {
    if (selectedLevel === "b1") return b1Vocab;
    return activeB2Module ? activeB2Module.words : b2Vocab;
  }, [selectedLevel, b1Vocab, activeB2Module, b2Vocab]);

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
    () => getTodayStudyBriefing(activeTargetWords, now(), 15),
    [activeTargetWords],
  );

  const effectiveTestCount = Math.min(FIXED_TEST_WORD_COUNT, activeTargetWords.length);

  function revealLedger(nextView: Exclude<HomeLedgerView, "none">) {
    setLedgerView(nextView);
    setTimeout(() => {
      wordLedgerRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    }, 30);
  }

  function toggleBriefingLedger(target: "weakening" | "returning" | "newToday", count: number) {
    if (count === 0) return;
    if (ledgerView === target) {
      setLedgerView("none");
      return;
    }
    revealLedger(target);
  }

  const ledgerConfig = useMemo(() => {
    if (ledgerView === "weakening") {
      return {
        title: `${t("Αδύναμες λέξεις", "Weakening words")} · ${activeLabel}`,
        words: todayBriefing.weakening,
      };
    }
    if (ledgerView === "returning") {
      return {
        title: `${t("Επιστροφές σήμερα", "Returning today")} · ${activeLabel}`,
        words: todayBriefing.returning,
      };
    }
    if (ledgerView === "newToday") {
      return {
        title: `${t("Νέες για σήμερα", "New for today")} · ${activeLabel}`,
        words: todayBriefing.newToLearnToday,
      };
    }
    return {
      title: activeLabel,
      words: activeTargetWords,
    };
  }, [ledgerView, activeLabel, activeTargetWords, todayBriefing, t]);

  const heroSubtitle = useMemo(() => {
    const w = todayBriefing.weakening.length;
    const r = todayBriefing.returning.length;
    if (w > 0 || r > 0) {
      const partsEl: string[] = [];
      const partsEn: string[] = [];
      if (w > 0) {
        partsEl.push(`${w} ${w === 1 ? "αδύναμη λέξη" : "αδύναμες λέξεις"}`);
        partsEn.push(`${w} weakening ${w === 1 ? "word" : "words"}`);
      }
      if (r > 0) {
        partsEl.push(`${r} ${r === 1 ? "επιστροφή επανάληψης" : "επιστροφές επανάληψης"}`);
        partsEn.push(`${r} returning ${r === 1 ? "review" : "reviews"}`);
      }
      return t(
        `Το σημερινό τεστ δίνει προτεραιότητα σε ${partsEl.join(" & ")} μαζί με το υλικό της ενότητας.`,
        `Today's test prioritizes ${partsEn.join(" & ")} alongside the active module's words.`,
      );
    }
    return t(
      "Ελεγχόμενο τεστ 20 λέξεων με προτεραιότητα στις λέξεις που επιστρέφουν, χάνουν ισχύ ή ξεκινούν σήμερα.",
      "Controlled 20-word test prioritizing returning, weakening, and today's new study words.",
    );
  }, [todayBriefing.weakening.length, todayBriefing.returning.length, t]);

  const briefingBuckets = [
    {
      id: "weakening" as const,
      title: t("Γίνονται πιο αδύναμες", "Growing weaker"),
      subtitle: t("Λάθη πρόσφατα, απώλεια ισχύος ή ληξιπρόθεσμες", "Recent misses, slipped mastery, or overdue"),
      emptyText: t("Καμία αδύναμη λέξη τώρα — όλα σταθερά.", "No weakening words right now — all steady."),
      words: todayBriefing.weakening,
      icon: WeakeningEmberIcon,
      accentText: "text-[#6E242B]",
      medallionCls: "border-[#6E242B]/35 bg-gradient-to-b from-[#FCF5F4] to-[#F3E1DF] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]",
      activeBorder: "border-[#6E242B] bg-gradient-to-b from-[#FAF0EF] to-[#F4E4E2] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_3px_10px_rgba(110,36,43,0.10)]",
    },
    {
      id: "returning" as const,
      title: t("Λέξεις που ξαναγυρνάνε", "Returning words"),
      subtitle: t("Επανεξέταση 3, 14 & 20 ημερών για διατήρηση", "3, 14 & 20-day scheduled retention checks"),
      emptyText: t("Καμία προγραμματισμένη επιστροφή για σήμερα.", "No scheduled reviews returning today."),
      words: todayBriefing.returning,
      icon: ReturningHourglassIcon,
      accentText: "text-[#8A6128]",
      medallionCls: "border-[#B89352]/45 bg-gradient-to-b from-[#FCF8EE] to-[#EFE2C6] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]",
      activeBorder: "border-[#9A6B2F] bg-gradient-to-b from-[#FBF6E9] to-[#F3E9D2] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_3px_10px_rgba(154,107,47,0.12)]",
    },
    {
      id: "newToday" as const,
      title: t("Νέες για σήμερα", "New for today"),
      subtitle: t(
        `Επόμενες λέξεις μελέτης (${todayBriefing.allRemainingToLearnCount} υπόλοιπες στην ενότητα)`,
        `Next words to learn (${todayBriefing.allRemainingToLearnCount} left in scope)`,
      ),
      emptyText: t("Όλες οι λέξεις της ενότητας έχουν μελετηθεί.", "All words in this scope have been studied."),
      words: todayBriefing.newToLearnToday,
      icon: LitLanternIcon,
      accentText: "text-[#2F5E45]",
      medallionCls: "border-[#2F5E45]/35 bg-gradient-to-b from-[#F5FAF7] to-[#E2EDE6] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]",
      activeBorder: "border-[#2F5E45] bg-gradient-to-b from-[#EFF6F1] to-[#E4EFE8] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_3px_10px_rgba(47,94,69,0.10)]",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[740px] px-4 pb-10 pt-4 sm:px-6">
      {/* Whisper-quiet Archival Colophon Bar */}
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 px-0.5 text-[11px] tabular-nums text-[#6B5F57]">
        <span className="ww-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#84776D]">
          BIBLIOTHEK · DEUTSCH
        </span>
        <div className="flex items-center gap-2">
          <span>
            <strong className="font-semibold text-[#211B18]">{totalProgress.covered}</strong> / {vocab.length}{" "}
            {t("γνωστές", "known")} · {totalProgress.pct}%
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[#6E242B]">{meta.streak || 0}</strong>{" "}
            {t("ημ. σερί", "day streak")}
          </span>
        </div>
      </div>

      {/* Hero Leather-Bound Library Cover Card — Home hosts the single primary Mastery Test */}
      <section
        aria-label={t("Εξώφυλλο μελέτης WortWerk", "WortWerk study cover")}
        className="relative overflow-hidden rounded-2xl border border-[#72323A]/55 bg-[#4B1D23] text-[#FAF5EB] shadow-[0_14px_32px_rgba(75,29,35,0.22)]"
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
              "linear-gradient(102deg, rgba(64, 24, 29, 0.94) 0%, rgba(78, 30, 35, 0.84) 48%, rgba(44, 24, 22, 0.48) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-xl border border-[#D8B780]/22"
        />
        <OrnateCorners tone="gold-light" />

        <div className="relative z-10 px-6 py-6 sm:px-8 sm:py-7">
          <div className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.15em] text-[#E8CB97]">
            {activeLabel} · {t("ΤΕΣΤ ΗΜΕΡΑΣ", "DAILY TEST")}
          </div>

          <h1
            className="ww-display mt-2 text-[34px] font-semibold leading-[1.05] text-[#FAF5EB] sm:text-[40px]"
            style={{ textWrap: "balance" }}
          >
            WortWerk
          </h1>

          <p className="mt-2 max-w-[44ch] text-[13.5px] leading-relaxed text-[#EFE5D5]">
            {heroSubtitle}
          </p>

          {/* Unboxed Literary Metrics */}
          <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums text-[#E5D7C3]">
            <span>
              <strong className="font-semibold text-[#FAF5EB]">{activeProgress.pct}%</strong>{" "}
              {t("συνολική πρόοδος", "overall progress")} ({activeProgress.covered}/{activeTargetWords.length})
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {familiarityStats.unknown} {t("προς μελέτη", "to study")}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {familiarityStats.recognized} {t("αναγνωρίζω", "recognize")}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {familiarityStats.perfect} {t("τέλεια", "perfect")}
            </span>
          </div>

          {/* Primary Test Action Anchor */}
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4">
            <button
              type="button"
              disabled={activeTargetWords.length === 0}
              onClick={() => onStartTest(activeTargetWords, activeLabel, Math.max(1, effectiveTestCount))}
              className="ww-btn-ivory inline-flex min-h-[50px] items-center justify-center gap-3 whitespace-nowrap px-5 text-[15px] font-semibold"
            >
              <span>
                {t(
                  `Ξεκίνα Τεστ (${effectiveTestCount})`,
                  `Start Test (${effectiveTestCount})`,
                )}
              </span>
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#6E242B]/30 bg-gradient-to-b from-[#792A32] to-[#5B1C23] text-[#F5E4BE] shadow-sm"
              >
                <BrassFleuronArrow size={14} />
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenLearn}
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#D8B780]/28 bg-[#FAF5EB]/10 px-3.5 text-xs font-medium text-[#EFE5D5] transition-colors hover:border-[#D8B780]/55 hover:bg-[#FAF5EB]/16 hover:text-[#FAF5EB]"
            >
              {t(
                "Αίθουσα ελεύθερης εξάσκησης →",
                "Open free practice hall →",
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Today's Adaptive Study Briefing Folio ("Τι να μάθεις σήμερα" — Weakening / Returning / New Today) */}
      <section
        aria-label={t("Τι να μάθεις σήμερα", "What to learn today")}
        className="ww-folio-card relative mt-5 overflow-hidden p-5 sm:p-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 rounded-xl border border-[#C9A86A]/25"
        />
        <OrnateCorners tone="brass" />

        <div className="relative z-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A5D3A]">
                {t(`ΣΗΜΕΡΙΝΟ ΠΛΑΝΟ · ${activeLabel}`, `TODAY'S STUDY PLAN · ${activeLabel}`)}
              </span>
              <h2 className="ww-display mt-1 text-[21px] font-semibold leading-tight text-[#211B18]">
                {t("Τι να μάθεις σήμερα", "What to learn today")}
              </h2>
            </div>
            <span className="ww-mono text-xs font-semibold tabular-nums text-[#6E242B]">
              {todayBriefing.todayQueue.length > 0
                ? t(
                    `${todayBriefing.todayQueue.length} λέξεις προτεραιότητας`,
                    `${todayBriefing.todayQueue.length} priority words`,
                  )
                : t("Όλα ενημερωμένα", "All caught up")}
            </span>
          </div>

          <div
            role="group"
            aria-label={t("Κατηγορίες σημερινής μελέτης", "Today's study categories")}
            className="mt-4 flex flex-col gap-2.5"
          >
            {briefingBuckets.map((bucket) => {
              const Icon = bucket.icon;
              const count = bucket.words.length;
              const isSelected = ledgerView === bucket.id;
              const preview = previewWordsText(bucket.words, 3);
              return (
                <button
                  key={bucket.id}
                  type="button"
                  disabled={count === 0}
                  aria-pressed={isSelected}
                  onClick={() => toggleBriefingLedger(bucket.id, count)}
                  className={`flex w-full items-start justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all duration-150 ${
                    isSelected
                      ? bucket.activeBorder
                      : count > 0
                        ? "border-[#D9CBB2] bg-gradient-to-b from-[#FCF9F2] to-[#F6EFE0] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_1px_3px_rgba(33,27,24,0.04)] hover:border-[#B89352] hover:to-[#F1E6CE]"
                        : "cursor-default border-[#E7DEC9] bg-[#F7F2E8]/75 opacity-80"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${bucket.medallionCls} ${bucket.accentText}`}
                    >
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold leading-snug text-[#211B18]">
                        {bucket.title}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[#5C5149]">{bucket.subtitle}</div>
                      <div className="mt-1 truncate text-[12px] font-medium text-[#3D3530]">
                        {count > 0 ? preview : bucket.emptyText}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 pt-0.5">
                    <span
                      className={`ww-mono inline-flex min-w-[28px] items-center justify-center rounded-lg border px-2 py-0.5 text-xs font-bold tabular-nums ${bucket.medallionCls} ${bucket.accentText}`}
                    >
                      {count}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Vertical Chapter & Level Folio (Bright Archival Parchment Volume with Embossed Filigree Corners) */}
      <section
        aria-label={t("Επιλογή επιπέδου και ενότητας", "Level and module selection")}
        className="ww-folio-card relative mt-5 overflow-hidden p-5 sm:p-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 rounded-xl border border-[#C9A86A]/25"
        />
        <OrnateCorners tone="brass" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-75"
          style={{
            background:
              "radial-gradient(ellipse 68% 44% at 92% 6%, rgba(196, 158, 98, 0.13), transparent 72%)",
          }}
        />

        <div className="relative z-10">
          {/* I. Level */}
          <div>
            <div className="mb-2.5 flex items-baseline justify-between">
              <span className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A5D3A]">
                {t("I. Επίπεδο", "I. Level")}
              </span>
              {selectedLevel === "b1" && (
                <span className="text-xs text-[#6B5F57]">
                  {t("πάτησε για προβολή λέξεων", "tap to inspect words")}
                </span>
              )}
            </div>
            <div
              role="group"
              aria-label={t("Επιλογή επιπέδου", "Select level")}
              className="ww-tray grid grid-cols-2 gap-1.5 p-1.5"
            >
              {[
                { id: "b1" as const, title: "B1", subtitle: t("Θεμέλιο", "Foundation"), total: b1Vocab.length, covered: b1Progress.covered, pct: b1Progress.pct },
                { id: "b2" as const, title: "B2", subtitle: t("Ανώτερο", "Upper"), total: b2Vocab.length, covered: b2Progress.covered, pct: b2Progress.pct },
              ].map((lvl) => {
                const active = selectedLevel === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onSelectLevel(lvl.id);
                      if (lvl.id === "b1") {
                        revealLedger("scope");
                      } else if (ledgerView !== "scope") {
                        setLedgerView("none");
                      }
                    }}
                    className={`flex min-h-[48px] items-center justify-between rounded-[10px] px-4 py-2 text-left transition-all duration-150 ${
                      active
                        ? "ww-tray-tab-active"
                        : "border border-transparent bg-transparent text-[#5C5149] hover:text-[#211B18]"
                    }`}
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="ww-display text-[21px] font-semibold leading-none">{lvl.title}</span>
                      <span
                        className={`hidden text-[11px] sm:inline ${
                          active ? "text-[#7A6B5D]" : "text-[#84776D]"
                        }`}
                      >
                        {lvl.subtitle}
                      </span>
                    </div>
                    <span
                      className={`ww-mono text-xs font-semibold tabular-nums ${
                        active ? "text-[#6E242B]" : "text-[#6B5F57]"
                      }`}
                    >
                      {lvl.covered}/{lvl.total} ({lvl.pct}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* II. Direct Book-Chapter Module Stack (B2: Module 1, Module 2, Όλο το B2) */}
          {selectedLevel === "b2" && b2ModuleOptions.length > 0 && (
            <div className="mt-5 border-t border-[#E6DDD0] pt-4">
              <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                <span className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A5D3A]">
                  {t("II. Ενότητες B2", "II. B2 Modules")}
                </span>
                <span className="text-xs text-[#6B5F57]">
                  {t("πάτησε για άμεση προβολή λέξεων", "tap to open words")}
                </span>
              </div>
              <div
                role="group"
                aria-label={t("Επιλογή ενότητας B2", "Select B2 module")}
                className="flex flex-col gap-2"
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
                        revealLedger("scope");
                      }}
                      className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left transition-all duration-150 ${
                        active
                          ? "border-[#D8B780]/70 bg-gradient-to-b from-[#792A32] to-[#5B1C23] text-[#FAF5EB] shadow-[inset_0_1px_0_rgba(248,228,188,0.22),0_6px_14px_rgba(91,28,35,0.24)]"
                          : "border-[#D5C5AA] bg-gradient-to-b from-[#FCF9F2] to-[#F5EDE0] text-[#211B18] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_1px_3px_rgba(33,27,24,0.04)] hover:border-[#B89352] hover:to-[#EFE3CD]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={`ww-display inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold tabular-nums ${
                            active
                              ? "border-[#E8CB97]/55 bg-[#4A161C]/70 text-[#E8CB97]"
                              : "border-[#CBB690] bg-gradient-to-b from-[#FAF5EB] to-[#EDE1CA] text-[#8A6128]"
                          }`}
                        >
                          {formatChapterIndex(modIdx + 1)}
                        </span>
                        <span className="truncate text-[14.5px] font-semibold">{mod.label}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span
                          className={`hidden h-1 w-14 overflow-hidden rounded-full sm:block ${
                            active ? "bg-[#FAF5EB]/20" : "bg-[#EAE2D3]"
                          }`}
                          aria-hidden="true"
                        >
                          <span
                            className={`block h-full rounded-full transition-[width] duration-300 ${
                              active ? "bg-[#E8CB97]" : "bg-[#9A6B2F]"
                            }`}
                            style={{ width: `${modPct}%` }}
                          />
                        </span>
                        <span
                          className={`ww-mono text-xs font-medium tabular-nums ${
                            active ? "text-[#F2E6D5]" : "text-[#5C5149]"
                          }`}
                        >
                          {modProgress.covered}/{mod.words.length} · {modPct}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Inline Library Lexicon Ledger revealed directly underneath when tapping Module / B1 / Today bucket */}
      {ledgerView !== "none" && (
        <div ref={wordLedgerRef}>
          <HomeScopeWordList
            key={`${selectedLevel}:${activeB2Module?.id ?? "all"}:${ledgerView}`}
            title={ledgerConfig.title}
            words={ledgerConfig.words}
            onChangeFamiliarity={(wordId, level) => onChangeWordFamiliarity?.(wordId, level)}
            onCollapse={() => setLedgerView("none")}
          />
        </div>
      )}
    </div>
  );
}

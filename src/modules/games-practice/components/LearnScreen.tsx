import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, FolderOpen, Layers, ListChecks, PenLine, Shuffle, Star, X } from "lucide-react";
import flashcardsArt from "@/assets/images/learn_flashcards_1796458036593.jpg";
import mcArt from "@/assets/images/learn_multiple_choice_1796458037611.jpg";
import schreibenArt from "@/assets/images/learn_schreiben_1796458037717.jpg";
import mixArt from "@/assets/images/learn_mix_1796458037562.jpg";
import favoritesArt from "@/assets/images/learn_favorites_1796458038941.jpg";
import { BrassFleuronArrow, OrnateCorners } from "@/core";
import { useAppLang, wordPrimaryMeanings } from "@/core/i18n";
import { useAppContext } from "@/core/navigation";
import { now, trueShuffle } from "@/core/utils";
import type { PracticeGame, PracticeScope, ProgressMeta, Word } from "@/core/types";
import { mergeWordProgress } from "@/modules/mastery-engine";
import type { IntensiveSessionResult, TestSessionResult, VocabSessionResult } from "../model/types";
import {
  DAILY_NEW_RECOMMENDED_CAP,
  buildModuleLearningPlan,
  getMasteryTestPool,
  nextStreak,
  pickMasteryTestWords,
} from "../services/study-planner";
import { IntensiveSession, type IntensiveWaveInfo } from "./IntensiveSession";
import { RoundResult } from "./RoundResult";
import { TestSession } from "./TestSession";
import { VocabSession } from "./VocabSession";

function filterByPracticeScope(vocab: Word[], scope: PracticeScope): Word[] {
  if (scope === "b1") {
    return (vocab || []).filter((w) => /^b1(\b|[.\s/+-]|$)/i.test(String(w?.cefr || "").trim()));
  }
  if (scope === "b2") {
    return (vocab || []).filter((w) => /^b2(\b|[.\s/+-]|$)/i.test(String(w?.cefr || "").trim()));
  }
  return [...(vocab || [])];
}

export interface PendingTestLaunch {
  words: Word[];
  label?: string | null;
  count?: number;
  nonce: number;
}

export interface PendingPracticeLaunch {
  words: Word[];
  label?: string | null;
  mode?: FreePracticeMode | "intensive";
  modulePool?: Word[] | null;
  waveCurrent?: number;
  waveTotal?: number;
  nonce: number;
}

export interface LearnScreenProps {
  vocab: Word[];
  updateVocab: (updater: (prev: Word[]) => Word[]) => void;
  meta: ProgressMeta;
  updateMeta: (next: ProgressMeta) => void;
  autoStartDaily?: boolean;
  onAutoStartConsumed?: () => void;
  pendingTestLaunch?: PendingTestLaunch | null;
  onTestLaunchConsumed?: () => void;
  onTestSessionComplete?: () => void;
  pendingPracticeLaunch?: PendingPracticeLaunch | null;
  onPracticeLaunchConsumed?: () => void;
  onPracticeSessionComplete?: () => void;
  practiceScope?: PracticeScope;
  setPracticeScope?: (scope: PracticeScope) => void;
  scopedWordsOverride?: Word[] | null | undefined;
  activeSliceLabel?: string | null | undefined;
  onClearSliceFilter?: (() => void) | undefined;
  renderB2Categories?: (() => ReactNode) | undefined;
}

type FreePracticeMode = PracticeGame | "mix" | "schreiben";
const FIXED_TEST_WORD_COUNT = 20;

export function LearnScreen({
  vocab,
  updateVocab,
  meta,
  updateMeta,
  autoStartDaily = false,
  onAutoStartConsumed,
  pendingTestLaunch = null,
  onTestLaunchConsumed,
  onTestSessionComplete,
  pendingPracticeLaunch = null,
  onPracticeLaunchConsumed,
  onPracticeSessionComplete,
  practiceScope = "all",
  setPracticeScope,
  scopedWordsOverride = null,
  activeSliceLabel = null,
  onClearSliceFilter,
  renderB2Categories,
}: LearnScreenProps) {
  const ctx = useAppContext();
  const { lang, t } = useAppLang();
  const [mode, setMode] = useState<FreePracticeMode | "daily" | "intensive" | null>(null);
  const [customWords, setCustomWords] = useState<Word[] | null>(null);
  const [customLabel, setCustomLabel] = useState<string | null>(null);
  const [intensiveModulePool, setIntensiveModulePool] = useState<Word[] | null>(null);
  const [intensiveWaveMeta, setIntensiveWaveMeta] = useState<{ current: number; total: number }>({
    current: 1,
    total: 1,
  });
  const [intensiveWaveKey, setIntensiveWaveKey] = useState(0);
  const [result, setResult] = useState<VocabSessionResult | null>(null);
  const [activeTest, setActiveTest] = useState<{ words: Word[]; label: string | null } | null>(null);
  const [note, setNote] = useState("");
  const [showB2Drawer, setShowB2Drawer] = useState(false);
  const [failedArt, setFailedArt] = useState<Record<string, boolean>>({});
  const todayStr = new Date().toISOString().slice(0, 10);

  const b1Vocab = useMemo(() => filterByPracticeScope(vocab, "b1"), [vocab]);
  const b2Vocab = useMemo(() => filterByPracticeScope(vocab, "b2"), [vocab]);

  const scopedVocab = useMemo(() => {
    if (scopedWordsOverride && scopedWordsOverride.length > 0) return scopedWordsOverride;
    return filterByPracticeScope(vocab, practiceScope);
  }, [vocab, practiceScope, scopedWordsOverride]);

  const practiceVocab = useMemo(() => {
    if (lang === "el" || lang === "en") return scopedVocab;
    const translated = scopedVocab.filter((w) => wordPrimaryMeanings(w, lang).length > 0);
    return translated.length > 0 ? translated : scopedVocab;
  }, [scopedVocab, lang]);

  const distractorPool = useMemo(() => {
    const scopedTranslated = scopedVocab.filter((w) => wordPrimaryMeanings(w, lang).length > 0);
    if (scopedTranslated.length >= 4) return scopedTranslated;
    const allTranslated = vocab.filter((w) => wordPrimaryMeanings(w, lang).length > 0);
    return allTranslated.length >= 4 ? allTranslated : vocab;
  }, [scopedVocab, vocab, lang]);

  const favs = useMemo(() => practiceVocab.filter((w) => w.fav), [practiceVocab]);
  const masteryTestPool = useMemo(() => getMasteryTestPool(practiceVocab, now()), [practiceVocab]);
  const queuedCount = ctx.queuedCount || 0;
  const effectiveTestSize = Math.min(FIXED_TEST_WORD_COUNT, masteryTestPool.eligible.length);

  const scopeLabel =
    activeSliceLabel ||
    (practiceScope === "b2"
      ? "B2"
      : practiceScope === "b1"
        ? "B1"
        : null);

  useEffect(() => {
    if (pendingTestLaunch && !mode && !result && !activeTest) {
      setNote("");
      const basePool = pendingTestLaunch.words.length > 0 ? pendingTestLaunch.words : practiceVocab;
      const pool =
        lang === "el" || lang === "en"
          ? basePool
          : (() => {
              const tPool = basePool.filter((w) => wordPrimaryMeanings(w, lang).length > 0);
              return tPool.length > 0 ? tPool : basePool;
            })();
      const desired = Math.min(pendingTestLaunch.count || FIXED_TEST_WORD_COUNT, pool.length);
      if (desired > 0) {
        setActiveTest({
          words: pickMasteryTestWords(pool, desired, now()),
          label: pendingTestLaunch.label ?? scopeLabel,
        });
      }
      onTestLaunchConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingTestLaunch?.nonce]);

  useEffect(() => {
    if (pendingPracticeLaunch && !mode && !result && !activeTest) {
      setNote("");
      if (pendingPracticeLaunch.words.length > 0) {
        const filterLangPool = (list: Word[]) => {
          if (lang === "el" || lang === "en") return list;
          const tPool = list.filter((w) => wordPrimaryMeanings(w, lang).length > 0);
          return tPool.length > 0 ? tPool : list;
        };
        const pool = filterLangPool(pendingPracticeLaunch.words);
        const rawModPool = pendingPracticeLaunch.modulePool;
        setCustomWords(pool);
        setCustomLabel(pendingPracticeLaunch.label ?? scopeLabel);
        setIntensiveModulePool(rawModPool && rawModPool.length > 0 ? filterLangPool(rawModPool) : null);
        setIntensiveWaveMeta({
          current: pendingPracticeLaunch.waveCurrent ?? 1,
          total: pendingPracticeLaunch.waveTotal ?? 1,
        });
        setIntensiveWaveKey((k) => k + 1);
        setMode(pendingPracticeLaunch.mode ?? "mix");
      }
      onPracticeLaunchConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPracticeLaunch?.nonce]);

  useEffect(() => {
    if (autoStartDaily && !mode && !result && !activeTest) {
      setNote("");
      if (masteryTestPool.eligible.length > 0) {
        setActiveTest({
          words: pickMasteryTestWords(practiceVocab, Math.max(1, effectiveTestSize), now()),
          label: scopeLabel,
        });
      }
      onAutoStartConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartDaily]);

  function startFav() {
    if (!favs.length) {
      setNote(t("Δεν έχεις αγαπημένα ακόμα — πάτα το ★ σε μια λέξη.", "No favorites yet — tap ★ on any word."));
      return;
    }
    setNote("");
    setCustomLabel(null);
    setCustomWords(trueShuffle(favs).slice(0, 15));
    setMode("mix");
  }

  function sessionMeta(
    extra: Partial<ProgressMeta>,
    entry: { correct: number; total: number; xp: number; kind: string; durationMs: number },
  ) {
    updateMeta({
      ...meta,
      ...nextStreak(meta),
      ...extra,
      sessionLogs: [...(meta.sessionLogs || []), { date: todayStr, ...entry }].slice(-40),
      totalStudyTimeMs: (meta.totalStudyTimeMs || 0) + (entry.durationMs || 0),
    });
  }

  function registerVocabSession(res: VocabSessionResult) {
    const flashGood = res.exposuresGood || 0;
    const totalGood = res.correct + flashGood;
    const totalItems = res.total + (res.exposures || 0);
    const xp = totalGood * 10;
    sessionMeta(
      { xp: (meta.xp || 0) + xp },
      { correct: totalGood, total: totalItems, xp, kind: "vocab", durationMs: res.elapsedMs || 0 },
    );
    setResult(res);
  }

  function registerTest(res: TestSessionResult) {
    const flashGood = res.exposuresGood || 0;
    const gradedTotal = res.scored || 0;
    const logExact = gradedTotal > 0 ? res.exact : flashGood;
    const logNear = gradedTotal > 0 ? res.near : 0;
    const logWrong = gradedTotal > 0 ? res.wrong : Math.max(0, (res.exposures || 0) - flashGood);
    const logTotal = gradedTotal > 0 ? gradedTotal : Math.max(res.total, res.exposures || 0);
    const totalGood = res.exact + res.near + flashGood;
    const sessionTotal = gradedTotal + (res.exposures || 0);
    const xp = totalGood * 10;
    sessionMeta(
      {
        xp: (meta.xp || 0) + xp,
        testLogs: [
          ...(meta.testLogs || []),
          {
            date: todayStr,
            total: logTotal,
            exact: logExact,
            near: logNear,
            synonym: res.synonym,
            wrong: logWrong,
            scope: res.scope || practiceScope,
          },
        ].slice(-12),
      },
      { correct: totalGood, total: sessionTotal || logTotal, xp, kind: "test", durationMs: res.elapsedMs || 0 },
    );
    setActiveTest(null);
    onTestSessionComplete?.();
  }

  const applyUpdates = (updates: Record<string, Word>) =>
    updateVocab((prev) =>
      prev.map((w) => {
        const u = updates[String(w.id)];
        return u ? mergeWordProgress(w, u) : w;
      }),
    );

  const applyIntensiveUpdates = (updatedList: Word[]) => {
    const map: Record<string, Word> = {};
    for (const w of updatedList) {
      map[String(w.id)] = w;
    }
    applyUpdates(map);
  };

  function logIntensiveWaveResult(res: IntensiveSessionResult) {
    const xp = res.masteredCount * 10;
    sessionMeta(
      { xp: (meta.xp || 0) + xp },
      { correct: res.masteredCount, total: res.total, xp, kind: "vocab", durationMs: res.elapsedMs || 0 },
    );
  }

  if (activeTest) {
    return (
      <TestSession
        words={activeTest.words}
        scope={practiceScope}
        scopeLabel={activeTest.label}
        distractorPool={distractorPool}
        onFinish={registerTest}
        onUpdateWords={applyUpdates}
        onExit={() => {
          setActiveTest(null);
          onTestSessionComplete?.();
        }}
      />
    );
  }

  if (mode === "intensive" && customWords && customWords.length > 0) {
    const vocabById = new Map(vocab.map((w) => [String(w.id), w]));
    const syncedPool = intensiveModulePool
      ? intensiveModulePool.map((w) => vocabById.get(String(w.id)) || w)
      : null;

    let waveInfo: IntensiveWaveInfo | null = null;
    if (syncedPool && syncedPool.length > 0) {
      const livePlan = buildModuleLearningPlan(syncedPool, vocab, now());
      const currentWaveIds = new Set(customWords.map((w) => String(w.id)));
      const upcomingWords = livePlan.nextWaveWords.filter((w) => !currentWaveIds.has(String(w.id)));
      const cappedAtDailyLimit = livePlan.dailyLimitReached && upcomingWords.length === 0;
      waveInfo = {
        current: intensiveWaveMeta.current,
        total: Math.max(intensiveWaveMeta.total, intensiveWaveMeta.current),
        nextWaveCount: cappedAtDailyLimit ? 0 : upcomingWords.length,
        dailyNewCompleted: livePlan.newCompletedToday,
        dailyNewCap: DAILY_NEW_RECOMMENDED_CAP,
        dailyCapReached: cappedAtDailyLimit,
        onNextWave: (res, finalWords) => {
          logIntensiveWaveResult(res);
          const mergedMap = new Map<string, Word>();
          for (const w of finalWords) mergedMap.set(String(w.id), w);
          const mergedLevelVocab = vocab.map((w) => {
            const u = mergedMap.get(String(w.id));
            return u ? mergeWordProgress(w, u) : w;
          });
          const mergedModulePool = syncedPool.map((w) => {
            const u = mergedMap.get(String(w.id));
            return u ? mergeWordProgress(w, u) : w;
          });
          const nextPlan = buildModuleLearningPlan(mergedModulePool, mergedLevelVocab, now());
          const nextWave = nextPlan.nextWaveWords.filter((w) => !currentWaveIds.has(String(w.id)));
          if (nextWave.length === 0) {
            setMode(null);
            setCustomWords(null);
            setCustomLabel(null);
            setIntensiveModulePool(null);
            onPracticeSessionComplete?.();
            return;
          }
          setCustomWords(nextWave);
          setIntensiveWaveMeta((prev) => ({
            current: prev.current + 1,
            total: Math.max(prev.total, prev.current + 1),
          }));
          setIntensiveWaveKey((k) => k + 1);
        },
      };
    }

    return (
      <IntensiveSession
        key={intensiveWaveKey}
        initialWords={customWords}
        distractorPool={distractorPool}
        scopeLabel={customLabel || scopeLabel}
        waveInfo={waveInfo}
        onUpdateWords={applyIntensiveUpdates}
        onFinish={(res) => {
          logIntensiveWaveResult(res);
          setMode(null);
          setCustomWords(null);
          setCustomLabel(null);
          setIntensiveModulePool(null);
          onPracticeSessionComplete?.();
        }}
        onExit={() => {
          setMode(null);
          setCustomWords(null);
          setCustomLabel(null);
          setIntensiveModulePool(null);
          onPracticeSessionComplete?.();
        }}
      />
    );
  }

  if (mode && mode !== "intensive" && !result) {
    return (
      <VocabSession
        vocab={practiceVocab}
        distractorPool={distractorPool}
        scopeLabel={customLabel || scopeLabel}
        mode={mode}
        size={customWords ? customWords.length : Math.min(12, Math.max(1, practiceVocab.length))}
        customWords={customWords}
        onFinish={registerVocabSession}
        onUpdateWords={applyUpdates}
        onExit={() => {
          setMode(null);
          setCustomWords(null);
          setCustomLabel(null);
          setIntensiveModulePool(null);
          onPracticeSessionComplete?.();
        }}
      />
    );
  }

  if (result) {
    return (
      <RoundResult
        result={result}
        onDone={() => {
          setResult(null);
          setMode(null);
          setCustomWords(null);
          setCustomLabel(null);
          onPracticeSessionComplete?.();
        }}
        onRetryMissed={(missedWords) => {
          setResult(null);
          setCustomWords(missedWords);
          setMode("schreiben");
        }}
      />
    );
  }

  const freeModes: {
    id: FreePracticeMode;
    plateNo: string;
    label: string;
    desc: string;
    artwork: string;
    icon: typeof Shuffle;
    fallbackBg: string;
    tintColor: string;
  }[] = [
    {
      id: "flashcard",
      plateNo: "I",
      label: t("Karteikarten", "Flashcards"),
      desc: t("Αναστροφή & αξιολόγηση", "Flip & self-rate"),
      artwork: flashcardsArt,
      icon: Layers,
      fallbackBg: "linear-gradient(145deg, #2D4535 0%, #3E5A47 100%)",
      tintColor: "#2F5E45",
    },
    {
      id: "mc",
      plateNo: "II",
      label: "Multiple Choice",
      desc: t("4 επιλογές", "4 choices"),
      artwork: mcArt,
      icon: ListChecks,
      fallbackBg: "linear-gradient(145deg, #4B1D23 0%, #64252D 100%)",
      tintColor: "#6E242B",
    },
    {
      id: "schreiben",
      plateNo: "III",
      label: "Schreiben",
      desc: t("Κενό, πρόταση & γραφή", "Cloze, context & typing"),
      artwork: schreibenArt,
      icon: PenLine,
      fallbackBg: "linear-gradient(145deg, #22384D 0%, #2F4F6C 100%)",
      tintColor: "#2A4B6C",
    },
    {
      id: "mix",
      plateNo: "IV",
      label: "Mix",
      desc: t("Κάρτες, MC & Schreiben", "Cards, MC & Schreiben"),
      artwork: mixArt,
      icon: Shuffle,
      fallbackBg: "linear-gradient(145deg, #5C3D19 0%, #7A5222 100%)",
      tintColor: "#784A10",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[820px] px-4 pb-8 pt-4 sm:px-6">
      {/* Archival Recessed Scope Control */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label={t("Επιλογή επιπέδου εξάσκησης", "Select practice scope")}
          className="ww-tray grid flex-1 grid-cols-3 gap-1 p-1"
        >
          {(
            [
              { id: "b1" as const, label: "B1", count: b1Vocab.length },
              { id: "b2" as const, label: "B2", count: b2Vocab.length },
              { id: "all" as const, label: t("Όλα", "All"), count: vocab.length },
            ] as const
          ).map((opt) => {
            const active = practiceScope === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setNote("");
                  onClearSliceFilter?.();
                  setPracticeScope?.(opt.id);
                }}
                className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-[9px] text-xs font-semibold transition-all duration-150 ${
                  active
                    ? "ww-tray-tab-active"
                    : "border border-transparent bg-transparent text-[#5C5149] hover:text-[#211B18]"
                }`}
              >
                <span>{opt.label}</span>
                <span className="ww-mono text-[11px] font-medium opacity-75">({opt.count})</span>
              </button>
            );
          })}
        </div>

        {activeSliceLabel && onClearSliceFilter && (
          <button
            type="button"
            onClick={onClearSliceFilter}
            className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#B89352]/45 bg-gradient-to-b from-[#FAF5EB] to-[#EDE1CA] px-3 text-xs font-semibold text-[#6E242B] shadow-sm transition-colors hover:border-[#6E242B]/40"
          >
            <span>{activeSliceLabel}</span>
            <X size={12} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Archival Free Practice Hall Banner (Test lives strictly on Home — zero duplicate Test here) */}
      <section
        aria-label={t("Αίθουσα ελεύθερης εξάσκησης", "Free practice hall")}
        className="ww-hero-card ww-pop relative mb-5 overflow-hidden px-5 py-4 text-[#FAF5EB] sm:px-6 sm:py-5"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 rounded-[14px] border border-[#D8B780]/20"
        />
        <OrnateCorners tone="gold-light" />
        <div className="relative z-10 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#D8B780]">
              <span>LERNEN · {t("ΕΛΕΥΘΕΡΗ ΕΞΑΣΚΗΣΗ", "FREE PRACTICE")}</span>
              {scopeLabel && (
                <span className="text-[#C9BDAC]">
                  {" "}
                  <span aria-hidden="true">·</span> {scopeLabel}
                </span>
              )}
            </div>
            <h1 className="ww-display mt-1.5 text-[24px] font-bold leading-tight text-[#FAF5EB]">
              {t("Αίθουσα Εξάσκησης", "Practice Hall")}
            </h1>
            <p className="mt-1 max-w-[54ch] text-[12.5px] leading-relaxed text-[#E3D7C5]">
              {t(
                "Διάλεξε παιχνίδι για ελεύθερη μελέτη με το δικό σου ρυθμό. Τα προγραμματισμένα τεστ και οι λέξεις ημέρας βρίσκονται στην αρχική σελίδα.",
                "Pick any game below to practice freely at your own pace. Scheduled tests and today's briefing live on Home.",
              )}
            </p>
          </div>
          <span className="ww-mono text-xs font-semibold tabular-nums text-[#E8CB97]">
            {scopedVocab.length} {t("λέξεις", "words")}
          </span>
        </div>
      </section>

      {queuedCount > 0 && (
        <div className="ww-tag-card mb-5 flex items-center justify-between gap-3 px-4 py-3.5">
          <div>
            <div className="text-sm font-semibold text-[#211B18]">
              {queuedCount} {t("λέξεις σε αναμονή", "queued words")}
            </div>
            <div className="mt-0.5 text-xs text-[#5C5149]">
              {t("Ενεργοποιούνται αυτόματα 10 τη μέρα.", "10 activate automatically each day.")}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const n = ctx.activateMore(10);
              setNote(n ? t(`Ενεργοποιήθηκαν ${n} ακόμα λέξεις.`, `Activated ${n} more words.`) : "");
            }}
            className="ww-btn-secondary shrink-0 px-3.5 py-2 text-xs font-semibold"
          >
            {t("+10 ακόμα", "+10 more")}
          </button>
        </div>
      )}

      {note && (
        <div className="ww-pop mb-3 text-[13px] font-medium text-[#9A6B2F]">{note}</div>
      )}

      {/* Ornate Illustrated Free Practice Folio Plates */}
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <span className="ww-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A5D3A]">
          {t("Παιχνίδια εξάσκησης", "Practice games")}
          {scopeLabel ? ` · ${scopeLabel}` : ""}
        </span>
        <span className="ww-mono text-xs tabular-nums text-[#84776D]">
          4 {t("τρόποι", "modes")}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {freeModes.map((m) => {
          const Icon = m.icon;
          const imgBroken = Boolean(failedArt[m.id]);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                if (!scopedVocab.length) {
                  setNote(t("Δεν υπάρχουν διαθέσιμες λέξεις.", "No words available."));
                  return;
                }
                setNote("");
                setCustomLabel(null);
                setCustomWords(null);
                setMode(m.id);
              }}
              className="group ww-folio-card relative flex flex-col overflow-hidden p-0 text-left transition-all duration-150 hover:border-[#B89352] hover:shadow-[0_10px_24px_rgba(75,29,35,0.12)] active:scale-[0.99]"
            >
              {/* Framed Artwork Plate */}
              <div
                aria-hidden="true"
                className="relative h-32 w-full overflow-hidden border-b border-[#D8CBB4] bg-[#3B2621]"
              >
                {!imgBroken ? (
                  <img
                    src={m.artwork}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setFailedArt((prev) => ({ ...prev, [m.id]: true }))}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center"
                    style={{ background: m.fallbackBg }}
                  >
                    <Icon size={34} strokeWidth={1.4} className="text-[#E8CB97]/85" />
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#211B18]/45 via-transparent to-[#211B18]/10" />
                <div className="pointer-events-none absolute inset-2 rounded-[10px] border border-[#FAF5EB]/28" />
                <span className="ww-display absolute right-3 bottom-2 text-[11px] font-semibold tracking-[0.14em] text-[#FAF5EB]/90 drop-shadow">
                  {m.plateNo}
                </span>
              </div>

              {/* Vellum Label & Action Footer */}
              <div className="relative flex flex-1 items-end justify-between gap-2 p-4">
                <div className="min-w-0">
                  <div className="ww-display text-[17px] font-semibold leading-snug text-[#211B18]">
                    {m.label}
                  </div>
                  <div className="mt-0.5 text-xs text-[#5C5149]">{m.desc}</div>
                </div>
                <span
                  aria-hidden="true"
                  className="ww-seal-medallion flex h-9 w-9 shrink-0 items-center justify-center text-[#6E242B] transition-all group-hover:border-[#6E242B]/45 group-hover:bg-gradient-to-b group-hover:from-[#792A32] group-hover:to-[#5B1C23] group-hover:text-[#FAF5EB]"
                >
                  <BrassFleuronArrow size={14} />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Ornate Favorites Bookplate Banner Card */}
      <button
        type="button"
        onClick={startFav}
        className="group ww-folio-card relative mt-3 flex w-full flex-col overflow-hidden p-0 text-left transition-all duration-150 hover:border-[#B89352] hover:shadow-[0_10px_24px_rgba(75,29,35,0.12)] active:scale-[0.99] sm:flex-row sm:items-stretch"
      >
        <div
          aria-hidden="true"
          className="relative h-28 w-full shrink-0 overflow-hidden border-b border-[#D8CBB4] bg-[#3B2621] sm:h-auto sm:w-44 sm:border-r sm:border-b-0"
        >
          {!failedArt.favorites ? (
            <img
              src={favoritesArt}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setFailedArt((prev) => ({ ...prev, favorites: true }))}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#5C3D19] to-[#4B1D23]">
              <Star size={30} strokeWidth={1.5} className="text-[#E8CB97]" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#211B18]/35 via-transparent to-transparent" />
          <div className="pointer-events-none absolute inset-2 rounded-[10px] border border-[#FAF5EB]/28" />
        </div>

        <div className="relative flex flex-1 items-center justify-between gap-3 p-4 sm:px-5">
          <OrnateCorners tone="brass" />
          <div className="relative z-10 min-w-0">
            <div className="ww-display text-[17px] font-semibold text-[#211B18]">
              {t("Αγαπημένα", "Favorites")}
            </div>
            <div className="mt-0.5 text-xs text-[#5C5149]">
              {favs.length} {t("αποθηκευμένες λέξεις για επανάληψη", "saved words for review")}
            </div>
          </div>
          <span
            aria-hidden="true"
            className="ww-seal-medallion relative z-10 flex h-9 w-9 shrink-0 items-center justify-center text-[#6E242B] transition-all group-hover:border-[#6E242B]/45 group-hover:bg-gradient-to-b group-hover:from-[#792A32] group-hover:to-[#5B1C23] group-hover:text-[#FAF5EB]"
          >
            <BrassFleuronArrow size={14} />
          </span>
        </div>
      </button>

      {practiceScope === "b2" && renderB2Categories && (
        <div className="mt-5">
          <button
            type="button"
            aria-expanded={showB2Drawer}
            onClick={() => setShowB2Drawer((prev) => !prev)}
            className="ww-btn-secondary flex min-h-[44px] w-full items-center justify-between px-4 py-2 text-xs font-semibold text-[#211B18]"
          >
            <span className="inline-flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="ww-seal-medallion flex h-6 w-6 items-center justify-center text-[#6E242B]"
              >
                <FolderOpen size={12} />
              </span>
              {t("Κατηγορίες B2 & Εισαγωγή JSON", "B2 Categories & JSON Import")}
            </span>
            {showB2Drawer ? (
              <ChevronUp size={15} className="text-[#8A6128]" aria-hidden="true" />
            ) : (
              <ChevronDown size={15} className="text-[#8A6128]" aria-hidden="true" />
            )}
          </button>
          {showB2Drawer && <div className="mt-3">{renderB2Categories()}</div>}
        </div>
      )}
    </div>
  );
}

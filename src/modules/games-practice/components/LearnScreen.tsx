import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronRight, Layers, ListChecks, PenLine, Shuffle, Sparkles, Star } from "lucide-react";
import { useAppLang, wordPrimaryMeanings } from "@/core/i18n";
import { useAppContext } from "@/core/navigation";
import { Pill } from "@/core/ui";
import { DAY, dateStr, localDay, now, trueShuffle } from "@/core/utils";
import type { DailyPlanStepId, PracticeGame, PracticeScope, ProgressMeta, Word } from "@/core/types";
import {
  isKnownOrAcquired,
  isMasteredToday,
  isScheduledReviewDue,
  mastery,
  mergeWordProgress,
} from "@/modules/mastery-engine";
import type { IntensiveSessionResult, TestSessionResult, VocabSessionResult } from "../model/types";
import {
  getDailyPracticeWords,
  getHeuteLernenPlan,
  getMasteryTestPool,
  HEUTE_LERNEN_BONUS_STEP,
  HEUTE_LERNEN_GOAL_OPTIONS,
  HEUTE_LERNEN_WAVE_SIZE,
  nextStreak,
  pickMasteryTestWords,
  resolveDailyWordGoal,
  selectDailyReviewBatch,
} from "../services/study-planner";
import { IntensiveSession } from "./IntensiveSession";
import { RoundResult } from "./RoundResult";
import { TestSession } from "./TestSession";
import { VocabSession } from "./VocabSession";

function filterByPracticeScope(vocab: Word[], scope: PracticeScope): Word[] {
  if (scope === "b2") {
    return (vocab || []).filter((w) => /^b2(\b|[.\s/+-]|$)/i.test(String(w?.cefr || "").trim()));
  }
  return [...(vocab || [])];
}

export interface PendingPlanLaunch {
  step: DailyPlanStepId;
  words: Word[];
  label?: string | null;
  nonce: number;
}

export interface LearnScreenProps {
  vocab: Word[];
  updateVocab: (updater: (prev: Word[]) => Word[]) => void;
  meta: ProgressMeta;
  updateMeta: (next: ProgressMeta) => void;
  autoStartDaily?: boolean;
  onAutoStartConsumed?: () => void;
  pendingPlanLaunch?: PendingPlanLaunch | null;
  onPlanLaunchConsumed?: () => void;
  practiceScope?: PracticeScope;
  setPracticeScope?: (scope: PracticeScope) => void;
  b2VocabOverride?: Word[] | undefined;
  b2CategoryLabel?: string | null | undefined;
  renderB2Categories?: ((opts: { onPracticeCategory: (words: Word[]) => void }) => ReactNode) | undefined;
  renderB2Tracker?: (opts: {
    onPracticeModule: (words: Word[]) => void;
    onPracticeClosest: (words: Word[]) => void;
  }) => ReactNode;
}

export function LearnScreen({
  vocab,
  updateVocab,
  meta,
  updateMeta,
  autoStartDaily = false,
  onAutoStartConsumed,
  pendingPlanLaunch = null,
  onPlanLaunchConsumed,
  practiceScope = "all",
  setPracticeScope,
  b2VocabOverride,
  b2CategoryLabel = null,
  renderB2Categories,
  renderB2Tracker,
}: LearnScreenProps) {
  const ctx = useAppContext();
  const { lang, t } = useAppLang();
  const [mode, setMode] = useState<PracticeGame | "mix" | "daily" | null>(null);
  const [customWords, setCustomWords] = useState<Word[] | null>(null);
  const [result, setResult] = useState<VocabSessionResult | null>(null);
  const [showIntensive, setShowIntensive] = useState(false);
  const [customIntensive, setCustomIntensive] = useState<{ words: Word[]; label: string | null } | null>(null);
  const [intensiveKey, setIntensiveKey] = useState(0);
  const [testWords, setTestWords] = useState<Word[] | null>(null);
  const [note, setNote] = useState("");
  const todayStr = dateStr(now());
  const b2Vocab = useMemo(() => filterByPracticeScope(vocab, "b2"), [vocab]);
  const isB2Only = practiceScope === "b2";
  const hasB2Category = isB2Only && Boolean(b2CategoryLabel);
  const [freePracticeLimit, setFreePracticeLimit] = useState<"all" | 10 | 20>(
    hasB2Category ? "all" : 10,
  );
  const [testLimitMode, setTestLimitMode] = useState<"all" | 20>(hasB2Category ? "all" : 20);
  const [heuteAllModule, setHeuteAllModule] = useState(false);

  useEffect(() => {
    if (hasB2Category) {
      setFreePracticeLimit("all");
      setTestLimitMode("all");
      setHeuteAllModule(false);
    } else {
      setFreePracticeLimit(10);
      setTestLimitMode(20);
      setHeuteAllModule(false);
    }
  }, [hasB2Category, b2CategoryLabel]);

  const scopedVocab = useMemo(() => {
    if (practiceScope === "b2" && b2VocabOverride) return b2VocabOverride;
    return filterByPracticeScope(vocab, practiceScope);
  }, [vocab, practiceScope, b2VocabOverride]);
  const distractorPool = useMemo(() => {
    const withMeaning = scopedVocab.filter((w) => wordPrimaryMeanings(w, lang).length > 0);
    return withMeaning.length >= 4 ? scopedVocab : vocab;
  }, [scopedVocab, vocab, lang]);
  const dailyGoal = useMemo(() => resolveDailyWordGoal(meta, now()), [meta]);
  const daily = useMemo(() => getDailyPracticeWords(scopedVocab), [scopedVocab]);
  const eligibleHeuteCount = useMemo(
    () =>
      scopedVocab.filter(
        (w) =>
          w &&
          !w.queued &&
          !isKnownOrAcquired(w) &&
          (isMasteredToday(w, now()) || !mastery(w).mastered || isScheduledReviewDue(w, now())),
      ).length,
    [scopedVocab],
  );
  const effectiveHeuteGoal =
    hasB2Category && heuteAllModule && eligibleHeuteCount > 0
      ? eligibleHeuteCount
      : dailyGoal.effectiveGoal;
  const heutePlan = useMemo(
    () => getHeuteLernenPlan(scopedVocab, now(), effectiveHeuteGoal),
    [scopedVocab, effectiveHeuteGoal],
  );
  const canAddHeuteBonus = heutePlan.words.length < eligibleHeuteCount;
  const favs = scopedVocab.filter((w) => w.fav);
  const masteryTestPool = useMemo(() => getMasteryTestPool(scopedVocab, now()), [scopedVocab]);
  const scopedTestLogs = (meta.testLogs || []).filter((l) => (isB2Only ? l.scope === "b2" : true));
  const lastTest = scopedTestLogs.slice(-1)[0];
  const daysSinceTest = lastTest
    ? Math.floor((now() - new Date(lastTest.date + "T12:00:00Z").getTime()) / DAY)
    : null;
  const queuedCount = ctx.queuedCount || 0;
  const effectiveFreeSize =
    freePracticeLimit === "all" ? Math.max(1, scopedVocab.length) : freePracticeLimit;
  const testSize =
    testLimitMode === "all"
      ? masteryTestPool.eligible.length
      : Math.min(20, masteryTestPool.eligible.length);
  const activeScopeLabel = isB2Only
    ? b2CategoryLabel
      ? `B2 · ${b2CategoryLabel}`
      : t("Μόνο B2", "B2 Only")
    : null;

  function setDailyWordGoal(nextGoal: number) {
    setNote("");
    setHeuteAllModule(false);
    updateMeta({ ...meta, dailyWordGoal: nextGoal });
  }

  function addBonusAndContinue(completedRes: IntensiveSessionResult | null) {
    const dayKey = localDay(now());
    const nextExtra = dailyGoal.bonusToday + HEUTE_LERNEN_BONUS_STEP;
    const baseNext: ProgressMeta = completedRes
      ? {
          ...meta,
          ...nextStreak(meta),
          xp: (meta.xp || 0) + completedRes.masteredCount * 15,
          sessionLogs: [
            ...(meta.sessionLogs || []),
            {
              date: todayStr,
              correct: completedRes.masteredCount,
              total: completedRes.total,
              xp: completedRes.masteredCount * 15,
              kind: "intensive",
              durationMs: completedRes.elapsedMs || 0,
            },
          ].slice(-40),
          totalStudyTimeMs: (meta.totalStudyTimeMs || 0) + (completedRes.elapsedMs || 0),
        }
      : { ...meta };
    updateMeta({ ...baseNext, dailyBonus: { day: dayKey, extra: nextExtra } });
    setNote("");
    setIntensiveKey((k) => k + 1);
    setShowIntensive(true);
  }

  function startHeuteLernen() {
    if (!heutePlan.remaining.length) {
      setNote(
        isB2Only
          ? t(
              "Έχεις ολοκληρώσει όλες τις σημερινές B2 λέξεις του Heute lernen!",
              "You've completed all of today's B2 Heute lernen words!",
            )
          : t(
              "Έχεις ολοκληρώσει όλες τις σημερινές λέξεις του Heute lernen!",
              "You've completed all of today's Heute lernen words!",
            ),
      );
      return;
    }
    setNote("");
    setShowIntensive(true);
  }

  function startDaily() {
    if (!daily.all.length) {
      setNote(
        isB2Only
          ? t(
              "Δεν υπάρχουν B2 λέξεις σε επανάληψη (1, 3, 7, 10, 15 ημερών) σήμερα.",
              "No B2 words are due for spaced repetition today.",
            )
          : t(
              "Καμία λέξη δεν είναι σε επανάληψη (1, 3, 7, 10, 15 ημερών) σήμερα.",
              "No words are due for spaced repetition today.",
            ),
      );
      return;
    }
    setNote("");
    setCustomWords(selectDailyReviewBatch(daily.due, daily.maintenance, now()));
    setMode("daily");
  }

  useEffect(() => {
    if (pendingPlanLaunch && !mode && !result && !showIntensive && !testWords) {
      setNote("");
      if (pendingPlanLaunch.step === "reviews") {
        if (pendingPlanLaunch.words.length > 0) {
          setCustomIntensive({
            words: pendingPlanLaunch.words,
            label: pendingPlanLaunch.label ?? t("Επαναλήψεις", "Reviews"),
          });
          setIntensiveKey((k) => k + 1);
          setShowIntensive(true);
        }
      } else if (pendingPlanLaunch.step === "newWords") {
        setCustomIntensive(null);
        if (pendingPlanLaunch.words.length > 0) {
          setCustomIntensive({
            words: pendingPlanLaunch.words,
            label: pendingPlanLaunch.label ?? activeScopeLabel,
          });
          setIntensiveKey((k) => k + 1);
          setShowIntensive(true);
        } else if (heutePlan.remaining.length > 0) {
          setIntensiveKey((k) => k + 1);
          setShowIntensive(true);
        }
      } else if (pendingPlanLaunch.step === "masteryBoost") {
        if (pendingPlanLaunch.words.length > 0) {
          setTestWords(pendingPlanLaunch.words);
        }
      }
      onPlanLaunchConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPlanLaunch?.nonce]);

  useEffect(() => {
    if (autoStartDaily && !mode && !result && !showIntensive) {
      setCustomIntensive(null);
      if (heutePlan.remaining.length > 0) {
        setNote("");
        setShowIntensive(true);
      } else if (daily.all.length > 0) {
        startDaily();
      } else {
        setNote(t("Έχεις ολοκληρώσει το σημερινό Heute lernen!", "You've completed today's Heute lernen!"));
      }
      onAutoStartConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartDaily]);

  function startFav() {
    if (!favs.length) {
      setNote(
        isB2Only
          ? t(
              "Δεν έχεις αγαπημένες B2 λέξεις ακόμα — πάτα το ★ σε μια λέξη B2.",
              "No favorite B2 words yet — tap ★ on a B2 word.",
            )
          : t("Δεν έχεις αγαπημένα ακόμα — πάτα το ★ σε μια λέξη.", "No favorites yet — tap ★ on any word."),
      );
      return;
    }
    setNote("");
    setCustomWords(
      freePracticeLimit === "all" || hasB2Category ? trueShuffle(favs) : trueShuffle(favs).slice(0, 20),
    );
    setMode("mix");
  }

  function startModuleB2(words: Word[]) {
    if (!words || !words.length) return;
    setNote("");
    setCustomWords(words);
    setMode("mix");
  }

  function startTest() {
    if (masteryTestPool.eligible.length === 0) {
      setNote(
        isB2Only
          ? b2CategoryLabel
            ? t(
                `Η κατηγορία «${b2CategoryLabel}» δεν έχει ακόμα λέξεις για τεστ.`,
                `Category “${b2CategoryLabel}” has no words for a test yet.`,
              )
            : t(
                "Δεν υπάρχουν διαθέσιμες B2 λέξεις για τεστ.",
                "No B2 words available for a test.",
              )
          : t(
              "Δεν υπάρχουν διαθέσιμες λέξεις για τεστ.",
              "No available words for a test.",
            ),
      );
      return;
    }
    setNote("");
    setTestWords(pickMasteryTestWords(scopedVocab, Math.max(1, testSize), now()));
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
    const xp = res.correct * 10;
    sessionMeta(
      { xp: (meta.xp || 0) + xp },
      { correct: res.correct, total: res.total, xp, kind: "vocab", durationMs: res.elapsedMs || 0 },
    );
    setResult(res);
  }

  function registerIntensiveSession(res: IntensiveSessionResult) {
    const xp = res.masteredCount * 15;
    sessionMeta(
      { xp: (meta.xp || 0) + xp },
      { correct: res.masteredCount, total: res.total, xp, kind: "intensive", durationMs: res.elapsedMs || 0 },
    );
    setCustomIntensive(null);
    setShowIntensive(false);
  }

  function advanceWaveAndContinue(completedRes: IntensiveSessionResult) {
    const xp = completedRes.masteredCount * 15;
    sessionMeta(
      { xp: (meta.xp || 0) + xp },
      {
        correct: completedRes.masteredCount,
        total: completedRes.total,
        xp,
        kind: "intensive",
        durationMs: completedRes.elapsedMs || 0,
      },
    );
    setIntensiveKey((k) => k + 1);
    setShowIntensive(true);
  }

  function registerTest(res: TestSessionResult) {
    const xp = (res.exact + res.near) * 10;
    sessionMeta(
      {
        xp: (meta.xp || 0) + xp,
        testLogs: [
          ...(meta.testLogs || []),
          {
            date: todayStr,
            total: res.total,
            exact: res.exact,
            near: res.near,
            synonym: res.synonym,
            wrong: res.wrong,
            scope: res.scope || practiceScope,
          },
        ].slice(-12),
      },
      { correct: res.exact + res.near, total: res.total, xp, kind: "test", durationMs: res.elapsedMs || 0 },
    );
    setTestWords(null);
  }

  const mergeSessionWord = (prevWord: Word, nextWord: Word): Word =>
    mergeWordProgress(prevWord, nextWord);

  const applyUpdates = (updates: Record<string, Word>) =>
    updateVocab((prev) =>
      prev.map((w) => {
        const u = updates[String(w.id)];
        return u ? mergeSessionWord(w, u) : w;
      }),
    );

  if (showIntensive) {
    const isWaveMode =
      !customIntensive &&
      heuteAllModule &&
      heutePlan.words.length > HEUTE_LERNEN_WAVE_SIZE;
    const waveWords = isWaveMode
      ? heutePlan.remaining.slice(0, HEUTE_LERNEN_WAVE_SIZE)
      : customIntensive
        ? customIntensive.words
        : heutePlan.words;
    const totalWaves = isWaveMode
      ? Math.max(1, Math.ceil(heutePlan.words.length / HEUTE_LERNEN_WAVE_SIZE))
      : 1;
    const currentWave = isWaveMode
      ? Math.min(totalWaves, Math.floor(heutePlan.completed.length / HEUTE_LERNEN_WAVE_SIZE) + 1)
      : 1;
    const nextWaveCount = isWaveMode
      ? Math.min(HEUTE_LERNEN_WAVE_SIZE, Math.max(0, heutePlan.remaining.length - waveWords.length))
      : 0;
    return (
      <IntensiveSession
        key={`${practiceScope}-${b2CategoryLabel || "all"}-${intensiveKey}-${effectiveHeuteGoal}-${customIntensive ? "custom" : "plan"}`}
        initialWords={waveWords}
        distractorPool={distractorPool}
        scopeLabel={customIntensive ? customIntensive.label : activeScopeLabel}
        canAddBonus={!customIntensive && !isWaveMode && canAddHeuteBonus}
        onAddBonus={addBonusAndContinue}
        waveInfo={
          isWaveMode
            ? {
                current: currentWave,
                total: totalWaves,
                nextWaveCount,
                onNextWave: advanceWaveAndContinue,
              }
            : null
        }
        onUpdateWords={(updated) => {
          const byId = new Map(updated.map((u) => [String(u.id), u]));
          updateVocab((prev) =>
            prev.map((w) => {
              const u = byId.get(String(w.id));
              return u ? mergeSessionWord(w, u) : w;
            }),
          );
        }}
        onFinish={registerIntensiveSession}
        onExit={() => {
          setCustomIntensive(null);
          setShowIntensive(false);
        }}
      />
    );
  }
  if (testWords) {
    return (
      <TestSession
        words={testWords}
        scope={practiceScope}
        scopeLabel={activeScopeLabel}
        distractorPool={distractorPool}
        onFinish={registerTest}
        onUpdateWords={applyUpdates}
        onExit={() => setTestWords(null)}
      />
    );
  }
  if (mode && !result) {
    return (
      <VocabSession
        vocab={scopedVocab}
        distractorPool={distractorPool}
        scopeLabel={activeScopeLabel}
        mode={mode}
        size={effectiveFreeSize}
        customWords={customWords}
        onFinish={registerVocabSession}
        onUpdateWords={applyUpdates}
        onExit={() => {
          setMode(null);
          setCustomWords(null);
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
        }}
        onRetryMissed={(missedWords) => {
          setResult(null);
          setCustomWords(missedWords);
          setMode("mix");
        }}
      />
    );
  }

  const modes: {
    id: PracticeGame | "mix" | "fav";
    label: string;
    desc: string;
    icon: typeof Shuffle;
    color: string;
  }[] = [
    { id: "mix", label: "Mix", desc: t("Όλα τα 5 παιχνίδια", "All 5 exercises"), icon: Shuffle, color: "#CB9146" },
    {
      id: "flashcard",
      label: t("Karteikarten", "Flashcards"),
      desc: t("Umdrehen & bewerten", "Flip & self-rate"),
      icon: Layers,
      color: "#4FA091",
    },
    { id: "mc", label: "Multiple Choice", desc: t("4 Antworten", "4 choices"), icon: ListChecks, color: "#C1543C" },
    { id: "fill", label: "Lückentext", desc: t("Wort eintippen", "Type missing word"), icon: PenLine, color: "#8B7BC7" },
    {
      id: "context",
      label: t("Νέο συμφραζόμενο", "New context"),
      desc: t("Γραφή σε πρόταση", "Type in sentence"),
      icon: PenLine,
      color: "#4FA091",
    },
    {
      id: "recall",
      label: t("Γράψιμο", "Typed Recall"),
      desc: t("Ελληνικά → Γερμανικά", "English → German"),
      icon: PenLine,
      color: "#5B8DB8",
    },
    {
      id: "fav",
      label: t("Αγαπημένα", "Favorites"),
      desc: `${favs.length} ${isB2Only ? "B2 " : ""}${t("λέξεις", "words")}`,
      icon: Star,
      color: "#CB9146",
    },
  ];

  return (
    <div style={{ padding: "4px 20px 24px" }}>
      <div className="ww-tag-card" style={{ padding: "12px 14px", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
          <span className="ww-mono" style={{ fontSize: 11, color: "#8B8680", textTransform: "uppercase", letterSpacing: 0.6 }}>
            {t("Επίπεδο εξάσκησης", "Practice scope")}
          </span>
          {isB2Only && <Pill color="#4FA091" bg="rgba(79,160,145,0.15)">{t("Μόνο B2 ενεργό", "B2 only active")}</Pill>}
        </div>
        <div
          role="group"
          aria-label={t("Επιλογή επιπέδου εξάσκησης", "Select practice scope")}
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, padding: 4, borderRadius: 12, background: "#F5F0E6" }}
        >
          <button
            type="button"
            aria-pressed={!isB2Only}
            onClick={() => {
              setNote("");
              setPracticeScope?.("all");
            }}
            style={{
              padding: "9px 10px",
              borderRadius: 9,
              border: "none",
              background: !isB2Only ? "#211F1C" : "transparent",
              color: !isB2Only ? "#F5F0E6" : "#6B655B",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <span>{t("Όλα", "All")}</span>
            <span className="ww-mono" style={{ fontSize: 11, opacity: 0.8 }}>
              ({vocab.length})
            </span>
          </button>
          <button
            type="button"
            aria-pressed={isB2Only}
            onClick={() => {
              setNote("");
              setPracticeScope?.("b2");
            }}
            style={{
              padding: "9px 10px",
              borderRadius: 9,
              border: "none",
              background: isB2Only ? "#4FA091" : "transparent",
              color: isB2Only ? "#FFFFFF" : "#6B655B",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <span>{t("Μόνο B2", "B2 Only")}</span>
            <span className="ww-mono" style={{ fontSize: 11, opacity: 0.9 }}>
              ({b2Vocab.length})
            </span>
          </button>
        </div>
        {isB2Only && (
          <div style={{ fontSize: 12, color: "#4A453D", marginTop: 8, lineHeight: 1.45 }}>
            {b2CategoryLabel ? (
              <>
                {t(
                  "Ημερήσια εξάσκηση, τεστ και όλα τα παιχνίδια λειτουργούν αποκλειστικά με τις ",
                  "Daily practice, tests, and all exercises run exclusively with the ",
                )}
                <strong>{scopedVocab.length}</strong> {t("λέξεις της κατηγορίας ", "words in category ")}
                <strong>«{b2CategoryLabel}»</strong>.
              </>
            ) : (
              <>
                {t(
                  "Ημερήσια εξάσκηση, τεστ και όλα τα παιχνίδια λειτουργούν αποκλειστικά με τις ",
                  "Daily practice, tests, and all exercises run exclusively with your ",
                )}
                <strong>{b2Vocab.length}</strong> {t("λέξεις επιπέδου ", "")}
                <strong>B2</strong>
                {t(".", " words.")}
              </>
            )}
          </div>
        )}
      </div>

      {isB2Only && renderB2Categories?.({ onPracticeCategory: startModuleB2 })}

      {isB2Only &&
        renderB2Tracker?.({
          onPracticeModule: startModuleB2,
          onPracticeClosest: startModuleB2,
        })}

      {heutePlan.words.length > 0 && (
        <div className="ww-tag-card ww-pop" style={{ padding: "20px", marginBottom: 18, borderLeft: "3px solid #2F6F4E" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#2F6F4E" }}>
              <Sparkles size={16} />
              <span className="ww-mono" style={{ fontSize: 12, fontWeight: 600 }}>
                {t("Heute lernen", "Heute lernen")}
                {isB2Only ? (b2CategoryLabel ? ` · ${b2CategoryLabel}` : " · B2") : ""}
              </span>
            </div>
            <div
              role="group"
              aria-label={t("Ημερήσιος στόχος λέξεων", "Daily word goal")}
              style={{ display: "inline-flex", background: "#F5F0E6", padding: 2, borderRadius: 999, gap: 2 }}
            >
              {HEUTE_LERNEN_GOAL_OPTIONS.map((opt) => {
                const active = !heuteAllModule && dailyGoal.baseGoal === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDailyWordGoal(opt)}
                    className="ww-mono"
                    style={{
                      padding: "4px 8px",
                      borderRadius: 999,
                      border: "none",
                      fontSize: 11,
                      fontWeight: 700,
                      background: active ? "#2F6F4E" : "transparent",
                      color: active ? "#FFFFFF" : "#57524A",
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
              {hasB2Category && eligibleHeuteCount > 0 && (
                <button
                  type="button"
                  aria-pressed={heuteAllModule}
                  onClick={() => {
                    setNote("");
                    setHeuteAllModule(true);
                  }}
                  className="ww-mono"
                  style={{
                    padding: "4px 8px",
                    borderRadius: 999,
                    border: "none",
                    fontSize: 11,
                    fontWeight: 700,
                    background: heuteAllModule ? "#2F6F4E" : "transparent",
                    color: heuteAllModule ? "#FFFFFF" : "#57524A",
                  }}
                >
                  {t(`Όλες (${eligibleHeuteCount})`, `All (${eligibleHeuteCount})`)}
                </button>
              )}
            </div>
          </div>
          <div className="ww-display" style={{ fontSize: 22, fontWeight: 700, marginTop: 8 }}>
            {heutePlan.completed.length}/{heutePlan.words.length} {t("ολοκληρωμένες σήμερα", "completed today")}
            {heutePlan.pct > 0 && heutePlan.remaining.length > 0 && (
              <span className="ww-mono" style={{ fontSize: 13, fontWeight: 600, color: "#2F6F4E", marginLeft: 8 }}>
                {heutePlan.pct}%
              </span>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 4, lineHeight: 1.5 }}>
            {heutePlan.remaining.length > 0
              ? heuteAllModule && heutePlan.words.length > HEUTE_LERNEN_WAVE_SIZE
                ? t(
                    `Όλη η ενότητα (${heutePlan.words.length} λέξεις) σε άνετα κύματα των ${HEUTE_LERNEN_WAVE_SIZE} λέξεων — γρήγορος κύκλος 1–2 βημάτων ανά λέξη.`,
                    `Full module (${heutePlan.words.length} words) in smooth waves of ${HEUTE_LERNEN_WAVE_SIZE} words — fast 1–2 step cycle per word.`,
                  )
                : heutePlan.addedTodayCount > 0
                  ? t(
                      `Προτεραιότητα στις ${heutePlan.addedTodayCount} νέες σημερινές λέξεις (${heutePlan.words.length} σύνολο, ~10–15′) — γρήγορος κύκλος με 1 γραπτή άσκηση ανά λέξη.`,
                      `Prioritizes ${heutePlan.addedTodayCount} words added today (${heutePlan.words.length} total, ~10–15 min) — fast cycle with 1 typed check per word.`,
                    )
                  : t(
                      `Στόχος ${heutePlan.words.length} λέξεις (~10–15′) — Gut/Super + 1 γραπτή άσκηση ανά λέξη.`,
                      `Target ${heutePlan.words.length} words (~10–15 min) — Gut/Super + 1 typed exercise per word.`,
                    )
              : t(
                  "Ο σημερινός στόχος του Heute lernen ολοκληρώθηκε!",
                  "Today's Heute lernen goal is complete!",
                )}
          </div>
          <div style={{ height: 6, background: "#ECE4D3", borderRadius: 999, overflow: "hidden", marginTop: 12 }}>
            <div style={{ height: "100%", width: `${heutePlan.pct}%`, background: "#3B8660", transition: "width 0.3s" }} />
          </div>
          {heutePlan.remaining.length > 0 ? (
            <button
              type="button"
              onClick={startHeuteLernen}
              style={{
                marginTop: 16,
                width: "100%",
                padding: "14px 0",
                borderRadius: 999,
                background: "#2F6F4E",
                border: "none",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              {t(`Ξεκίνα Heute lernen (${heutePlan.remaining.length})`, `Start Heute lernen (${heutePlan.remaining.length})`)}{" "}
              <ChevronRight size={16} />
            </button>
          ) : canAddHeuteBonus ? (
            <button
              type="button"
              onClick={() => addBonusAndContinue(null)}
              style={{
                marginTop: 16,
                width: "100%",
                padding: "14px 0",
                borderRadius: 999,
                background: "#2F6F4E",
                border: "none",
                color: "#FFFFFF",
                fontWeight: 700,
                fontSize: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              {t(`Συνέχισε με +${HEUTE_LERNEN_BONUS_STEP} λέξεις`, `Continue with +${HEUTE_LERNEN_BONUS_STEP} words`)}{" "}
              <ChevronRight size={16} />
            </button>
          ) : null}
        </div>
      )}

      <div
        className="ww-tag-card"
        style={{ padding: "18px 18px", marginBottom: 18, borderLeft: `3px solid ${isB2Only ? "#246E62" : "#5A4999"}` }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div className="ww-mono" style={{ fontSize: 12, fontWeight: 600, color: isB2Only ? "#246E62" : "#5A4999" }}>
            {isB2Only
              ? b2CategoryLabel
                ? t(`Τεστ · ${b2CategoryLabel} · Προς Κατάκτηση`, `Test · ${b2CategoryLabel} · Mastery`)
                : t("Τεστ B2 · Προς Κατάκτηση", "B2 Mastery Test")
              : t("Τεστ · Προς Κατάκτηση", "Mastery Test")}
            {masteryTestPool.inWindow.length > 0
              ? t(
                  ` · ${masteryTestPool.inWindow.length} σε παράθυρο κατάκτησης!`,
                  ` · ${masteryTestPool.inWindow.length} in mastery window!`,
                )
              : masteryTestPool.eligible.length > 0 && (daysSinceTest === null || daysSinceTest >= 7)
                ? t(" · ώρα για τεστ!", " · time for a test!")
                : ""}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
            {isB2Only && masteryTestPool.eligible.length > 20 && (
              <div
                role="group"
                aria-label={t("Πλήθος λέξεων τεστ", "Test word count")}
                style={{ display: "inline-flex", background: "#F5F0E6", padding: 2, borderRadius: 999, gap: 2 }}
              >
                <button
                  type="button"
                  aria-pressed={testLimitMode === 20}
                  onClick={() => setTestLimitMode(20)}
                  className="ww-mono"
                  style={{
                    padding: "3px 8px",
                    borderRadius: 999,
                    border: "none",
                    fontSize: 11,
                    fontWeight: 700,
                    background: testLimitMode === 20 ? "#246E62" : "transparent",
                    color: testLimitMode === 20 ? "#FFFFFF" : "#57524A",
                  }}
                >
                  20
                </button>
                <button
                  type="button"
                  aria-pressed={testLimitMode === "all"}
                  onClick={() => setTestLimitMode("all")}
                  className="ww-mono"
                  style={{
                    padding: "3px 8px",
                    borderRadius: 999,
                    border: "none",
                    fontSize: 11,
                    fontWeight: 700,
                    background: testLimitMode === "all" ? "#246E62" : "transparent",
                    color: testLimitMode === "all" ? "#FFFFFF" : "#57524A",
                  }}
                >
                  {t(`Όλες (${masteryTestPool.eligible.length})`, `All (${masteryTestPool.eligible.length})`)}
                </button>
              </div>
            )}
            {isB2Only && (
              <Pill color="#246E62" bg="rgba(36,110,98,0.14)">
                {b2CategoryLabel || "B2"}
              </Pill>
            )}
          </div>
        </div>
        <div className="ww-display" style={{ fontSize: 19, fontWeight: 700, marginTop: 6 }}>
          {lastTest && lastTest.total > 0
            ? t(
                `Τελευταίο${isB2Only ? " B2" : ""}: ${Math.round(((lastTest.exact + lastTest.near) / lastTest.total) * 100)}%`,
                `Last${isB2Only ? " B2" : ""}: ${Math.round(((lastTest.exact + lastTest.near) / lastTest.total) * 100)}%`,
              )
            : isB2Only
              ? b2CategoryLabel
                ? t(`Τεστ κατάκτησης · ${b2CategoryLabel}`, `Mastery test · ${b2CategoryLabel}`)
                : t("Δεν έχεις κάνει ακόμα τεστ B2", "You haven't taken a B2 test yet")
              : t("Δεν έχεις κάνει ακόμα τεστ", "You haven't taken a test yet")}
        </div>
        <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 4, lineHeight: 1.5 }}>
          {masteryTestPool.eligible.length > 0
            ? masteryTestPool.inWindow.length > 0
              ? t(
                  `${testSize} στοχευμένες ασκήσεις ενεργητικής ανάκλησης (Γράψιμο, Κενό, Νέο συμφραζόμενο) · προτεραιότητα στις ${masteryTestPool.inWindow.length} λέξεις με ανοιχτό παράθυρο κατάκτησης · χωρίς υποδείξεις.`,
                  `${testSize} targeted active-recall exercises (Typed Recall, Fill Blank, New Context) · prioritizing ${masteryTestPool.inWindow.length} words in an open mastery window · no hints.`,
                )
              : t(
                  `${testSize} στοχευμένες ασκήσεις ενεργητικής ανάκλησης (Γράψιμο, Κενό, Νέο συμφραζόμενο) που μετρούν άμεσα για Κατάκτηση (Mastery) · χωρίς υποδείξεις.`,
                  `${testSize} targeted active-recall exercises (Typed Recall, Fill Blank, New Context) that directly advance Mastery · no hints.`,
                )
            : t(
                `Δεν υπάρχουν διαθέσιμες ${isB2Only ? "B2 " : ""}λέξεις για τεστ σε αυτή την επιλογή.`,
                `No ${isB2Only ? "B2 " : ""}words available for a test in this scope.`,
              )}
        </div>
        <button
          type="button"
          onClick={startTest}
          disabled={masteryTestPool.eligible.length === 0}
          style={{
            marginTop: 12,
            width: "100%",
            padding: "12px 0",
            borderRadius: 999,
            background:
              masteryTestPool.eligible.length === 0
                ? "#EFEAE0"
                : isB2Only
                  ? "rgba(36,110,98,0.14)"
                  : "rgba(90,73,153,0.13)",
            border: `1px solid ${
              masteryTestPool.eligible.length === 0 ? "#DDD4C1" : isB2Only ? "#A8D4CB" : "#CBC0E8"
            }`,
            color: masteryTestPool.eligible.length === 0 ? "#57524A" : isB2Only ? "#1E5C52" : "#4E3D8A",
            fontWeight: 700,
            fontSize: 13.5,
            cursor: masteryTestPool.eligible.length === 0 ? "not-allowed" : "pointer",
          }}
        >
          {isB2Only
            ? b2CategoryLabel
              ? t(
                  `Ξεκίνα τεστ ${b2CategoryLabel}${testSize > 0 ? ` (${testSize})` : ""}`,
                  `Start ${b2CategoryLabel} test${testSize > 0 ? ` (${testSize})` : ""}`,
                )
              : t(
                  `Ξεκίνα τεστ B2${testSize > 0 ? ` (${testSize})` : ""}`,
                  `Start B2 test${testSize > 0 ? ` (${testSize})` : ""}`,
                )
            : t("Ξεκίνα το τεστ", "Start test")}
        </button>
      </div>

      {queuedCount > 0 && (
        <div
          className="ww-tag-card"
          style={{
            padding: "16px 18px",
            marginBottom: 18,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontWeight: 600, fontSize: 14.5 }}>
              📥 {queuedCount} {t("λέξεις σε αναμονή", "queued words")}
            </div>
            <div style={{ fontSize: 12, color: "#57524A", marginTop: 2 }}>
              {t("Ενεργοποιούνται αυτόματα 10 τη μέρα.", "10 activate automatically each day.")}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const n = ctx.activateMore(10);
              setNote(n ? t(`Ενεργοποιήθηκαν ${n} ακόμα λέξεις.`, `Activated ${n} more words.`) : "");
            }}
            style={{
              padding: "9px 14px",
              borderRadius: 999,
              background: "#FFFFFF",
              border: "1px solid #E8E0CE",
              color: "#211F1C",
              fontWeight: 600,
              fontSize: 12.5,
              whiteSpace: "nowrap",
            }}
          >
            {t("+10 ακόμα", "+10 more")}
          </button>
        </div>
      )}

      {note && (
        <div className="ww-pop" style={{ fontSize: 13, color: "#8A5B1A", marginBottom: 12 }}>
          {note}
        </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 10,
        }}
      >
        <div
          style={{
            fontSize: 12,
            color: "#5E584F",
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: 0.5,
          }}
        >
          {t("Ελεύθερη εξάσκηση", "Free practice")}
          {isB2Only ? (b2CategoryLabel ? ` · ${b2CategoryLabel}` : t(" · Μόνο B2", " · B2 Only")) : ""}
        </div>
        {isB2Only && scopedVocab.length > 0 && (
          <div
            role="group"
            aria-label={t("Πλήθος λέξεων ελεύθερης εξάσκησης", "Free practice word count")}
            style={{ display: "inline-flex", background: "#ECE4D3", padding: 2, borderRadius: 999, gap: 2 }}
          >
            {scopedVocab.length > 10 && (
              <button
                type="button"
                aria-pressed={freePracticeLimit === 10}
                onClick={() => setFreePracticeLimit(10)}
                className="ww-mono"
                style={{
                  padding: "3px 8px",
                  borderRadius: 999,
                  border: "none",
                  fontSize: 11,
                  fontWeight: 700,
                  background: freePracticeLimit === 10 ? "#211F1C" : "transparent",
                  color: freePracticeLimit === 10 ? "#F5F0E6" : "#57524A",
                }}
              >
                10
              </button>
            )}
            {scopedVocab.length > 20 && (
              <button
                type="button"
                aria-pressed={freePracticeLimit === 20}
                onClick={() => setFreePracticeLimit(20)}
                className="ww-mono"
                style={{
                  padding: "3px 8px",
                  borderRadius: 999,
                  border: "none",
                  fontSize: 11,
                  fontWeight: 700,
                  background: freePracticeLimit === 20 ? "#211F1C" : "transparent",
                  color: freePracticeLimit === 20 ? "#F5F0E6" : "#57524A",
                }}
              >
                20
              </button>
            )}
            <button
              type="button"
              aria-pressed={freePracticeLimit === "all"}
              onClick={() => setFreePracticeLimit("all")}
              className="ww-mono"
              style={{
                padding: "3px 9px",
                borderRadius: 999,
                border: "none",
                fontSize: 11,
                fontWeight: 700,
                background: freePracticeLimit === "all" ? "#246E62" : "transparent",
                color: freePracticeLimit === "all" ? "#FFFFFF" : "#57524A",
              }}
            >
              {t(`Όλες (${scopedVocab.length})`, `All (${scopedVocab.length})`)}
            </button>
          </div>
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {modes.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                if (m.id === "fav") {
                  startFav();
                  return;
                }
                if (!scopedVocab.length) {
                  setNote(
                    isB2Only
                      ? t("Δεν υπάρχουν διαθέσιμες λέξεις επιπέδου B2.", "No B2 words available.")
                      : t("Δεν υπάρχουν διαθέσιμες λέξεις.", "No words available."),
                  );
                  return;
                }
                setNote("");
                setCustomWords(null);
                setMode(m.id);
              }}
              className="ww-tag-card"
              style={{ padding: "16px 14px", textAlign: "left", border: "1px solid #E8E0CE" }}
            >
              <Icon size={20} color={m.color} />
              <div style={{ fontWeight: 600, fontSize: 14, marginTop: 8, color: "#211F1C" }}>{m.label}</div>
              <div style={{ fontSize: 12, color: "#57524A", marginTop: 2 }}>{m.desc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

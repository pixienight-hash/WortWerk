import { ALL_PRACTICE_GAMES, DAY, type PracticeGame, type PracticeScope, type Word } from "@/core/types";
import { localDay } from "@/core/utils";
import { wordPrimaryMeanings } from "@/core/language-engine";
import {
  computeDiagnosticDimensions,
  computeOverallVocabProgress,
  computeSixStageBreakdown,
  hasWorkedOnWord,
  isAcquired,
  isActiveRecallSuccess,
  isFlashcardDontKnow,
  isKnownOrAcquired,
  isPreviouslyKnown,
  MASTERY_DELAYED_WINDOWS,
  MASTERY_MIN_ACTIVITIES,
  MASTERY_MIN_CONTEXTS,
  MASTERY_MIN_DAYS,
  MASTERY_MIN_SUCCESSES,
  mastery,
  masteryScheduleState,
  wordAcquisitionStatus,
  type DiagnosticDimensionKey,
  type DiagnosticDimensionMetric,
  type WordAcquisitionState,
  type WordSixStageBreakdown,
} from "@/modules/mastery-engine";

export function isB1Word(word: Word): boolean {
  return /^b1(\b|[.\s/+-]|$)/i.test(String(word?.cefr || "").trim());
}

export function isB2Word(word: Word): boolean {
  return /^b2(\b|[.\s/+-]|$)/i.test(String(word?.cefr || "").trim());
}

export function filterVocabByPracticeScope(vocab: Word[] = [], scope: PracticeScope = "all"): Word[] {
  if (scope === "b1") return (vocab || []).filter(isB1Word);
  if (scope === "b2") return (vocab || []).filter(isB2Word);
  return [...(vocab || [])];
}

export type B2StageKey = "New" | "Learning" | "Consolidating" | "Provisionally mastered" | "Retained";

export type B2GameMetric = {
  mode: PracticeGame;
  label: string;
  attempts: number;
  correct: number;
  accuracy: number;
  isExposure: boolean;
};

export type B2PosMetric = {
  type: string;
  total: number;
  mastered: number;
  known: number;
  recognized: number;
  covered: number;
  unknown: number;
  assimilated: number;
  started: number;
  remaining: number;
  pct: number;
  overallPct: number;
};

export type B2DailyEvidencePoint = {
  date: string;
  day: string;
  attempts: number;
  scored: number;
  correct: number;
  accuracy: number;
  uniqueWords: number;
  isToday: boolean;
};

export type B2WordSnapshot = {
  word: Word;
  id: string;
  label: string;
  greek: string;
  type: string;
  level: B2StageKey;
  acquisitionState: WordAcquisitionState;
  mastered: boolean;
  assimilated: boolean;
  due: boolean;
  failed: boolean;
  criteriaMet: number;
  criteriaTotal: number;
  readinessPct: number;
  attempts: number;
  accuracy: number;
};

export type B2ProgressSummary = {
  total: number;
  previouslyKnown: number;
  acquired: number;
  recognized: number;
  covered: number;
  tierMaster: number;
  tierRecognizable: number;
  tierUnknown: number;
  overallProgressPct: number;
  due: number;
  started: number;
  learning: number;
  consolidating: number;
  assimilated: number;
  provisionallyMastered: number;
  mastered: number;
  retained: number;
  typedVerified: number;
  novelVerified: number;
  evidenceAttempts: number;
  scoredAttempts: number;
  evidenceAccuracy: number;
  activeRecallAttempts: number;
  activeRecallExact: number;
  activeRecallAccuracy: number;
  avgReadinessPct: number;
  stages: Record<B2StageKey, number>;
  byGame: B2GameMetric[];
  byPos: B2PosMetric[];
  daily7d: B2DailyEvidencePoint[];
  words: B2WordSnapshot[];
  sixStage: WordSixStageBreakdown;
  diagnostics: Record<DiagnosticDimensionKey, DiagnosticDimensionMetric>;
};

const B2_GAME_LABELS: Record<PracticeGame, string> = {
  flashcard: "Κάρτες",
  mc: "Πολλαπλή",
  fill: "Κενό",
  context: "Συμφραζόμενο",
  recall: "Γράψιμο",
};

export function b2ProgressSummary(
  vocab: Word[] = [],
  nowTs = Date.now(),
  options?: { skipCefrFilter?: boolean },
): B2ProgressSummary {
  const b2Words = options?.skipCefrFilter
    ? [...(vocab || [])]
    : filterVocabByPracticeScope(vocab, "b2");
  const stages: Record<B2StageKey, number> = {
    New: 0,
    Learning: 0,
    Consolidating: 0,
    "Provisionally mastered": 0,
    Retained: 0,
  };

  const gameBuckets: Record<PracticeGame, { attempts: number; correct: number }> = {
    flashcard: { attempts: 0, correct: 0 },
    mc: { attempts: 0, correct: 0 },
    fill: { attempts: 0, correct: 0 },
    context: { attempts: 0, correct: 0 },
    recall: { attempts: 0, correct: 0 },
  };

  const posMap = new Map<
    string,
    {
      total: number;
      mastered: number;
      known: number;
      recognized: number;
      assimilated: number;
      started: number;
      weightedCovered: number;
    }
  >();

  const daily7d: (B2DailyEvidencePoint & { _ids: Set<string> })[] = [];
  const dailyByDate = new Map<string, B2DailyEvidencePoint & { _ids: Set<string> }>();
  for (let offset = 6; offset >= 0; offset--) {
    const iso = localDay(nowTs - offset * DAY);
    const pt = {
      date: iso,
      day: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
      attempts: 0,
      scored: 0,
      correct: 0,
      accuracy: 0,
      uniqueWords: 0,
      isToday: offset === 0,
      _ids: new Set<string>(),
    };
    daily7d.push(pt);
    dailyByDate.set(iso, pt);
  }

  let previouslyKnown = 0;
  let acquired = 0;
  let recognized = 0;
  let due = 0;
  let started = 0;
  let learning = 0;
  let consolidating = 0;
  let assimilated = 0;
  let provisionallyMastered = 0;
  let mastered = 0;
  let retained = 0;
  let typedVerified = 0;
  let novelVerified = 0;
  let evidenceAttempts = 0;
  let scoredAttempts = 0;
  let scoredCorrect = 0;
  let activeRecallAttempts = 0;
  let activeRecallExact = 0;
  let readinessSum = 0;
  let learningB2Count = 0;

  const words: B2WordSnapshot[] = [];

  for (const w of b2Words) {
    const prevKnown = isPreviouslyKnown(w);
    const m = mastery(w);
    const acqOnly = !prevKnown && isAcquired(w) && !m.mastered;
    const excludedFromStudy = prevKnown || acqOnly;
    const acquisitionState = wordAcquisitionStatus(w);
    const recognizedOnly = acquisitionState === "recognized";
    if (prevKnown) previouslyKnown++;
    else if (acqOnly) acquired++;
    else learningB2Count++;
    if (recognizedOnly) recognized++;
    const level = m.level as B2StageKey;
    const isWordMastered = !excludedFromStudy && m.mastered;
    const isWordRetained = !excludedFromStudy && level === "Retained";
    const isWordProvMastered = !excludedFromStudy && level === "Provisionally mastered";
    const isWordConsolidating = !excludedFromStudy && level === "Consolidating";
    const isWordLearning = !excludedFromStudy && !recognizedOnly && level === "Learning";
    if (!excludedFromStudy && !recognizedOnly) {
      stages[level] = (stages[level] || 0) + 1;
    }

    const isWordDue =
      !isKnownOrAcquired(w) &&
      hasWorkedOnWord(w) &&
      (masteryScheduleState(w, nowTs).inWindow ||
        !w?.learning?.nextReview ||
        w.learning.nextReview <= nowTs);
    const isWordStarted = !excludedFromStudy && !recognizedOnly && level !== "New";
    const isWordAssimilated = !excludedFromStudy && (m.mastered || level === "Consolidating");
    if (isWordDue) due++;
    if (isWordStarted) started++;
    if (isWordLearning) learning++;
    if (isWordConsolidating) consolidating++;
    if (isWordAssimilated) assimilated++;
    if (isWordProvMastered) provisionallyMastered++;
    if (isWordMastered) mastered++;
    if (isWordRetained) retained++;
    if (!excludedFromStudy && m.typed) typedVerified++;
    if (!excludedFromStudy && m.novel) novelVerified++;

    const positiveReqs = [
      m.requirements.contexts,
      m.requirements.successes,
      m.requirements.activities,
      m.requirements.days,
      m.requirements.typed,
      m.requirements.novel,
      m.requirements.delayed,
    ];
    const criteriaMet = positiveReqs.filter(Boolean).length;
    const rawReadiness =
      (Math.min(m.contexts, MASTERY_MIN_CONTEXTS) / MASTERY_MIN_CONTEXTS +
        Math.min(m.successes, MASTERY_MIN_SUCCESSES) / MASTERY_MIN_SUCCESSES +
        Math.min(m.activities, MASTERY_MIN_ACTIVITIES) / MASTERY_MIN_ACTIVITIES +
        Math.min(m.days, MASTERY_MIN_DAYS) / MASTERY_MIN_DAYS +
        Math.min(m.delayed, MASTERY_DELAYED_WINDOWS.length) / MASTERY_DELAYED_WINDOWS.length +
        (m.typed ? 1 : 0) +
        (m.novel ? 1 : 0)) /
      7;
    const readinessPct = excludedFromStudy
      ? 100
      : isWordMastered
        ? 100
        : recognizedOnly
          ? Math.max(50, Math.min(95, Math.round(rawReadiness * 100)))
          : Math.min(95, Math.round(rawReadiness * 100));
    if (!excludedFromStudy) readinessSum += readinessPct;

    const posKey = ["Nomen", "Verb", "Adjektiv"].includes(w.type) ? w.type : "Sonstiges";
    const posBucket = posMap.get(posKey) || {
      total: 0,
      mastered: 0,
      known: 0,
      recognized: 0,
      assimilated: 0,
      started: 0,
      weightedCovered: 0,
    };
    posBucket.total += 1;
    if (isWordMastered) posBucket.mastered += 1;
    else if (prevKnown || acqOnly) posBucket.known += 1;
    else if (recognizedOnly) posBucket.recognized += 1;
    if (isWordAssimilated) posBucket.assimilated += 1;
    if (isWordStarted) posBucket.started += 1;
    if (isWordMastered || excludedFromStudy) posBucket.weightedCovered += 1;
    else if (recognizedOnly) posBucket.weightedCovered += 0.5;
    posMap.set(posKey, posBucket);

    let wordScored = 0;
    let wordCorrect = 0;
    let wordAttempts = 0;

    for (const e of Array.isArray(w.evidence) ? w.evidence : []) {
      if (!e || e.category === "unscored" || e.neutral || e.status === "synonym") continue;
      evidenceAttempts++;
      wordAttempts++;

      const mode = e.mode as PracticeGame;
      if (mode in gameBuckets) {
        gameBuckets[mode].attempts += 1;
        if (mode === "flashcard") {
          if (!isFlashcardDontKnow(e)) gameBuckets[mode].correct += 1;
        } else if (mode === "mc") {
          if (e.correct && !e.hintUsed) gameBuckets[mode].correct += 1;
        } else if (isActiveRecallSuccess(w, e)) {
          gameBuckets[mode].correct += 1;
        }
      }

      const isScored = e.category === "recognition" || e.category === "recall/production";
      if (isScored) {
        scoredAttempts++;
        wordScored++;
        if (e.correct) {
          scoredCorrect++;
          wordCorrect++;
        }
      }

      if (e.category === "recall/production") {
        activeRecallAttempts++;
        if (isActiveRecallSuccess(w, e)) activeRecallExact++;
      }

      if (typeof e.timestamp === "number" && Number.isFinite(e.timestamp)) {
        const dayPt = dailyByDate.get(localDay(e.timestamp));
        if (dayPt) {
          dayPt.attempts += 1;
          dayPt._ids.add(String(w.id || w.word));
          if (isScored) {
            dayPt.scored += 1;
            if (e.correct) dayPt.correct += 1;
          }
        }
      }
    }

    words.push({
      word: w,
      id: String(w.id || w.word),
      label: String(w.word || ""),
      greek: wordPrimaryMeanings(w, "el").filter(Boolean).slice(0, 2).join(", "),
      type: posKey,
      level,
      acquisitionState,
      mastered: isWordMastered,
      assimilated: isWordAssimilated,
      due: isWordDue,
      failed: m.failed,
      criteriaMet,
      criteriaTotal: 7,
      readinessPct,
      attempts: wordAttempts,
      accuracy: wordScored > 0 ? Math.round((wordCorrect / wordScored) * 100) : 0,
    });
  }

  const byGame: B2GameMetric[] = ALL_PRACTICE_GAMES.map((mode) => {
    const b = gameBuckets[mode];
    return {
      mode,
      label: B2_GAME_LABELS[mode],
      attempts: b.attempts,
      correct: b.correct,
      accuracy: b.attempts > 0 ? Math.round((b.correct / b.attempts) * 100) : 0,
      isExposure: mode === "flashcard",
    };
  });

  const posOrder = ["Nomen", "Verb", "Adjektiv", "Sonstiges"];
  const byPos: B2PosMetric[] = posOrder
    .filter((k) => posMap.has(k))
    .map((type) => {
      const b = posMap.get(type)!;
      const covered = b.mastered + b.known;
      const unknown = Math.max(0, b.total - covered - b.recognized);
      return {
        type,
        total: b.total,
        mastered: b.mastered,
        known: b.known,
        recognized: b.recognized,
        covered,
        unknown,
        assimilated: b.assimilated,
        started: b.started,
        remaining: Math.max(0, b.total - b.started),
        pct: b.total > 0 ? Math.round((b.assimilated / b.total) * 100) : 0,
        overallPct:
          b.total > 0 && b.weightedCovered > 0
            ? Math.max(1, Math.min(100, Math.round((b.weightedCovered / b.total) * 100)))
            : 0,
      };
    });

  const cleanDaily7d: B2DailyEvidencePoint[] = daily7d.map(({ _ids, ...pt }) => ({
    ...pt,
    uniqueWords: _ids.size,
    accuracy: pt.scored > 0 ? Math.round((pt.correct / pt.scored) * 100) : 0,
  }));

  const overall = computeOverallVocabProgress(b2Words);

  return {
    total: b2Words.length,
    previouslyKnown,
    acquired,
    recognized,
    covered: overall.covered,
    tierMaster: overall.covered,
    tierRecognizable: overall.recognized,
    tierUnknown: Math.max(0, b2Words.length - overall.covered - overall.recognized),
    overallProgressPct: overall.pct,
    due,
    started,
    learning,
    consolidating,
    assimilated,
    provisionallyMastered,
    mastered,
    retained,
    typedVerified,
    novelVerified,
    evidenceAttempts,
    scoredAttempts,
    evidenceAccuracy: scoredAttempts > 0 ? Math.round((scoredCorrect / scoredAttempts) * 100) : 0,
    activeRecallAttempts,
    activeRecallExact,
    activeRecallAccuracy:
      activeRecallAttempts > 0 ? Math.round((activeRecallExact / activeRecallAttempts) * 100) : 0,
    avgReadinessPct: learningB2Count > 0 ? Math.round(readinessSum / learningB2Count) : 0,
    stages,
    byGame,
    byPos,
    daily7d: cleanDaily7d,
    words,
    sixStage: computeSixStageBreakdown(b2Words),
    diagnostics: computeDiagnosticDimensions(b2Words),
  };
}

export type B2GoalMilestone = {
  pct: number;
  label: string;
  targetCount: number;
  reached: boolean;
  remaining: number;
};

export type B2GoalProgress = {
  mastered: number;
  retained: number;
  assimilated: number;
  previouslyKnown: number;
  acquired: number;
  recognized: number;
  covered: number;
  overallProgressPct: number;
  inConsolidation: number;
  started: number;
  due: number;
  total: number;
  remainingToMaster: number;
  masteredPct: number;
  masteredRatio: number;
  assimilatedPct: number;
  assimilatedRatio: number;
  avgReadinessPct: number;
  milestones: B2GoalMilestone[];
  nextMilestone: B2GoalMilestone | null;
  closestWords: B2WordSnapshot[];
};

const B2_MILESTONE_DEFS: { pct: number; label: string }[] = [
  { pct: 25, label: "Βάση B2" },
  { pct: 50, label: "Μισός δρόμος" },
  { pct: 75, label: "Ετοιμότητα" },
  { pct: 100, label: "Ολοκλήρωση B2" },
];

export function b2GoalProgress(
  vocab: Word[] = [],
  nowTs = Date.now(),
  options?: { skipCefrFilter?: boolean },
): B2GoalProgress {
  const summary = b2ProgressSummary(vocab, nowTs, options);
  const {
    total,
    mastered,
    retained,
    assimilated,
    previouslyKnown,
    acquired,
    recognized,
    covered,
    overallProgressPct,
    started,
    due,
    avgReadinessPct,
  } = summary;
  const inConsolidation = Math.max(0, assimilated - mastered);
  const remainingToMaster = Math.max(0, total - mastered);
  const masteredRatio = total > 0 ? Math.min(1, Math.max(0, mastered / total)) : 0;
  const assimilatedRatio = total > 0 ? Math.min(1, Math.max(0, assimilated / total)) : 0;
  const masteredPct = total > 0 ? Math.round(masteredRatio * 100) : 0;
  const assimilatedPct = total > 0 ? Math.round(assimilatedRatio * 100) : 0;

  const milestones: B2GoalMilestone[] = B2_MILESTONE_DEFS.map((def) => {
    const targetCount = total > 0 ? Math.min(total, Math.max(1, Math.ceil((total * def.pct) / 100))) : 0;
    const reached = total > 0 && mastered >= targetCount;
    return {
      pct: def.pct,
      label: def.label,
      targetCount,
      reached,
      remaining: total > 0 ? Math.max(0, targetCount - mastered) : 0,
    };
  });

  const nextMilestone = total > 0 ? milestones.find((m) => !m.reached) || null : null;

  const closestWords = [...summary.words]
    .filter((item) => !item.mastered && !isKnownOrAcquired(item.word))
    .sort((a, b) => {
      if (b.readinessPct !== a.readinessPct) return b.readinessPct - a.readinessPct;
      if (b.criteriaMet !== a.criteriaMet) return b.criteriaMet - a.criteriaMet;
      if (a.due !== b.due) return a.due ? -1 : 1;
      return a.label.localeCompare(b.label, "de");
    })
    .slice(0, 3);

  return {
    mastered,
    retained,
    assimilated,
    previouslyKnown,
    acquired,
    recognized,
    covered,
    overallProgressPct,
    inConsolidation,
    started,
    due,
    total,
    remainingToMaster,
    masteredPct,
    masteredRatio,
    assimilatedPct,
    assimilatedRatio,
    avgReadinessPct,
    milestones,
    nextMilestone,
    closestWords,
  };
}

import { DAY, type SessionLog, type Word } from "@/core/types";
import { localDay } from "@/core/utils";
import { wordPrimaryMeanings } from "@/core/language-engine";
import {
  MASTERY_MIN_ACTIVITIES,
  MASTERY_MIN_CONTEXTS,
  MASTERY_MIN_SUCCESSES,
  canonicalContextKey,
  computeDiagnosticDimensions,
  computeOverallVocabProgress,
  computeSixStageBreakdown,
  hasWorkedOnWord,
  isAcquired,
  isActiveRecallSuccess,
  isKnownOrAcquired,
  isPreviouslyKnown,
  isRecognitionSuccess,
  isRecognizedWord,
  mastery,
  masteryScheduleState,
  type DiagnosticDimensionKey,
  type DiagnosticDimensionMetric,
  type WordSixStageBreakdown,
} from "@/modules/mastery-engine";

export type XpTimelinePoint = {
  date: string;
  day: string;
  xp: number;
  sessions: number;
  isToday: boolean;
};

export function weeklyXpTimeline(
  sessionLogs: SessionLog[] = [],
  nowTs = Date.now(),
): XpTimelinePoint[] {
  const days: XpTimelinePoint[] = [];
  const byDate = new Map<string, XpTimelinePoint>();
  for (let offset = 6; offset >= 0; offset--) {
    const iso = new Date(nowTs - offset * DAY).toISOString().slice(0, 10);
    const point: XpTimelinePoint = {
      date: iso,
      day: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
      xp: 0,
      sessions: 0,
      isToday: offset === 0,
    };
    days.push(point);
    byDate.set(iso, point);
  }
  for (const log of sessionLogs || []) {
    if (!log || typeof log.date !== "string") continue;
    const bucket = byDate.get(log.date);
    if (!bucket) continue;
    const xp =
      typeof log.xp === "number"
        ? Math.max(0, log.xp)
        : log.kind === "intensive"
          ? (log.correct || 0) * 15
          : (log.correct || 0) * 10;
    bucket.xp += xp;
    bucket.sessions += 1;
  }
  return days;
}

export type LearningRateCriterion = "assimilated" | "mastered" | "started";

export type LearningTimelineEntry = {
  id: string;
  word: string;
  greek: string;
  cefr: string;
  type: string;
  level: string;
  timestamp: number;
};

export type LearningRateDayPoint = {
  date: string;
  day: string;
  count: number;
  cumulative: number;
  words: string[];
  entries: LearningTimelineEntry[];
  isToday: boolean;
};

export type LearningRateSummary = {
  criterion: LearningRateCriterion;
  windowDays: number;
  totalWords: number;
  ratePerDay: number;
  activeDays: number;
  activeDayRate: number;
  last7dCount: number;
  prev7dCount: number;
  remainingWords: number;
  estimatedDaysRemaining: number | null;
  days: LearningRateDayPoint[];
};

type AnalyticsEvidenceEntry = {
  timestamp: number;
  contextId?: string;
  prompt?: string;
  answer?: string;
  sessionId?: string;
  category?: string;
  neutral?: boolean;
  status?: string;
  correct?: boolean | null;
  exact?: boolean;
  mode?: string;
  context?: string;
};

export function wordAssimilationTimestamp(
  word: Word,
  criterion: LearningRateCriterion = "assimilated",
): number | null {
  const sorted = [...((word?.evidence || []) as AnalyticsEvidenceEntry[])]
    .filter((e): e is AnalyticsEvidenceEntry => !!e && typeof e.timestamp === "number" && Number.isFinite(e.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp);
  if (!sorted.length) return null;

  const isMeaningful = (e: AnalyticsEvidenceEntry) =>
    !!(e.contextId && e.prompt && e.answer !== "" && e.sessionId && e.category !== "unscored");
  const meaningful = sorted.filter(isMeaningful);
  if (!meaningful.length) return null;

  if (criterion === "started") {
    return meaningful[0]!.timestamp;
  }

  if (criterion === "assimilated") {
    const activeKeys = new Set<string>();
    const activeContextKeys = new Set<string>();
    const gradedGames = new Set<string>();
    const gradedContexts = new Set<string>();
    let activeCount = 0;
    for (const e of meaningful) {
      const ck = canonicalContextKey(word, e);
      if (isActiveRecallSuccess(word, e)) {
        activeCount++;
        gradedGames.add(String(e.mode || ""));
        if (ck) {
          gradedContexts.add(ck);
          activeKeys.add(`${localDay(e.timestamp)}:${e.mode}:${ck}`);
          activeContextKeys.add(ck);
        }
      } else if (isRecognitionSuccess(e)) {
        gradedGames.add(String(e.mode || ""));
        if (ck) gradedContexts.add(ck);
      } else {
        continue;
      }
      if (
        (gradedGames.size >= MASTERY_MIN_ACTIVITIES &&
          gradedContexts.size >= MASTERY_MIN_CONTEXTS &&
          activeCount >= 1) ||
        (activeKeys.size >= MASTERY_MIN_SUCCESSES && activeContextKeys.size >= MASTERY_MIN_CONTEXTS)
      ) {
        return e.timestamp;
      }
    }
    return null;
  }

  if (!mastery(word).mastered) return null;
  let masteredAt: number | null = null;
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    if (!e || e.category === "unscored" || e.neutral || e.status === "synonym") continue;
    const ok = mastery({ ...word, evidence: sorted.slice(0, i + 1) }).mastered;
    if (ok && masteredAt === null) masteredAt = e.timestamp;
    else if (!ok) masteredAt = null;
  }
  return masteredAt;
}

export function learningRate30d(
  vocab: Word[] = [],
  nowTs = Date.now(),
  criterion: LearningRateCriterion = "assimilated",
  windowDays = 30,
): LearningRateSummary {
  const safeDays = Math.max(1, Math.floor(windowDays));
  const days: LearningRateDayPoint[] = [];
  const byDate = new Map<string, LearningRateDayPoint>();

  for (let offset = safeDays - 1; offset >= 0; offset--) {
    const iso = localDay(nowTs - offset * DAY);
    const point: LearningRateDayPoint = {
      date: iso,
      day: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
      count: 0,
      cumulative: 0,
      words: [],
      entries: [],
      isToday: offset === 0,
    };
    days.push(point);
    byDate.set(iso, point);
  }

  let totalReachedAllTime = 0;
  let eligibleTotal = 0;
  for (const w of vocab || []) {
    if (!w || isPreviouslyKnown(w)) continue;
    const ts = wordAssimilationTimestamp(w, criterion);
    if (isAcquired(w) && ts == null) continue;
    eligibleTotal++;
    if (ts == null) continue;
    totalReachedAllTime++;
    const bucket = byDate.get(localDay(ts));
    if (!bucket) continue;
    bucket.count += 1;
    if (typeof w.word === "string" && w.word) {
      bucket.words.push(w.word);
      bucket.entries.push({
        id: String(w.id || w.word),
        word: w.word,
        greek: wordPrimaryMeanings(w, "el").filter(Boolean).slice(0, 2).join(", "),
        cefr: String(w.cefr || ""),
        type: String(w.type || ""),
        level: mastery(w).level,
        timestamp: ts,
      });
    }
  }

  let running = 0;
  for (const d of days) {
    running += d.count;
    d.cumulative = running;
    d.entries.sort((a, b) => a.timestamp - b.timestamp || a.word.localeCompare(b.word, "de"));
  }

  const totalWords = running;
  const activeDays = days.filter((d) => d.count > 0).length;
  const ratePerDay = Number((totalWords / safeDays).toFixed(2));
  const activeDayRate = activeDays > 0 ? Number((totalWords / activeDays).toFixed(2)) : 0;
  const last7dCount = days.slice(-7).reduce((sum, d) => sum + d.count, 0);
  const prev7dCount = days.slice(-14, -7).reduce((sum, d) => sum + d.count, 0);
  const remainingWords = Math.max(0, eligibleTotal - totalReachedAllTime);
  const estimatedDaysRemaining =
    ratePerDay > 0 && remainingWords > 0 ? Math.ceil(remainingWords / ratePerDay) : null;

  return {
    criterion,
    windowDays: safeDays,
    totalWords,
    ratePerDay,
    activeDays,
    activeDayRate,
    last7dCount,
    prev7dCount,
    remainingWords,
    estimatedDaysRemaining,
    days,
  };
}

export type VocabProgressStats = {
  total: number;
  previouslyKnown: number;
  acquired: number;
  recognized: number;
  newCount: number;
  learning: number;
  consolidating: number;
  provisionallyMastered: number;
  retained: number;
  mastered: number;
  covered: number;
  tierMaster: number;
  tierRecognizable: number;
  tierUnknown: number;
  overallProgressPct: number;
  typedVerified: number;
  due: number;
  overallScored: number;
  overallCorrect: number;
  overallAccuracy: number | null;
  activeRecallAttempts: number;
  activeRecallExact: number;
  activeRecallAccuracy: number | null;
  sixStage: WordSixStageBreakdown;
  diagnostics: Record<DiagnosticDimensionKey, DiagnosticDimensionMetric>;
};

export function vocabProgressStats(vocab: Word[] = [], nowTs = Date.now()): VocabProgressStats {
  let previouslyKnown = 0;
  let acquired = 0;
  let recognized = 0;
  let newCount = 0;
  let learning = 0;
  let consolidating = 0;
  let provisionallyMastered = 0;
  let retained = 0;
  let typedVerified = 0;
  let due = 0;
  let overallScored = 0;
  let overallCorrect = 0;
  let activeRecallAttempts = 0;
  let activeRecallExact = 0;

  for (const w of Array.isArray(vocab) ? vocab : []) {
    if (!w) continue;
    const prevKnown = isPreviouslyKnown(w);
    if (prevKnown) {
      previouslyKnown++;
    } else {
      const m = mastery(w);
      if (m.level === "Retained") retained++;
      else if (m.level === "Provisionally mastered") provisionallyMastered++;
      else if (isAcquired(w)) acquired++;
      else if (isRecognizedWord(w)) recognized++;
      else if (m.level === "Consolidating") consolidating++;
      else if (m.level === "Learning") learning++;
      else newCount++;
      if (m.typed) typedVerified++;
      if (
        !isKnownOrAcquired(w) &&
        hasWorkedOnWord(w) &&
        (masteryScheduleState(w, nowTs).inWindow ||
          !w?.learning?.nextReview ||
          w.learning.nextReview <= nowTs)
      ) {
        due++;
      }
    }

    for (const e of Array.isArray(w.evidence) ? w.evidence : []) {
      if (!e || e.category === "unscored" || e.neutral || e.status === "synonym") continue;
      if (e.category === "recognition" || e.category === "recall/production") {
        overallScored++;
        if (e.correct) overallCorrect++;
      }
      if (e.category === "recall/production") {
        activeRecallAttempts++;
        if (isActiveRecallSuccess(w, e)) activeRecallExact++;
      }
    }
  }

  const overall = computeOverallVocabProgress(vocab);
  const totalCount = Array.isArray(vocab) ? vocab.length : 0;
  return {
    total: totalCount,
    previouslyKnown,
    acquired,
    recognized,
    newCount,
    learning,
    consolidating,
    provisionallyMastered,
    retained,
    mastered: provisionallyMastered + retained,
    covered: overall.covered,
    tierMaster: overall.covered,
    tierRecognizable: overall.recognized,
    tierUnknown: Math.max(0, totalCount - overall.covered - overall.recognized),
    overallProgressPct: overall.pct,
    typedVerified,
    due,
    overallScored,
    overallCorrect,
    overallAccuracy: overallScored > 0 ? Math.round((overallCorrect / overallScored) * 100) : null,
    activeRecallAttempts,
    activeRecallExact,
    activeRecallAccuracy:
      activeRecallAttempts > 0 ? Math.round((activeRecallExact / activeRecallAttempts) * 100) : null,
    sixStage: computeSixStageBreakdown(vocab),
    diagnostics: computeDiagnosticDimensions(vocab),
  };
}

export type HomeProgressDay = {
  date: string;
  day: string;
  dayNum: string;
  isToday: boolean;
  wordsPracticed: number;
  attempts: number;
  assimilated: number;
  xp: number;
  sessions: number;
  active: boolean;
};

export type HomeDailyProgress = {
  date: string;
  wordsPracticed: number;
  targetWords: number;
  goalPct: number;
  goalRatio: number;
  attempts: number;
  scored: number;
  correct: number;
  accuracyPct: number | null;
  assimilated: number;
  xp: number;
  sessions: number;
  durationMs: number;
};

export type HomeMonthlyProgress = {
  windowDays: number;
  activeDays: number;
  practicedWords: number;
  assimilated: number;
  mastered: number;
  ratePerDay: number;
  attempts: number;
  scored: number;
  correct: number;
  accuracyPct: number | null;
  xp: number;
  sessions: number;
  durationMs: number;
  days: HomeProgressDay[];
};

export type HomeProgressSummary = {
  daily: HomeDailyProgress;
  monthly: HomeMonthlyProgress;
};

export function homeProgressSummary(
  vocab: Word[] = [],
  meta: Word = {},
  nowTs = Date.now(),
): HomeProgressSummary {
  const windowDays = 30;
  const todayIso = localDay(nowTs);
  const targetWords = Math.max(1, Number(meta?.newPerDay) || 10);

  const lrAssimilated = learningRate30d(vocab, nowTs, "assimilated", windowDays);
  const lrMastered = learningRate30d(vocab, nowTs, "mastered", windowDays);
  const assimByDate = new Map(lrAssimilated.days.map((d) => [d.date, d.count]));

  const dayBuckets = new Map<
    string,
    HomeProgressDay & { _wordIds: Set<string>; _scored: number; _correct: number }
  >();
  const orderedDates: string[] = [];

  for (let offset = windowDays - 1; offset >= 0; offset--) {
    const iso = localDay(nowTs - offset * DAY);
    orderedDates.push(iso);
    dayBuckets.set(iso, {
      date: iso,
      day: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
      dayNum: iso.slice(8, 10),
      isToday: offset === 0,
      wordsPracticed: 0,
      attempts: 0,
      assimilated: assimByDate.get(iso) || 0,
      xp: 0,
      sessions: 0,
      active: false,
      _wordIds: new Set<string>(),
      _scored: 0,
      _correct: 0,
    });
  }

  const monthlyWordIds = new Set<string>();
  let monthlyAttempts = 0;
  let monthlyScored = 0;
  let monthlyCorrect = 0;

  for (const w of Array.isArray(vocab) ? vocab : []) {
    const wordId = String(w?.id || w?.word || "");
    for (const e of Array.isArray(w?.evidence) ? w.evidence : []) {
      if (
        !e ||
        e.category === "unscored" ||
        e.neutral ||
        e.status === "synonym" ||
        typeof e.timestamp !== "number" ||
        !Number.isFinite(e.timestamp)
      ) {
        continue;
      }
      const bucket = dayBuckets.get(localDay(e.timestamp));
      if (!bucket) continue;
      bucket.attempts += 1;
      if (wordId) {
        bucket._wordIds.add(wordId);
        monthlyWordIds.add(wordId);
      }
      monthlyAttempts += 1;

      const isScored = e.category === "recognition" || e.category === "recall/production";
      if (isScored) {
        bucket._scored += 1;
        monthlyScored += 1;
        if (e.correct) {
          bucket._correct += 1;
          monthlyCorrect += 1;
        }
      }
    }
  }

  let todayDurationMs = 0;
  let monthlyDurationMs = 0;
  let monthlyXp = 0;
  let monthlySessions = 0;

  for (const log of Array.isArray(meta?.sessionLogs) ? meta.sessionLogs : []) {
    if (!log || typeof log.date !== "string") continue;
    const bucket = dayBuckets.get(log.date);
    if (!bucket) continue;
    const xpVal = Number(log.xp) || 0;
    const durVal = Number(log.durationMs) || 0;
    bucket.xp += xpVal;
    bucket.sessions += 1;
    monthlyXp += xpVal;
    monthlySessions += 1;
    monthlyDurationMs += durVal;
    if (log.date === todayIso) {
      todayDurationMs += durVal;
    }
  }

  let activeDays = 0;
  const days: HomeProgressDay[] = orderedDates.map((iso) => {
    const b = dayBuckets.get(iso)!;
    const wordsPracticed = b._wordIds.size;
    const active = b.attempts > 0 || b.sessions > 0 || b.assimilated > 0;
    if (active) activeDays += 1;
    return {
      date: b.date,
      day: b.day,
      dayNum: b.dayNum,
      isToday: b.isToday,
      wordsPracticed,
      attempts: b.attempts,
      assimilated: b.assimilated,
      xp: b.xp,
      sessions: b.sessions,
      active,
    };
  });

  const todayBucket = dayBuckets.get(todayIso)!;
  const todayWordsPracticed = todayBucket._wordIds.size;
  const goalRatio = Math.min(1, todayWordsPracticed / targetWords);
  const goalPct = Math.round(goalRatio * 100);

  return {
    daily: {
      date: todayIso,
      wordsPracticed: todayWordsPracticed,
      targetWords,
      goalPct,
      goalRatio,
      attempts: todayBucket.attempts,
      scored: todayBucket._scored,
      correct: todayBucket._correct,
      accuracyPct:
        todayBucket._scored > 0 ? Math.round((todayBucket._correct / todayBucket._scored) * 100) : null,
      assimilated: todayBucket.assimilated,
      xp: todayBucket.xp,
      sessions: todayBucket.sessions,
      durationMs: todayDurationMs,
    },
    monthly: {
      windowDays,
      activeDays,
      practicedWords: monthlyWordIds.size,
      assimilated: lrAssimilated.totalWords,
      mastered: lrMastered.totalWords,
      ratePerDay: lrAssimilated.ratePerDay,
      attempts: monthlyAttempts,
      scored: monthlyScored,
      correct: monthlyCorrect,
      accuracyPct: monthlyScored > 0 ? Math.round((monthlyCorrect / monthlyScored) * 100) : null,
      xp: monthlyXp,
      sessions: monthlySessions,
      durationMs: monthlyDurationMs,
      days,
    },
  };
}

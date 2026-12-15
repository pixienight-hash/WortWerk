import {
  DAY,
  dateStr,
  daysSince,
  hash,
  localDay,
  normalizedWord,
  now,
  secureRandom,
  trueShuffle,
  type DailyPlanStepId,
  type PracticeScope,
  type ProgressMeta,
  type Word,
} from "@/core";
import {
  MASTERED_STAGE,
  PREVIOUSLY_KNOWN_TEST_RATIO,
  hasWorkedOnWord,
  isDue,
  isFlashcardSuccess,
  isKnownOrAcquired,
  isMasteredToday,
  isPreviouslyKnown,
  isRecognizedWord,
  isScheduledReviewDue,
  isUnworkedWord,
  mastery,
  masteryScheduleState,
  todayAccuracy,
  todayBatchProgress,
  todayWordProgress,
} from "@/modules/mastery-engine";
import { findContextExample, hasFillExercise } from "@/modules/games-practice/services/question-builder";

export const HEUTE_LERNEN_GOAL_OPTIONS = [10, 15, 20] as const;
export const HEUTE_LERNEN_DEFAULT_WORDS = 10;
export const HEUTE_LERNEN_BONUS_STEP = 10;
export const HEUTE_LERNEN_MAX_WORDS = HEUTE_LERNEN_DEFAULT_WORDS;
export const HEUTE_LERNEN_WAVE_SIZE = 10;
export const DAILY_REVIEW_CAP = 12;
export const DAILY_MASTERY_BOOST_CAP = 6;

export type HeuteLernenPlan = {
  maxWords: number;
  words: Word[];
  remaining: Word[];
  completed: Word[];
  pct: number;
  dueInPlanCount: number;
  newInPlanCount: number;
  addedTodayCount: number;
  addedTodayRemainingCount: number;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function resolveDailyWordGoal(meta: any, nowTs = Date.now()) {
  const rawGoal = Number(meta?.dailyWordGoal);
  const baseGoal = (HEUTE_LERNEN_GOAL_OPTIONS as readonly number[]).includes(rawGoal)
    ? rawGoal
    : HEUTE_LERNEN_DEFAULT_WORDS;
  const today = localDay(nowTs);
  const bonusToday =
    meta?.dailyBonus && meta.dailyBonus.day === today && Number(meta.dailyBonus.extra) > 0
      ? Math.floor(Number(meta.dailyBonus.extra))
      : 0;
  return {
    baseGoal,
    bonusToday,
    effectiveGoal: baseGoal + bonusToday,
  };
}

export function applyDailyBonus(meta: ProgressMeta, nowTs = now()): ProgressMeta {
  const current = resolveDailyWordGoal(meta, nowTs);
  return {
    ...meta,
    dailyBonus: {
      day: localDay(nowTs),
      extra: current.bonusToday + HEUTE_LERNEN_BONUS_STEP,
    },
  };
}

export function sortWordsByReviewPriority(
  words: Word[],
  nowTs = Date.now(),
  rng: () => number = secureRandom,
): Word[] {
  if (!words || !words.length) return [];
  const shuffled = trueShuffle(words, rng);
  const urgencyScore = (w: Word): number => {
    if (mastery(w).triad.weakened) return -1;
    const sched = masteryScheduleState(w, nowTs);
    if (sched.inWindow) {
      if (sched.daysLeftInWindow !== null) {
        return sched.daysLeftInWindow;
      }
      if (sched.stage === "retention_ready") return 20;
      if (sched.stage === "needs_criteria") return 25;
      // Open-ended mastery step window: more overdue words sort first, ahead of retention_ready (20)
      return Math.max(0, 15 - (sched.elapsedInWindow ?? 0));
    }
    return 100 + Math.min(10, Number(w?.learning?.confidence ?? 0));
  };
  return shuffled
    .map((word, index) => ({ word, score: urgencyScore(word), index }))
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((item) => item.word);
}

export function selectDailyReviewBatch(
  dueWords: Word[],
  maintenanceWords: Word[] = [],
  nowTs = Date.now(),
  minBatchSize = 18,
  maxBatchSize = 35,
  rng: () => number = secureRandom,
): Word[] {
  const orderedDue = sortWordsByReviewPriority(dueWords || [], nowTs, rng);
  const inWindowDue = orderedDue.filter(
    (w) => !isPreviouslyKnown(w) && masteryScheduleState(w, nowTs).inWindow,
  );
  const otherDue = orderedDue.filter(
    (w) => isPreviouslyKnown(w) || !masteryScheduleState(w, nowTs).inWindow,
  );

  const selected: Word[] = [];
  const seen = new Set<string>();
  const pushUnique = (listItems: Word[], limit: number) => {
    for (const w of listItems) {
      if (selected.length >= limit) break;
      const key = String(w.id || normalizedWord(w.word));
      if (seen.has(key)) continue;
      seen.add(key);
      selected.push(w);
    }
  };

  pushUnique(inWindowDue, Math.max(minBatchSize, maxBatchSize));
  if (selected.length < minBatchSize) {
    pushUnique(otherDue, minBatchSize);
  }
  if (selected.length < minBatchSize) {
    pushUnique(maintenanceWords || [], minBatchSize);
  }
  return trueShuffle(selected, rng);
}

export function pickRandomTestWords(
  pool: Word[],
  count = 20,
  rng: () => number = secureRandom,
): Word[] {
  if (!pool || !pool.length || count <= 0) return [];
  const totalCount = Math.min(count, pool.length);
  const regular = pool.filter((w) => !isPreviouslyKnown(w));
  const known = pool.filter(isPreviouslyKnown);
  if (!known.length || !regular.length) {
    return trueShuffle(pool, rng).slice(0, totalCount);
  }

  const exactKnown = totalCount * PREVIOUSLY_KNOWN_TEST_RATIO;
  const baseKnown = Math.floor(exactKnown);
  const fracKnown = exactKnown - baseKnown;
  const rawRoll = rng();
  const clampedRoll = Number.isFinite(rawRoll) ? Math.min(Math.max(rawRoll, 0), 0.999999999999) : 0;
  let desiredKnown = baseKnown + (clampedRoll < fracKnown ? 1 : 0);
  desiredKnown = Math.min(desiredKnown, known.length);

  const regularCount = Math.min(regular.length, totalCount - desiredKnown);
  const knownCount = Math.min(known.length, totalCount - regularCount);

  const pickedRegular = trueShuffle(regular, rng).slice(0, regularCount);
  const pickedKnown = trueShuffle(known, rng).slice(0, knownCount);
  return trueShuffle([...pickedRegular, ...pickedKnown], rng);
}

function isAddedToday(word: Word, todayDay: string, todayIso: string): boolean {
  if (!word || !word.dateAdded) return false;
  const d = String(word.dateAdded).trim();
  return d === todayDay || d === todayIso;
}

function workedOnToday(word: Word, todayDay: string, todayIso: string): boolean {
  if (!word) return false;
  if (isAddedToday(word, todayDay, todayIso)) return true;
  if (
    Number(word.learning?.lastReviewed) > 0 &&
    localDay(Number(word.learning.lastReviewed)) === todayDay
  ) {
    return true;
  }
  return (
    Array.isArray(word.evidence) &&
    word.evidence.some(
      (e: { timestamp?: number }) => e?.timestamp && localDay(Number(e.timestamp)) === todayDay,
    )
  );
}

export function getHeuteLernenPlan(
  vocab: Word[],
  nowTs = Date.now(),
  maxWords = HEUTE_LERNEN_MAX_WORDS,
): HeuteLernenPlan {
  const cap = Math.max(0, Math.floor(maxWords));
  const active = (Array.isArray(vocab) ? vocab : []).filter(
    (w) => w && !w.queued && !isKnownOrAcquired(w),
  );
  if (!active.length || cap === 0) {
    return {
      maxWords: cap,
      words: [],
      remaining: [],
      completed: [],
      pct: 0,
      dueInPlanCount: 0,
      newInPlanCount: 0,
      addedTodayCount: 0,
      addedTodayRemainingCount: 0,
    };
  }

  const todayDay = localDay(nowTs);
  const todayIso = new Date(nowTs).toISOString().slice(0, 10);
  const stableKey = (w: Word) => hash(`${todayDay}:${w.id || normalizedWord(w.word)}`);

  const completedToday: Word[] = [];
  const addedTodayRemaining: Word[] = [];
  const startedToday: Word[] = [];
  const scheduledDue: Word[] = [];
  const inProgress: Word[] = [];
  const unworked: Word[] = [];

  for (const w of active) {
    const addedToday = isAddedToday(w, todayDay, todayIso);
    if (isMasteredToday(w, nowTs)) {
      completedToday.push(w);
    } else if (addedToday) {
      addedTodayRemaining.push(w);
    } else if (workedOnToday(w, todayDay, todayIso)) {
      startedToday.push(w);
    } else if (isScheduledReviewDue(w, nowTs)) {
      scheduledDue.push(w);
    } else if (hasWorkedOnWord(w) && !mastery(w).mastered) {
      inProgress.push(w);
    } else if (isUnworkedWord(w)) {
      unworked.push(w);
    }
  }

  // Strictly respect the learner's chosen daily word cap (10 / 15 / 20 + explicit bonus).
  // Words added today still sort FIRST in priority, but never inflate a 15-word session into 50+ words.
  const effectiveCap = cap;

  const urgencyOf = (w: Word): number => {
    const sched = masteryScheduleState(w, nowTs);
    if (sched.inWindow) {
      if (sched.daysLeftInWindow !== null) return sched.daysLeftInWindow;
      if (sched.stage === "retention_ready") return 20;
      if (sched.stage === "needs_criteria") return 25;
      return Math.max(0, 15 - (sched.elapsedInWindow ?? 0));
    }
    return 100 + Math.min(10, Number(w?.learning?.confidence ?? 0));
  };

  addedTodayRemaining.sort(
    (a, b) =>
      todayWordProgress(b, nowTs) - todayWordProgress(a, nowTs) ||
      stableKey(a).localeCompare(stableKey(b)),
  );
  startedToday.sort(
    (a, b) =>
      todayAccuracy(b, nowTs).attempts - todayAccuracy(a, nowTs).attempts ||
      stableKey(a).localeCompare(stableKey(b)),
  );
  scheduledDue.sort(
    (a, b) => urgencyOf(a) - urgencyOf(b) || stableKey(a).localeCompare(stableKey(b)),
  );
  inProgress.sort(
    (a, b) =>
      (Number(a?.learning?.confidence) || 0) - (Number(b?.learning?.confidence) || 0) ||
      (Number(a?.learning?.lastReviewed) || 0) - (Number(b?.learning?.lastReviewed) || 0) ||
      stableKey(a).localeCompare(stableKey(b)),
  );
  unworked.sort(
    (a, b) =>
      Number(isRecognizedWord(a)) - Number(isRecognizedWord(b)) ||
      stableKey(a).localeCompare(stableKey(b)),
  );

  const selected: Word[] = [];
  const seen = new Set<string>();
  const addFrom = (arr: Word[]) => {
    for (const w of arr) {
      if (selected.length >= effectiveCap) break;
      const key = String(w.id || normalizedWord(w.word));
      if (seen.has(key)) continue;
      seen.add(key);
      selected.push(w);
    }
  };

  addFrom(completedToday.filter((w) => isAddedToday(w, todayDay, todayIso)));
  addFrom(addedTodayRemaining);
  addFrom(completedToday);
  addFrom(startedToday);
  addFrom(scheduledDue);
  addFrom(inProgress);
  addFrom(unworked);

  const completed = selected.filter((w) => isMasteredToday(w, nowTs));
  const remaining = selected.filter((w) => !isMasteredToday(w, nowTs));
  const batch = todayBatchProgress(selected, nowTs);
  const dueInPlanCount = remaining.filter((w) => isScheduledReviewDue(w, nowTs)).length;
  const newInPlanCount = remaining.filter((w) => isUnworkedWord(w)).length;
  const addedTodayCount = selected.filter((w) => isAddedToday(w, todayDay, todayIso)).length;
  const addedTodayRemainingCount = remaining.filter((w) =>
    isAddedToday(w, todayDay, todayIso),
  ).length;

  return {
    maxWords: effectiveCap,
    words: selected,
    remaining,
    completed,
    pct: batch.pct,
    dueInPlanCount,
    newInPlanCount,
    addedTodayCount,
    addedTodayRemainingCount,
  };
}

export function getUnworkedTestPool(vocab: Word[]): Word[] {
  if (!Array.isArray(vocab) || !vocab.length) return [];
  return vocab.filter((w) => w && !w.queued && isUnworkedWord(w));
}

export function pickUnworkedTestWords(
  vocab: Word[],
  count = 20,
  rng: () => number = secureRandom,
): Word[] {
  const pool = getUnworkedTestPool(vocab);
  if (!pool.length || count <= 0) return [];
  return trueShuffle(pool, rng).slice(0, Math.min(count, pool.length));
}

export type MasteryTestPool = {
  eligible: Word[];
  inWindow: Word[];
  dueOrInProgress: Word[];
  unworked: Word[];
  awaitingRetention: Word[];
  fallback: Word[];
  targetableCount: number;
};

function masteryReadinessScore(word: Word): number {
  const m = mastery(word);
  let score = 0;
  score += Math.min(4, m.activeContexts) * 10;
  score += Math.min(4, m.successes) * 8;
  score += Math.min(3, m.delayed) * 15;
  if (m.typed) score += 10;
  if (m.novel) score += 10;
  if (m.activities >= 2) score += 8;
  if (m.days >= 3) score += 8;
  if (m.failed) score -= 5;
  return score;
}

/**
 * Classifies active words in the given scope (all vocab, B2, or a specific B2 category)
 * into Mastery-advancing priority buckets for tests and focused module practice.
 */
export function getMasteryTestPool(vocab: Word[], nowTs = Date.now()): MasteryTestPool {
  const active = (Array.isArray(vocab) ? vocab : []).filter((w) => w && !w.queued);
  const inWindow: Word[] = [];
  const dueOrInProgress: Word[] = [];
  const unworked: Word[] = [];
  const awaitingRetention: Word[] = [];
  const fallback: Word[] = [];

  for (const w of active) {
    if (isPreviouslyKnown(w)) {
      fallback.push(w);
      continue;
    }
    const m = mastery(w);
    const sched = masteryScheduleState(w, nowTs);
    if (sched.inWindow || m.triad.weakened) {
      inWindow.push(w);
    } else if (m.level === "Retained") {
      fallback.push(w);
    } else if (m.mastered) {
      awaitingRetention.push(w);
    } else if (isScheduledReviewDue(w, nowTs) || hasWorkedOnWord(w)) {
      dueOrInProgress.push(w);
    } else if (!isKnownOrAcquired(w)) {
      unworked.push(w);
    } else {
      fallback.push(w);
    }
  }

  return {
    eligible: active,
    inWindow,
    dueOrInProgress,
    unworked,
    awaitingRetention,
    fallback,
    targetableCount: inWindow.length + dueOrInProgress.length + unworked.length,
  };
}

function selectPrioritizedMasteryBatch(
  vocab: Word[],
  count: number,
  nowTs: number,
  rng: () => number,
): Word[] {
  if (!Array.isArray(vocab) || !vocab.length || count <= 0) return [];
  const pool = getMasteryTestPool(vocab, nowTs);
  if (!pool.eligible.length) return [];

  const orderedInWindow = sortWordsByReviewPriority(pool.inWindow, nowTs, rng);
  const orderedInProgress = trueShuffle(pool.dueOrInProgress, rng).sort(
    (a, b) => masteryReadinessScore(b) - masteryReadinessScore(a),
  );
  const orderedUnworked = [
    ...trueShuffle(
      pool.unworked.filter((w) => !isRecognizedWord(w)),
      rng,
    ),
    ...trueShuffle(pool.unworked.filter(isRecognizedWord), rng),
  ];
  const orderedAwaiting = trueShuffle(pool.awaitingRetention, rng);
  const orderedFallback = trueShuffle(pool.fallback, rng);

  const selected: Word[] = [];
  const seen = new Set<string>();
  const takeFrom = (arr: Word[]) => {
    for (const w of arr) {
      if (selected.length >= count) break;
      const key = String(w.id || normalizedWord(w.word));
      if (seen.has(key)) continue;
      seen.add(key);
      selected.push(w);
    }
  };

  takeFrom(orderedInWindow);
  takeFrom(orderedInProgress);
  takeFrom(orderedUnworked);
  takeFrom(orderedAwaiting);
  takeFrom(orderedFallback);

  return trueShuffle(selected, rng);
}

/**
 * Picks up to `count` words from `vocab` prioritized to advance Mastery:
 * 1) Open mastery delayed windows / retention-ready / needs-criteria
 * 2) Due & in-progress words closest to Mastery
 * 3) Unworked words to start new Mastery chains
 * 4) Provisionally mastered awaiting retention / fallback refresher
 */
export function pickMasteryTestWords(
  vocab: Word[],
  count = 20,
  nowTs = Date.now(),
  rng: () => number = secureRandom,
): Word[] {
  return selectPrioritizedMasteryBatch(vocab, count, nowTs, rng);
}

/**
 * Picks a focused practice round for a B2 module or selected category,
 * prioritizing words in open mastery windows and words closest to Mastery.
 */
export function pickModulePracticeWords(
  vocab: Word[],
  size = 15,
  nowTs = Date.now(),
  rng: () => number = secureRandom,
): Word[] {
  return selectPrioritizedMasteryBatch(vocab, size, nowTs, rng);
}

export function getDailyPracticeWords(vocab: Word[], maintenanceCount = 4) {
  const currentTs = now();
  const due = sortWordsByReviewPriority(
    vocab.filter((w) => isDue(w, currentTs)),
    currentTs,
  );
  const maintenanceCandidates = vocab.filter(
    (w) =>
      !isPreviouslyKnown(w) &&
      !isDue(w, currentTs) &&
      ((w.learning?.confidence || 0) >= MASTERED_STAGE || mastery(w).mastered) &&
      daysSince(w.learning?.lastReviewed) > 20,
  );
  const maintenance = trueShuffle(maintenanceCandidates).slice(0, maintenanceCount);
  return { due, maintenance, all: [...due, ...maintenance] };
}

export function pickRoundWords(vocab: Word[], size = 10, mode = "mix"): Word[] {
  if (vocab.length === 0) return [];
  const currentTs = now();
  const matchesMode = (w: Word) => {
    if (mode === "fill") return hasFillExercise(w);
    if (mode === "context") return findContextExample(w) !== null;
    return true;
  };
  const regular = vocab.filter((w) => !isKnownOrAcquired(w));
  const known = vocab.filter(isKnownOrAcquired);
  const orderPool = (poolList: Word[]) => {
    const due = sortWordsByReviewPriority(
      poolList.filter((w) => isDue(w, currentTs)),
      currentTs,
    );
    const rest = trueShuffle(poolList.filter((w) => !isDue(w, currentTs))).sort(
      (a, b) => (a.learning?.confidence ?? 1) - (b.learning?.confidence ?? 1),
    );
    return [...due, ...rest];
  };
  const orderedRegular = [
    ...orderPool(regular.filter(matchesMode)),
    ...orderPool(regular.filter((w) => !matchesMode(w))),
  ];
  const orderedKnown = [
    ...orderPool(known.filter(matchesMode)),
    ...orderPool(known.filter((w) => !matchesMode(w))),
  ];
  const pool = [...orderedRegular, ...orderedKnown];
  return pool.slice(0, Math.min(size, vocab.length));
}

export function nextStreak(meta: Partial<ProgressMeta>): { streak: number; lastPlayDate: string } {
  const today = dateStr(now());
  let streak = meta.streak || 0;
  if (meta.lastPlayDate !== today) {
    streak = meta.lastPlayDate === dateStr(now() - DAY) ? streak + 1 : 1;
  }
  return { streak, lastPlayDate: today };
}

export type DailyStudyPlanStepStatus = "done" | "active" | "locked";

export interface DailyStudyPlanStep {
  id: DailyPlanStepId;
  words: Word[];
  remaining: Word[];
  completedCount: number;
  totalCount: number;
  estMin: number;
  done: boolean;
  status: DailyStudyPlanStepStatus;
  optional?: boolean;
}

export interface DailyStudyPlan {
  focusScope: PracticeScope;
  focusCategoryId: string | null;
  focusLabel: string;
  hasLearnedWords: boolean;
  heutePlan: HeuteLernenPlan;
  eligibleFocusCount: number;
  canAddBonus: boolean;
  reviews: DailyStudyPlanStep;
  newWords: DailyStudyPlanStep;
  masteryBoost: DailyStudyPlanStep;
  nextStep: DailyPlanStepId | "complete";
  completedSteps: number;
  totalSteps: number;
  totalEstMin: number;
  remainingEstMin: number;
  pace: {
    wordsPerDay: number;
    baselineMin: number;
    focusRemainingWords: number;
    focusDaysEst: number;
    b2RemainingWords: number;
    b2DaysEst: number;
    b2WeeksEst: number;
  };
}

export interface BuildDailyStudyPlanInput {
  allVocab: Word[];
  b2Vocab: Word[];
  focusVocab: Word[];
  focusScope: PracticeScope;
  focusCategoryId?: string | null;
  focusLabel: string;
  meta: ProgressMeta;
  nowTs?: number;
}

/**
 * Builds the structured ~20-minute Daily Study Plan:
 *   Step 1: Spaced reviews (up to 12 due words across B2 or All, open mastery windows first)
 *   Step 2: Focused new/in-progress words (strictly capped at dailyGoal, addedToday first)
 *   Step 3: Quick Mastery Boost (up to 6 words closest to Mastery, 1 active exercise each)
 * plus live timeline estimates for finishing the active module and full B2 deck.
 */
export function buildDailyStudyPlan(input: BuildDailyStudyPlanInput): DailyStudyPlan {
  const nowTs = input.nowTs ?? Date.now();
  const dailyGoal = resolveDailyWordGoal(input.meta, nowTs);
  const allActive = (Array.isArray(input.allVocab) ? input.allVocab : []).filter(
    (w) => w && !w.queued,
  );
  const b2Active = (Array.isArray(input.b2Vocab) ? input.b2Vocab : []).filter(
    (w) => w && !w.queued,
  );
  const focusActive = (Array.isArray(input.focusVocab) ? input.focusVocab : []).filter(
    (w) => w && !w.queued,
  );

  // Reviews and Mastery Boost pull from all B2 when studying B2 (so Module 1 is reviewed
  // while learning Module 2), or from all vocabulary when scope is "all".
  const reviewPoolSource =
    input.focusScope === "b2" && b2Active.length > 0 ? b2Active : allActive;
  const hasLearnedWords = reviewPoolSource.some(
    (w) => !isKnownOrAcquired(w) && hasWorkedOnWord(w),
  );

  // Step 1: Due spaced reviews (up to DAILY_REVIEW_CAP = 12)
  const dueAll = sortWordsByReviewPriority(
    reviewPoolSource.filter((w) => isScheduledReviewDue(w, nowTs)),
    nowTs,
  );
  const dueRemaining = dueAll.filter((w) => !isMasteredToday(w, nowTs)).slice(0, DAILY_REVIEW_CAP);
  const dueCompletedToday = reviewPoolSource.filter(
    (w) =>
      !isKnownOrAcquired(w) &&
      hasWorkedOnWord(w) &&
      isMasteredToday(w, nowTs) &&
      isScheduledReviewDue(w, nowTs),
  );
  const reviewTotal = dueRemaining.length + dueCompletedToday.length;
  const reviewDone = reviewTotal > 0 && dueRemaining.length === 0;
  const reviewStatus: DailyStudyPlanStepStatus =
    reviewTotal === 0 ? "locked" : reviewDone ? "done" : "active";
  const reviewEstMin =
    dueRemaining.length === 0 ? 0 : Math.max(2, Math.round(dueRemaining.length * 0.45));
  const reviewsStep: DailyStudyPlanStep = {
    id: "reviews",
    words: [...dueCompletedToday, ...dueRemaining],
    remaining: dueRemaining,
    completedCount: dueCompletedToday.length,
    totalCount: reviewTotal,
    estMin: reviewEstMin,
    done: reviewDone,
    status: reviewStatus,
    optional: reviewTotal === 0,
  };

  // Step 2: New & active-focus words (strictly capped at dailyGoal.effectiveGoal)
  const heutePlan = getHeuteLernenPlan(focusActive, nowTs, dailyGoal.effectiveGoal);
  const eligibleFocusCount = focusActive.filter(
    (w) =>
      !isKnownOrAcquired(w) &&
      (isMasteredToday(w, nowTs) || !mastery(w).mastered || isScheduledReviewDue(w, nowTs)),
  ).length;
  const canAddBonus =
    heutePlan.remaining.length === 0 &&
    heutePlan.words.length > 0 &&
    heutePlan.words.length < eligibleFocusCount;
  const newWordsDone = heutePlan.words.length > 0 && heutePlan.remaining.length === 0;
  const newWordsStatus: DailyStudyPlanStepStatus =
    heutePlan.words.length === 0 ? "locked" : newWordsDone ? "done" : "active";
  const newWordsEstMin =
    heutePlan.remaining.length === 0
      ? 0
      : Math.max(3, Math.round(heutePlan.remaining.length * 0.75));
  const newWordsStep: DailyStudyPlanStep = {
    id: "newWords",
    words: heutePlan.words,
    remaining: heutePlan.remaining,
    completedCount: heutePlan.completed.length,
    totalCount: heutePlan.words.length,
    estMin: newWordsEstMin,
    done: newWordsDone,
    status: newWordsStatus,
  };

  // Step 3: Quick Mastery Boost (up to DAILY_MASTERY_BOOST_CAP = 6 words closest to Mastery)
  const todayStr = dateStr(nowTs);
  const didTestToday = (input.meta?.sessionLogs || []).some(
    (l) => l && l.date === todayStr && l.kind === "test",
  );
  const masteryPool = getMasteryTestPool(reviewPoolSource, nowTs);
  const boostCandidates = [
    ...sortWordsByReviewPriority(masteryPool.inWindow, nowTs),
    ...[...masteryPool.dueOrInProgress].sort(
      (a, b) => masteryReadinessScore(b) - masteryReadinessScore(a),
    ),
  ];
  const seenBoost = new Set<string>();
  const boostWords: Word[] = [];
  for (const w of boostCandidates) {
    if (boostWords.length >= DAILY_MASTERY_BOOST_CAP) break;
    const key = String(w.id || normalizedWord(w.word));
    if (seenBoost.has(key)) continue;
    seenBoost.add(key);
    boostWords.push(w);
  }
  const boostDone = boostWords.length > 0 && didTestToday;
  const boostStatus: DailyStudyPlanStepStatus =
    boostWords.length === 0 ? "locked" : boostDone ? "done" : "active";
  const boostEstMin =
    boostStatus !== "active" ? 0 : Math.max(2, Math.round(boostWords.length * 0.5));
  const masteryBoostStep: DailyStudyPlanStep = {
    id: "masteryBoost",
    words: boostWords,
    remaining: boostStatus === "active" ? boostWords : [],
    completedCount: boostDone ? boostWords.length : 0,
    totalCount: boostWords.length,
    estMin: boostEstMin,
    done: boostDone,
    status: boostStatus,
    optional: boostWords.length === 0,
  };

  const activeSteps = [reviewsStep, newWordsStep, masteryBoostStep].filter(
    (s) => s.status !== "locked",
  );
  const completedSteps = activeSteps.filter((s) => s.done).length;
  const totalSteps = Math.max(1, activeSteps.length);

  let nextStep: DailyPlanStepId | "complete" = "complete";
  if (reviewsStep.remaining.length > 0) nextStep = "reviews";
  else if (newWordsStep.remaining.length > 0) nextStep = "newWords";
  else if (masteryBoostStep.remaining.length > 0) nextStep = "masteryBoost";

  const focusRemainingWords = focusActive.filter(
    (w) => !isKnownOrAcquired(w) && !mastery(w).mastered,
  ).length;
  const b2RemainingWords = b2Active.filter(
    (w) => !isKnownOrAcquired(w) && !mastery(w).mastered,
  ).length;
  const wordsPerDay = dailyGoal.baseGoal;
  const baselineMin = wordsPerDay === 10 ? 20 : wordsPerDay === 15 ? 25 : 30;
  const focusDaysEst =
    focusRemainingWords > 0 ? Math.max(1, Math.ceil(focusRemainingWords / wordsPerDay)) : 0;
  const b2DaysEst =
    b2RemainingWords > 0 ? Math.max(1, Math.ceil(b2RemainingWords / wordsPerDay)) : 0;
  const b2WeeksEst = b2DaysEst > 0 ? Math.max(1, Math.ceil(b2DaysEst / 7)) : 0;
  const remainingEstMin = reviewsStep.estMin + newWordsStep.estMin + masteryBoostStep.estMin;

  return {
    focusScope: input.focusScope,
    focusCategoryId: input.focusCategoryId ?? null,
    focusLabel: input.focusLabel,
    hasLearnedWords,
    heutePlan,
    eligibleFocusCount,
    canAddBonus,
    reviews: reviewsStep,
    newWords: newWordsStep,
    masteryBoost: masteryBoostStep,
    nextStep,
    completedSteps,
    totalSteps,
    totalEstMin: Math.max(remainingEstMin, baselineMin),
    remainingEstMin,
    pace: {
      wordsPerDay,
      baselineMin,
      focusRemainingWords,
      focusDaysEst,
      b2RemainingWords,
      b2DaysEst,
      b2WeeksEst,
    },
  };
}

export interface StudyWeekCohort {
  id: string;
  index: number;
  labelEl: string;
  labelEn: string;
  dateHintEl: string;
  dateHintEn: string;
  words: Word[];
  total: number;
  mastered: number;
  dueCount: number;
}

const GREEK_MONTHS = ["Ιαν", "Φεβ", "Μαρ", "Απρ", "Μαϊ", "Ιουν", "Ιουλ", "Αυγ", "Σεπ", "Οκτ", "Νοε", "Δεκ"];
const ENGLISH_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatShortIsoDate(iso: string, months: string[]): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "";
  const day = Number(m[3]);
  const monthIdx = Number(m[2]) - 1;
  const month = months[monthIdx];
  if (!month || !Number.isFinite(day)) return "";
  return `${day} ${month}`;
}

function formatDateRangeHint(dates: string[], months: string[]): string {
  const valid = Array.from(new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
  if (!valid.length) return "";
  const first = formatShortIsoDate(valid[0]!, months);
  const last = formatShortIsoDate(valid[valid.length - 1]!, months);
  if (!first) return "";
  return first === last ? first : `${first} – ${last}`;
}

/**
 * Pure, view-only helper that divides a module or level's vocabulary into chronological
 * study weeks based on each word's `dateAdded` without mutating stored data.
 * Main date cohorts (>= 7 words) stay intact as one week each (never artificially split),
 * while tiny stray date buckets (< 7 words) fold into the nearest main cohort so no
 * spurious extra weeks are invented. Future imports on new dates automatically append Week 3+.
 */
export function groupVocabIntoStudyWeeks(words: Word[], nowTs = Date.now()): StudyWeekCohort[] {
  const active = (Array.isArray(words) ? words : []).filter((w) => w && !w.queued);
  if (!active.length) return [];

  const withIndex = active.map((word, origIdx) => {
    const raw = typeof word?.dateAdded === "string" ? word.dateAdded.trim() : "";
    const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "";
    return { word, origIdx, dateKey };
  });

  withIndex.sort((a, b) => {
    if (a.dateKey !== b.dateKey) {
      if (!a.dateKey) return -1;
      if (!b.dateKey) return 1;
      return a.dateKey.localeCompare(b.dateKey);
    }
    return a.origIdx - b.origIdx;
  });

  // 1) Group chronologically by exact dateAdded
  const rawBuckets: { dateKey: string; words: Word[] }[] = [];
  for (const item of withIndex) {
    const prev = rawBuckets[rawBuckets.length - 1];
    if (prev && prev.dateKey === item.dateKey) {
      prev.words.push(item.word);
    } else {
      rawBuckets.push({ dateKey: item.dateKey, words: [item.word] });
    }
  }

  // 2) Identify main date cohorts (>= 7 words) and fold tiny stray buckets into nearest main cohort
  const MIN_MAIN_COHORT = 7;
  const mainIndices = rawBuckets
    .map((b, idx) => (b.words.length >= MIN_MAIN_COHORT ? idx : -1))
    .filter((idx) => idx >= 0);

  type WeekBucket = { mainDates: string[]; allDates: string[]; words: Word[] };
  const cohorts: WeekBucket[] = [];

  if (mainIndices.length === 0) {
    // Small deck with no bucket >= 7 words: group into a single clean cohort
    cohorts.push({
      mainDates: rawBuckets.map((b) => b.dateKey).filter(Boolean),
      allDates: rawBuckets.map((b) => b.dateKey).filter(Boolean),
      words: rawBuckets.flatMap((b) => b.words),
    });
  } else {
    const byMainIdx = new Map<number, WeekBucket>();
    for (const mIdx of mainIndices) {
      const b = rawBuckets[mIdx]!;
      byMainIdx.set(mIdx, {
        mainDates: b.dateKey ? [b.dateKey] : [],
        allDates: b.dateKey ? [b.dateKey] : [],
        words: [...b.words],
      });
    }

    for (let i = 0; i < rawBuckets.length; i++) {
      if (byMainIdx.has(i)) continue;
      const stray = rawBuckets[i]!;
      // Attach stray early/undated entries to the next main cohort; trailing stray entries to the last main cohort
      const nextMain = mainIndices.find((mIdx) => mIdx > i);
      const targetMainIdx = nextMain !== undefined ? nextMain : mainIndices[mainIndices.length - 1]!;
      const target = byMainIdx.get(targetMainIdx)!;
      if (stray.dateKey) target.allDates.push(stray.dateKey);
      // Preserve order: stray entries before target main cohort prepend, after append
      if (i < targetMainIdx) {
        target.words.unshift(...stray.words);
      } else {
        target.words.push(...stray.words);
      }
    }

    for (const mIdx of mainIndices) {
      cohorts.push(byMainIdx.get(mIdx)!);
    }
  }

  return cohorts.map((b, i) => {
    const index = i + 1;
    let masteredCount = 0;
    let dueCount = 0;
    for (const w of b.words) {
      const m = mastery(w);
      if (m.mastered || isKnownOrAcquired(w)) masteredCount++;
      if (
        !isKnownOrAcquired(w) &&
        (m.triad.weakened || masteryScheduleState(w, nowTs).inWindow || isScheduledReviewDue(w, nowTs))
      ) {
        dueCount++;
      }
    }
    const hintDates = b.mainDates.length > 0 ? b.mainDates : b.allDates;
    return {
      id: `week-${index}`,
      index,
      labelEl: `${index}η Εβδομάδα`,
      labelEn: `Week ${index}`,
      dateHintEl: formatDateRangeHint(hintDates, GREEK_MONTHS),
      dateHintEn: formatDateRangeHint(hintDates, ENGLISH_MONTHS),
      words: b.words,
      total: b.words.length,
      mastered: masteredCount,
      dueCount,
    };
  });
}

export const DAILY_BRIEFING_WEAKENING_CAP = 10;
export const DAILY_BRIEFING_REVIEW_CAP = 20;
export const DAILY_BRIEFING_NEW_CAP = 10;

export interface TodayStudyBriefing {
  weakening: Word[];
  returning: Word[];
  newToLearnToday: Word[];
  weakeningTotal: number;
  returningTotal: number;
  allRemainingToLearnCount: number;
  completedTodayCount: number;
  completedNewToday: number;
  completedWeakeningToday: number;
  completedReviewToday: number;
  newTargetToday: number;
  weakeningTargetToday: number;
  reviewTargetToday: number;
  todayQueue: Word[];
}

function wordLatestScoredOutcome(word: Word): { correct: boolean; timestamp: number } | null {
  const evs = Array.isArray(word?.evidence) ? word.evidence : [];
  let latest: { correct: boolean; timestamp: number } | null = null;
  for (const e of evs) {
    if (!e || e.neutral || e.status === "synonym") continue;
    if (e.category !== "recognition" && e.category !== "recall/production") continue;
    const ts = Number(e.timestamp) || 0;
    if (!latest || ts >= latest.timestamp) {
      latest = { correct: Boolean(e.correct), timestamp: ts };
    }
  }
  return latest;
}

function hasActivityBeforeToday(word: Word, todayKey: string): boolean {
  const evs = Array.isArray(word?.evidence) ? word.evidence : [];
  for (const e of evs) {
    if (!e || e.neutral || e.status === "synonym") continue;
    if (typeof e.timestamp === "number" && Number.isFinite(e.timestamp)) {
      if (localDay(e.timestamp) !== todayKey) return true;
    }
  }
  const lr = Number(word?.learning?.lastReviewed) || 0;
  if (lr > 0 && localDay(lr) !== todayKey) return true;
  if (Array.isArray(word?.learning?.typedDays)) {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (word.learning.typedDays.some((d) => d && d !== todayKey && d !== todayIso)) {
      return true;
    }
  }
  return false;
}

function didPassWordCleanlyToday(word: Word, todayKey: string, nowTs: number): boolean {
  if (isMasteredToday(word, nowTs)) return true;
  const evs = (Array.isArray(word?.evidence) ? word.evidence : [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((e: any) => e && typeof e.timestamp === "number" && localDay(e.timestamp) === todayKey)
    .filter((e) => !e.neutral && e.status !== "synonym" && e.category !== "unscored")
    .slice()
    .sort((a, b) => (Number(a?.timestamp) || 0) - (Number(b?.timestamp) || 0));
  if (evs.length === 0) return false;
  const latest = evs[evs.length - 1]!;
  if (latest.category === "exposure") {
    return isFlashcardSuccess(latest);
  }
  if (latest.category === "recognition" || latest.category === "recall/production") {
    return latest.correct === true && !latest.hintUsed && (latest.exact || latest.status === "near");
  }
  return false;
}

function hadFailureBeforeToday(word: Word, todayKey: string): boolean {
  const evs = (Array.isArray(word?.evidence) ? word.evidence : [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((e: any) => e && typeof e.timestamp === "number" && localDay(e.timestamp) < todayKey)
    .filter(
      (e) =>
        !e.neutral &&
        e.status !== "synonym" &&
        (e.category === "recognition" || e.category === "recall/production"),
    )
    .sort((a, b) => (Number(a?.timestamp) || 0) - (Number(b?.timestamp) || 0));
  if (evs.length === 0) return false;
  return evs[evs.length - 1]!.correct === false;
}

/**
 * Computes today's actionable study briefing for Home without mutating stored data:
 * 1) `weakening`: up to `dailyWeakeningCap` (default 10) words losing mastery or with prior misses/overdue windows
 * 2) `returning`: up to `dailyReviewCap` (default 20) words due for scheduled reviews
 * 3) `newToLearnToday`: up to `dailyNewCap` (default 10) active words to learn today (including day-0 unlearned words);
 *    words completed cleanly today leave today's queues and move into upcoming days' reviews.
 */
export function getTodayStudyBriefing(
  vocab: Word[],
  nowTs = Date.now(),
  dailyNewCap = DAILY_BRIEFING_NEW_CAP,
  dailyReviewCap = DAILY_BRIEFING_REVIEW_CAP,
  dailyWeakeningCap = DAILY_BRIEFING_WEAKENING_CAP,
): TodayStudyBriefing {
  const active = (Array.isArray(vocab) ? vocab : []).filter(
    (w) => w && !w.queued && !isKnownOrAcquired(w),
  );
  const todayKey = localDay(nowTs);
  const stableOrder = (w: Word) => hash(`${todayKey}:${w.id || normalizedWord(w.word)}`);

  const weakeningRaw: Word[] = [];
  const returningRaw: Word[] = [];
  const continuingRaw: Word[] = [];
  const unworkedRaw: Word[] = [];

  let completedWeakeningToday = 0;
  let completedReviewToday = 0;
  let completedNewToday = 0;
  let completedTodayCount = 0;

  for (const w of active) {
    const m = mastery(w);
    const sched = masteryScheduleState(w, nowTs);
    const passedToday = didPassWordCleanlyToday(w, todayKey, nowTs);
    const priorHistory = hasActivityBeforeToday(w, todayKey);

    if (passedToday) {
      completedTodayCount++;
      if (!priorHistory) {
        completedNewToday++;
      } else if (hadFailureBeforeToday(w, todayKey) || m.triad.weakened) {
        completedWeakeningToday++;
      } else {
        completedReviewToday++;
      }
      continue;
    }

    if (m.mastered) {
      if (sched.inWindow) {
        returningRaw.push(w);
      }
      continue;
    }

    const latestScored = wordLatestScoredOutcome(w);
    const recentMistake =
      latestScored !== null &&
      latestScored.correct === false &&
      nowTs - latestScored.timestamp <= 30 * DAY;
    const overdueWindow =
      sched.inWindow &&
      ((sched.daysLeftInWindow !== null && sched.daysLeftInWindow <= 0) ||
        (sched.elapsedInWindow ?? 0) >= 2);

    // Day-0 words the learner got wrong stay in today's learning batch ("όσες δεν έμαθε στην μάθε σήμερα"),
    // whereas previously worked/mastered words that miss or slip enter "Γίνονται πιο αδύναμες".
    if (m.triad.weakened || overdueWindow || (priorHistory && (m.failed || recentMistake))) {
      weakeningRaw.push(w);
      continue;
    }

    if (sched.inWindow || isScheduledReviewDue(w, nowTs)) {
      returningRaw.push(w);
      continue;
    }

    if (hasWorkedOnWord(w)) {
      continuingRaw.push(w);
    } else {
      unworkedRaw.push(w);
    }
  }

  const weakeningSorted = weakeningRaw.sort((a, b) => {
    const aw = mastery(a).triad.weakened ? 0 : 1;
    const bw = mastery(b).triad.weakened ? 0 : 1;
    if (aw !== bw) return aw - bw;
    return stableOrder(a).localeCompare(stableOrder(b));
  });
  const weakCap = Math.max(0, Math.floor(dailyWeakeningCap) - completedWeakeningToday);
  const weakening = weakeningSorted.slice(0, weakCap);

  const returningSorted = sortWordsByReviewPriority(returningRaw, nowTs, () => 0.5);
  const reviewCap = Math.max(0, Math.floor(dailyReviewCap) - completedReviewToday);
  const returning = returningSorted.slice(0, reviewCap);

  const sortedContinuing = [...continuingRaw].sort(
    (a, b) =>
      masteryReadinessScore(b) - masteryReadinessScore(a) ||
      stableOrder(a).localeCompare(stableOrder(b)),
  );
  const sortedUnworked = [...unworkedRaw].sort(
    (a, b) =>
      Number(isRecognizedWord(a)) - Number(isRecognizedWord(b)) ||
      stableOrder(a).localeCompare(stableOrder(b)),
  );

  const allToLearn = [...sortedContinuing, ...sortedUnworked];
  const newCap = Math.max(0, Math.floor(dailyNewCap) - completedNewToday);
  const newToLearnToday = allToLearn.slice(0, newCap);

  const todayQueue: Word[] = [];
  const seen = new Set<string>();
  for (const w of [...weakening, ...returning, ...newToLearnToday]) {
    const k = String(w.id || normalizedWord(w.word));
    if (seen.has(k)) continue;
    seen.add(k);
    todayQueue.push(w);
  }

  const newTargetToday = Math.min(Math.floor(dailyNewCap), completedNewToday + newToLearnToday.length);
  const weakeningTargetToday = Math.min(
    Math.floor(dailyWeakeningCap),
    completedWeakeningToday + weakening.length,
  );
  const reviewTargetToday = Math.min(
    Math.floor(dailyReviewCap),
    completedReviewToday + returning.length,
  );

  return {
    weakening,
    returning,
    newToLearnToday,
    weakeningTotal: weakeningSorted.length,
    returningTotal: returningSorted.length,
    allRemainingToLearnCount: allToLearn.length,
    completedTodayCount,
    completedNewToday,
    completedWeakeningToday,
    completedReviewToday,
    newTargetToday,
    weakeningTargetToday,
    reviewTargetToday,
    todayQueue,
  };
}

export const MODULE_WAVE_SIZE = 10;
export const DAILY_NEW_RECOMMENDED_CAP = 30;
export const DAILY_MODULE_PACE_ESTIMATE = 25;

export interface ModuleLearningPlan {
  totalWords: number;
  masteredCount: number;
  remainingToLearnCount: number;
  dueOrWeakCount: number;
  inProgressTodayCount: number;
  unworkedCount: number;
  newCompletedToday: number;
  dailyNewCap: number;
  dailyNewRemaining: number;
  dailyLimitReached: boolean;
  waveSize: number;
  currentWave: number;
  totalWavesToday: number;
  nextWaveWords: Word[];
  estimatedDays: number;
  allMastered: boolean;
}

/**
 * Counts how many brand-new (no prior-day history) words in `vocab` were passed cleanly today.
 */
export function countNewWordsCompletedToday(vocab: Word[], nowTs = Date.now()): number {
  const todayKey = localDay(nowTs);
  let count = 0;
  for (const w of vocab || []) {
    if (!w || w.queued || isKnownOrAcquired(w)) continue;
    if (!hasActivityBeforeToday(w, todayKey) && didPassWordCleanlyToday(w, todayKey, nowTs)) {
      count++;
    }
  }
  return count;
}

function isDeferredTodayByMisses(word: Word, todayKey: string, nowTs: number): boolean {
  if (!word || isMasteredToday(word, nowTs)) return false;
  const evs = Array.isArray(word.evidence) ? word.evidence : [];
  let misses = 0;
  for (const e of evs) {
    if (!e || typeof e.timestamp !== "number" || localDay(e.timestamp) !== todayKey) continue;
    if (e.neutral || e.status === "synonym") continue;
    if (e.category === "exposure") {
      if (isFlashcardDontKnow(e)) misses++;
    } else if (e.category === "recognition" || e.category === "recall/production") {
      if (e.hintUsed || (!(e.correct && (e.exact || e.status === "near")) && e.status !== "article")) {
        misses++;
      }
    }
  }
  return misses >= 3;
}

/**
 * Builds a clean, wave-based guided learning plan for any B2 module (or B1/level word slice),
 * pacing waves of 10 words up to the optimal 30 new words/day ceiling while always allowing
 * due/weakening/in-progress reinforcement within the scope.
 */
export function buildModuleLearningPlan(
  moduleWords: Word[],
  levelVocab: Word[] = moduleWords,
  nowTs = Date.now(),
  waveSize = MODULE_WAVE_SIZE,
  dailyNewCap = DAILY_NEW_RECOMMENDED_CAP,
): ModuleLearningPlan {
  const activeMod = (Array.isArray(moduleWords) ? moduleWords : []).filter((w) => w && !w.queued);
  const todayKey = localDay(nowTs);
  const stableOrder = (w: Word) => hash(`${todayKey}:${w.id || normalizedWord(w.word)}`);
  const newCompletedToday = countNewWordsCompletedToday(levelVocab, nowTs);
  const dailyNewRemaining = Math.max(0, dailyNewCap - newCompletedToday);
  const dailyLimitReached = newCompletedToday >= dailyNewCap;

  const masteredOrKnown: Word[] = [];
  const startedToday: Word[] = [];
  const deferredToday: Word[] = [];
  const weakeningOrDue: Word[] = [];
  const inProgressPrior: Word[] = [];
  const unworked: Word[] = [];
  const alreadyMasteredToday: Word[] = [];

  for (const w of activeMod) {
    const m = mastery(w);
    if (isKnownOrAcquired(w) || m.mastered) {
      masteredOrKnown.push(w);
      continue;
    }
    if (isMasteredToday(w, nowTs)) {
      alreadyMasteredToday.push(w);
      continue;
    }
    if (isDeferredTodayByMisses(w, todayKey, nowTs)) {
      deferredToday.push(w);
      continue;
    }
    if (todayWordProgress(w, nowTs) > 0) {
      startedToday.push(w);
      continue;
    }
    const sched = masteryScheduleState(w, nowTs);
    const prior = hasActivityBeforeToday(w, todayKey);
    if (m.triad.weakened || sched.inWindow || isScheduledReviewDue(w, nowTs) || (prior && m.failed)) {
      weakeningOrDue.push(w);
      continue;
    }
    if (hasWorkedOnWord(w)) {
      inProgressPrior.push(w);
    } else {
      unworked.push(w);
    }
  }

  startedToday.sort((a, b) => todayWordProgress(b, nowTs) - todayWordProgress(a, nowTs));
  const sortedDue = sortWordsByReviewPriority(weakeningOrDue, nowTs, () => 0.5);
  const sortedInProgress = [...inProgressPrior].sort(
    (a, b) =>
      masteryReadinessScore(b) - masteryReadinessScore(a) ||
      stableOrder(a).localeCompare(stableOrder(b)),
  );
  const sortedUnworked = [...unworked].sort(
    (a, b) =>
      Number(isRecognizedWord(a)) - Number(isRecognizedWord(b)) ||
      stableOrder(a).localeCompare(stableOrder(b)),
  );

  // Build next wave of up to `waveSize` words:
  // 1. In-progress today (non-deferred), due/weakening, or prior-day in-progress (always allowed even past 30 new/day)
  // 2. Fresh unworked words capped by `dailyNewRemaining` so new words never exceed 30/day
  const nextWaveWords: Word[] = [];
  const seen = new Set<string>();
  const pushWave = (list: Word[], limit: number) => {
    for (const w of list) {
      if (nextWaveWords.length >= limit) break;
      const key = String(w.id || normalizedWord(w.word));
      if (seen.has(key)) continue;
      seen.add(key);
      nextWaveWords.push(w);
    }
  };

  pushWave([...startedToday, ...sortedDue, ...sortedInProgress], waveSize);
  const newSlotsAvailable = Math.min(Math.max(0, waveSize - nextWaveWords.length), dailyNewRemaining);
  if (newSlotsAvailable > 0) {
    pushWave(sortedUnworked, nextWaveWords.length + newSlotsAvailable);
  }

  const remainingToLearnCount =
    startedToday.length +
    deferredToday.length +
    sortedDue.length +
    sortedInProgress.length +
    sortedUnworked.length;
  const allMastered = activeMod.length > 0 && remainingToLearnCount === 0 && alreadyMasteredToday.length === 0;
  const totalWavesToday = Math.max(1, Math.ceil(dailyNewCap / Math.max(1, waveSize)));
  const currentWave = Math.min(totalWavesToday, Math.floor(newCompletedToday / Math.max(1, waveSize)) + 1);
  const estimatedDays =
    remainingToLearnCount === 0 ? 0 : Math.ceil(remainingToLearnCount / DAILY_MODULE_PACE_ESTIMATE);

  return {
    totalWords: activeMod.length,
    masteredCount: masteredOrKnown.length,
    remainingToLearnCount,
    dueOrWeakCount: sortedDue.length + sortedInProgress.length + startedToday.length,
    inProgressTodayCount: startedToday.length,
    unworkedCount: sortedUnworked.length,
    newCompletedToday,
    dailyNewCap,
    dailyNewRemaining,
    dailyLimitReached,
    waveSize,
    currentWave,
    totalWavesToday,
    nextWaveWords,
    estimatedDays,
    allMastered,
  };
}



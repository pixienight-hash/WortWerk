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
  type ProgressMeta,
  type Word,
} from "@/core";
import {
  MASTERED_STAGE,
  PREVIOUSLY_KNOWN_TEST_RATIO,
  hasWorkedOnWord,
  isDue,
  isKnownOrAcquired,
  isMasteredToday,
  isPreviouslyKnown,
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
export const HEUTE_LERNEN_DEFAULT_WORDS = 15;
export const HEUTE_LERNEN_BONUS_STEP = 10;
export const HEUTE_LERNEN_MAX_WORDS = HEUTE_LERNEN_DEFAULT_WORDS;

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
    const sched = masteryScheduleState(w, nowTs);
    if (sched.inWindow) {
      if (sched.daysLeftInWindow !== null) {
        return sched.daysLeftInWindow;
      }
      if (sched.stage === "retention_ready") return 20;
      if (sched.stage === "needs_criteria") return 25;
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
  let addedTodayTotal = 0;

  for (const w of active) {
    const addedToday = isAddedToday(w, todayDay, todayIso);
    if (addedToday) addedTodayTotal++;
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

  const effectiveCap = Math.max(cap, addedTodayTotal);

  const urgencyOf = (w: Word): number => {
    const sched = masteryScheduleState(w, nowTs);
    if (sched.inWindow) {
      if (sched.daysLeftInWindow !== null) return sched.daysLeftInWindow;
      if (sched.stage === "retention_ready") return 20;
      if (sched.stage === "needs_criteria") return 25;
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
  unworked.sort((a, b) => stableKey(a).localeCompare(stableKey(b)));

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
    if (m.level === "Retained") {
      fallback.push(w);
      continue;
    }
    const sched = masteryScheduleState(w, nowTs);
    if (sched.inWindow) {
      inWindow.push(w);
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
  const orderedUnworked = trueShuffle(pool.unworked, rng);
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

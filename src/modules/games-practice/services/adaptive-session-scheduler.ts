import type { Word } from "@/core";
import {
  FLASHCARD_RATING_CODES,
  hasPriorDayActiveSuccess,
  isMasteredToday,
  isSuperFastTrackedToday,
  normalizeFlashcardRating,
  todayWordProgress,
  todayWordStatus,
} from "@/modules/mastery-engine";
import { pickIntensiveType } from "./question-builder";

/**
 * Adaptive Expanding-Retrieval & Sliding-Window Scheduler for IntensiveSession (Heute lernen).
 *
 * Designed specifically for studying both small daily batches (10–20 words) and full B2 Modules
 * (50–100+ words) efficiently without repetitive spam:
 * - Maintains a dynamic sliding working set of 7 active words so fresh words flow in steadily.
 * - Uses expanding card-interval spacing:
 *     - Wrong / Flashcard "Nochmal": +2 cards (quick retrieval repair while still warm)
 *     - Flashcard "Gut":            +3 cards
 *     - 1st clean graded pass:      +4 cards
 *     - 2nd clean graded pass:      +6 cards
 *     - Flashcard "Super":          +8 cards (frees working-set slot immediately so fresh words
 *                                   enter right away, skips MC, returns later for 1 active check)
 * - Anti-fatigue breather: if a difficult word reaches 4+ attempts in one sitting without
 *   graduating, gives it a 9-card cooldown so it rotates out and never traps the learner 10x in a row.
 * - Strict anti-ping-pong: never repeats the immediately previous word (and avoids repeating
 *   the last 2 words whenever >= 3 candidates exist).
 */

export const ACTIVE_WORKING_SET_SIZE = 7;
export const MAX_WORKING_SET_WITH_COOLDOWN = 10;
export const GAP_WRONG_OR_NOCHMAL = 2;
export const GAP_CONSECUTIVE_WRONG = 4;
export const GAP_FLASHCARD_MODERATE = 3;
export const GAP_FLASHCARD_GUT = 3;
export const GAP_PASS_1 = 4;
export const GAP_PASS_2 = 6;
export const GAP_FLASHCARD_SUPER = 8;
export const FATIGUE_THRESHOLD = 4;
export const GAP_FATIGUE_BREATHER = 9;
export const MAX_SESSION_HARD_MISSES = 3;

export interface AdaptiveWordSlot {
  wordId: string;
  dueAtStep: number;
  lastShownStep: number;
  attempts: number;
  consecutiveWrong: number;
  hardMisses: number;
  lastSelfRating: string | null;
}

export interface AdaptiveSchedulerState {
  step: number;
  slots: Record<string, AdaptiveWordSlot>;
  lastWordId: string | null;
  recentWordIds: string[];
  deferredIds: string[];
}

export function createAdaptiveSchedulerState(): AdaptiveSchedulerState {
  return {
    step: 0,
    slots: {},
    lastWordId: null,
    recentWordIds: [],
    deferredIds: [],
  };
}

function avoidRecent(candidates: Word[], state: AdaptiveSchedulerState): Word[] {
  if (candidates.length <= 1) return candidates;
  const recentSet = new Set(state.recentWordIds);
  const notRecent = candidates.filter((w) => !recentSet.has(String(w.id)));
  if (notRecent.length > 0) return notRecent;
  if (state.lastWordId) {
    const notLast = candidates.filter((w) => String(w.id) !== state.lastWordId);
    if (notLast.length > 0) return notLast;
  }
  return candidates;
}

export interface PickAdaptiveWordOptions {
  /**
   * When true, introduces all unexposed words in the wave through Phase 1 (Flip & Self-Rate)
   * first before Phase 2 active retrieval (MC / Schreiben) begins.
   */
  phase1First?: boolean;
}

/**
 * Picks the next optimal word from the remaining uncompleted words in the session.
 */
export function pickNextAdaptiveWord(
  remaining: Word[],
  state: AdaptiveSchedulerState,
  nowTs = Date.now(),
  opts?: PickAdaptiveWordOptions,
): Word | null {
  const deferredSet = new Set(state.deferredIds || []);
  const activeRemaining = deferredSet.size
    ? remaining.filter((w) => !deferredSet.has(String(w.id)))
    : remaining;
  if (!activeRemaining.length) return null;
  if (activeRemaining.length === 1) return activeRemaining[0]!;

  // Phase 1 gate: Flip & Self-Rate every unexposed word in the wave first
  if (opts?.phase1First) {
    const phase1Pending = activeRemaining.filter((w) => {
      const id = String(w.id);
      if (state.slots[id]) return false;
      if (todayWordProgress(w, nowTs) > 0 || hasPriorDayActiveSuccess(w, nowTs)) return false;
      return pickIntensiveType(w, nowTs) === "flashcard";
    });
    if (phase1Pending.length > 0) {
      const candidates = avoidRecent(phase1Pending, state);
      return candidates[0]!;
    }
  }

  const slotted: Word[] = [];
  const startedPriorNoSlot: Word[] = [];
  const fresh: Word[] = [];

  for (const w of activeRemaining) {
    const id = String(w.id);
    if (state.slots[id]) {
      slotted.push(w);
    } else if (todayWordProgress(w, nowTs) > 0) {
      startedPriorNoSlot.push(w);
    } else {
      fresh.push(w);
    }
  }

  // 1. Due slotted words (dueAtStep <= state.step): most overdue & struggling first
  const dueSlotted = slotted.filter((w) => {
    const slot = state.slots[String(w.id)]!;
    return slot.dueAtStep <= state.step;
  });
  const dueFiltered = avoidRecent(dueSlotted, state).filter(
    (w) => String(w.id) !== state.lastWordId || activeRemaining.length === 1,
  );
  if (dueFiltered.length > 0) {
    dueFiltered.sort((a, b) => {
      const sa = state.slots[String(a.id)]!;
      const sb = state.slots[String(b.id)]!;
      if (sa.dueAtStep !== sb.dueAtStep) return sa.dueAtStep - sb.dueAtStep;
      const aRating = normalizeFlashcardRating(sa.lastSelfRating);
      const bRating = normalizeFlashcardRating(sb.lastSelfRating);
      const aStruggling =
        sa.consecutiveWrong > 0 || aRating === FLASHCARD_RATING_CODES.DONT_KNOW ? 0 : 1;
      const bStruggling =
        sb.consecutiveWrong > 0 || bRating === FLASHCARD_RATING_CODES.DONT_KNOW ? 0 : 1;
      if (aStruggling !== bStruggling) return aStruggling - bStruggling;
      return sa.lastShownStep - sb.lastShownStep;
    });
    return dueFiltered[0]!;
  }

  // Count active working-set occupancy.
  // Words cooling down after a "Super" / "perfect" rating do NOT block fresh words from entering!
  const activeLearningCount =
    startedPriorNoSlot.length +
    slotted.filter((w) => {
      const slot = state.slots[String(w.id)]!;
      const isCoolingSuper =
        (normalizeFlashcardRating(slot.lastSelfRating) === FLASHCARD_RATING_CODES.PERFECT ||
          isSuperFastTrackedToday(w, nowTs)) &&
        slot.dueAtStep > state.step;
      return !isCoolingSuper;
    }).length;

  // 2. Resume words already started earlier today before pulling brand-new words
  if (startedPriorNoSlot.length > 0) {
    const candidates = avoidRecent(startedPriorNoSlot, state);
    candidates.sort((a, b) => todayWordProgress(b, nowTs) - todayWordProgress(a, nowTs));
    return candidates[0]!;
  }

  // 3. Introduce fresh words when working set has capacity
  if (fresh.length > 0 && activeLearningCount < ACTIVE_WORKING_SET_SIZE) {
    const candidates = avoidRecent(fresh, state);
    return candidates[0]!;
  }

  // 4. If all active words are still cooling down and we still have fresh words,
  // allow expanding slightly (up to MAX_WORKING_SET_WITH_COOLDOWN) so cooldowns are respected
  // instead of repeating a word too early.
  if (fresh.length > 0 && activeLearningCount < MAX_WORKING_SET_WITH_COOLDOWN) {
    const candidates = avoidRecent(fresh, state);
    return candidates[0]!;
  }

  // 5. Tail-end / full working set fallback: pick the slotted word closest to due,
  // strictly avoiding the immediately previous word.
  const fallbackPool = avoidRecent(slotted.length > 0 ? slotted : activeRemaining, state);
  fallbackPool.sort((a, b) => {
    const sa = state.slots[String(a.id)];
    const sb = state.slots[String(b.id)];
    const da = sa ? sa.dueAtStep : Number.MAX_SAFE_INTEGER;
    const db = sb ? sb.dueAtStep : Number.MAX_SAFE_INTEGER;
    if (da !== db) return da - db;
    const la = sa ? sa.lastShownStep : -1;
    const lb = sb ? sb.lastShownStep : -1;
    return la - lb;
  });
  return fallbackPool[0] ?? activeRemaining[0]!;
}

/**
 * Updates the scheduler after an answer is recorded for `updatedWord`.
 */
export function recordAdaptiveAnswer(
  state: AdaptiveSchedulerState,
  updatedWord: Word,
  opts: {
    mode: string;
    correct: boolean;
    selfRating?: string | null | undefined;
    status?: string | undefined;
    hintUsed?: boolean | undefined;
    nowTs?: number;
  },
): AdaptiveSchedulerState {
  const nowTs = opts.nowTs ?? Date.now();
  const wordId = String(updatedWord.id);
  const nextStep = state.step + 1;
  const nextRecent = [wordId, ...state.recentWordIds.filter((id) => id !== wordId)].slice(0, 2);
  const nextSlots: Record<string, AdaptiveWordSlot> = { ...state.slots };
  const prevDeferred = state.deferredIds || [];

  if (isMasteredToday(updatedWord, nowTs)) {
    delete nextSlots[wordId];
    return {
      step: nextStep,
      slots: nextSlots,
      lastWordId: wordId,
      recentWordIds: nextRecent,
      deferredIds: prevDeferred.filter((id) => id !== wordId),
    };
  }

  const prev = state.slots[wordId];
  const attempts = (prev?.attempts ?? 0) + 1;
  const ratingCode = opts.mode === "flashcard" ? normalizeFlashcardRating(opts.selfRating) : null;
  const isNochmal = ratingCode === FLASHCARD_RATING_CODES.DONT_KNOW;
  const isModerate = ratingCode === FLASHCARD_RATING_CODES.MODERATE;
  const isSuper = ratingCode === FLASHCARD_RATING_CODES.PERFECT;
  const isGut = ratingCode === FLASHCARD_RATING_CODES.WELL;
  const isLenientPass =
    opts.mode !== "flashcard" &&
    !opts.hintUsed &&
    ((opts.correct && (!opts.status || opts.status === "exact" || opts.status === "near")) ||
      opts.status === "article");
  const isMiss = isNochmal || (opts.mode !== "flashcard" && !isLenientPass);
  const consecutiveWrong = isMiss ? (prev?.consecutiveWrong ?? 0) + 1 : 0;
  const hardMisses = isMiss ? (prev?.hardMisses ?? 0) + 1 : (prev?.hardMisses ?? 0);

  // Fatigue / leech cap: after MAX_SESSION_HARD_MISSES (3) hard misses in one sitting
  // without passing today, gently defer the word for tomorrow so no word traps the learner.
  if (hardMisses >= MAX_SESSION_HARD_MISSES) {
    delete nextSlots[wordId];
    const nextDeferred = prevDeferred.includes(wordId) ? prevDeferred : [...prevDeferred, wordId];
    return {
      step: nextStep,
      slots: nextSlots,
      lastWordId: wordId,
      recentWordIds: nextRecent,
      deferredIds: nextDeferred,
    };
  }

  let gap: number;
  if (isSuper) {
    gap = GAP_FLASHCARD_SUPER;
  } else if (isGut) {
    gap = GAP_FLASHCARD_GUT;
  } else if (isModerate) {
    gap = GAP_FLASHCARD_MODERATE;
  } else if (isMiss) {
    if (attempts >= FATIGUE_THRESHOLD) {
      gap = GAP_FATIGUE_BREATHER;
    } else if (consecutiveWrong >= 2) {
      gap = GAP_CONSECUTIVE_WRONG;
    } else {
      gap = GAP_WRONG_OR_NOCHMAL;
    }
  } else {
    const streak = todayWordStatus(updatedWord, nowTs).streak;
    gap = streak <= 1 ? GAP_PASS_1 : GAP_PASS_2;
    if (attempts >= FATIGUE_THRESHOLD) {
      gap = Math.max(gap, 7);
    }
  }

  nextSlots[wordId] = {
    wordId,
    dueAtStep: nextStep + gap,
    lastShownStep: state.step,
    attempts,
    consecutiveWrong,
    hardMisses,
    lastSelfRating: opts.mode === "flashcard" ? (opts.selfRating ?? null) : null,
  };

  return {
    step: nextStep,
    slots: nextSlots,
    lastWordId: wordId,
    recentWordIds: nextRecent,
    deferredIds: prevDeferred,
  };
}

import { DAY, DEFAULT_META, type ProgressMeta, type Word } from "@/core/types";
import { calendarDayDiff, clamp, dateStr, localDay, now } from "@/core/utils";
import {
  DIAGNOSTIC_DIMENSIONS,
  INTERVALS,
  MASTERED_STAGE,
  MASTERY_DELAYED_WINDOWS,
  MASTERY_LONG_GAP_DAYS,
  MASTERY_MIN_ACTIVE_ACTIVITIES,
  MASTERY_MIN_ACTIVITIES,
  MASTERY_MIN_CONTEXTS,
  MASTERY_MIN_DAYS,
  MASTERY_MIN_SUCCESSES,
  MASTERY_RETAINED_DAYS,
  MASTERY_RETAINED_MAINTENANCE_DAYS,
  MASTERY_RETENTION_CHECK_DAYS,
  MASTERY_RETENTION_TARGET_DAYS,
  MASTERY_TARGET_STEP_DAYS,
  TODAY_WORD_PASS_TARGET,
  type ApplyAnswerOptions,
  type DiagnosticDimensionKey,
  type DiagnosticDimensionMetric,
  type MasteryLevel,
  type MasteryReport,
  type MasteryScheduleStage,
  type MasteryScheduleState,
  type OverallVocabProgress,
  type TodayWordStatus,
  type WordAcquisitionState,
  type WordHistorySummary,
  type WordMasteryStage,
  type WordSixStageBreakdown,
} from "@/modules/mastery-engine/model/constants";
import {
  canonicalContextKey,
  dedupeEvidenceList,
  isAcquired,
  isActiveRecallSuccess,
  isFlashcardDontKnow,
  isFlashcardModerate,
  isFlashcardPerfect,
  isFlashcardSuccess,
  isFlashcardWell,
  isKnownOrAcquired,
  isNonNeutralEvidence,
  isPreviouslyKnown,
  isRecognitionSuccess,
  isRecognizedWord,
  makeEvidence,
  updatePreviouslyKnownOnAnswer,
  type WordFamiliarityLevel,
} from "@/modules/mastery-engine/services/evidence";

interface TriadEvaluation {
  flashcard: boolean;
  mc: boolean;
  typed: boolean;
  everMastered: boolean;
  mastered: boolean;
  retained: boolean;
  weakened: boolean;
  masteredAt: number;
  lastRetentionTs: number;
  postMasteryChecks: number;
  lastTypedTs: number;
  triadAnchorTs: number;
  recentSoftMissTs: number;
  hadMistakes: boolean;
  hadPerfectFlashcard: boolean;
  recallFailureStreak: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function evaluateTriadMastery(word: Word, sortedAll: any[]): TriadEvaluation {
  let flashcard = false;
  let mc = false;
  let typed = false;
  let everMastered = false;
  let mastered = false;
  let retained = false;
  let weakened = false;
  let masteredAt = 0;
  let lastRetentionTs = 0;
  let postMasteryChecks = 0;
  let triadAnchorTs = 0;
  let triadAnchorSessionId = "";
  let firstTypedTs = 0;
  let firstTypedSessionId = "";
  let lastTypedTs = 0;
  let weakenedAt = 0;
  let recentSoftMissTs = 0;
  let recallFailureStreak = 0;
  let hadMistakes = false;
  let hadPerfectFlashcard = false;

  for (const e of sortedAll) {
    if (!e || e.category === "unscored" || e.neutral || e.status === "synonym") continue;
    const isComplete = !!(e.contextId && e.prompt && e.answer !== "" && e.sessionId);

    if (e.category === "recall/production" && e.correct === false) {
      hadMistakes = true;
      recallFailureStreak += 1;
      recentSoftMissTs = e.timestamp;
      if (mastered && recallFailureStreak >= 2) {
        mastered = false;
        retained = false;
        weakened = true;
        weakenedAt = e.timestamp;
        postMasteryChecks = 0;
        lastRetentionTs = 0;
      }
      continue;
    }

    if (e.category === "recognition" && e.correct === false) {
      hadMistakes = true;
    }
    if (isFlashcardDontKnow(e) || isFlashcardModerate(e)) {
      hadMistakes = true;
      if (isFlashcardDontKnow(e)) hadPerfectFlashcard = false;
    }

    if (!isComplete) continue;

    if (isFlashcardSuccess(e)) {
      flashcard = true;
      if (isFlashcardPerfect(e)) hadPerfectFlashcard = true;
      if (!triadAnchorTs) {
        triadAnchorTs = e.timestamp;
        triadAnchorSessionId = String(e.sessionId || "");
      }
      if (!mastered && !weakened && flashcard && mc && typed) {
        const crossDayFromAnchor =
          triadAnchorTs > 0 && calendarDayDiff(triadAnchorTs, e.timestamp) >= 1;
        const crossDayFromTyped =
          firstTypedTs > 0 && calendarDayDiff(firstTypedTs, e.timestamp) >= 1;
        if ((crossDayFromAnchor || crossDayFromTyped) && lastTypedTs > 0) {
          mastered = true;
          everMastered = true;
          masteredAt = Math.max(lastTypedTs, triadAnchorTs);
          lastRetentionTs = masteredAt;
        }
      }
    } else if (isRecognitionSuccess(e)) {
      mc = true;
      if (!triadAnchorTs) {
        triadAnchorTs = e.timestamp;
        triadAnchorSessionId = String(e.sessionId || "");
      }
      if (!mastered && !weakened && flashcard && mc && typed) {
        const crossDayFromAnchor =
          triadAnchorTs > 0 && calendarDayDiff(triadAnchorTs, e.timestamp) >= 1;
        const crossDayFromTyped =
          firstTypedTs > 0 && calendarDayDiff(firstTypedTs, e.timestamp) >= 1;
        if ((crossDayFromAnchor || crossDayFromTyped) && lastTypedTs > 0) {
          mastered = true;
          everMastered = true;
          masteredAt = Math.max(lastTypedTs, triadAnchorTs);
          lastRetentionTs = masteredAt;
        }
      }
    } else if (isActiveRecallSuccess(word, e)) {
      recallFailureStreak = 0;
      lastTypedTs = e.timestamp;
      if (!triadAnchorTs) {
        triadAnchorTs = e.timestamp;
        triadAnchorSessionId = String(e.sessionId || "");
      }

      if (mastered && !weakened) {
        if (masteredAt > 0 && calendarDayDiff(masteredAt, e.timestamp) >= 1) {
          postMasteryChecks += 1;
          lastRetentionTs = e.timestamp;
          if (
            calendarDayDiff(masteredAt, e.timestamp) >= MASTERY_RETAINED_DAYS ||
            (postMasteryChecks >= 2 && calendarDayDiff(masteredAt, e.timestamp) >= 14)
          ) {
            retained = true;
          }
        }
      } else if (weakened) {
        if (weakenedAt > 0 && calendarDayDiff(weakenedAt, e.timestamp) >= 1) {
          weakened = false;
          mastered = true;
          masteredAt = e.timestamp;
          lastRetentionTs = e.timestamp;
          postMasteryChecks = 0;
          retained = false;
        }
      } else {
        if (!typed) {
          typed = true;
          firstTypedTs = e.timestamp;
          firstTypedSessionId = String(e.sessionId || "");
        }
        if (flashcard && mc && typed) {
          const crossDayFromAnchor =
            triadAnchorTs > 0 && calendarDayDiff(triadAnchorTs, e.timestamp) >= 1;
          const crossDayFromTyped =
            firstTypedTs > 0 && calendarDayDiff(firstTypedTs, e.timestamp) >= 1;
          const currSession = String(e.sessionId || "");
          const differentSession =
            e.timestamp !== firstTypedTs
              ? currSession !== firstTypedSessionId
              : currSession !== triadAnchorSessionId;
          if ((crossDayFromAnchor || crossDayFromTyped) && differentSession) {
            mastered = true;
            everMastered = true;
            masteredAt = e.timestamp;
            lastRetentionTs = e.timestamp;
          }
        }
      }
    }
  }

  return {
    flashcard,
    mc,
    typed,
    everMastered,
    mastered,
    retained,
    weakened,
    masteredAt,
    lastRetentionTs,
    postMasteryChecks,
    lastTypedTs,
    triadAnchorTs,
    recentSoftMissTs,
    hadMistakes,
    hadPerfectFlashcard,
    recallFailureStreak,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function findLatestRepeatedActiveFailure(sortedAll: any[]): any | undefined {
  let missStreak = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let latestRepeated: any | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const exactPasses: any[] = [];

  for (const e of sortedAll) {
    if (!e || e.neutral || e.status === "synonym") continue;
    if (e.correct && e.exact) {
      exactPasses.push(e);
    }
    if (e.category === "recall/production") {
      if (e.correct === false) {
        const hasPriorDayPass = exactPasses.some(
          (p) => p.timestamp < e.timestamp && calendarDayDiff(p.timestamp, e.timestamp) >= 1,
        );
        if (hasPriorDayPass) {
          missStreak += 1;
          if (missStreak >= 2) {
            latestRepeated = e;
          }
        }
      } else if (e.correct === true && e.exact === true) {
        missStreak = 0;
      }
    }
  }
  return latestRepeated;
}

export function mastery(word: Word): MasteryReport {
  const all = [...(word.evidence || [])]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((e: any) => e && typeof e.timestamp === "number" && Number.isFinite(e.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp);
  const meaningful = all.filter(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (e: any) =>
      e.contextId &&
      e.prompt &&
      e.answer !== "" &&
      e.sessionId &&
      e.category !== "unscored" &&
      !e.neutral &&
      e.status !== "synonym",
  );
  // Repeating an identical prompt or simple fill/context duplicate cannot create a new context.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const contextKey = (e: any) => canonicalContextKey(word, e);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const active = meaningful.filter((e: any) => isActiveRecallSuccess(word, e));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const graded = meaningful.filter((e: any) => isActiveRecallSuccess(word, e) || isRecognitionSuccess(e));
  const activeContexts = new Set(active.map(contextKey).filter(Boolean)).size;
  const contexts = new Set(graded.map(contextKey).filter(Boolean)).size;
  // Key active successes by calendar day + game mode + context so same-day spam never double-counts,
  // while genuine delayed recalls on Day 0, Day 3, and Day 10 each earn credit.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const successes = new Set(active.map((e: any) => `${localDay(e.timestamp)}:${e.mode}:${contextKey(e)}`)).size;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activities = new Set(graded.map((e: any) => e.mode)).size;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activeActivities = new Set(active.map((e: any) => e.mode)).size;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const days = new Set(active.map((e: any) => localDay(e.timestamp))).size;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const typed = active.some((e: any) => ["recall", "production"].includes(e.mode));
  // Sentence production / cloze use (Lückentext or novel context sentence)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const novel = active.some((e: any) => ["fill", "context", "production"].includes(e.mode));
  // Consecutive unassisted exact retrievals on different calendar days: ~3d (2–5d) and ~10d (6–14d after step 1).
  const dated = active.filter(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (e: any, i: number) => !active.slice(0, i).some((p: any) => localDay(p.timestamp) === localDay(e.timestamp)),
  );
  const latestFailure = findLatestRepeatedActiveFailure(all);

  const failureCutoff = latestFailure ? latestFailure.timestamp : -Infinity;
  const postFailureDated = dated.filter((e: { timestamp: number }) => e.timestamp > failureCutoff);
  let delayed = 0;
  let completedChainEnd = 0;
  let earliestPostFailureChainEnd = Number.POSITIVE_INFINITY;
  for (let start = 0; start < postFailureDated.length; start++) {
    let last = postFailureDated[start];
    let n = 0;
    for (const [lo, hi] of MASTERY_DELAYED_WINDOWS) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const next = postFailureDated.find((e: any) => {
        if (e.timestamp <= last.timestamp) return false;
        const diff = calendarDayDiff(last.timestamp, e.timestamp);
        return diff >= lo && diff <= hi;
      });
      if (!next) break;
      last = next;
      n++;
    }
    if (n > delayed) {
      delayed = n;
    }
    if (n === MASTERY_DELAYED_WINDOWS.length) {
      completedChainEnd = Math.max(completedChainEnd, last.timestamp);
      earliestPostFailureChainEnd = Math.min(earliestPostFailureChainEnd, last.timestamp);
    }
  }

  // Long-Gap Fast Mastery: if the learner cleanly recalls the word in a typed active exercise
  // at least MASTERY_LONG_GAP_DAYS (14d) after a prior clean active day (with no repeated failure in between
  // or afterwards), that strong long-term retrieval earns Mastery directly.
  let earliestLongGapEnd = Number.POSITIVE_INFINITY;
  if (postFailureDated.length >= 2) {
    const firstTs = postFailureDated[0]!.timestamp;
    const hit = postFailureDated.find(
      (e: { timestamp: number }) => calendarDayDiff(firstTs, e.timestamp) >= MASTERY_LONG_GAP_DAYS,
    );
    if (hit) earliestLongGapEnd = hit.timestamp;
  }
  const longGapFastMastered = Number.isFinite(earliestLongGapEnd) && typed;
  if (longGapFastMastered) {
    completedChainEnd = Math.max(completedChainEnd, postFailureDated[postFailureDated.length - 1]!.timestamp);
  }

  const triadEval = evaluateTriadMastery(word, all);
  const legacyFailed = !!latestFailure && latestFailure.timestamp >= completedChainEnd;
  const requirements = {
    contexts: contexts >= MASTERY_MIN_CONTEXTS,
    successes: successes >= MASTERY_MIN_SUCCESSES,
    activities: activities >= MASTERY_MIN_ACTIVITIES && activeActivities >= MASTERY_MIN_ACTIVE_ACTIVITIES,
    days: days >= MASTERY_MIN_DAYS,
    typed,
    novel,
    delayed: delayed >= MASTERY_DELAYED_WINDOWS.length || longGapFastMastered,
    review: triadEval.everMastered ? !triadEval.weakened : !legacyFailed,
  };
  const legacyMastered =
    !triadEval.weakened &&
    (Object.values(requirements).every(Boolean) || (longGapFastMastered && !legacyFailed));
  const mastered = triadEval.mastered || legacyMastered;
  const failed = triadEval.everMastered ? triadEval.weakened : legacyFailed;
  const masteryEarnedAt = Math.min(earliestPostFailureChainEnd, earliestLongGapEnd);
  const retentionAnchor = Number.isFinite(masteryEarnedAt) ? masteryEarnedAt : completedChainEnd;
  const legacyRetained =
    legacyMastered &&
    retentionAnchor > 0 &&
    active.some(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (e: any) => e.timestamp > retentionAnchor && calendarDayDiff(retentionAnchor, e.timestamp) >= MASTERY_RETAINED_DAYS,
    ) &&
    !legacyFailed;
  const retained = mastered && (triadEval.retained || legacyRetained) && !failed;
  const consolidating =
    (activities >= MASTERY_MIN_ACTIVITIES && contexts >= MASTERY_MIN_CONTEXTS && active.length >= 1) ||
    (successes >= MASTERY_MIN_SUCCESSES && activeContexts >= MASTERY_MIN_CONTEXTS) ||
    (triadEval.flashcard && triadEval.mc && triadEval.typed);
  const level: MasteryLevel = retained
    ? "Retained"
    : mastered
      ? "Provisionally mastered"
      : consolidating
        ? "Consolidating"
        : meaningful.length || word.learning?.timesSeen
          ? "Learning"
          : "New";
  return {
    level,
    mastered,
    contexts,
    activeContexts,
    successes,
    activities,
    days,
    delayed,
    typed,
    novel,
    failed,
    requirements,
    triad: {
      flashcard: triadEval.flashcard,
      mc: triadEval.mc,
      typed: triadEval.typed,
      postMasteryChecks: triadEval.postMasteryChecks,
      weakened: triadEval.weakened,
    },
  };
}

export function isMasteredThroughWortwerk(word: Word): boolean {
  return !isPreviouslyKnown(word) && mastery(word).mastered;
}

/**
 * Unambiguously distinguishes Known (`previously_known`), Acquired (`acquired`),
 * and Mastered (`mastered` / `retained`) states without ever equating Acquired
 * or Previously Known with evidence-earned Mastery.
 *
 * An Acquired word never becomes Mastered automatically, but CAN legitimately
 * transition to Mastered / Retained once it earns full WortWerk evidence.
 */
export function wordAcquisitionStatus(word: Word): WordAcquisitionState {
  const m = mastery(word);
  if (!isPreviouslyKnown(word)) {
    if (m.level === "Retained") return "retained";
    if (m.mastered) return "mastered";
  }
  if (isAcquired(word)) return "acquired";
  if (isPreviouslyKnown(word)) return "previously_known";
  if (isRecognizedWord(word)) return "recognized";
  if (hasWorkedOnWord(word)) return "learning";
  return "new";
}

export function getWordFamiliarity(word: Word): WordFamiliarityLevel {
  if (isPreviouslyKnown(word) || isAcquired(word) || mastery(word).mastered) {
    return "perfect";
  }
  if (isRecognizedWord(word)) return "recognized";
  return "unknown";
}

/**
 * Computes overall learner progress across a vocabulary slice:
 * - WortWerk-mastered/retained and user-known ("previously_known"/"acquired") count 1.0
 * - User-recognized ("recognized") counts 0.5 toward overall progress
 */
export function computeOverallVocabProgress(words: Word[]): OverallVocabProgress {
  const list = Array.isArray(words) ? words : [];
  const total = list.length;
  let mastered = 0;
  let known = 0;
  let recognized = 0;
  let learning = 0;
  for (const w of list) {
    const state = wordAcquisitionStatus(w);
    if (state === "retained" || state === "mastered") {
      mastered++;
    } else if (state === "previously_known" || state === "acquired") {
      known++;
    } else if (state === "recognized") {
      recognized++;
    } else if (state === "learning") {
      learning++;
    }
  }
  const covered = mastered + known;
  const effectivePoints = covered + recognized * 0.5;
  const pct =
    total === 0
      ? 0
      : effectivePoints > 0
        ? Math.max(1, Math.min(100, Math.round((effectivePoints / total) * 100)))
        : 0;
  return {
    total,
    mastered,
    known,
    recognized,
    learning,
    covered,
    effectivePoints,
    pct,
  };
}

/**
 * Separates raw practice history (attempts, correct answers, distinct encounters,
 * last review timestamp) from Mastery evaluation (verified active contexts,
 * successful uses, and knowledge state).
 */
export function wordHistorySummary(word: Word): WordHistorySummary {
  const all = dedupeEvidenceList(word?.evidence || []);
  const nonNeutral = all.filter(isNonNeutralEvidence);
  const scored = nonNeutral.filter(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (e: any) => e.category === "recognition" || e.category === "recall/production",
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scoredCorrect = scored.filter((e: any) => e.correct === true).length;
  const recordedAttempts = nonNeutral.length;
  const legacySeen = Math.max(0, Number(word?.learning?.timesSeen) || 0);
  const legacyCorrect = Math.max(0, Number(word?.learning?.timesCorrect) || 0);
  const totalAttempts = Math.max(recordedAttempts, legacySeen);
  const correctAnswers = scored.length > 0 ? scoredCorrect : recordedAttempts > 0 ? 0 : legacyCorrect;
  const distinctEncounters = new Set(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    nonNeutral.map((e: any) => canonicalContextKey(word, e)).filter(Boolean),
  ).size;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const totalSuccessfulUses = nonNeutral.filter((e: any) => isActiveRecallSuccess(word, e)).length;
  const m = mastery(word);
  const evidenceTimestamps = all
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((e: any) => Number(e?.timestamp) || 0)
    .filter((ts) => Number.isFinite(ts) && ts > 0);
  const latestTs = Math.max(Number(word?.learning?.lastReviewed) || 0, ...evidenceTimestamps);
  return {
    totalAttempts,
    recordedAttempts,
    scoredAttempts: scored.length,
    correctAnswers,
    distinctEncounters,
    activeContexts: m.activeContexts,
    successfulUses: m.successes,
    totalSuccessfulUses,
    knowledgeState: wordAcquisitionStatus(word),
    lastReviewed: latestTs > 0 ? latestTs : null,
  };
}

export function masteryScheduleState(word: Word, nowTs = Date.now()): MasteryScheduleState {
  const m = mastery(word);
  const all = [...(word?.evidence || [])]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((e: any) => e && typeof e.timestamp === "number" && Number.isFinite(e.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp);
  const triadEval = evaluateTriadMastery(word, all);

  // Weakened after losing Mastery: immediately eligible for retention recovery in Tests
  if (triadEval.weakened) {
    return {
      stage: "needs_active",
      inWindow: true,
      daysLeftInWindow: 0,
      elapsedInWindow: 1,
      recommendedDays: 0,
      chainStep: 0,
    };
  }

  // Triad-mastered words follow an adaptive 3d -> 14d -> 20d -> 30d retention ladder
  // (or check +1d sooner if a single recent mistake occurred without losing Mastery)
  if (triadEval.mastered) {
    if (triadEval.recentSoftMissTs > triadEval.lastRetentionTs) {
      const sinceMiss = Math.max(0, calendarDayDiff(triadEval.recentSoftMissTs, nowTs));
      if (sinceMiss >= 1) {
        return {
          stage: "retention_ready",
          inWindow: true,
          daysLeftInWindow: null,
          elapsedInWindow: Math.max(0, sinceMiss - 1),
          recommendedDays: 0,
          chainStep: MASTERY_DELAYED_WINDOWS.length,
        };
      }
      return {
        stage: "awaiting_retention",
        inWindow: false,
        daysLeftInWindow: null,
        recommendedDays: 1,
        chainStep: MASTERY_DELAYED_WINDOWS.length,
      };
    }
    const stepIdx = Math.min(triadEval.postMasteryChecks, MASTERY_RETENTION_CHECK_DAYS.length - 1);
    const targetDays = MASTERY_RETENTION_CHECK_DAYS[stepIdx] ?? 30;
    const anchorTs = triadEval.lastRetentionTs || triadEval.masteredAt;
    const elapsed = anchorTs ? Math.max(0, calendarDayDiff(anchorTs, nowTs)) : 0;
    if (elapsed >= targetDays) {
      return {
        stage: "retention_ready",
        inWindow: true,
        daysLeftInWindow: null,
        elapsedInWindow: Math.max(0, elapsed - targetDays),
        recommendedDays: 0,
        chainStep: MASTERY_DELAYED_WINDOWS.length,
      };
    }
    if (m.level === "Retained") {
      return {
        stage: "retained",
        inWindow: false,
        daysLeftInWindow: null,
        recommendedDays: Math.max(1, targetDays - elapsed),
        chainStep: MASTERY_DELAYED_WINDOWS.length,
      };
    }
    return {
      stage: "awaiting_retention",
      inWindow: false,
      daysLeftInWindow: null,
      recommendedDays: Math.max(1, targetDays - elapsed),
      chainStep: MASTERY_DELAYED_WINDOWS.length,
    };
  }

  // Same-day/same-session triad completed (Production stage) -> awaits cross-day verification to lock in Mastered
  if (
    !m.mastered &&
    triadEval.flashcard &&
    triadEval.mc &&
    triadEval.typed &&
    !triadEval.mastered &&
    !triadEval.weakened
  ) {
    const anchorTs = triadEval.lastTypedTs || triadEval.triadAnchorTs;
    const elapsed = anchorTs ? Math.max(0, calendarDayDiff(anchorTs, nowTs)) : 0;
    if (elapsed >= 1) {
      return {
        stage: "awaiting_step_1",
        inWindow: true,
        daysLeftInWindow: null,
        elapsedInWindow: Math.max(0, elapsed - 1),
        recommendedDays: 0,
        chainStep: 0,
      };
    }
    const adaptiveDelay = triadEval.hadMistakes ? 1 : triadEval.hadPerfectFlashcard ? 3 : 2;
    return {
      stage: "awaiting_step_1",
      inWindow: false,
      daysLeftInWindow: null,
      recommendedDays: adaptiveDelay,
      chainStep: 0,
    };
  }

  if (m.level === "Retained") {
    return {
      stage: "retained",
      inWindow: false,
      daysLeftInWindow: null,
      recommendedDays: MASTERY_RETAINED_MAINTENANCE_DAYS,
      chainStep: MASTERY_DELAYED_WINDOWS.length,
    };
  }

  const meaningful = all.filter(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (e: any) =>
      e.contextId &&
      e.prompt &&
      e.answer !== "" &&
      e.sessionId &&
      e.category !== "unscored" &&
      !e.neutral &&
      e.status !== "synonym",
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const active = meaningful.filter((e: any) => isActiveRecallSuccess(word, e));
  const dated = active.filter(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (e: any, i: number) => !active.slice(0, i).some((p: any) => localDay(p.timestamp) === localDay(e.timestamp)),
  );

  const latestFailure = findLatestRepeatedActiveFailure(all);

  if (m.mastered) {
    const cutoff = latestFailure ? latestFailure.timestamp : -Infinity;
    const postDated = dated.filter((e: { timestamp: number }) => e.timestamp > cutoff);
    let earliestMastery = Number.POSITIVE_INFINITY;
    for (let start = 0; start < postDated.length; start++) {
      let last = postDated[start];
      let n = 0;
      for (const [lo, hi] of MASTERY_DELAYED_WINDOWS) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const next = postDated.find((e: any) => {
          if (e.timestamp <= last.timestamp) return false;
          const diff = calendarDayDiff(last.timestamp, e.timestamp);
          return diff >= lo && diff <= hi;
        });
        if (!next) break;
        last = next;
        n++;
      }
      if (n === MASTERY_DELAYED_WINDOWS.length) {
        earliestMastery = Math.min(earliestMastery, last.timestamp);
      }
    }
    if (postDated.length >= 2) {
      const firstTs = postDated[0]!.timestamp;
      const longHit = postDated.find(
        (e: { timestamp: number }) => calendarDayDiff(firstTs, e.timestamp) >= MASTERY_LONG_GAP_DAYS,
      );
      if (longHit) earliestMastery = Math.min(earliestMastery, longHit.timestamp);
    }
    const anchorTs = Number.isFinite(earliestMastery)
      ? earliestMastery
      : postDated.length > 0
        ? postDated[postDated.length - 1]!.timestamp
        : 0;
    const elapsed = anchorTs ? Math.max(0, calendarDayDiff(anchorTs, nowTs)) : 0;
    if (elapsed >= MASTERY_RETAINED_DAYS) {
      return {
        stage: "retention_ready",
        inWindow: true,
        daysLeftInWindow: null,
        recommendedDays: 0,
        chainStep: MASTERY_DELAYED_WINDOWS.length,
      };
    }
    return {
      stage: "awaiting_retention",
      inWindow: false,
      daysLeftInWindow: null,
      recommendedDays: Math.max(1, MASTERY_RETENTION_TARGET_DAYS - elapsed),
      chainStep: MASTERY_DELAYED_WINDOWS.length,
    };
  }

  const failureCutoff = m.failed && latestFailure ? latestFailure.timestamp : -Infinity;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const candidateDated = dated.filter((e: any) => e.timestamp > failureCutoff);
  if (!candidateDated.length) {
    return {
      stage: "needs_active",
      inWindow: false,
      daysLeftInWindow: null,
      recommendedDays: 1,
      chainStep: 0,
    };
  }

  let best: { n: number; lastTs: number } | null = null;
  for (let start = 0; start < candidateDated.length; start++) {
    let last = candidateDated[start];
    let n = 0;
    for (const [lo, hi] of MASTERY_DELAYED_WINDOWS) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const next = candidateDated.find((e: any) => {
        if (e.timestamp <= last.timestamp) return false;
        const diff = calendarDayDiff(last.timestamp, e.timestamp);
        return diff >= lo && diff <= hi;
      });
      if (!next) break;
      last = next;
      n++;
    }
    const elapsed = calendarDayDiff(last.timestamp, nowTs);
    if (n < MASTERY_DELAYED_WINDOWS.length) {
      const [, hi] = MASTERY_DELAYED_WINDOWS[n]!;
      if (elapsed > hi) continue;
    }
    if (!best || n > best.n || (n === best.n && last.timestamp > best.lastTs)) {
      best = { n, lastTs: last.timestamp };
    }
  }

  if (!best) {
    return {
      stage: "needs_active",
      inWindow: false,
      daysLeftInWindow: null,
      recommendedDays: 1,
      chainStep: 0,
    };
  }

  if (best.n >= MASTERY_DELAYED_WINDOWS.length) {
    return {
      stage: "needs_criteria",
      inWindow: true,
      daysLeftInWindow: null,
      recommendedDays: 1,
      chainStep: MASTERY_DELAYED_WINDOWS.length,
    };
  }

  const [lo, hi] = MASTERY_DELAYED_WINDOWS[best.n]!;
  const targetDays = MASTERY_TARGET_STEP_DAYS[best.n] ?? lo;
  const elapsed = Math.max(0, calendarDayDiff(best.lastTs, nowTs));
  const stage: MasteryScheduleStage =
    best.n === 0 ? "awaiting_step_1" : best.n === 1 ? "awaiting_step_2" : "awaiting_step_3";

  if (elapsed >= lo && elapsed <= hi) {
    return {
      stage,
      inWindow: true,
      daysLeftInWindow: Number.isFinite(hi) ? hi - elapsed : null,
      elapsedInWindow: Math.max(0, elapsed - lo),
      recommendedDays: 0,
      chainStep: best.n,
    };
  }

  return {
    stage,
    inWindow: false,
    daysLeftInWindow: null,
    recommendedDays: Math.max(1, targetDays - elapsed),
    chainStep: best.n,
  };
}

export function computeAlignedNextReview(
  word: Word,
  correct: boolean,
  fallbackMs: number,
  nowTs = Date.now(),
): number {
  if (!correct) return nowTs + DAY;
  if (isKnownOrAcquired(word)) return nowTs + Math.max(DAY, fallbackMs);
  const sched = masteryScheduleState(word, nowTs);
  if (sched.inWindow && sched.recommendedDays === 0) {
    return nowTs;
  }
  const alignedMs = sched.recommendedDays * DAY;
  if (sched.stage === "retained" && sched.recommendedDays >= MASTERY_RETAINED_MAINTENANCE_DAYS) {
    return nowTs + Math.max(alignedMs, fallbackMs);
  }
  return nowTs + alignedMs;
}

export function hasWorkedOnWord(word: Word): boolean {
  if (!word) return false;
  if (Array.isArray(word.evidence) && word.evidence.length > 0) return true;
  const l = word.learning;
  if (!l) return false;
  return (
    (Number(l.timesSeen) || 0) > 0 ||
    (Number(l.lastReviewed) || 0) > 0 ||
    (Number(l.nextReview) || 0) > 0
  );
}

export function isUnworkedWord(word: Word): boolean {
  if (!word || isKnownOrAcquired(word)) return false;
  return !hasWorkedOnWord(word);
}

export function isScheduledReviewDue(word: Word, nowTs = Date.now()): boolean {
  if (!word || isKnownOrAcquired(word)) return false;
  if (!hasWorkedOnWord(word)) return false;
  if (masteryScheduleState(word, nowTs).inWindow) return true;
  const nr = Number(word?.learning?.nextReview) || 0;
  if (nr > 0) return nr <= nowTs;
  const evidenceTimestamps = Array.isArray(word.evidence)
    ? word.evidence.map((e: { timestamp?: number }) => Number(e?.timestamp) || 0)
    : [];
  const lastTs = Math.max(Number(word?.learning?.lastReviewed) || 0, ...evidenceTimestamps);
  return lastTs > 0 && calendarDayDiff(lastTs, nowTs) >= 1;
}

export function isDue(word: Word, nowTs = now()): boolean {
  return isScheduledReviewDue(word, nowTs);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function isTodayLenientPass(e: any): boolean {
  if (!e || e.hintUsed) return false;
  if (e.correct && (e.exact || e.status === "near")) return true;
  // In Heute lernen, typing the right German word with a wrong article shows clear correction
  // without trapping the learner in a loop; long-term Mastery still requires exact article.
  if (e.category === "recall/production" && e.status === "article") return true;
  return false;
}

export function todayWordStatus(word: Word, timestamp = Date.now()): TodayWordStatus {
  const day = localDay(timestamp);
  const scored = (word.evidence || [])
    .filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (e: any) =>
        !e?.neutral &&
        e?.status !== "synonym" &&
        localDay(e.timestamp) === day &&
        ["recognition", "recall/production"].includes(e.category),
    )
    .slice()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .sort((a: any, b: any) => (Number(a?.timestamp) || 0) - (Number(b?.timestamp) || 0));
  const cleanPasses = scored.filter(isTodayLenientPass).length;
  const activePasses = scored.filter(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (e: any) => e.category === "recall/production" && isTodayLenientPass(e),
  ).length;
  let streak = 0;
  for (let i = scored.length - 1; i >= 0; i--) {
    const ev = scored[i];
    if (isTodayLenientPass(ev)) streak++;
    else break;
  }
  return {
    attempts: scored.length,
    pct: scored.length ? cleanPasses / scored.length : 0,
    cleanPasses,
    activePasses,
    streak,
    target: TODAY_WORD_PASS_TARGET,
  };
}

export function todayAccuracy(word: Word, timestamp = Date.now()): { attempts: number; pct: number } {
  const { attempts, pct } = todayWordStatus(word, timestamp);
  return { attempts, pct };
}

/**
 * Returns true when the user explicitly rated a flashcard "Super" / "perfect" today and has
 * not failed any graded check or tapped "Nochmal" / "dont_know" on this word afterwards today.
 */
export function isSuperFastTrackedToday(word: Word, timestamp = Date.now()): boolean {
  const day = localDay(timestamp);
  const todayEvents = (word.evidence || [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((e: any) => e && typeof e.timestamp === "number" && localDay(e.timestamp) === day)
    .slice()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .sort((a: any, b: any) => (Number(a?.timestamp) || 0) - (Number(b?.timestamp) || 0));

  let fastTracked = false;
  for (const ev of todayEvents) {
    if (ev.neutral || ev.status === "synonym") continue;
    if (ev.category === "exposure") {
      if (isFlashcardPerfect(ev)) fastTracked = true;
      else if (isFlashcardDontKnow(ev) || isFlashcardModerate(ev)) fastTracked = false;
      continue;
    }
    if (["recognition", "recall/production"].includes(ev.category)) {
      if (!isTodayLenientPass(ev)) fastTracked = false;
    }
  }
  return fastTracked;
}

/**
 * Returns true when the user rated a flashcard "Gut" / "well" today and has not missed
 * a graded check or tapped "Nochmal" / "dont_know" afterwards today.
 * Allows graduating today's cycle with 1 typed active check instead of 3+ touches.
 */
export function isFlashcardGutToday(word: Word, timestamp = Date.now()): boolean {
  const day = localDay(timestamp);
  const todayEvents = (word.evidence || [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((e: any) => e && typeof e.timestamp === "number" && localDay(e.timestamp) === day)
    .slice()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .sort((a: any, b: any) => (Number(a?.timestamp) || 0) - (Number(b?.timestamp) || 0));

  let gut = false;
  for (const ev of todayEvents) {
    if (ev.neutral || ev.status === "synonym") continue;
    if (ev.category === "exposure") {
      if (isFlashcardWell(ev)) gut = true;
      else if (isFlashcardDontKnow(ev) || isFlashcardModerate(ev)) gut = false;
      continue;
    }
    if (["recognition", "recall/production"].includes(ev.category)) {
      if (!isTodayLenientPass(ev)) gut = false;
    }
  }
  return gut;
}

/**
 * Returns true when the word already has at least one clean active-recall pass
 * on an earlier calendar day (i.e. returning spaced-repetition word, not a first-day word).
 */
export function hasPriorDayActiveSuccess(word: Word, timestamp = Date.now()): boolean {
  const day = localDay(timestamp);
  return (word.evidence || []).some(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (e: any) =>
      e &&
      typeof e.timestamp === "number" &&
      localDay(e.timestamp) !== day &&
      isActiveRecallSuccess(word, e),
  );
}

export function isMasteredToday(word: Word, timestamp = Date.now()): boolean {
  const t = todayWordStatus(word, timestamp);
  if (t.activePasses < 1) return false;
  if (
    t.streak >= 1 &&
    (isSuperFastTrackedToday(word, timestamp) ||
      isFlashcardGutToday(word, timestamp) ||
      hasPriorDayActiveSuccess(word, timestamp))
  ) {
    return true;
  }
  return t.streak >= TODAY_WORD_PASS_TARGET || (t.attempts >= TODAY_WORD_PASS_TARGET && t.pct >= 0.9);
}

export function todayWordProgress(word: Word, timestamp = Date.now()): number {
  if (isMasteredToday(word, timestamp)) return 1;
  const t = todayWordStatus(word, timestamp);
  const superFast = isSuperFastTrackedToday(word, timestamp);
  const gutFast = isFlashcardGutToday(word, timestamp);
  if (t.attempts > 0) {
    if (t.streak >= TODAY_WORD_PASS_TARGET && t.activePasses < 1) return 0.85;
    if (t.streak > 0) {
      const base = Math.min(0.85, Math.round((t.streak / TODAY_WORD_PASS_TARGET) * 100) / 100);
      return superFast || gutFast ? Math.max(0.65, base) : Math.max(0.55, base);
    }
    return 0.15;
  }
  if (superFast) return 0.5;
  if (gutFast) return 0.45;
  const day = localDay(timestamp);
  const exposedToday = (word.evidence || []).some(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (e: any) => localDay(e.timestamp) === day && e.category === "exposure" && !isFlashcardDontKnow(e),
  );
  return exposedToday ? 0.2 : 0;
}

export function todayBatchProgress(
  words: Word[],
  timestamp = Date.now(),
): { completed: number; total: number; pct: number } {
  const total = words.length;
  const completed = words.filter((w) => isMasteredToday(w, timestamp)).length;
  if (!total) return { completed: 0, total: 0, pct: 0 };
  if (completed === total) return { completed, total, pct: 100 };
  const sum = words.reduce((acc, w) => acc + todayWordProgress(w, timestamp), 0);
  return { completed, total, pct: Math.min(99, Math.round((sum / total) * 100)) };
}

export function applyAnswer(
  rawWord: Word,
  correct: boolean,
  boost = 1,
  opts: ApplyAnswerOptions = {},
): Word {
  const word = rawWord;
  const existingEvidence = Array.isArray(word.evidence) ? word.evidence : [];
  const requestedId = opts.id != null && String(opts.id).trim() !== "" ? String(opts.id).trim() : null;
  if (
    requestedId &&
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    existingEvidence.some((e: any) => e && String(e.id) === requestedId)
  ) {
    return word;
  }
  const currentTs = opts.timestamp ?? now();
  const isNeutral = !!(opts.neutral || opts.status === "synonym");
  const entry = makeEvidence(word, correct, { ...opts, timestamp: currentTs });
  const evidence = [...existingEvidence, entry];
  if (isNeutral) return { ...word, evidence };
  const learning = {
    ...(word.learning || {
      confidence: 0,
      timesSeen: 0,
      timesCorrect: 0,
      nextReview: 0,
      lastReviewed: 0,
    }),
  };
  const nonNeutralCount = evidence.filter(isNonNeutralEvidence).length;
  learning.timesSeen = Math.max((Number(learning.timesSeen) || 0) + 1, nonNeutralCount);
  learning.lastReviewed = Math.max(Number(learning.lastReviewed) || 0, currentTs);
  const today = dateStr(currentTs);
  const isTyped = Boolean(
    opts.typed || ["fill", "context", "recall", "production"].includes(String(opts.mode || "")),
  );
  if (isTyped) {
    learning.typedSeen = (Number(learning.typedSeen) || 0) + 1;
    if (correct && opts.exact) {
      learning.typedCorrect = (Number(learning.typedCorrect) || 0) + 1;
      const days = ((learning.typedDays || []) as string[]).filter((d) => d !== today);
      days.push(today);
      learning.typedDays = days.slice(-10);
    }
  }
  const prevMastery = mastery(word);
  if (correct) {
    learning.timesCorrect = (Number(learning.timesCorrect) || 0) + 1;
    const cur = learning.confidence || 0;
    const nextMastery = mastery({ ...word, learning, evidence });
    const nDays = (learning.typedDays || []).length;
    const cap = nextMastery.mastered || nDays >= 2 ? MASTERED_STAGE : nDays === 1 ? 4 : 3;
    learning.confidence = nextMastery.mastered
      ? Math.max(cur, 4, clamp(cur + boost, 0, MASTERED_STAGE))
      : clamp(Math.min(cur + boost, Math.max(cap, cur)), 0, MASTERED_STAGE);
    learning.nextReview = computeAlignedNextReview(
      { ...word, learning, evidence },
      true,
      INTERVALS[learning.confidence] ?? DAY,
      currentTs,
    );
  } else {
    const nextMastery = mastery({ ...word, learning, evidence });
    const lostMastery = prevMastery.mastered && !nextMastery.mastered;
    const isRepeatedMiss = nextMastery.triad.weakened || nextMastery.failed || lostMastery;
    const penalty = isRepeatedMiss ? 2 : 1;
    learning.confidence = clamp(
      (learning.confidence || 0) - penalty,
      prevMastery.mastered && !lostMastery ? 2 : 0,
      MASTERED_STAGE,
    );
    learning.nextReview = nextMastery.triad.weakened
      ? currentTs
      : computeAlignedNextReview({ ...word, learning, evidence }, false, DAY, currentTs);
  }
  return updatePreviouslyKnownOnAnswer({ ...word, learning, evidence }, correct, {
    neutral: isNeutral,
    status: opts.status,
    exact: opts.exact,
  });
}

/**
 * Losslessly merges progress from a practice session update into the live vocabulary entry.
 * Never drops previously recorded evidence entries or regresses monotonic repetition counters.
 */
export function mergeWordProgress(prevWord: Word, nextWord: Word): Word {
  const mergedEvidence = dedupeEvidenceList(prevWord?.evidence || [], nextWord?.evidence || []);
  const prevL = prevWord?.learning || {};
  const nextL = nextWord?.learning || {};
  const nonNeutralCount = mergedEvidence.filter(isNonNeutralEvidence).length;
  const latestEvidenceTs = mergedEvidence.reduce(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (maxTs: number, e: any) => Math.max(maxTs, Number(e?.timestamp) || 0),
    0,
  );
  const prevLast = Number(prevL.lastReviewed) || 0;
  const nextLast = Number(nextL.lastReviewed) || 0;
  const newerLearning = nextLast >= prevLast ? nextL : prevL;
  const typedDays = Array.from(
    new Set([
      ...(Array.isArray(prevL.typedDays) ? prevL.typedDays : []),
      ...(Array.isArray(nextL.typedDays) ? nextL.typedDays : []),
    ]),
  )
    .sort()
    .slice(-10);

  const mergedLearning: Word = {
    ...prevL,
    ...nextL,
    timesSeen: Math.max(Number(prevL.timesSeen) || 0, Number(nextL.timesSeen) || 0, nonNeutralCount),
    timesCorrect: Math.max(Number(prevL.timesCorrect) || 0, Number(nextL.timesCorrect) || 0),
    lastReviewed: Math.max(prevLast, nextLast, latestEvidenceTs),
    confidence: newerLearning.confidence ?? nextL.confidence ?? prevL.confidence ?? 0,
    nextReview: newerLearning.nextReview ?? nextL.nextReview ?? prevL.nextReview ?? 0,
  };
  if (prevL.typedSeen != null || nextL.typedSeen != null) {
    mergedLearning.typedSeen = Math.max(Number(prevL.typedSeen) || 0, Number(nextL.typedSeen) || 0);
  }
  if (prevL.typedCorrect != null || nextL.typedCorrect != null) {
    mergedLearning.typedCorrect = Math.max(
      Number(prevL.typedCorrect) || 0,
      Number(nextL.typedCorrect) || 0,
    );
  }
  if (typedDays.length > 0) {
    mergedLearning.typedDays = typedDays;
  }

  const merged: Word = {
    ...prevWord,
    learning: mergedLearning,
    evidence: mergedEvidence,
  };
  if (prevWord.status === "previously_known" && nextWord.status == null) {
    delete merged.status;
    delete merged.previouslyKnownMistakes;
  } else if (nextWord.previouslyKnownMistakes !== undefined) {
    merged.previouslyKnownMistakes = nextWord.previouslyKnownMistakes;
  }
  return merged;
}

/**
 * One-time fresh-start reset helper: clears learning/evidence progress
 * while preserving vocabulary entries, settings, and deleted keys.
 */
export function applyFreshProgressReset(
  vocab: Word[],
  meta: ProgressMeta,
): { vocab: Word[]; meta: ProgressMeta } {
  const nextVocab = vocab.map((w) => {
    const { evidence: _evidence, ...rest } = w;
    return {
      ...rest,
      learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
    };
  });
  const nextMeta: ProgressMeta = {
    ...DEFAULT_META,
    newPerDay: meta.newPerDay ?? DEFAULT_META.newPerDay,
    deletedKeys: meta.deletedKeys || [],
  };
  return { vocab: nextVocab, meta: nextMeta };
}

/**
 * Classifies a word into one of 6 explicit per-word mastery stages (independent of CEFR):
 * new -> introduced -> recognition -> recall -> production -> mastered
 */
export function getWordMasteryStage(word: Word): WordMasteryStage {
  if (!word) return "new";
  const m = mastery(word);
  if (!isPreviouslyKnown(word) && m.mastered) {
    return "mastered";
  }
  const evs = Array.isArray(word.evidence) ? word.evidence : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hasSentenceProduction = evs.some((e: any) =>
    isActiveRecallSuccess(word, e) && ["fill", "context", "production"].includes(String(e?.mode || "")),
  );
  if (
    !m.triad.weakened &&
    (m.novel || hasSentenceProduction || (m.triad.flashcard && m.triad.mc && m.triad.typed))
  ) {
    return "production";
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hasAnyActiveRecall = evs.some((e: any) => isActiveRecallSuccess(word, e));
  if (m.typed || m.triad.typed || hasAnyActiveRecall || m.triad.weakened) {
    return "recall";
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hasRecognition = m.triad.mc || isRecognizedWord(word) || evs.some((e: any) => isRecognitionSuccess(e));
  if (hasRecognition) {
    return "recognition";
  }
  if (hasWorkedOnWord(word) || m.triad.flashcard) {
    return "introduced";
  }
  return "new";
}

export function computeSixStageBreakdown(words: Word[]): WordSixStageBreakdown {
  const out: WordSixStageBreakdown = {
    new: 0,
    introduced: 0,
    recognition: 0,
    recall: 0,
    production: 0,
    mastered: 0,
    knownExternal: 0,
    total: 0,
  };
  const list = Array.isArray(words) ? words : [];
  out.total = list.length;
  for (const w of list) {
    if (!w) continue;
    const m = mastery(w);
    if (isPreviouslyKnown(w) || (isAcquired(w) && !m.mastered)) {
      out.knownExternal += 1;
      continue;
    }
    const stage = getWordMasteryStage(w);
    out[stage] += 1;
  }
  return out;
}

/**
 * Tracks 6 separate diagnostic dimensions from available evidence without conflating them:
 * meaningRecognition, meaningRecall, article, spelling, grammarSyntax, semanticUse.
 */
export function computeDiagnosticDimensions(
  words: Word[],
): Record<DiagnosticDimensionKey, DiagnosticDimensionMetric> {
  const counts: Record<DiagnosticDimensionKey, { attempts: number; correct: number }> = {
    meaningRecognition: { attempts: 0, correct: 0 },
    meaningRecall: { attempts: 0, correct: 0 },
    article: { attempts: 0, correct: 0 },
    spelling: { attempts: 0, correct: 0 },
    grammarSyntax: { attempts: 0, correct: 0 },
    semanticUse: { attempts: 0, correct: 0 },
  };

  for (const w of Array.isArray(words) ? words : []) {
    if (!w || !Array.isArray(w.evidence)) continue;
    const hasArticle = Boolean(w.article && String(w.article).trim());
    for (const e of w.evidence) {
      if (!e || e.neutral || e.status === "synonym" || e.category === "unscored") continue;

      if (e.category === "recognition") {
        counts.meaningRecognition.attempts += 1;
        if (e.correct === true && !e.hintUsed) {
          counts.meaningRecognition.correct += 1;
        }
        continue;
      }

      if (e.category === "recall/production") {
        const mode = String(e.mode || "");
        const hintFree = !e.hintUsed;

        if (mode === "recall") {
          counts.meaningRecall.attempts += 1;
          if (isActiveRecallSuccess(w, e)) {
            counts.meaningRecall.correct += 1;
          }
        }

        if (hasArticle) {
          counts.article.attempts += 1;
          if (hintFree && e.articleCorrect === true) {
            counts.article.correct += 1;
          }
        }

        counts.spelling.attempts += 1;
        if (hintFree && e.status !== "near" && (e.exact === true || e.status === "article")) {
          counts.spelling.correct += 1;
        }

        if (mode === "fill" || mode === "context" || mode === "production") {
          counts.grammarSyntax.attempts += 1;
          if (isActiveRecallSuccess(w, e)) {
            counts.grammarSyntax.correct += 1;
          }
        }

        if (mode === "context" || e.newContext === true) {
          counts.semanticUse.attempts += 1;
          if (isActiveRecallSuccess(w, e)) {
            counts.semanticUse.correct += 1;
          }
        }
      }
    }
  }

  const result = {} as Record<DiagnosticDimensionKey, DiagnosticDimensionMetric>;
  for (const key of DIAGNOSTIC_DIMENSIONS) {
    const b = counts[key];
    result[key] = {
      key,
      attempts: b.attempts,
      correct: b.correct,
      accuracyPct: b.attempts > 0 ? Math.round((b.correct / b.attempts) * 100) : null,
    };
  }
  return result;
}

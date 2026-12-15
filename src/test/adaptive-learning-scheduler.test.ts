import { describe, expect, it } from "vitest";
import { normalizeEntry } from "@/modules/vocabulary";
import {
  applyAnswer,
  hasPriorDayActiveSuccess,
  isMasteredToday,
  isSuperFastTrackedToday,
  mastery,
  todayWordProgress,
} from "@/modules/mastery-engine";
import {
  DAILY_NEW_RECOMMENDED_CAP,
  GAP_FATIGUE_BREATHER,
  GAP_FLASHCARD_GUT,
  GAP_FLASHCARD_SUPER,
  GAP_PASS_1,
  GAP_PASS_2,
  GAP_WRONG_OR_NOCHMAL,
  MODULE_WAVE_SIZE,
  buildModuleLearningPlan,
  createAdaptiveSchedulerState,
  pickIntensiveType,
  pickNextAdaptiveWord,
  recordAdaptiveAnswer,
} from "@/modules/games-practice";
import type { Word } from "@/core";

const DAY = 86_400_000;
const BASE_TS = new Date("2026-12-01T10:00:00.000Z").getTime();

function makeWord(idx: number): Word {
  return normalizeEntry({
    id: `m1-${idx}`,
    word: `die Einheit${idx}`,
    type: "Nomen",
    article: "die",
    cefr: "B2",
    meaning: { greek: [`ενότητα ${idx}`], english: [`unit ${idx}`] },
    exercise: {
      sentence: `Das ist eine wichtige ______ ${idx}.`,
      answer: `Einheit${idx}`,
    },
    examples: [
      { de: `Diese Einheit${idx} ist sehr wichtig.`, el: `Αυτή η ενότητα ${idx} είναι πολύ σημαντική.` },
      { de: `Wir besprechen die Einheit${idx} heute.`, el: `Συζητάμε την ενότητα ${idx} σήμερα.` },
    ],
    learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
  });
}

describe("Adaptive Expanding-Retrieval Learning Algorithm & Super Fast-Track", () => {
  it("fast-tracks Flashcard 'Super': advances immediately to fresh words, skips MC, returns after 8 cards, and finishes on 1 active check without faking long-term Mastery", () => {
    const words = Array.from({ length: 15 }, (_, i) => makeWord(i));
    let state = createAdaptiveSchedulerState();

    // Turn 0: Word 0 shown as flashcard -> user taps "Super"
    const first = pickNextAdaptiveWord(words, state, BASE_TS)!;
    expect(first.id).toBe("m1-0");
    expect(pickIntensiveType(first)).toBe("flashcard");

    const afterSuper = applyAnswer(first, true, 2, {
      id: "r0",
      mode: "flashcard",
      selfRating: "Super",
      prompt: first.word,
      answer: "Super",
      sessionId: "sess-1",
      timestamp: BASE_TS,
    });
    expect(isSuperFastTrackedToday(afterSuper, BASE_TS + 1000)).toBe(true);
    expect(todayWordProgress(afterSuper, BASE_TS + 1000)).toBe(0.5);
    expect(isMasteredToday(afterSuper, BASE_TS + 1000)).toBe(false);
    // Super skips MC completely -> goes straight to active recall!
    expect(["recall", "fill", "context"]).toContain(pickIntensiveType(afterSuper, BASE_TS + 1000));

    words[0] = afterSuper;
    state = recordAdaptiveAnswer(state, afterSuper, {
      mode: "flashcard",
      correct: true,
      selfRating: "Super",
      nowTs: BASE_TS,
    });
    expect(state.slots["m1-0"]!.dueAtStep).toBe(1 + GAP_FLASHCARD_SUPER);

    // Next 8 turns MUST show other fresh words, NOT word 0!
    for (let turn = 1; turn <= GAP_FLASHCARD_SUPER; turn++) {
      const next = pickNextAdaptiveWord(
        words.filter((w) => !isMasteredToday(w, BASE_TS + turn * 1000)),
        state,
        BASE_TS + turn * 1000,
      )!;
      expect(next.id).not.toBe("m1-0");
      const updated = applyAnswer(next, true, 2, {
        id: `r${turn}`,
        mode: "flashcard",
        selfRating: "Super",
        prompt: next.word,
        answer: "Super",
        sessionId: "sess-1",
        timestamp: BASE_TS + turn * 1000,
      });
      const idx = words.findIndex((w) => w.id === updated.id);
      words[idx] = updated;
      state = recordAdaptiveAnswer(state, updated, {
        mode: "flashcard",
        correct: true,
        selfRating: "Super",
        nowTs: BASE_TS + turn * 1000,
      });
    }

    // Turn 9: Word 0 returns for 1 single active check -> passes -> DONE for today!
    const ts9 = BASE_TS + 9000;
    const returning = pickNextAdaptiveWord(
      words.filter((w) => !isMasteredToday(w, ts9)),
      state,
      ts9,
    )!;
    expect(returning.id).toBe("m1-0");

    const confirmed = applyAnswer(returning, true, 1, {
      id: "r9",
      mode: "recall",
      typed: true,
      exact: true,
      articleCorrect: true,
      prompt: "ενότητα 0",
      context: "ενότητα 0",
      contextId: "recall:ενότητα 0",
      answer: returning.word,
      sessionId: "sess-1",
      timestamp: ts9,
    });
    expect(isMasteredToday(confirmed, ts9 + 1000)).toBe(true);
    expect(todayWordProgress(confirmed, ts9 + 1000)).toBe(1);
    // Long-term Mastery is NEVER faked by Super!
    expect(mastery(confirmed).mastered).toBe(false);
  });

  it("cancels Super fast-track automatically if the user fails the follow-up active check", () => {
    let w = makeWord(0);
    w = applyAnswer(w, true, 2, {
      id: "s1",
      mode: "flashcard",
      selfRating: "Super",
      prompt: w.word,
      answer: "Super",
      sessionId: "sess-1",
      timestamp: BASE_TS,
    });
    expect(isSuperFastTrackedToday(w, BASE_TS + 1000)).toBe(true);

    // User fails the active recall verification
    w = applyAnswer(w, false, 0, {
      id: "s2",
      mode: "recall",
      typed: true,
      exact: false,
      prompt: "ενότητα 0",
      context: "ενότητα 0",
      contextId: "recall:ενότητα 0",
      answer: "falsch",
      sessionId: "sess-1",
      timestamp: BASE_TS + 2000,
    });
    expect(isSuperFastTrackedToday(w, BASE_TS + 3000)).toBe(false);
    expect(isMasteredToday(w, BASE_TS + 3000)).toBe(false);

    // 1 subsequent pass is NOT enough anymore (needs 2 clean passes after a miss)
    w = applyAnswer(w, true, 1, {
      id: "s3",
      mode: "recall",
      typed: true,
      exact: true,
      articleCorrect: true,
      prompt: "ενότητα 0",
      context: "ενότητα 0",
      contextId: "recall:ενότητα 0",
      answer: w.word,
      sessionId: "sess-1",
      timestamp: BASE_TS + 4000,
    });
    expect(isMasteredToday(w, BASE_TS + 5000)).toBe(false);
  });

  it("completes returning review words (prior-day active recall) in 1 clean active check today instead of repeating 3 times", () => {
    let w = makeWord(1);
    // Prior day active recall (3 days ago)
    w = applyAnswer(w, true, 1, {
      id: "prev-1",
      mode: "recall",
      typed: true,
      exact: true,
      articleCorrect: true,
      prompt: "ενότητα 1",
      context: "ενότητα 1",
      contextId: "recall:ενότητα 1",
      answer: w.word,
      sessionId: "sess-day0",
      timestamp: BASE_TS - 3 * DAY,
    });

    expect(hasPriorDayActiveSuccess(w, BASE_TS)).toBe(true);
    expect(isMasteredToday(w, BASE_TS)).toBe(false);
    expect(["recall", "fill", "context"]).toContain(pickIntensiveType(w, BASE_TS));

    // Single clean active pass today completes it immediately
    w = applyAnswer(w, true, 1, {
      id: "today-1",
      mode: "fill",
      typed: true,
      exact: true,
      articleCorrect: true,
      prompt: w.exercise.sentence,
      context: w.exercise.sentence,
      contextId: `fill:${w.exercise.sentence}`,
      answer: w.exercise.answer,
      sessionId: "sess-day3",
      timestamp: BASE_TS + 1000,
    });
    expect(isMasteredToday(w, BASE_TS + 2000)).toBe(true);
  });

  it("applies expanding intervals (2 -> 3 -> 4 -> 6) and defers a word for tomorrow after 3 hard misses so no word traps the user", () => {
    let w = makeWord(2);
    let state = createAdaptiveSchedulerState();

    // 1. Flashcard Nochmal -> gap 2 (hardMiss #1)
    w = applyAnswer(w, false, 0, {
      id: "e1",
      mode: "flashcard",
      selfRating: "Nochmal",
      prompt: w.word,
      answer: "Nochmal",
      sessionId: "s",
      timestamp: BASE_TS,
    });
    state = recordAdaptiveAnswer(state, w, { mode: "flashcard", correct: false, selfRating: "Nochmal", nowTs: BASE_TS });
    expect(state.slots[w.id]!.dueAtStep - state.step).toBe(GAP_WRONG_OR_NOCHMAL);

    // 2. Flashcard Gut -> gap 3
    w = applyAnswer(w, true, 1, {
      id: "e2",
      mode: "flashcard",
      selfRating: "Gut",
      prompt: w.word,
      answer: "Gut",
      sessionId: "s",
      timestamp: BASE_TS + 1000,
    });
    state = recordAdaptiveAnswer(state, w, { mode: "flashcard", correct: true, selfRating: "Gut", nowTs: BASE_TS + 1000 });
    expect(state.slots[w.id]!.dueAtStep - state.step).toBe(GAP_FLASHCARD_GUT);

    // 3. 1st clean graded pass (MC) -> gap 4
    w = applyAnswer(w, true, 1, {
      id: "e3",
      mode: "mc",
      exact: true,
      prompt: w.word,
      context: w.word,
      contextId: `mc:${w.word}`,
      answer: "ενότητα 2",
      sessionId: "s",
      timestamp: BASE_TS + 2000,
    });
    state = recordAdaptiveAnswer(state, w, { mode: "mc", correct: true, nowTs: BASE_TS + 2000 });
    expect(state.slots[w.id]!.dueAtStep - state.step).toBe(GAP_PASS_1);

    // 4. Wrong graded answer at attempt #4 (hardMiss #2) -> triggers anti-fatigue breather (9 cards!)
    w = applyAnswer(w, false, 0, {
      id: "e4",
      mode: "recall",
      typed: true,
      exact: false,
      prompt: "ενότητα 2",
      context: "ενότητα 2",
      contextId: "recall:ενότητα 2",
      answer: "wrong",
      sessionId: "s",
      timestamp: BASE_TS + 3000,
    });
    state = recordAdaptiveAnswer(state, w, { mode: "recall", correct: false, nowTs: BASE_TS + 3000 });
    expect(state.slots[w.id]!.dueAtStep - state.step).toBe(GAP_FATIGUE_BREATHER);

    // 5. Third hard miss (hardMiss #3) -> word is gently deferred for tomorrow!
    w = applyAnswer(w, false, 0, {
      id: "e5",
      mode: "recall",
      typed: true,
      exact: false,
      prompt: "ενότητα 2",
      context: "ενότητα 2",
      contextId: "recall:ενότητα 2",
      answer: "wrong2",
      sessionId: "s",
      timestamp: BASE_TS + 4000,
    });
    state = recordAdaptiveAnswer(state, w, { mode: "recall", correct: false, nowTs: BASE_TS + 4000 });
    expect(state.deferredIds).toContain(w.id);
    expect(state.slots[w.id]).toBeUndefined();
    expect(pickNextAdaptiveWord([w], state, BASE_TS + 5000)).toBeNull();

    // Two MC passes without active check expand gap from 4 -> 6 (and stay unmastered until active check)
    let w2 = makeWord(3);
    let st2 = createAdaptiveSchedulerState();
    w2 = applyAnswer(w2, true, 1, {
      id: "p1",
      mode: "mc",
      exact: true,
      prompt: w2.word,
      context: w2.word,
      contextId: `mc:${w2.word}`,
      answer: "ενότητα 3",
      sessionId: "s",
      timestamp: BASE_TS,
    });
    st2 = recordAdaptiveAnswer(st2, w2, { mode: "mc", correct: true, nowTs: BASE_TS });
    expect(st2.slots[w2.id]!.dueAtStep - st2.step).toBe(GAP_PASS_1);

    w2 = applyAnswer(w2, true, 1, {
      id: "p2",
      mode: "mc",
      exact: true,
      prompt: w2.word,
      context: w2.word,
      contextId: `mc:${w2.word}`,
      answer: "ενότητα 3",
      sessionId: "s",
      timestamp: BASE_TS + 1000,
    });
    st2 = recordAdaptiveAnswer(st2, w2, { mode: "mc", correct: true, nowTs: BASE_TS + 1000 });
    expect(st2.slots[w2.id]!.dueAtStep - st2.step).toBe(GAP_PASS_2);
  });

  it("rotates cleanly through all 85 Module 1 words with zero back-to-back repeats: 2 touches for Super/Gut and 3 touches for Nochmal", () => {
    const words = Array.from({ length: 85 }, (_, i) => makeWord(i));
    let state = createAdaptiveSchedulerState();
    let lastId: string | null = null;
    let backToBackRepeats = 0;
    const appearances = new Map<string, number>();
    let step = 0;

    // Simulate realistic mix: 1/3 Super, 1/3 Gut, 1/3 Nochmal
    while (step < 500) {
      const ts = BASE_TS + step * 1000;
      const remaining = words.filter((w) => !isMasteredToday(w, ts));
      if (remaining.length === 0) break;

      const next = pickNextAdaptiveWord(remaining, state, ts)!;
      if (remaining.length > 1 && lastId === next.id) {
        backToBackRepeats++;
      }
      lastId = next.id;
      appearances.set(next.id, (appearances.get(next.id) || 0) + 1);

      const mode = pickIntensiveType(next, ts);
      const wordNum = Number(next.id.split("-")[1]);
      const bucket = wordNum % 3;
      const rating = bucket === 0 ? "Super" : bucket === 1 ? "Gut" : "Nochmal";

      const selfRating = mode === "flashcard" ? rating : null;
      const isOk = mode === "flashcard" ? rating !== "Nochmal" : true;
      const updated = applyAnswer(next, isOk, selfRating === "Super" ? 2 : isOk ? 1 : 0, {
        id: `sim-${step}`,
        mode,
        selfRating,
        typed: mode !== "flashcard" && mode !== "mc",
        exact: isOk,
        articleCorrect: true,
        prompt: `${mode}:${next.word}`,
        context: `${mode}:${next.word}`,
        contextId: `${mode}:${next.word}`,
        answer: mode === "flashcard" ? (selfRating || "Gut") : next.word,
        sessionId: "sim-85",
        timestamp: ts,
      });

      const idx = words.findIndex((w) => w.id === updated.id);
      words[idx] = updated;
      state = recordAdaptiveAnswer(state, updated, {
        mode,
        correct: isOk,
        selfRating,
        nowTs: ts,
      });
      step++;
    }

    // All 85 words finished cleanly!
    expect(words.every((w) => isMasteredToday(w, BASE_TS + 600_000))).toBe(true);
    expect(backToBackRepeats).toBe(0);

    // Every "Super" & "Gut" word took EXACTLY 2 touches (Flashcard + 1 Typed Active Check)!
    // Every "Nochmal" word took EXACTLY 3 touches (Flashcard Nochmal + MC + 1 Typed Active Check)!
    let expectedTotal = 0;
    for (let i = 0; i < 85; i++) {
      const expected = i % 3 === 2 ? 3 : 2;
      expect(appearances.get(`m1-${i}`)).toBe(expected);
      expectedTotal += expected;
    }
    expect(step).toBe(expectedTotal);
  });

  it("supports the 4 flashcard self-ratings (dont_know, moderate, well, perfect) and stage-gates new words as learning cards first", async () => {
    const { nextTestStepForWord } = await import("@/modules/games-practice");
    const fresh = makeWord(90);
    expect(pickIntensiveType(fresh, BASE_TS)).toBe("flashcard");
    expect(nextTestStepForWord(fresh)).toBe("flashcard");

    const afterModerate = applyAnswer(fresh, true, 1, {
      id: "mod-1",
      mode: "flashcard",
      selfRating: "moderate",
      prompt: fresh.word,
      answer: "moderate",
      sessionId: "s-mod",
      timestamp: BASE_TS,
    });
    expect(pickIntensiveType(afterModerate, BASE_TS + 1000)).toBe("mc");
    expect(nextTestStepForWord(afterModerate)).toBe("flashcard");

    const afterWell = applyAnswer(fresh, true, 1, {
      id: "well-1",
      mode: "flashcard",
      selfRating: "well",
      prompt: fresh.word,
      answer: "well",
      sessionId: "s-well",
      timestamp: BASE_TS,
    });
    expect(nextTestStepForWord(afterWell)).toBe("mc");

    const afterMc = applyAnswer(afterWell, true, 1, {
      id: "mc-1",
      mode: "mc",
      exact: true,
      prompt: fresh.word,
      context: fresh.word,
      contextId: `mc:${fresh.word}`,
      answer: "ενότητα 90",
      sessionId: "s-well",
      timestamp: BASE_TS + 2000,
    });
    expect(nextTestStepForWord(afterMc)).toBe("schreiben");
  });

  it("phase1First runs ONLY Flip & Self-Rate across all wave words before transitioning to Phase 2 active verification", () => {
    const wave = Array.from({ length: 10 }, (_, i) => makeWord(i));
    let state = createAdaptiveSchedulerState();

    // First 10 picks MUST all be unique fresh words in Phase 1 (flashcard)
    const phase1Ids: string[] = [];
    for (let step = 0; step < 10; step++) {
      const ts = BASE_TS + step * 1000;
      const remaining = wave.filter((w) => !isMasteredToday(w, ts));
      const next = pickNextAdaptiveWord(remaining, state, ts, { phase1First: true })!;
      expect(pickIntensiveType(next, ts)).toBe("flashcard");
      expect(phase1Ids).not.toContain(next.id);
      phase1Ids.push(next.id);

      // Rate half "Nochmal" (even index) and half "Super" (odd index)
      const rating = step % 2 === 0 ? "Nochmal" : "Super";
      const ok = rating !== "Nochmal";
      const updated = applyAnswer(next, ok, rating === "Super" ? 2 : 0, {
        id: `p1-${step}`,
        mode: "flashcard",
        selfRating: rating,
        prompt: next.word,
        answer: rating,
        sessionId: "p1-wave",
        timestamp: ts,
      });
      const idx = wave.findIndex((w) => w.id === updated.id);
      wave[idx] = updated;
      state = recordAdaptiveAnswer(state, updated, {
        mode: "flashcard",
        correct: ok,
        selfRating: rating,
        nowTs: ts,
      });
    }

    expect(phase1Ids).toHaveLength(10);

    // Step 10 transitions into Phase 2: ALL remaining words need MC (for Nochmal) or active Schreiben (for Super)
    const ts10 = BASE_TS + 10_000;
    const phase2First = pickNextAdaptiveWord(wave, state, ts10, { phase1First: true })!;
    expect(["mc", "recall", "fill", "context"]).toContain(pickIntensiveType(phase2First, ts10));
  });

  it("buildModuleLearningPlan paces any large module in waves of 10 up to the 30 new words/day cap and allows due reviews past 30", () => {
    const mod3Words = Array.from({ length: 155 }, (_, i) => makeWord(i));

    const freshPlan = buildModuleLearningPlan(mod3Words, mod3Words, BASE_TS);
    expect(freshPlan.totalWords).toBe(155);
    expect(freshPlan.remainingToLearnCount).toBe(155);
    expect(freshPlan.newCompletedToday).toBe(0);
    expect(freshPlan.dailyNewCap).toBe(DAILY_NEW_RECOMMENDED_CAP);
    expect(freshPlan.nextWaveWords).toHaveLength(MODULE_WAVE_SIZE);
    expect(freshPlan.currentWave).toBe(1);
    expect(freshPlan.totalWavesToday).toBe(3);
    expect(freshPlan.dailyLimitReached).toBe(false);
    expect(freshPlan.estimatedDays).toBe(Math.ceil(155 / 25));

    // Complete 30 new words cleanly today (Wave 1 + Wave 2 + Wave 3)
    const after30 = mod3Words.map((w, idx) => {
      if (idx >= 30) return w;
      const rated = applyAnswer(w, true, 2, {
        id: `fc-30-${idx}`,
        mode: "flashcard",
        selfRating: "Super",
        prompt: w.word,
        answer: "Super",
        sessionId: "s-30",
        timestamp: BASE_TS + idx * 1000,
      });
      return applyAnswer(rated, true, 1, {
        id: `rec-30-${idx}`,
        mode: "recall",
        typed: true,
        exact: true,
        articleCorrect: true,
        prompt: `ενότητα ${idx}`,
        context: `ενότητα ${idx}`,
        contextId: `recall:${idx}`,
        answer: w.word,
        sessionId: "s-30",
        timestamp: BASE_TS + 50_000 + idx * 1000,
      });
    });

    const cappedPlan = buildModuleLearningPlan(after30, after30, BASE_TS + 100_000);
    expect(cappedPlan.newCompletedToday).toBe(30);
    expect(cappedPlan.dailyNewRemaining).toBe(0);
    expect(cappedPlan.dailyLimitReached).toBe(true);
    expect(cappedPlan.nextWaveWords).toHaveLength(0);
    expect(cappedPlan.remainingToLearnCount).toBe(125);

    // Due prior-day review word in the module is STILL scheduled even if 30 new words were learned today
    const withPriorDue = [...after30];
    withPriorDue[40] = applyAnswer(withPriorDue[40]!, true, 1, {
      id: "old-due",
      mode: "recall",
      typed: true,
      exact: true,
      articleCorrect: true,
      prompt: "ενότητα 40",
      context: "ενότητα 40",
      contextId: "recall:40",
      answer: withPriorDue[40]!.word,
      sessionId: "s-old",
      timestamp: BASE_TS - 3 * DAY,
    });
    const reviewAwarePlan = buildModuleLearningPlan(withPriorDue, withPriorDue, BASE_TS + 120_000);
    expect(reviewAwarePlan.dailyLimitReached).toBe(true);
    expect(reviewAwarePlan.nextWaveWords.map((w) => w.id)).toEqual(["m1-40"]);
  });

  it("defers 3-miss words out of same-day subsequent waves and prioritizes them first on Day +1", () => {
    const words = Array.from({ length: 25 }, (_, i) => makeWord(i));
    let hardWord = words[0]!;
    for (let m = 0; m < 3; m++) {
      hardWord = applyAnswer(hardWord, false, 0, {
        id: `miss-${m}`,
        mode: "recall",
        typed: true,
        exact: false,
        prompt: "ενότητα 0",
        context: "ενότητα 0",
        contextId: `recall:${m}`,
        answer: "falsch",
        sessionId: "s-miss",
        timestamp: BASE_TS + m * 1000,
      });
    }
    const afterWave1 = [hardWord, ...words.slice(1)];

    // Same day: deferred word stays counted as remaining but does NOT steal a slot in Wave 2
    const sameDayPlan = buildModuleLearningPlan(afterWave1, afterWave1, BASE_TS + 10_000);
    expect(sameDayPlan.remainingToLearnCount).toBe(25);
    expect(sameDayPlan.nextWaveWords).toHaveLength(MODULE_WAVE_SIZE);
    expect(sameDayPlan.nextWaveWords.some((w) => w.id === "m1-0")).toBe(false);

    // Day +1: deferred word surfaces FIRST in both buildModuleLearningPlan and weakening step
    const nextDayPlan = buildModuleLearningPlan(afterWave1, afterWave1, BASE_TS + DAY + 10_000);
    expect(nextDayPlan.nextWaveWords[0]!.id).toBe("m1-0");
  });
});

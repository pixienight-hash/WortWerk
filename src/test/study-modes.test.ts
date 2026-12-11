import { describe, it, expect } from "vitest";
import {
  normalizeEntry,
  makeEvidence,
  HEUTE_LERNEN_DEFAULT_WORDS,
  HEUTE_LERNEN_GOAL_OPTIONS,
  HEUTE_LERNEN_MAX_WORDS,
  TODAY_WORD_PASS_TARGET,
  resolveDailyWordGoal,
  isMasteredToday,
  todayWordStatus,
  todayWordProgress,
  diagnoseTyped,
  localDay,
  hasWorkedOnWord,
  isUnworkedWord,
  isScheduledReviewDue,
  getHeuteLernenPlan,
  getUnworkedTestPool,
  pickUnworkedTestWords,
  isBackupImportPayload,
  stampImportedWordsDate,
  selectDailyReviewBatch,
  selectRecallPrompt,
  PREVIOUSLY_KNOWN_STATUS,
  type Word,
} from "@/lib/wortwerk-data";

const DAY = 24 * 60 * 60 * 1000;
const BASE_TS = new Date("2026-11-25T10:00:00.000Z").getTime();

function makeFreshWord(index: number, extra: Record<string, unknown> = {}): Word {
  return normalizeEntry({
    id: `w-${index}`,
    word: `das Wort${index}`,
    type: "Nomen",
    article: "das",
    cefr: index % 4 === 0 ? "B2" : "B1",
    meaning: { greek: [`λέξη ${index}`], english: [`word ${index}`] },
    learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
    ...extra,
  });
}

function markMasteredToday(w: Word, ts: number): Word {
  const evidence = Array.from({ length: TODAY_WORD_PASS_TARGET }, (_, i) =>
    makeEvidence(w, true, {
      timestamp: ts - (TODAY_WORD_PASS_TARGET - i) * 60_000,
      mode: i === 0 ? "mc" : "recall",
      contextId: `ctx-${i}`,
      context: `ctx-${i}`,
      prompt: `p-${i}`,
      answer: w.word,
      exact: true,
      articleCorrect: true,
      sessionId: "today-sess",
    }),
  );
  return {
    ...w,
    evidence,
    learning: {
      confidence: 1,
      timesSeen: TODAY_WORD_PASS_TARGET,
      timesCorrect: TODAY_WORD_PASS_TARGET,
      lastReviewed: ts,
      nextReview: ts + DAY,
    },
  };
}

describe("Heute lernen (10-word ~20-min default, 10/15/20 presets, +10 bonus, 3-streak completion)", () => {
  it("defaults today's Heute lernen plan to 10 words and stays stable within the same day", () => {
    const deck = Array.from({ length: 120 }, (_, i) => makeFreshWord(i));
    const plan1 = getHeuteLernenPlan(deck, BASE_TS);
    const plan2 = getHeuteLernenPlan(deck, BASE_TS + 2 * 60 * 60 * 1000);

    expect(HEUTE_LERNEN_DEFAULT_WORDS).toBe(10);
    expect(HEUTE_LERNEN_MAX_WORDS).toBe(10);
    expect([...HEUTE_LERNEN_GOAL_OPTIONS]).toEqual([10, 15, 20]);
    expect(plan1.words).toHaveLength(10);
    expect(plan1.remaining).toHaveLength(10);
    expect(plan1.completed).toHaveLength(0);
    expect(plan1.words.map((w) => w.id)).toEqual(plan2.words.map((w) => w.id));
  });

  it("supports 10/15/20 daily goal presets and +10 bonus that resets the next day", () => {
    expect(resolveDailyWordGoal({}, BASE_TS)).toEqual({ baseGoal: 10, bonusToday: 0, effectiveGoal: 10 });
    expect(resolveDailyWordGoal({ dailyWordGoal: 15 }, BASE_TS)).toEqual({ baseGoal: 15, bonusToday: 0, effectiveGoal: 15 });
    expect(resolveDailyWordGoal({ dailyWordGoal: 20 }, BASE_TS)).toEqual({ baseGoal: 20, bonusToday: 0, effectiveGoal: 20 });

    const withBonus = { dailyWordGoal: 10, dailyBonus: { day: localDay(BASE_TS), extra: 10 } };
    expect(resolveDailyWordGoal(withBonus, BASE_TS)).toEqual({ baseGoal: 10, bonusToday: 10, effectiveGoal: 20 });
    expect(resolveDailyWordGoal(withBonus, BASE_TS + DAY)).toEqual({ baseGoal: 10, bonusToday: 0, effectiveGoal: 10 });
  });

  it("completes a word after 3 consecutive clean passes (with >=1 active recall) even after early mistakes", () => {
    const w = makeFreshWord(1);
    const ev = (idx: number, ok: boolean, mode: "mc" | "recall") =>
      makeEvidence(w, ok, {
        timestamp: BASE_TS + idx * 1000,
        mode,
        contextId: `c-${idx}`,
        context: `c-${idx}`,
        prompt: `p-${idx}`,
        answer: ok ? w.word : "falsch",
        exact: ok,
        articleCorrect: ok,
        sessionId: "s",
      });

    // 3 passive MC passes alone do not finish the word
    const passiveOnly = { ...w, evidence: [ev(1, true, "mc"), ev(2, true, "mc"), ev(3, true, "mc")] };
    expect(isMasteredToday(passiveOnly, BASE_TS + 5000)).toBe(false);
    expect(todayWordProgress(passiveOnly, BASE_TS + 5000)).toBe(0.85);

    // 1 active recall pass immediately completes it
    const withActive = { ...passiveOnly, evidence: [...passiveOnly.evidence, ev(4, true, "recall")] };
    expect(isMasteredToday(withActive, BASE_TS + 5000)).toBe(true);

    // Early mistake does NOT trap user into needing 10/10 — 3 consecutive clean passes finish it
    const recovered = {
      ...w,
      evidence: [ev(1, false, "mc"), ev(2, false, "recall"), ev(3, true, "mc"), ev(4, true, "recall"), ev(5, true, "recall")],
    };
    expect(isMasteredToday(recovered, BASE_TS + 6000)).toBe(true);
    expect(todayWordProgress(recovered, BASE_TS + 6000)).toBe(1);
  });

  it("reduces remaining count as words are completed today without pulling in extra words beyond the daily goal", () => {
    const deck = Array.from({ length: 60 }, (_, i) => makeFreshWord(i));
    const initialPlan = getHeuteLernenPlan(deck, BASE_TS, 15);
    const finishedIds = new Set(initialPlan.words.slice(0, 5).map((w) => w.id));

    const updatedDeck = deck.map((w) =>
      finishedIds.has(w.id) ? markMasteredToday(w, BASE_TS + 10_000) : w,
    );
    const updatedPlan = getHeuteLernenPlan(updatedDeck, BASE_TS + 20_000, 15);

    expect(updatedPlan.words).toHaveLength(15);
    expect(updatedPlan.completed).toHaveLength(5);
    expect(updatedPlan.remaining).toHaveLength(10);
  });

  it("excludes previously_known and queued words and handles decks smaller than the daily goal", () => {
    const deck = [
      ...Array.from({ length: 8 }, (_, i) => makeFreshWord(i)),
      makeFreshWord(99, { status: PREVIOUSLY_KNOWN_STATUS }),
      makeFreshWord(100, { queued: true }),
    ];
    const plan = getHeuteLernenPlan(deck, BASE_TS);
    expect(plan.words).toHaveLength(8);
    expect(plan.words.every((w) => w.status !== PREVIOUSLY_KNOWN_STATUS && !w.queued)).toBe(true);
  });
});

describe("Ημερήσια Εξάσκηση (spaced repetition 1, 3, 7, 10, 15, 30 days)", () => {
  it("never marks untouched/unworked words or previously_known words as due", () => {
    const fresh = makeFreshWord(1);
    const known = makeFreshWord(2, {
      status: PREVIOUSLY_KNOWN_STATUS,
      learning: { confidence: 2, timesSeen: 3, timesCorrect: 3, lastReviewed: BASE_TS - 5 * DAY, nextReview: BASE_TS - DAY },
    });

    expect(hasWorkedOnWord(fresh)).toBe(false);
    expect(isScheduledReviewDue(fresh, BASE_TS)).toBe(false);
    expect(isScheduledReviewDue(known, BASE_TS)).toBe(false);
  });

  it("marks worked-on words as due only when their 1-day, 3-day, etc. spaced-repetition interval arrives", () => {
    const base = makeFreshWord(10);
    const practicedToday: Word = {
      ...base,
      evidence: [
        makeEvidence(base, true, {
          timestamp: BASE_TS,
          mode: "recall",
          contextId: "c1",
          context: "c1",
          prompt: "p1",
          answer: base.word,
          exact: true,
          articleCorrect: true,
          sessionId: "s1",
        }),
      ],
      learning: {
        confidence: 1,
        timesSeen: 1,
        timesCorrect: 1,
        lastReviewed: BASE_TS,
        nextReview: BASE_TS + DAY, // 1-day interval
      },
    };

    // Not due on the same day
    expect(isScheduledReviewDue(practicedToday, BASE_TS + 2 * 60 * 60 * 1000)).toBe(false);
    // Due on Day +1
    expect(isScheduledReviewDue(practicedToday, BASE_TS + DAY + 1000)).toBe(true);

    // After Day +1 review succeeds, scheduled for Day +3 (+3 days from Day 1 = Day 4)
    const afterDay1: Word = {
      ...practicedToday,
      evidence: [
        ...practicedToday.evidence,
        makeEvidence(base, true, {
          timestamp: BASE_TS + DAY,
          mode: "recall",
          contextId: "c2",
          context: "c2",
          prompt: "p2",
          answer: base.word,
          exact: true,
          articleCorrect: true,
          sessionId: "s2",
        }),
      ],
      learning: {
        confidence: 2,
        timesSeen: 2,
        timesCorrect: 2,
        lastReviewed: BASE_TS + DAY,
        nextReview: BASE_TS + 4 * DAY, // 3 days after Day 1
      },
    };

    // Not due 1 day after Day 1 review; open Mastery window [2, 5] arrives at Day +2/+3
    expect(isScheduledReviewDue(afterDay1, BASE_TS + 2 * DAY)).toBe(false);
    // Due once the [2, 5] Mastery window opens (BASE_TS + 3 * DAY, 2 days after Day 1) and at Day +3 interval (BASE_TS + 4 * DAY)
    expect(isScheduledReviewDue(afterDay1, BASE_TS + 3 * DAY)).toBe(true);
    expect(isScheduledReviewDue(afterDay1, BASE_TS + 4 * DAY)).toBe(true);
  });
});

describe("Τεστ (only words not worked on yet)", () => {
  it("selects exclusively unworked words and excludes worked, exposed, and previously_known words", () => {
    const unworked = Array.from({ length: 25 }, (_, i) => makeFreshWord(i));
    const workedGraded = makeFreshWord(100, {
      learning: { confidence: 1, timesSeen: 1, timesCorrect: 1, lastReviewed: BASE_TS, nextReview: BASE_TS + DAY },
    });
    const exposedOnlyBase = makeFreshWord(101);
    const exposedOnly: Word = {
      ...exposedOnlyBase,
      evidence: [
        makeEvidence(exposedOnlyBase, true, {
          timestamp: BASE_TS,
          mode: "flashcard",
          selfRating: "Gut",
          prompt: exposedOnlyBase.word,
          answer: "Gut",
          sessionId: "s-fc",
        }),
      ],
    };
    const known = makeFreshWord(102, { status: PREVIOUSLY_KNOWN_STATUS });
    const queued = makeFreshWord(103, { queued: true });

    const deck = [...unworked, workedGraded, exposedOnly, known, queued];

    const pool = getUnworkedTestPool(deck);
    expect(pool).toHaveLength(25);
    expect(pool.every(isUnworkedWord)).toBe(true);
    expect(pool.map((w) => w.id)).not.toContain(workedGraded.id);
    expect(pool.map((w) => w.id)).not.toContain(exposedOnly.id);
    expect(pool.map((w) => w.id)).not.toContain(known.id);
    expect(pool.map((w) => w.id)).not.toContain(queued.id);

    const picked = pickUnworkedTestWords(deck, 20);
    expect(picked).toHaveLength(20);
    expect(new Set(picked.map((w) => w.id)).size).toBe(20);
    expect(picked.every(isUnworkedWord)).toBe(true);
  });

  it("returns empty array when every word has already been worked on", () => {
    const worked = Array.from({ length: 10 }, (_, i) =>
      makeFreshWord(i, {
        learning: { confidence: 1, timesSeen: 2, timesCorrect: 1, lastReviewed: BASE_TS, nextReview: BASE_TS + DAY },
      }),
    );
    expect(getUnworkedTestPool(worked)).toEqual([]);
    expect(pickUnworkedTestWords(worked, 20)).toEqual([]);
  });
});

describe("B2 JSON import -> today's full goal -> smooth mastery path", () => {
  it("distinguishes full backup payloads from plain B2 vocabulary JSON imports", () => {
    expect(isBackupImportPayload([{ word: "die Herausforderung", cefr: "B2" }])).toBe(false);
    expect(isBackupImportPayload({ word: "die Herausforderung", cefr: "B2" })).toBe(false);
    expect(isBackupImportPayload({ words: [{ word: "die Herausforderung", cefr: "B2" }] })).toBe(false);
    expect(isBackupImportPayload({ vocab: [{ word: "die Herausforderung", cefr: "B2" }] })).toBe(false);
    expect(isBackupImportPayload({ format: "wortwerk-full-backup", schemaVersion: 2, state: { vocab: [], meta: {} } })).toBe(true);
    expect(isBackupImportPayload({ state: { vocab: [] } })).toBe(true);
    expect(isBackupImportPayload({ meta: { streak: 3 }, vocab: [] })).toBe(true);
  });

  it("stamps today's dateAdded only on non-queued imported entries lacking dateAdded", () => {
    const today = localDay(BASE_TS);
    const raw = [
      makeFreshWord(1, { cefr: "B2", dateAdded: "" }),
      makeFreshWord(2, { cefr: "B2", dateAdded: "2026-10-01" }),
      makeFreshWord(3, { cefr: "B2", dateAdded: "", queued: true }),
    ];
    const stamped = stampImportedWordsDate(raw, today);
    expect(stamped[0].dateAdded).toBe(today);
    expect(stamped[1].dateAdded).toBe("2026-10-01");
    expect(stamped[2].dateAdded).toBe("");
    // Pure: original entries unchanged
    expect(raw[0].dateAdded).toBe("");
  });

  it("prioritizes newly imported B2 JSON words FIRST while strictly respecting the learner's 15-word daily cap", () => {
    const today = localDay(BASE_TS);
    const olderB2 = Array.from({ length: 40 }, (_, i) =>
      makeFreshWord(i, { cefr: "B2", dateAdded: "2026-10-10" }),
    );
    const importedTodayB2 = stampImportedWordsDate(
      Array.from({ length: 25 }, (_, i) =>
        makeFreshWord(100 + i, { cefr: "B2", dateAdded: "" }),
      ),
      today,
    );

    const plan = getHeuteLernenPlan([...olderB2, ...importedTodayB2], BASE_TS, 15);
    expect(plan.words).toHaveLength(15);
    expect(plan.maxWords).toBe(15);
    expect(plan.addedTodayCount).toBe(15);
    expect(plan.addedTodayRemainingCount).toBe(15);
    const importedIds = new Set(importedTodayB2.map((w) => w.id));
    for (const w of plan.words) {
      expect(importedIds.has(w.id)).toBe(true);
    }

    // Completing 10 of today's imported words keeps the daily batch capped at 15 (10 done + 5 remaining)
    const completedSet = new Set(importedTodayB2.slice(0, 10).map((w) => w.id));
    const afterProgress = [...olderB2, ...importedTodayB2].map((w) =>
      completedSet.has(w.id) ? markMasteredToday(w, BASE_TS + 5000) : w,
    );
    const plan2 = getHeuteLernenPlan(afterProgress, BASE_TS + 10_000, 15);
    expect(plan2.words).toHaveLength(15);
    expect(plan2.completed).toHaveLength(10);
    expect(plan2.remaining).toHaveLength(5);
    expect(plan2.addedTodayRemainingCount).toBe(5);
  });

  it("keeps all open mastery-window words in Daily Practice even when >18 B2 words come due together", () => {
    const day0 = BASE_TS;
    const day3 = BASE_TS + 3 * DAY;
    const inWindowB2 = Array.from({ length: 24 }, (_, i) => {
      const base = makeFreshWord(200 + i, { cefr: "B2" });
      return {
        ...base,
        evidence: [
          makeEvidence(base, true, {
            timestamp: day0,
            mode: "recall",
            contextId: `recall:${base.id}`,
            context: `λέξη ${200 + i}`,
            prompt: `λέξη ${200 + i}`,
            answer: base.word,
            exact: true,
            articleCorrect: true,
            sessionId: "day0",
          }),
        ],
        learning: { confidence: 1, timesSeen: 3, timesCorrect: 3, lastReviewed: day0, nextReview: day3 },
      };
    });

    const batch = selectDailyReviewBatch(inWindowB2, [], day3, 18, 35, () => 0.42);
    expect(batch).toHaveLength(24);
    const batchIds = new Set(batch.map((w) => w.id));
    for (const w of inWindowB2) {
      expect(batchIds.has(w.id)).toBe(true);
    }
  });

  it("rotates RecallQ to an alternative real cue after the primary meaning is already actively succeeded", () => {
    const w = normalizeEntry({
      id: "b2-cue",
      word: "die Herausforderung",
      type: "Nomen",
      article: "die",
      cefr: "B2",
      meaning: { greek: ["πρόκληση"], english: ["challenge"] },
      usage: "Μια απαιτητική κατάσταση που δοκιμάζει τις ικανότητες",
    });

    // First time: primary Greek prompt
    expect(selectRecallPrompt(w, "el")).toEqual({ prompt: "πρόκληση", cueLabel: null });

    // After exact active recall on Greek prompt, stays in Greek (usage cue) and never leaks EN cue in EL mode
    const afterGreek: Word = {
      ...w,
      evidence: [
        makeEvidence(w, true, {
          timestamp: BASE_TS,
          mode: "recall",
          contextId: "recall:πρόκληση",
          context: "πρόκληση",
          prompt: "πρόκληση",
          answer: "die Herausforderung",
          exact: true,
          articleCorrect: true,
          sessionId: "s1",
        }),
      ],
    };
    expect(selectRecallPrompt(afterGreek, "el")).toEqual({
      prompt: "Μια απαιτητική κατάσταση που δοκιμάζει τις ικανότητες",
      cueLabel: "Χρήση",
    });
    // English translation appears when switched to EN mode
    expect(selectRecallPrompt(w, "en")).toEqual({ prompt: "challenge", cueLabel: null });
  });

  it("accepts inline German article typed in context mode and preserves streak on near answers", () => {
    const noun = normalizeEntry({
      word: "die Maßnahme",
      type: "Nomen",
      level: "B2",
      meaning: { el: ["μέτρο"], en: ["measure"] },
    });
    expect(noun.cefr).toBe("B2");
    expect(noun.meaning.greek).toEqual(["μέτρο"]);
    expect(noun.meaning.english).toEqual(["measure"]);

    // Typing "die Maßnahme" directly into context input works even if the article dropdown was left empty
    expect(
      diagnoseTyped("die Maßnahme", noun, {
        target: "Maßnahme",
        contextArticle: "",
        requireContextArticle: true,
      }),
    ).toEqual({ status: "exact" });

    // A near answer (e.g. missing umlaut/eszett) counts as a lenient pass in Heute lernen
    // (never resets streak or traps the learner), while long-term Mastery stays strict
    const withNear: Word = {
      ...noun,
      evidence: [
        makeEvidence(noun, true, { timestamp: BASE_TS + 1000, mode: "mc", prompt: noun.word, answer: "μέτρο", exact: true, sessionId: "s1" }),
        makeEvidence(noun, true, { timestamp: BASE_TS + 2000, mode: "recall", prompt: "μέτρο", answer: "die Maßnahme", exact: true, articleCorrect: true, sessionId: "s1" }),
        makeEvidence(noun, true, { timestamp: BASE_TS + 3000, mode: "fill", prompt: "s", answer: "Massnahme", exact: false, status: "near", articleCorrect: true, sessionId: "s1" }),
      ],
    };
    expect(todayWordStatus(withNear, BASE_TS + 4000).streak).toBe(3);
    expect(isMasteredToday(withNear, BASE_TS + 4000)).toBe(true);
  });

  it("builds a structured 20-minute Daily Study Plan with cross-B2 reviews, strict focus cap, and timeline projection", async () => {
    const { buildDailyStudyPlan } = await import("@/modules/games-practice");
    const day0 = BASE_TS - 3 * DAY;
    const mod1Due = Array.from({ length: 16 }, (_, i) => {
      const w = makeFreshWord(300 + i, { cefr: "B2" });
      return {
        ...w,
        evidence: [
          makeEvidence(w, true, {
            timestamp: day0,
            mode: "recall",
            prompt: `m1-${i}`,
            answer: w.word,
            exact: true,
            articleCorrect: true,
            sessionId: "d0",
          }),
        ],
        learning: { confidence: 1, timesSeen: 2, timesCorrect: 2, lastReviewed: day0, nextReview: BASE_TS - 1000 },
      };
    });
    const mod2Fresh = Array.from({ length: 63 }, (_, i) =>
      makeFreshWord(400 + i, { cefr: "B2", dateAdded: localDay(BASE_TS) }),
    );
    const allB2 = [...mod1Due, ...mod2Fresh];

    const plan = buildDailyStudyPlan({
      allVocab: allB2,
      b2Vocab: allB2,
      focusVocab: mod2Fresh,
      focusScope: "b2",
      focusCategoryId: "mod-2",
      focusLabel: "Module 2",
      meta: {
        streak: 1,
        lastPlayDate: null,
        xp: 0,
        sessionLogs: [],
        totalStudyTimeMs: 0,
        testLogs: [],
        newPerDay: 10,
        lastActivation: "",
        deletedKeys: [],
        dailyWordGoal: 15,
      },
      nowTs: BASE_TS,
    });

    // Step 1: Reviews pulled from ALL B2 (including Module 1), capped at 12
    expect(plan.reviews.remaining).toHaveLength(12);
    expect(plan.reviews.done).toBe(false);
    // Step 2: New words from Module 2 strictly capped at 15 (never inflated to 63!)
    expect(plan.newWords.remaining).toHaveLength(15);
    expect(plan.newWords.totalCount).toBe(15);
    // Step 3: Mastery Lock-in capped at 6
    expect(plan.masteryBoost.totalCount).toBe(6);
    expect(plan.nextStep).toBe("reviews");
    // Timeline projection: 63 Module 2 words / 15 = ~5 days; 79 B2 words / 15 = ~6 days (~1 week)
    expect(plan.pace.focusDaysEst).toBe(5);
    expect(plan.pace.b2WeeksEst).toBe(1);
    expect(plan.hasLearnedWords).toBe(true);
    expect(plan.reviews.status).toBe("active");
    expect(plan.newWords.status).toBe("active");
    expect(plan.masteryBoost.status).toBe("active");
  });

  it("starts fresh without falsely marking B2 reviews or mastery lock-in as completed when no words are learned yet", async () => {
    const { buildDailyStudyPlan } = await import("@/modules/games-practice");
    const freshMod2 = Array.from({ length: 40 }, (_, i) => makeFreshWord(600 + i, { cefr: "B2" }));

    const plan = buildDailyStudyPlan({
      allVocab: freshMod2,
      b2Vocab: freshMod2,
      focusVocab: freshMod2,
      focusScope: "b2",
      focusCategoryId: "mod-2",
      focusLabel: "Module 2",
      meta: {
        streak: 0,
        lastPlayDate: null,
        xp: 0,
        sessionLogs: [],
        totalStudyTimeMs: 0,
        testLogs: [],
        newPerDay: 10,
        lastActivation: "",
        deletedKeys: [],
        dailyWordGoal: 15,
      },
      nowTs: BASE_TS,
    });

    expect(plan.hasLearnedWords).toBe(false);
    expect(plan.reviews.done).toBe(false);
    expect(plan.reviews.status).toBe("locked");
    expect(plan.reviews.totalCount).toBe(0);
    expect(plan.masteryBoost.done).toBe(false);
    expect(plan.masteryBoost.status).toBe("locked");
    expect(plan.newWords.done).toBe(false);
    expect(plan.newWords.status).toBe("active");
    expect(plan.newWords.remaining).toHaveLength(15);
    expect(plan.nextStep).toBe("newWords");
  });

  it("targets ~10 new words + ~20 min at default settings and preserves progress when reviews are deferred", async () => {
    const { buildDailyStudyPlan } = await import("@/modules/games-practice");
    const day0 = BASE_TS - 4 * DAY;
    const dueWord = makeFreshWord(700, { cefr: "B2" });
    dueWord.evidence = [
      makeEvidence(dueWord, true, {
        timestamp: day0,
        mode: "flashcard",
        selfRating: "well",
        prompt: dueWord.word,
        answer: "well",
        sessionId: "s0",
      }),
      makeEvidence(dueWord, true, {
        timestamp: day0 + 500,
        mode: "mc",
        exact: true,
        prompt: dueWord.word,
        answer: "λέξη 700",
        sessionId: "s0",
      }),
      makeEvidence(dueWord, true, {
        timestamp: day0 + 1000,
        mode: "recall",
        exact: true,
        articleCorrect: true,
        prompt: "λέξη 700",
        answer: dueWord.word,
        sessionId: "s0",
      }),
    ];
    dueWord.learning = { confidence: 3, timesSeen: 3, timesCorrect: 3, lastReviewed: day0 + 1000, nextReview: BASE_TS - DAY };

    const freshDeck = Array.from({ length: 25 }, (_, i) => makeFreshWord(710 + i, { cefr: "B2" }));
    const meta = {
      streak: 2,
      lastPlayDate: null,
      xp: 30,
      sessionLogs: [],
      totalStudyTimeMs: 0,
      testLogs: [],
      newPerDay: 10,
      lastActivation: "",
      deletedKeys: [],
    };
    const planToday = buildDailyStudyPlan({
      allVocab: [dueWord, ...freshDeck],
      b2Vocab: [dueWord, ...freshDeck],
      focusVocab: freshDeck,
      focusScope: "b2",
      focusLabel: "B2",
      meta,
      nowTs: BASE_TS,
    });
    expect(planToday.pace.wordsPerDay).toBe(10);
    expect(planToday.pace.baselineMin).toBe(20);
    expect(planToday.newWords.totalCount).toBe(10);
    expect(planToday.reviews.remaining.some((w) => w.id === dueWord.id)).toBe(true);

    // Deferring the review for another 3 days preserves existing confidence, evidence, and keeps it in reviews
    const planLater = buildDailyStudyPlan({
      allVocab: [dueWord, ...freshDeck],
      b2Vocab: [dueWord, ...freshDeck],
      focusVocab: freshDeck,
      focusScope: "b2",
      focusLabel: "B2",
      meta,
      nowTs: BASE_TS + 3 * DAY,
    });
    expect(planLater.reviews.remaining.some((w) => w.id === dueWord.id)).toBe(true);
    expect(dueWord.learning.confidence).toBe(3);
    expect(dueWord.evidence).toHaveLength(3);
  });
});



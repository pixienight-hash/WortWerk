import { describe, it, expect } from "vitest";
import {
  applyAnswer,
  buildAllGamesQuestions,
  calendarDayDiff,
  computeAlignedNextReview,
  findAllContextExamples,
  hasFillExercise,
  isB2Word,
  isMasteredThroughWortwerk,
  makeEvidence,
  mastery,
  masteryScheduleState,
  mergeSeedEnrichments,
  normalizeEntry,
  preferredActiveGameForWord,
  PREVIOUSLY_KNOWN_STATUS,
  sortWordsByReviewPriority,
  vocabProgressStats,
  wordAssimilationTimestamp,
} from "@/lib/wortwerk-data";
import { VOCAB_SEED } from "@/test/helpers/composed-seed";

const DAY = 86_400_000;
const BASE_TS = new Date(2026, 0, 1, 12, 0, 0).getTime();

type Mode = "flashcard" | "mc" | "recall" | "fill" | "context" | "production";

interface EvidenceOverrides {
  mode?: Mode;
  context?: string;
  contextId?: string;
  prompt?: string;
  answer?: string;
  day?: number;
  timestamp?: number;
  correct?: boolean;
  exact?: boolean;
  hintUsed?: boolean;
  articleCorrect?: boolean;
  newContext?: boolean;
  neutral?: boolean;
  status?: string;
  selfRating?: string;
  sessionId?: string;
  verified?: boolean;
}

function createNoun(overrides: Record<string, unknown> = {}) {
  const entry = normalizeEntry({
    word: "der Tisch",
    type: "Nomen",
    meaning: { greek: ["τραπέζι"] },
    exercise: { sentence: "Der ______ steht im Zimmer.", answer: "Tisch" },
    learning: { timesSeen: 0, timesCorrect: 0, confidence: 0, nextReview: 0 },
    ...overrides,
  });
  entry.evidence = Array.isArray(entry.evidence) ? entry.evidence : [];
  return entry;
}

function createVerb(overrides: Record<string, unknown> = {}) {
  const entry = normalizeEntry({
    word: "vermeiden",
    type: "Verb",
    meaning: { greek: ["αποφεύγω"] },
    exercise: { sentence: "Wir wollen Fehler ______.", answer: "vermeiden" },
    learning: { timesSeen: 0, timesCorrect: 0, confidence: 0, nextReview: 0 },
    ...overrides,
  });
  entry.evidence = Array.isArray(entry.evidence) ? entry.evidence : [];
  return entry;
}

function addEvidence(word: ReturnType<typeof normalizeEntry>, overrides: EvidenceOverrides = {}) {
  const mode = overrides.mode ?? "recall";
  const day = overrides.day ?? 0;
  const context = overrides.context ?? `ctx-${day}-${mode}`;
  const timestamp = overrides.timestamp ?? BASE_TS + day * DAY;
  const correct = overrides.correct ?? true;
  return makeEvidence(word, correct, {
    timestamp,
    mode,
    contextId: overrides.contextId ?? `${mode}:${context}`,
    context,
    prompt: overrides.prompt ?? `prompt:${context}`,
    answer: overrides.answer ?? word.word,
    exact: overrides.exact ?? correct,
    hintUsed: overrides.hintUsed ?? false,
    articleCorrect: overrides.articleCorrect ?? true,
    newContext: overrides.newContext ?? mode === "context",
    neutral: overrides.neutral ?? false,
    status: overrides.status ?? "",
    selfRating: overrides.selfRating,
    sessionId: overrides.sessionId ?? `session-d${day}`,
    verified: overrides.verified,
  });
}

function createMasteredWord() {
  const w = createNoun();
  w.evidence = [
    addEvidence(w, {
      mode: "recall",
      context: "τραπέζι",
      day: 0,
      newContext: false,
    }),
    addEvidence(w, {
      mode: "fill",
      context: "Der ______ steht im Zimmer.",
      day: 1,
      newContext: false,
    }),
    addEvidence(w, {
      mode: "context",
      context: "Auf dem Tisch liegen zwei Bücher.",
      day: 4,
      newContext: true,
    }),
    addEvidence(w, {
      mode: "context",
      context: "Wir decken den Tisch für das Abendessen.",
      day: 11,
      newContext: true,
    }),
  ];
  return w;
}

describe("Evidence Ledger state transitions (New -> Learning -> Consolidating -> Mastered -> Retained)", () => {
  it("progresses sequentially through every state and aligns timestamps and progress stats", () => {
    const w = createNoun();

    // 0. New
    expect(mastery(w).level).toBe("New");
    expect(mastery(w).mastered).toBe(false);
    expect(wordAssimilationTimestamp(w, "started")).toBeNull();
    expect(vocabProgressStats([w], BASE_TS).newCount).toBe(1);

    // 1. New -> Learning (1 active success)
    w.evidence.push(
      addEvidence(w, {
        mode: "recall",
        context: "τραπέζι",
        day: 0,
        newContext: false,
      }),
    );
    expect(mastery(w).level).toBe("Learning");
    expect(mastery(w).mastered).toBe(false);
    expect(wordAssimilationTimestamp(w, "started")).toBe(BASE_TS);
    expect(wordAssimilationTimestamp(w, "assimilated")).toBeNull();
    expect(vocabProgressStats([w], BASE_TS).learning).toBe(1);

    // Still Learning after 2 unique active successes
    w.evidence.push(
      addEvidence(w, {
        mode: "fill",
        context: "Der ______ steht im Zimmer.",
        day: 1,
        newContext: false,
      }),
    );
    expect(mastery(w).level).toBe("Learning");
    expect(mastery(w).successes).toBe(2);
    expect(mastery(w).activeContexts).toBe(2);

    // 2. Learning -> Consolidating (3rd distinct game: mc + recall + fill or recall + fill + context)
    w.evidence.push(
      addEvidence(w, {
        mode: "context",
        context: "Auf dem Tisch liegen zwei Bücher.",
        day: 4,
        newContext: true,
      }),
    );
    const consolidating = mastery(w);
    expect(consolidating.level).toBe("Consolidating");
    expect(consolidating.mastered).toBe(false);
    expect(consolidating.successes).toBe(3);
    expect(consolidating.activeContexts).toBe(3);
    expect(consolidating.requirements.delayed).toBe(false);
    expect(wordAssimilationTimestamp(w, "assimilated")).toBe(BASE_TS + 4 * DAY);
    expect(wordAssimilationTimestamp(w, "mastered")).toBeNull();
    expect(vocabProgressStats([w], BASE_TS + 4 * DAY).consolidating).toBe(1);

    // 3. Consolidating -> Mastered (completing the [6, 14] delayed window after Day 4 -> Day 11)
    w.evidence.push(
      addEvidence(w, {
        mode: "context",
        context: "Wir decken den Tisch für das Abendessen.",
        day: 11,
        newContext: true,
      }),
    );
    const mastered = mastery(w);
    expect(mastered.level).toBe("Provisionally mastered");
    expect(mastered.mastered).toBe(true);
    expect(Object.values(mastered.requirements).every(Boolean)).toBe(true);
    expect(wordAssimilationTimestamp(w, "mastered")).toBe(BASE_TS + 11 * DAY);
    const masteredStats = vocabProgressStats([w], BASE_TS + 11 * DAY);
    expect(masteredStats.provisionallyMastered).toBe(1);
    expect(masteredStats.retained).toBe(0);
    expect(masteredStats.mastered).toBe(1);

    // 4. Mastered -> Retained (>= 20 calendar days after chainEnd)
    w.evidence.push(
      addEvidence(w, {
        mode: "recall",
        context: "τραπέζι",
        day: 31, // 31 - 11 = 20 days
        newContext: false,
      }),
    );
    const retained = mastery(w);
    expect(retained.level).toBe("Retained");
    expect(retained.mastered).toBe(true);
    const retainedStats = vocabProgressStats([w], BASE_TS + 31 * DAY);
    expect(retainedStats.retained).toBe(1);
    expect(retainedStats.provisionallyMastered).toBe(0);
    expect(retainedStats.mastered).toBe(1);
  });

  it("reaches Consolidating on Day 0 via 3 different games (mc + recall + fill) and Mastered after Day 3 & Day 10 checks", () => {
    const w = createNoun();
    w.evidence.push(
      addEvidence(w, { mode: "mc", context: "der Tisch", day: 0 }),
      addEvidence(w, { mode: "recall", context: "τραπέζι", day: 0 }),
      addEvidence(w, { mode: "fill", context: "Der ______ steht im Zimmer.", day: 0 }),
    );
    expect(mastery(w).level).toBe("Consolidating");
    expect(mastery(w).mastered).toBe(false);
    expect(wordAssimilationTimestamp(w, "assimilated")).toBe(BASE_TS);

    // Day 3 (+3d in [2, 5]): recall + mc
    w.evidence.push(
      addEvidence(w, { mode: "recall", context: "τραπέζι", day: 3 }),
      addEvidence(w, { mode: "mc", context: "der Tisch", day: 3 }),
    );
    expect(mastery(w).delayed).toBe(1);
    expect(mastery(w).mastered).toBe(false);

    // Day 10 (+7d after Day 3, i.e. Day 10 from Day 0, in [6, 14]): fill -> Mastered!
    w.evidence.push(
      addEvidence(w, { mode: "fill", context: "Der ______ steht im Zimmer.", day: 10 }),
    );
    expect(mastery(w).delayed).toBe(2);
    expect(mastery(w).mastered).toBe(true);
    expect(mastery(w).level).toBe("Provisionally mastered");
  });

  describe("New -> Learning guards", () => {
    it("stays New when ledger only contains neutral synonyms or incomplete unscored records", () => {
      const w = createNoun();
      w.evidence = [
        addEvidence(w, {
          mode: "recall",
          correct: false,
          exact: false,
          neutral: true,
          status: "synonym",
          answer: "die Tafel",
          day: 0,
        }),
        {
          ...addEvidence(w, { mode: "recall", day: 1 }),
          sessionId: "",
        },
        {
          ...addEvidence(w, { mode: "recall", day: 2 }),
          prompt: "",
        },
        {
          ...addEvidence(w, { mode: "recall", day: 3 }),
          answer: "",
        },
      ];
      expect(mastery(w).level).toBe("New");
      expect(mastery(w).successes).toBe(0);
    });

    it("never skips from legacy counters to Consolidating or Mastered without Evidence Ledger entries", () => {
      const legacy = createNoun({
        learning: {
          timesSeen: 80,
          timesCorrect: 80,
          confidence: 5,
          nextReview: BASE_TS + 30 * DAY,
        },
      });
      const m = mastery(legacy);
      expect(m.level).toBe("Learning");
      expect(m.mastered).toBe(false);
      expect(m.successes).toBe(0);
      expect(m.contexts).toBe(0);
    });
  });

  describe("Learning -> Consolidating guards", () => {
    it("does not advance to Consolidating from Flashcards or Multiple Choice alone", () => {
      const w = createVerb();
      w.evidence = [
        addEvidence(w, { mode: "flashcard", context: "fc1", day: 0 }),
        addEvidence(w, { mode: "flashcard", context: "fc2", day: 1 }),
        addEvidence(w, { mode: "mc", context: "mc1", day: 2 }),
        addEvidence(w, { mode: "mc", context: "mc2", day: 4 }),
        addEvidence(w, { mode: "mc", context: "mc3", day: 8 }),
        addEvidence(w, { mode: "mc", context: "mc4", day: 16 }),
      ];
      const m = mastery(w);
      expect(m.level).toBe("Learning");
      expect(m.successes).toBe(0);
      expect(m.activeContexts).toBe(0);
      expect(m.activities).toBe(1);
      expect(m.mastered).toBe(false);
    });

    it("rejects near, hinted, wrong-article, and unverified answers from advancing to Consolidating", () => {
      const w = createNoun();
      w.evidence = [
        addEvidence(w, {
          mode: "recall",
          context: "c1",
          day: 0,
          exact: false,
          status: "near",
        }),
        addEvidence(w, {
          mode: "fill",
          context: "c2",
          day: 1,
          hintUsed: true,
        }),
        addEvidence(w, {
          mode: "context",
          context: "c3",
          day: 4,
          articleCorrect: false,
        }),
        addEvidence(w, {
          mode: "production",
          context: "c4",
          day: 11,
          verified: false,
        }),
      ];
      const m = mastery(w);
      expect(m.level).toBe("Learning");
      expect(m.successes).toBe(0);
      expect(m.activeContexts).toBe(0);
    });

    it("blocks Consolidating when 3+ active successes reuse fewer than 3 distinct canonical contexts", () => {
      const w = createNoun();
      // Fill sentence "Der ______ steht im Zimmer." canonicalizes identically to
      // "Der Tisch steht im Zimmer." so only 2 distinct contexts exist despite 3 unique mode:context pairs.
      w.evidence = [
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          day: 0,
          newContext: false,
        }),
        addEvidence(w, {
          mode: "fill",
          context: "Der ______ steht im Zimmer.",
          day: 1,
          newContext: false,
        }),
        addEvidence(w, {
          mode: "context",
          context: "Der Tisch steht im Zimmer.",
          day: 4,
          newContext: true,
        }),
      ];
      const m = mastery(w);
      expect(m.successes).toBe(3);
      expect(m.activeContexts).toBe(2);
      expect(m.level).toBe("Learning");
    });
  });

  describe("Consolidating -> Mastered anti-skipping ablation matrix", () => {
    it("blocks Mastered when fewer than 3 active successes exist (e.g. only 2 active recalls + MC)", () => {
      const w = createNoun();
      // Day 0: mc + recall, Day 3: fill -> only 2 active successes and 1 delayed step
      w.evidence = [
        addEvidence(w, { mode: "mc", context: "der Tisch", day: 0 }),
        addEvidence(w, { mode: "recall", context: "c0", day: 0 }),
        addEvidence(w, { mode: "fill", context: "c1", day: 3 }),
      ];
      const m = mastery(w);
      expect(m.level).toBe("Consolidating");
      expect(m.successes).toBe(2);
      expect(m.requirements.successes).toBe(false);
      expect(m.requirements.delayed).toBe(false);
      expect(m.mastered).toBe(false);
    });

    it("blocks Mastered when fewer than 3 distinct contexts exist (flashcard or failed attempts never supply contexts)", () => {
      const w = createNoun();
      // Only 2 distinct contexts across active + graded; flashcard and wrong attempt must NOT supply a 3rd context
      w.evidence = [
        addEvidence(w, { mode: "recall", context: "c0", day: 0 }),
        addEvidence(w, { mode: "fill", context: "Der ______ steht im Zimmer.", day: 3 }),
        addEvidence(w, {
          mode: "context",
          context: "Der Tisch steht im Zimmer.",
          day: 10,
          newContext: true,
        }),
        addEvidence(w, { mode: "flashcard", context: "c4-fc", day: 10 }),
        addEvidence(w, {
          mode: "context",
          context: "c5-wrong",
          day: 10,
          correct: false,
          exact: false,
        }),
      ];
      const m = mastery(w);
      expect(m.contexts).toBe(2);
      expect(m.requirements.contexts).toBe(false);
      expect(m.mastered).toBe(false);
    });

    it("blocks Mastered when only 1 active activity type is used", () => {
      const w = createNoun();
      w.evidence = [0, 3, 10].map((day, idx) =>
        addEvidence(w, {
          mode: "recall",
          context: `c${idx}`,
          day,
          newContext: false,
        }),
      );
      const m = mastery(w);
      expect(m.successes).toBe(3);
      expect(m.contexts).toBe(3);
      expect(m.delayed).toBe(2);
      expect(m.activities).toBe(1);
      expect(m.requirements.activities).toBe(false);
      expect(m.mastered).toBe(false);
      expect(m.level).toBe("Consolidating");
    });

    it("blocks Mastered when successes occur on fewer than 3 distinct calendar days", () => {
      const w = createNoun();
      w.evidence = [
        addEvidence(w, { mode: "mc", context: "der Tisch", day: 0 }),
        addEvidence(w, { mode: "recall", context: "c0", day: 0 }),
        addEvidence(w, { mode: "fill", context: "c1", day: 0 }),
        addEvidence(w, {
          mode: "context",
          context: "c2",
          day: 3,
          newContext: true,
        }),
      ];
      const m = mastery(w);
      expect(m.days).toBe(2);
      expect(m.requirements.days).toBe(false);
      expect(m.requirements.delayed).toBe(false);
      expect(m.mastered).toBe(false);
      expect(m.level).toBe("Consolidating");
    });

    it("blocks Mastered when exact typed Recall is missing (only MC + Fill + Context)", () => {
      const w = createNoun();
      w.evidence = [
        addEvidence(w, { mode: "mc", context: "der Tisch", day: 0 }),
        addEvidence(w, { mode: "fill", context: "c0", day: 0 }),
        addEvidence(w, {
          mode: "context",
          context: "c1",
          day: 3,
          newContext: true,
        }),
        addEvidence(w, {
          mode: "context",
          context: "c2",
          day: 10,
          newContext: true,
        }),
      ];
      const m = mastery(w);
      expect(m.typed).toBe(false);
      expect(m.requirements.typed).toBe(false);
      expect(m.mastered).toBe(false);
      expect(m.level).toBe("Consolidating");
    });

    it("blocks Mastered when sentence use (fill or context) is missing (only MC + Recall)", () => {
      const w = createNoun();
      w.evidence = [
        addEvidence(w, { mode: "mc", context: "der Tisch", day: 0 }),
        addEvidence(w, { mode: "recall", context: "τραπέζι", day: 0 }),
        addEvidence(w, { mode: "recall", context: "table", day: 3 }),
        addEvidence(w, { mode: "recall", context: "τραπέζι", day: 10 }),
      ];
      const m = mastery(w);
      expect(m.novel).toBe(false);
      expect(m.requirements.novel).toBe(false);
      expect(m.mastered).toBe(false);
    });

    it("enforces exact local calendar-day delayed chain windows (2-5d, 6-14d)", () => {
      // Valid chains: lower bound [0, 2, 8], target [0, 3, 10], +10d after Day 3 [0, 3, 13], upper bound [0, 5, 19]
      for (const days of [
        [0, 2, 8],
        [0, 3, 10],
        [0, 3, 13],
        [0, 5, 19],
      ]) {
        const w = createNoun();
        const chainModes: Mode[] = ["recall", "fill", "context"];
        w.evidence = days.map((day, idx) =>
          addEvidence(w, {
            mode: chainModes[idx] ?? "context",
            context: `c${idx}`,
            day,
            newContext: idx >= 2,
          }),
        );
        expect(mastery(w).delayed).toBe(2);
        expect(mastery(w).mastered).toBe(true);
      }

      // Calendar day diff works across midnight (late night Day 0 -> early morning Day 2 = 2 days)
      const day0Late = new Date(2026, 0, 1, 23, 30, 0).getTime();
      const day2Early = new Date(2026, 0, 3, 0, 30, 0).getTime();
      const day9Morning = new Date(2026, 0, 10, 9, 0, 0).getTime();
      expect(calendarDayDiff(day0Late, day2Early)).toBe(2);
      const midnightWord = createNoun();
      midnightWord.evidence = [
        addEvidence(midnightWord, {
          mode: "recall",
          context: "c0",
          timestamp: day0Late,
          sessionId: "m0",
        }),
        addEvidence(midnightWord, {
          mode: "fill",
          context: "c1",
          timestamp: day2Early,
          sessionId: "m1",
        }),
        addEvidence(midnightWord, {
          mode: "context",
          context: "c2",
          timestamp: day9Morning,
          newContext: true,
          sessionId: "m2",
        }),
      ];
      expect(mastery(midnightWord).mastered).toBe(true);

      // Open-ended upper windows: missing a few days (e.g. [0, 6, 13] or [0, 3, 18]) still succeeds!
      for (const days of [
        [0, 6, 13],
        [0, 3, 18],
      ]) {
        const w = createNoun();
        const chainModes: Mode[] = ["recall", "fill", "context"];
        w.evidence = days.map((day, idx) =>
          addEvidence(w, {
            mode: chainModes[idx] ?? "context",
            context: `c${idx}`,
            day,
            newContext: idx >= 2,
          }),
        );
        expect(mastery(w).delayed).toBe(2);
        expect(mastery(w).mastered).toBe(true);
      }

      // Invalid chains violating lower bounds must stay Consolidating
      const invalidChains: number[][] = [
        [0, 1, 8], // step 1 too early (1d < 2d)
        [0, 3, 7], // step 2 too early (4d < 5d)
      ];
      for (const days of invalidChains) {
        const w = createNoun();
        const chainModes: Mode[] = ["recall", "fill", "context"];
        w.evidence = days.map((day, idx) =>
          addEvidence(w, {
            mode: chainModes[idx] ?? "context",
            context: `c${idx}`,
            day,
            newContext: idx >= 2,
          }),
        );
        const m = mastery(w);
        expect(m.requirements.delayed).toBe(false);
        expect(m.mastered).toBe(false);
        expect(m.level).toBe("Consolidating");
      }

      // Long-Gap Fast Mastery: clean typed recall after >= 14 days earns Mastery directly
      const longGap = createNoun();
      longGap.evidence = [
        addEvidence(longGap, { mode: "recall", context: "τραπέζι", day: 0 }),
        addEvidence(longGap, { mode: "recall", context: "τραπέζι", day: 14 }),
      ];
      expect(mastery(longGap).mastered).toBe(true);
      expect(mastery(longGap).level).toBe("Provisionally mastered");

      // 13 days (< 14d) with only 2 days does NOT trigger Long-Gap Fast Mastery
      const almostLongGap = createNoun();
      almostLongGap.evidence = [
        addEvidence(almostLongGap, { mode: "recall", context: "τραπέζι", day: 0 }),
        addEvidence(almostLongGap, { mode: "recall", context: "τραπέζι", day: 13 }),
      ];
      expect(mastery(almostLongGap).mastered).toBe(false);
    });

    it("demotes from Mastered on subsequent active-recall failure, ignores neutral synonyms and non-active errors", () => {
      const w = createMasteredWord();
      expect(mastery(w).level).toBe("Provisionally mastered");

      // Neutral synonym after mastery does not demote
      w.evidence.push(
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          day: 13,
          correct: false,
          exact: false,
          neutral: true,
          status: "synonym",
          answer: "die Tafel",
        }),
      );
      expect(mastery(w).mastered).toBe(true);
      expect(mastery(w).failed).toBe(false);

      // Flashcard "Nochmal" or MC mistake does not count as active-recall failure
      w.evidence.push(
        addEvidence(w, {
          mode: "flashcard",
          context: "fc-miss",
          day: 14,
          correct: false,
          selfRating: "Nochmal",
        }),
        addEvidence(w, {
          mode: "mc",
          context: "mc-miss",
          day: 14,
          correct: false,
          exact: false,
        }),
      );
      expect(mastery(w).mastered).toBe(true);
      expect(mastery(w).failed).toBe(false);

      // Single active-recall mistake does NOT immediately revoke Mastered
      w.evidence.push(
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          day: 15,
          correct: false,
          exact: false,
          answer: "der Stuhl",
        }),
      );
      expect(mastery(w).mastered).toBe(true);
      expect(mastery(w).failed).toBe(false);

      // Repeated consecutive active-recall failure demotes back to Consolidating
      w.evidence.push(
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          day: 16,
          correct: false,
          exact: false,
          answer: "der Schrank",
        }),
      );
      const demoted = mastery(w);
      expect(demoted.failed).toBe(true);
      expect(demoted.requirements.review).toBe(false);
      expect(demoted.mastered).toBe(false);
      expect(demoted.level).toBe("Consolidating");
    });
  });

  describe("Mastered -> Retained guards & recovery", () => {
    it("prevents skipping Mastered to reach Retained even with a 20+ day active recall", () => {
      // Missing Recall typed requirement (only fill + context), plus +25d later retrieval
      const w = createNoun();
      w.evidence = [
        addEvidence(w, { mode: "fill", context: "c0", day: 0 }),
        addEvidence(w, {
          mode: "context",
          context: "c1",
          day: 1,
          newContext: true,
        }),
        addEvidence(w, {
          mode: "context",
          context: "c2",
          day: 4,
          newContext: true,
        }),
        addEvidence(w, {
          mode: "context",
          context: "c3",
          day: 11,
          newContext: true,
        }),
        addEvidence(w, {
          mode: "context",
          context: "c4",
          day: 40,
          newContext: true,
        }),
      ];
      const m = mastery(w);
      expect(m.mastered).toBe(false);
      expect(m.level).toBe("Consolidating");
    });

    it("enforces the exact 20-calendar-day boundary and active-recall quality for Retained", () => {
      // 19 calendar days after chainEnd (day 11 + 19 = day 30) -> still Provisionally mastered
      const day19 = createMasteredWord();
      day19.evidence.push(addEvidence(day19, { mode: "recall", context: "τραπέζι", day: 30 }));
      expect(mastery(day19).level).toBe("Provisionally mastered");

      // Non-qualifying events at +25 days (day 36) cannot unlock Retained
      const invalidMaintenanceEvents: EvidenceOverrides[] = [
        { mode: "flashcard", context: "fc", day: 36 },
        { mode: "mc", context: "mc", day: 36 },
        { mode: "recall", context: "τραπέζι", day: 36, exact: false },
        { mode: "recall", context: "τραπέζι", day: 36, hintUsed: true },
        { mode: "recall", context: "τραπέζι", day: 36, articleCorrect: false },
        {
          mode: "recall",
          context: "τραπέζι",
          day: 36,
          correct: false,
          exact: false,
          neutral: true,
          status: "synonym",
        },
      ];
      for (const evt of invalidMaintenanceEvents) {
        const w = createMasteredWord();
        w.evidence.push(addEvidence(w, evt));
        expect(mastery(w).level).toBe("Provisionally mastered");
      }

      // Exact unassisted active recall at +20 calendar days (day 31) -> Retained
      const day20 = createMasteredWord();
      day20.evidence.push(addEvidence(day20, { mode: "fill", context: "c-ret", day: 31 }));
      expect(mastery(day20).level).toBe("Retained");
      expect(mastery(day20).mastered).toBe(true);
    });

    it("requires a full new delayed chain to recover Mastered after failure, and a new +20d check for Retained", () => {
      const w = createMasteredWord();
      // Reach Retained at day 32
      w.evidence.push(addEvidence(w, { mode: "recall", context: "τραπέζι", day: 32 }));
      expect(mastery(w).level).toBe("Retained");

      // Single mistake preserves Retained; repeated misses at day 33 & 34 demote to Consolidating
      w.evidence.push(
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          day: 33,
          correct: false,
          exact: false,
        }),
      );
      expect(mastery(w).mastered).toBe(true);

      w.evidence.push(
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          day: 34,
          correct: false,
          exact: false,
        }),
      );
      expect(mastery(w).level).toBe("Consolidating");
      expect(mastery(w).mastered).toBe(false);

      // A single success after failure (even +25 days later) does NOT recover Mastered or Retained
      const singleRetry = {
        ...w,
        evidence: [...w.evidence, addEvidence(w, { mode: "recall", context: "τραπέζι", day: 58 })],
      };
      expect(mastery(singleRetry).level).toBe("Consolidating");
      expect(mastery(singleRetry).mastered).toBe(false);

      // Completing a fresh 1-2 / 3-5 / 7-14d chain (days 35, 36, 39, 46) recovers Provisionally mastered
      w.evidence.push(
        addEvidence(w, { mode: "recall", context: "τραπέζι", day: 35 }),
        addEvidence(w, {
          mode: "fill",
          context: "Der ______ steht im Zimmer.",
          day: 36,
        }),
        addEvidence(w, {
          mode: "context",
          context: "Auf dem Tisch liegen zwei Bücher.",
          day: 39,
          newContext: false,
        }),
        addEvidence(w, {
          mode: "context",
          context: "Wir decken den Tisch für das Abendessen.",
          day: 46,
          newContext: false,
        }),
      );
      expect(mastery(w).failed).toBe(false);
      expect(mastery(w).mastered).toBe(true);
      expect(mastery(w).level).toBe("Provisionally mastered");

      // Needs +20 days from the NEW chainEnd (day 46 -> day 66) to become Retained again
      const tooSoon = {
        ...w,
        evidence: [...w.evidence, addEvidence(w, { mode: "recall", context: "τραπέζι", day: 65 })],
      };
      expect(mastery(tooSoon).level).toBe("Provisionally mastered");

      w.evidence.push(addEvidence(w, { mode: "recall", context: "τραπέζι", day: 66 }));
      expect(mastery(w).level).toBe("Retained");
    });
  });

  describe("Ledger ordering & previously_known isolation", () => {
    it("produces identical transition results regardless of ledger entry order", () => {
      const ordered = createMasteredWord();
      ordered.evidence.push(addEvidence(ordered, { mode: "recall", context: "τραπέζι", day: 31 }));

      const shuffled = {
        ...ordered,
        evidence: [...ordered.evidence].reverse(),
      };
      expect(mastery(shuffled)).toEqual(mastery(ordered));
      expect(mastery(shuffled).level).toBe("Retained");
    });

    it("tracks Evidence Ledger level normally while keeping previously_known out of WortWerk mastery counts", () => {
      const known = {
        ...createMasteredWord(),
        status: PREVIOUSLY_KNOWN_STATUS,
      };
      known.evidence.push(addEvidence(known, { mode: "recall", context: "τραπέζι", day: 35 }));

      expect(mastery(known).level).toBe("Retained");
      expect(isMasteredThroughWortwerk(known)).toBe(false);

      const stats = vocabProgressStats([known], BASE_TS + 35 * DAY);
      expect(stats.previouslyKnown).toBe(1);
      expect(stats.mastered).toBe(0);
      expect(stats.retained).toBe(0);
    });
  });

  describe("Full vocabulary corpus reachability & safe seed enrichment", () => {
    it("allows all seed words (including all B2 words) to reach Mastered and Retained using only real exercises and examples", () => {
      const words = (VOCAB_SEED as Record<string, unknown>[]).map(normalizeEntry);
      expect(words.length).toBeGreaterThanOrEqual(572);
      const b2Words = words.filter(isB2Word);
      expect(b2Words.length).toBeGreaterThanOrEqual(146);

      for (const w of words) {
        expect(hasFillExercise(w), `Missing Fill exercise for ${w.word}`).toBe(true);
        const ctxs = findAllContextExamples(w);
        const recallPrompt =
          (w.meaning?.greek || []).join(", ") || (w.meaning?.english || []).join(", ") || w.word;

        if (ctxs.length >= 2) {
          const simulated = {
            ...w,
            learning: { timesSeen: 0, timesCorrect: 0, confidence: 0, nextReview: 0 },
            evidence: [] as ReturnType<typeof makeEvidence>[],
          };
          simulated.evidence.push(
            addEvidence(simulated, {
              mode: "recall",
              context: recallPrompt,
              prompt: recallPrompt,
              day: 0,
              newContext: false,
            }),
            addEvidence(simulated, {
              mode: "fill",
              context: w.exercise.sentence,
              prompt: w.exercise.sentence,
              answer: w.exercise.answer,
              day: 1,
              newContext: false,
            }),
            addEvidence(simulated, {
              mode: "context",
              context: ctxs[0]!.context,
              prompt: ctxs[0]!.sentence,
              answer: ctxs[0]!.answer,
              day: 4,
              newContext: true,
            }),
          );
          expect(mastery(simulated).level, `${w.word} failed to reach Consolidating`).toBe(
            "Consolidating",
          );

          simulated.evidence.push(
            addEvidence(simulated, {
              mode: "context",
              context: ctxs[1]!.context,
              prompt: ctxs[1]!.sentence,
              answer: ctxs[1]!.answer,
              day: 11,
              newContext: true,
            }),
          );
          expect(mastery(simulated).level, `${w.word} failed to reach Mastered`).toBe(
            "Provisionally mastered",
          );
          expect(mastery(simulated).mastered, `${w.word} mastered flag false`).toBe(true);

          simulated.evidence.push(
            addEvidence(simulated, {
              mode: "recall",
              context: recallPrompt,
              prompt: recallPrompt,
              day: 31,
              newContext: false,
            }),
          );
          expect(mastery(simulated).level, `${w.word} failed to reach Retained`).toBe("Retained");
        } else {
          let simulated = {
            ...w,
            learning: { timesSeen: 0, timesCorrect: 0, confidence: 0, nextReview: 0 },
            evidence: [] as ReturnType<typeof makeEvidence>[],
          };
          simulated = applyAnswer(simulated, true, 1, {
            id: `triad-fc-${w.id}`,
            mode: "flashcard",
            selfRating: "Gut",
            prompt: w.word,
            answer: "Gut",
            sessionId: "s0",
            timestamp: BASE_TS,
          });
          simulated = applyAnswer(simulated, true, 1, {
            id: `triad-mc-${w.id}`,
            mode: "mc",
            exact: true,
            prompt: w.word,
            answer: recallPrompt,
            sessionId: "s0",
            timestamp: BASE_TS + 1000,
          });
          simulated = applyAnswer(simulated, true, 1, {
            id: `triad-fill-${w.id}`,
            mode: "fill",
            exact: true,
            articleCorrect: true,
            prompt: w.exercise.sentence,
            answer: w.exercise.answer,
            sessionId: "s0",
            timestamp: BASE_TS + 2000,
          });
          expect(mastery(simulated).level, `${w.word} failed to reach Consolidating on Day 0`).toBe(
            "Consolidating",
          );
          expect(mastery(simulated).mastered, `${w.word} must not master in same session`).toBe(false);

          const day3 = BASE_TS + 3 * DAY;
          simulated = applyAnswer(simulated, true, 1, {
            id: `triad-r3-${w.id}`,
            mode: "recall",
            exact: true,
            articleCorrect: true,
            prompt: recallPrompt,
            answer: w.word,
            sessionId: "s3",
            timestamp: day3,
          });
          expect(mastery(simulated).mastered, `${w.word} failed to reach Mastered on Day 3`).toBe(true);
          expect(mastery(simulated).level).toBe("Provisionally mastered");

          const day24 = day3 + 21 * DAY;
          simulated = applyAnswer(simulated, true, 1, {
            id: `triad-r24-${w.id}`,
            mode: "recall",
            exact: true,
            articleCorrect: true,
            prompt: recallPrompt,
            answer: w.word,
            sessionId: "s24",
            timestamp: day24,
          });
          expect(mastery(simulated).level, `${w.word} failed to reach Retained`).toBe("Retained");
        }
      }
    });

    it("safely merges new seed examples and normalized blanks into stored words without touching user progress", () => {
      const stored = normalizeEntry({
        word: "die Annahme",
        type: "Nomen",
        meaning: { greek: ["η υπόθεση"] },
        examples: [
          { de: "Seine Annahme war falsch.", el: "Η υπόθεσή του ήταν λάθος." },
          { de: "Mein eigenes Beispiel mit Annahme.", el: "Δικό μου παράδειγμα." },
        ],
        exercise: { sentence: "Ohne Beweise bleibt das nur eine ____.", answer: "Annahme" },
        learning: { timesSeen: 7, timesCorrect: 5, confidence: 3, nextReview: BASE_TS + 5 * DAY },
        fav: true,
        status: PREVIOUSLY_KNOWN_STATUS,
      });
      stored.evidence = [addEvidence(stored, { mode: "recall", context: "η υπόθεση", day: 0 })];

      const seed = normalizeEntry({
        word: "die Annahme",
        type: "Nomen",
        meaning: { greek: ["η υπόθεση"] },
        examples: [
          { de: "Seine Annahme war falsch.", el: "Η υπόθεσή του ήταν λάθος." },
          {
            de: "Diese Annahme muss erst geprüft werden.",
            el: "Αυτή η υπόθεση πρέπει πρώτα να ελεγχθεί.",
          },
        ],
        exercise: { sentence: "Ohne Beweise bleibt das nur eine ______.", answer: "Annahme" },
      });

      const merged = mergeSeedEnrichments(stored, seed);
      expect(merged.examples).toHaveLength(3);
      expect(merged.examples[1]?.de).toBe("Mein eigenes Beispiel mit Annahme.");
      expect(merged.examples[2]?.de).toBe("Diese Annahme muss erst geprüft werden.");
      expect(merged.exercise.sentence).toBe("Ohne Beweise bleibt das nur eine ______.");
      expect(merged.learning).toEqual(stored.learning);
      expect(merged.evidence).toEqual(stored.evidence);
      expect(merged.fav).toBe(true);
      expect(merged.status).toBe(PREVIOUSLY_KNOWN_STATUS);
    });
  });

  describe("Mastery-aligned nextReview scheduling & review queue priority", () => {
    it("guides a word seamlessly through 3d -> 7d (Day 10) -> 21d -> 30d without skipping windows even with multiple same-day answers", () => {
      const w = createNoun({
        examples: [
          {
            de: "Auf dem Tisch liegen zwei Bücher.",
            el: "Πάνω στο τραπέζι βρίσκονται δύο βιβλία.",
          },
          {
            de: "Wir decken den Tisch für das Abendessen.",
            el: "Στρώνουμε το τραπέζι για το δείπνο.",
          },
        ],
      });

      // Day 0: MC + Recall + Fill (without flashcard) on the same day -> Level 1 (Consolidating) -> schedules +3d!
      let currentTs = BASE_TS;
      w.evidence.push(
        addEvidence(w, {
          mode: "mc",
          context: "der Tisch",
          timestamp: currentTs + 1000,
          sessionId: "d0",
        }),
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          timestamp: currentTs + 2000,
          newContext: false,
          sessionId: "d0",
        }),
        addEvidence(w, {
          mode: "fill",
          context: "Der ______ steht im Zimmer.",
          timestamp: currentTs + 3000,
          newContext: false,
          sessionId: "d0",
        }),
      );
      expect(mastery(w).level).toBe("Consolidating");
      const next1 = computeAlignedNextReview(w, true, 15 * DAY, currentTs + 3000);
      expect(calendarDayDiff(currentTs, next1)).toBe(3);

      // Day 3: In open-ended Step 1 window (>= 2d) -> answer Recall -> schedules +7 days (Day 10)
      currentTs = next1;
      expect(masteryScheduleState(w, currentTs)).toMatchObject({
        stage: "awaiting_step_1",
        inWindow: true,
        daysLeftInWindow: null,
      });
      w.evidence.push(
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          timestamp: currentTs,
          newContext: false,
          sessionId: "d3",
        }),
      );
      const next2 = computeAlignedNextReview(w, true, 15 * DAY, currentTs);
      expect(calendarDayDiff(currentTs, next2)).toBe(7);

      // Day 10: In open-ended Step 2 window (>= 5d) -> answer Context -> Provisionally mastered -> schedules +21 days (Day 31)
      currentTs = next2;
      expect(masteryScheduleState(w, currentTs)).toMatchObject({
        stage: "awaiting_step_2",
        inWindow: true,
        daysLeftInWindow: null,
      });
      w.evidence.push(
        addEvidence(w, {
          mode: "context",
          context: "Auf dem Tisch liegen zwei Bücher.",
          timestamp: currentTs,
          newContext: true,
          sessionId: "d10",
        }),
      );
      expect(mastery(w).level).toBe("Provisionally mastered");
      const next3 = computeAlignedNextReview(w, true, 10 * DAY, currentTs);
      expect(calendarDayDiff(currentTs, next3)).toBe(21);

      // Early review on Day 18 (8d after chainEnd) keeps target anchored to Day 31 (+13d remaining, NOT +21d!)
      const earlyTs = currentTs + 8 * DAY;
      const anchored = computeAlignedNextReview(w, true, 30 * DAY, earlyTs);
      expect(calendarDayDiff(earlyTs, anchored)).toBe(13);

      // Day 31 (>= 20d after chainEnd): retention_ready -> active recall -> Retained -> +30d maintenance
      currentTs = next3;
      expect(masteryScheduleState(w, currentTs)).toMatchObject({
        stage: "retention_ready",
        inWindow: true,
      });
      w.evidence.push(
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          timestamp: currentTs,
          newContext: false,
          sessionId: "d31",
        }),
      );
      expect(mastery(w).level).toBe("Retained");
      const next4 = computeAlignedNextReview(w, true, 30 * DAY, currentTs);
      expect(calendarDayDiff(currentTs, next4)).toBe(30);
    });

    it("tolerates a single mistake, schedules +1d recovery on repeated failure, and guides back to Mastered", () => {
      const w = createMasteredWord();
      const failTs1 = BASE_TS + 14 * DAY;
      w.evidence.push(
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          timestamp: failTs1,
          correct: false,
          exact: false,
          sessionId: "fail1",
        }),
      );
      expect(mastery(w).mastered).toBe(true);
      expect(mastery(w).failed).toBe(false);

      const failTs = BASE_TS + 15 * DAY;
      w.evidence.push(
        addEvidence(w, {
          mode: "recall",
          context: "τραπέζι",
          timestamp: failTs,
          correct: false,
          exact: false,
          sessionId: "fail2",
        }),
      );
      expect(mastery(w).failed).toBe(true);
      const retryTs = computeAlignedNextReview(w, false, 30 * DAY, failTs);
      expect(calendarDayDiff(failTs, retryTs)).toBe(1);

      // Follow the aligned schedule through a fresh 3d -> 7d chain after failure
      let ts = retryTs;
      const steps = [
        { mode: "recall" as const, context: "τραπέζι" },
        { mode: "fill" as const, context: "Der ______ steht im Zimmer." },
        { mode: "context" as const, context: "Auf dem Tisch liegen zwei Bücher." },
      ];
      for (let i = 0; i < steps.length; i++) {
        w.evidence.push(
          addEvidence(w, {
            mode: steps[i]!.mode,
            context: steps[i]!.context,
            timestamp: ts,
            newContext: false,
            sessionId: `rec-${i}`,
          }),
        );
        ts = computeAlignedNextReview(w, true, 30 * DAY, ts);
      }
      expect(mastery(w).failed).toBe(false);
      expect(mastery(w).mastered).toBe(true);
      expect(mastery(w).level).toBe("Provisionally mastered");
    });

    it("sorts due words by expiring mastery window urgency first, then retention-ready, then regular due words", () => {
      const nowTs = BASE_TS + 40 * DAY;

      // 1. Expiring today (day 5 of 2-5d window -> 0 days left)
      const expiringToday = createNoun({ word: "der Apfel" });
      expiringToday.evidence = [
        addEvidence(expiringToday, { mode: "recall", context: "μήλο", day: 35 }),
      ];

      // 2. Expiring in 2 days (day 3 of 2-5d window -> 2 days left)
      const expiringIn2d = createNoun({ word: "die Birne" });
      expiringIn2d.evidence = [
        addEvidence(expiringIn2d, { mode: "recall", context: "αχλάδι", day: 37 }),
      ];

      // 3. Ready for Retained (mastered 29 days ago)
      const retentionReady = createMasteredWord();
      retentionReady.word = "die Kirsche";

      // 4. Ordinary due word (no open delayed window)
      const ordinary = createNoun({ word: "die Traube" });

      const sorted = sortWordsByReviewPriority(
        [ordinary, retentionReady, expiringIn2d, expiringToday],
        nowTs,
        () => 0.5,
      );
      expect(sorted.map((w) => w.word)).toEqual([
        "der Apfel",
        "die Birne",
        "die Kirsche",
        "die Traube",
      ]);
    });

    it("assigns active recall games targeting missing criteria for in-window words while keeping all 5 games for others", () => {
      const nowTs = BASE_TS + 3 * DAY;

      // Word in 2-5d window with only Fill so far -> needs Recall first
      const needsRecall = createNoun({
        word: "das Buch",
        examples: [
          { de: "Das Buch liegt auf dem Tisch.", el: "Το βιβλίο είναι πάνω στο τραπέζι." },
          { de: "Ich lese gern ein gutes Buch.", el: "Μου αρέσει να διαβάζω ένα καλό βιβλίο." },
        ],
      });
      needsRecall.evidence = [
        addEvidence(needsRecall, {
          mode: "fill",
          context: "Der ______ steht im Zimmer.",
          day: 0,
        }),
      ];
      expect(preferredActiveGameForWord(needsRecall)).toBe("recall");

      // Word in 2-5d window with Recall already done -> needs sentence exercise (fill or context)
      const needsSentence = createNoun({
        word: "das Haus",
        examples: [
          { de: "Das Haus hat einen großen Garten.", el: "Το σπίτι έχει μεγάλο κήπο." },
          {
            de: "Unser Haus liegt in einer ruhigen Straße.",
            el: "Το σπίτι μας είναι σε ήσυχο δρόμο.",
          },
        ],
      });
      needsSentence.evidence = [addEvidence(needsSentence, { mode: "recall", context: "σπίτι", day: 0 })];
      expect(preferredActiveGameForWord(needsSentence)).toBe("fill");

      // In buildAllGamesQuestions with prioritizeMasteryWindows=true, in-window words never get flashcard/mc
      const regularPool = Array.from({ length: 8 }, (_, i) =>
        createNoun({
          word: `das Wort${i}`,
          examples: [
            { de: `Hier steht das Wort${i} im Satz.`, el: `Πρόταση ${i}.` },
            { de: `Ein zweites Beispiel mit Wort${i}.`, el: `Δεύτερο ${i}.` },
          ],
        }),
      );
      const questions = buildAllGamesQuestions([needsRecall, needsSentence, ...regularPool], {
        prioritizeMasteryWindows: true,
        nowTs,
        shuffleOrder: false,
        rng: () => 0.5,
      });
      expect(questions[0]?.type).toBe("recall");
      expect(questions[1]?.type).toBe("fill");
      const allTypes = new Set(questions.map((q) => q.type));
      expect(allTypes.has("flashcard")).toBe(true);
      expect(allTypes.has("mc")).toBe(true);
      expect(allTypes.has("context")).toBe(true);
    });
  });

  describe("3-step Triad Mastery (Flashcard Gut/Super + MC + Schreiben), 3d->14d->20d retention & failure weakening", () => {
    it("reaches Production on same-day Triad (never Mastery in same session) and locks in Provisionally mastered on a later day", () => {
      let w = createNoun({
        word: "die Voraussetzung",
        article: "die",
        meaning: { greek: ["η προϋπόθεση"], english: ["prerequisite"] },
      });

      // Flashcard "Nochmal" does NOT satisfy the flashcard step
      w = applyAnswer(w, false, 0, {
        id: "t-fc-no",
        mode: "flashcard",
        selfRating: "Nochmal",
        prompt: w.word,
        answer: "Nochmal",
        sessionId: "s1",
        timestamp: BASE_TS,
      });
      expect(mastery(w).triad.flashcard).toBe(false);
      expect(mastery(w).mastered).toBe(false);

      // Flashcard "Gut" satisfies flashcard step
      w = applyAnswer(w, true, 1, {
        id: "t-fc-gut",
        mode: "flashcard",
        selfRating: "Gut",
        prompt: w.word,
        answer: "Gut",
        sessionId: "s1",
        timestamp: BASE_TS + 1000,
      });
      expect(mastery(w).triad.flashcard).toBe(true);
      expect(mastery(w).mastered).toBe(false);

      // Correct Multiple Choice satisfies mc step
      w = applyAnswer(w, true, 1, {
        id: "t-mc",
        mode: "mc",
        exact: true,
        prompt: w.word,
        answer: "η προϋπόθεση",
        sessionId: "s1",
        timestamp: BASE_TS + 2000,
      });
      expect(mastery(w).triad.mc).toBe(true);
      expect(mastery(w).mastered).toBe(false);

      // Same-session Schreiben (fill) advances to Consolidating / Production, NEVER immediate long-term Mastery
      w = applyAnswer(w, true, 1, {
        id: "t-schreiben",
        mode: "fill",
        exact: true,
        articleCorrect: true,
        prompt: "Eine wichtige ______ für den Job.",
        answer: "Voraussetzung",
        sessionId: "s1",
        timestamp: BASE_TS + 3000,
      });
      const sameDayRep = mastery(w);
      expect(sameDayRep.mastered).toBe(false);
      expect(sameDayRep.level).toBe("Consolidating");
      expect(sameDayRep.triad).toMatchObject({ flashcard: true, mc: true, typed: true, weakened: false });
      expect(calendarDayDiff(BASE_TS + 3000, w.learning.nextReview)).toBeGreaterThanOrEqual(1);

      // Cross-day confirmation check locks in Provisionally mastered
      const day2 = BASE_TS + 2 * DAY;
      w = applyAnswer(w, true, 1, {
        id: "t-schreiben-day2",
        mode: "recall",
        exact: true,
        articleCorrect: true,
        prompt: "η προϋπόθεση",
        answer: "die Voraussetzung",
        sessionId: "s2",
        timestamp: day2,
      });
      const crossDayRep = mastery(w);
      expect(crossDayRep.mastered).toBe(true);
      expect(crossDayRep.level).toBe("Provisionally mastered");
      expect(calendarDayDiff(day2, w.learning.nextReview)).toBe(3);
    });

    it("protects Mastery on a single mistake, demotes only on repeated misses, and advances along adaptive checks", () => {
      let w = createNoun({
        word: "die Maßnahme",
        article: "die",
        meaning: { greek: ["το μέτρο"], english: ["measure"] },
      });

      // Day 0: Complete 3-step triad (Super + MC + Recall) -> awaits Day +3 check before Mastery
      w = applyAnswer(w, true, 2, {
        id: "m-fc",
        mode: "flashcard",
        selfRating: "Super",
        prompt: w.word,
        answer: "Super",
        sessionId: "d0",
        timestamp: BASE_TS,
      });
      w = applyAnswer(w, true, 1, {
        id: "m-mc",
        mode: "mc",
        exact: true,
        prompt: w.word,
        answer: "το μέτρο",
        sessionId: "d0",
        timestamp: BASE_TS + 1000,
      });
      w = applyAnswer(w, true, 1, {
        id: "m-write-0",
        mode: "recall",
        exact: true,
        articleCorrect: true,
        prompt: "το μέτρο",
        answer: "die Maßnahme",
        sessionId: "d0",
        timestamp: BASE_TS + 2000,
      });
      expect(mastery(w).mastered).toBe(false);
      expect(calendarDayDiff(BASE_TS + 2000, w.learning.nextReview)).toBe(3);

      // Day 3: Clean Schreiben check -> earns Provisionally mastered and schedules +3d retention check
      const day3 = BASE_TS + 3 * DAY;
      w = applyAnswer(w, true, 1, {
        id: "m-write-3",
        mode: "context",
        exact: true,
        articleCorrect: true,
        prompt: "Diese ______ hilft sofort.",
        answer: "Maßnahme",
        sessionId: "d3",
        timestamp: day3,
      });
      expect(mastery(w).mastered).toBe(true);
      expect(calendarDayDiff(day3, w.learning.nextReview)).toBe(3);

      // Day 24 (+21d after Day 3 Mastery): Clean Schreiben check -> Retained! Schedules +14d
      const day24 = day3 + 21 * DAY;
      w = applyAnswer(w, true, 1, {
        id: "m-write-24",
        mode: "recall",
        exact: true,
        articleCorrect: true,
        prompt: "το μέτρο",
        answer: "die Maßnahme",
        sessionId: "d24",
        timestamp: day24,
      });
      expect(mastery(w).level).toBe("Retained");

      // Day 44: Single Schreiben mistake -> keeps Mastery, gently drops confidence by 1, schedules +1d check
      const confidenceBeforeFail = w.learning.confidence;
      const day44 = day24 + 20 * DAY;
      w = applyAnswer(w, false, 0, {
        id: "m-fail-44",
        mode: "recall",
        exact: false,
        prompt: "το μέτρο",
        answer: "die Messung",
        sessionId: "d44",
        timestamp: day44,
      });
      expect(mastery(w).mastered).toBe(true);
      expect(mastery(w).triad.weakened).toBe(false);
      expect(w.learning.confidence).toBe(Math.max(2, confidenceBeforeFail - 1));
      expect(calendarDayDiff(day44, w.learning.nextReview)).toBe(1);

      // Day 45: Second consecutive mistake -> revokes Mastery, marks weakened, drops confidence by 2
      const confBeforeSecond = w.learning.confidence;
      const day45 = day44 + DAY;
      w = applyAnswer(w, false, 0, {
        id: "m-fail-45",
        mode: "recall",
        exact: false,
        prompt: "το μέτρο",
        answer: "die Messung",
        sessionId: "d45",
        timestamp: day45,
      });
      const weakenedRep = mastery(w);
      expect(weakenedRep.mastered).toBe(false);
      expect(weakenedRep.failed).toBe(true);
      expect(weakenedRep.triad.weakened).toBe(true);
      expect(w.learning.confidence).toBe(Math.max(0, confBeforeSecond - 2));
      expect(w.learning.nextReview).toBe(day45);

      // Day 46: Writing it cleanly again restores Mastery and schedules next check
      const day46 = day45 + DAY;
      w = applyAnswer(w, true, 1, {
        id: "m-recover-46",
        mode: "recall",
        exact: true,
        articleCorrect: true,
        prompt: "το μέτρο",
        answer: "die Maßnahme",
        sessionId: "d46",
        timestamp: day46,
      });
      const recoveredRep = mastery(w);
      expect(recoveredRep.mastered).toBe(true);
      expect(recoveredRep.triad.weakened).toBe(false);
      expect(calendarDayDiff(day46, w.learning.nextReview)).toBe(3);
    });
  });
});

import { describe, expect, it } from "vitest";
import { DAY, DEFAULT_META, STORAGE_KEYS, type Word } from "@/core";
import {
  ACQUIRED_STATUS,
  PREVIOUSLY_KNOWN_STATUS,
  applyAcquiredSelection,
  applyAnswer,
  applyFreshProgressReset,
  applyPreviouslyKnownSelection,
  isAcquired,
  isDue,
  isMasteredThroughWortwerk,
  isMasteredToday,
  isPreviouslyKnown,
  markAlreadyKnownAsAcquired,
  markWordAsAcquired,
  mastery,
  mergeWordProgress,
  toggleWordAcquired,
  unmarkWordAsAcquired,
  wordAcquisitionStatus,
  wordHistorySummary,
} from "@/modules/mastery-engine";
import {
  hydrateVocabCollection,
  normalizeEntry,
  parseImport,
  safeMerge,
} from "@/modules/vocabulary";
import { b2ProgressSummary, type B2DailyCollection, type B2VocabularySource } from "@/modules/b2-practice";
import { applyDailyBonus } from "@/modules/games-practice";
import {
  fullBackup,
  homeProgressSummary,
  restoreState,
  vocabProgressStats,
} from "@/modules/statistics";

describe("Mastery Engine — Repetition Recording, B2 Batches & Known / Acquired / Mastered Distinction", () => {
  it("records repetitions accurately across MC, Fill, Context, Recall, and Flashcard for newly imported B2 JSON words", () => {
    const rawJson = JSON.stringify([
      {
        word: "die Maßnahme",
        type: "Nomen",
        cefr: "B2",
        article: "die",
        plural: "die Maßnahmen",
        meaning: { greek: ["το μέτρο"], english: ["measure"] },
        examples: [
          { de: "Diese Maßnahme hilft allen.", el: "Αυτό το μέτρο βοηθάει όλους." },
        ],
        exercise: { sentence: "Die neue ______ ist wirksam.", answer: "Maßnahme" },
      },
    ]);

    const parsed = parseImport(rawJson);
    let w = parsed.vocab[0]!;
    const baseTs = Date.UTC(2026, 4, 1, 9, 0, 0);

    // 1. Flashcard exposure
    w = applyAnswer(w, true, 1, {
      mode: "flashcard",
      selfRating: "Gut",
      prompt: w.word,
      answer: "Gut",
      sessionId: "s-b2",
      timestamp: baseTs,
    });
    expect(w.learning.timesSeen).toBe(1);
    expect(w.learning.timesCorrect).toBe(1);
    expect(w.evidence).toHaveLength(1);

    // 2. Multiple choice pass
    w = applyAnswer(w, true, 1, {
      mode: "mc",
      exact: true,
      status: "exact",
      prompt: w.word,
      answer: "το μέτρο",
      sessionId: "s-b2",
      timestamp: baseTs + 1000,
    });
    expect(w.learning.timesSeen).toBe(2);
    expect(w.learning.timesCorrect).toBe(2);

    // 3. Fill-in-the-blank exact pass
    w = applyAnswer(w, true, 1, {
      mode: "fill",
      typed: true,
      exact: true,
      articleCorrect: true,
      status: "exact",
      prompt: w.exercise.sentence,
      answer: "Maßnahme",
      sessionId: "s-b2",
      timestamp: baseTs + 2000,
    });
    expect(w.learning.timesSeen).toBe(3);
    expect(w.learning.timesCorrect).toBe(3);
    expect(w.learning.typedCorrect).toBe(1);

    // 4. Recall exact pass with article
    w = applyAnswer(w, true, 1, {
      mode: "recall",
      typed: true,
      exact: true,
      articleCorrect: true,
      status: "exact",
      prompt: "το μέτρο",
      answer: "die Maßnahme",
      sessionId: "s-b2",
      timestamp: baseTs + 3000,
    });
    expect(w.learning.timesSeen).toBe(4);
    expect(w.learning.timesCorrect).toBe(4);
    expect(w.learning.typedCorrect).toBe(2);
    expect(w.learning.lastReviewed).toBe(baseTs + 3000);
    expect(isMasteredToday(w, baseTs + 4000)).toBe(true);

    // B2 summary sees all scored attempts & exact active recall passes
    const summary = b2ProgressSummary([w], baseTs + 4000);
    expect(summary.total).toBe(1);
    expect(summary.scoredAttempts).toBe(3); // mc + fill + recall
    expect(summary.activeRecallAttempts).toBe(2); // fill + recall
    expect(summary.activeRecallExact).toBe(2);
    expect(summary.evidenceAccuracy).toBe(100);
    expect(summary.activeRecallAccuracy).toBe(100);
  });

  it("cleanly separates Known (previously_known), Acquired (acquired), and Mastered without auto-granting Mastered", () => {
    const baseWord = normalizeEntry({
      id: "w-dist",
      word: "die Verantwortung",
      type: "Nomen",
      cefr: "B2",
      article: "die",
      meaning: { greek: ["η ευθύνη"], english: ["responsibility"] },
      learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
    });

    expect(wordAcquisitionStatus(baseWord)).toBe("new");

    // 1. Mark as Known (previously_known)
    const knownWord = applyPreviouslyKnownSelection([baseWord], ["w-dist"])[0]!;
    expect(isPreviouslyKnown(knownWord)).toBe(true);
    expect(isAcquired(knownWord)).toBe(false);
    expect(knownWord.status).toBe(PREVIOUSLY_KNOWN_STATUS);
    expect(wordAcquisitionStatus(knownWord)).toBe("previously_known");
    expect(mastery(knownWord).mastered).toBe(false);
    expect(isMasteredThroughWortwerk(knownWord)).toBe(false);

    // 2. Mark an already-known word as Acquired ("I already know this word") — MUST NOT grant Mastered
    const acquiredWord = markAlreadyKnownAsAcquired(knownWord);
    expect(isAcquired(acquiredWord)).toBe(true);
    expect(isPreviouslyKnown(acquiredWord)).toBe(false);
    expect(acquiredWord.status).toBe(ACQUIRED_STATUS);
    expect(wordAcquisitionStatus(acquiredWord)).toBe("acquired");
    expect(mastery(acquiredWord).mastered).toBe(false);
    expect(isMasteredThroughWortwerk(acquiredWord)).toBe(false);
    expect(isDue(acquiredWord)).toBe(false);

    // Toggle & batch selection work cleanly without touching evidence
    const toggledOff = toggleWordAcquired(acquiredWord);
    expect(isAcquired(toggledOff)).toBe(false);
    expect(wordAcquisitionStatus(toggledOff)).toBe("new");
    const batchApplied = applyAcquiredSelection([baseWord], ["w-dist"])[0]!;
    expect(isAcquired(batchApplied)).toBe(true);
    expect(unmarkWordAsAcquired(batchApplied).status).toBeUndefined();

    // 3. Transition Acquired -> Mastered -> Retained ONLY through real WortWerk evidence
    const t0 = Date.UTC(2026, 2, 1, 10, 0, 0);
    let earnedWord: Word = { ...acquiredWord };
    const steps = [
      { dayOffset: 0, mode: "recall", prompt: "η ευθύνη", context: "η ευθύνη", newContext: false },
      { dayOffset: 1, mode: "fill", prompt: "Er trägt die ______.", context: "Er trägt die Verantwortung.", newContext: false },
      { dayOffset: 5, mode: "context", prompt: "Sie übernimmt viel ______.", context: "Sie übernimmt viel Verantwortung.", newContext: true },
      { dayOffset: 13, mode: "recall", prompt: "responsibility", context: "responsibility", newContext: false },
    ];
    for (const s of steps) {
      earnedWord = applyAnswer(earnedWord, true, 1, {
        mode: s.mode,
        typed: true,
        exact: true,
        articleCorrect: true,
        prompt: s.prompt,
        context: s.context,
        contextId: `${s.mode}:${s.context}`,
        answer: "die Verantwortung",
        newContext: s.newContext,
        sessionId: `sess-${s.dayOffset}`,
        timestamp: t0 + s.dayOffset * DAY,
      });
    }
    expect(mastery(earnedWord).mastered).toBe(true);
    expect(isMasteredThroughWortwerk(earnedWord)).toBe(true);
    expect(wordAcquisitionStatus(earnedWord)).toBe("mastered");

    // +20d active recall promotes Mastered -> Retained
    earnedWord = applyAnswer(earnedWord, true, 1, {
      mode: "recall",
      typed: true,
      exact: true,
      articleCorrect: true,
      prompt: "η ευθύνη",
      context: "η ευθύνη",
      contextId: "recall:η ευθύνη",
      answer: "die Verantwortung",
      sessionId: "sess-34",
      timestamp: t0 + 34 * DAY,
    });
    expect(wordAcquisitionStatus(earnedWord)).toBe("retained");

    // Single mistake preserves Mastered; repeated delayed active-recall failure demotes back to acquired
    const softMiss = applyAnswer(earnedWord, false, 0, {
      mode: "recall",
      typed: true,
      exact: false,
      articleCorrect: false,
      prompt: "η ευθύνη",
      context: "η ευθύνη",
      contextId: "recall:η ευθύνη",
      answer: "der Tisch",
      sessionId: "sess-35",
      timestamp: t0 + 35 * DAY,
    });
    expect(mastery(softMiss).mastered).toBe(true);

    const demoted = applyAnswer(softMiss, false, 0, {
      mode: "recall",
      typed: true,
      exact: false,
      articleCorrect: false,
      prompt: "η ευθύνη",
      context: "η ευθύνη",
      contextId: "recall:η ευθύνη",
      answer: "der Stuhl",
      sessionId: "sess-36",
      timestamp: t0 + 36 * DAY,
    });
    expect(mastery(demoted).mastered).toBe(false);
    expect(wordAcquisitionStatus(demoted)).toBe("acquired");
  });

  it("preserves repeated correct and wrong attempts, prevents double-recording, handles numeric/string IDs, and separates history from evaluation", () => {
    // Numeric ID in incoming JSON normalizes to stable string ID and works with batch selectors
    let word = normalizeEntry({
      id: 42 as unknown as string,
      word: "der Zusammenhang",
      type: "Nomen",
      cefr: "B2",
      article: "der",
      meaning: { greek: ["η συνάφεια"], english: ["context"] },
      exercise: { sentence: "Im ______ wird alles klar.", answer: "Zusammenhang" },
      learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
    });
    expect(word.id).toBe("42");

    // Batch selectors match both numeric and string IDs cleanly
    const legacyNumericWord: Word = { ...word, id: 42 };
    expect(isAcquired(applyAcquiredSelection([legacyNumericWord], ["42"])[0]!)).toBe(true);
    expect(isPreviouslyKnown(applyPreviouslyKnownSelection([legacyNumericWord], ["42"])[0]!)).toBe(true);

    const t0 = Date.UTC(2026, 4, 10, 10, 0, 0);

    // Attempt 1: wrong MC
    word = applyAnswer(word, false, 0, {
      id: "sess1:q:0",
      mode: "mc",
      exact: false,
      status: "wrong",
      prompt: word.word,
      answer: "λάθος",
      sessionId: "sess1",
      timestamp: t0,
    });
    // Attempt 1 duplicate call with same id -> MUST BE IGNORED (no double recording)
    word = applyAnswer(word, false, 0, {
      id: "sess1:q:0",
      mode: "mc",
      exact: false,
      status: "wrong",
      prompt: word.word,
      answer: "λάθος",
      sessionId: "sess1",
      timestamp: t0 + 50,
    });
    expect(word.evidence).toHaveLength(1);
    expect(word.learning.timesSeen).toBe(1);
    expect(word.learning.timesCorrect).toBe(0);

    // Attempt 2: correct MC (same prompt repeated)
    word = applyAnswer(word, true, 1, {
      id: "sess1:q:1",
      mode: "mc",
      exact: true,
      status: "exact",
      prompt: word.word,
      answer: "η συνάφεια",
      sessionId: "sess1",
      timestamp: t0 + 1000,
    });

    // Attempt 3: neutral synonym (recorded in evidence, does NOT inflate timesSeen/timesCorrect)
    word = applyAnswer(word, false, 0, {
      id: "sess1:q:2",
      mode: "recall",
      status: "synonym",
      prompt: "η συνάφεια",
      answer: "der Kontext",
      sessionId: "sess1",
      timestamp: t0 + 2000,
    });
    expect(word.learning.timesSeen).toBe(2);
    expect(word.learning.timesCorrect).toBe(1);

    // Attempt 4: wrong typed Recall
    word = applyAnswer(word, false, 0, {
      id: "sess1:q:3",
      mode: "recall",
      exact: false,
      status: "wrong",
      prompt: "η συνάφεια",
      answer: "die Zusammenhang",
      articleCorrect: false,
      sessionId: "sess1",
      timestamp: t0 + 3000,
    });

    // Attempt 5 & 6: two repeated exact Recall passes on the same prompt
    word = applyAnswer(word, true, 1, {
      id: "sess1:q:4",
      mode: "recall",
      exact: true,
      status: "exact",
      prompt: "η συνάφεια",
      answer: "der Zusammenhang",
      articleCorrect: true,
      sessionId: "sess1",
      timestamp: t0 + 4000,
    });
    word = applyAnswer(word, true, 1, {
      id: "sess1:q:5",
      mode: "recall",
      exact: true,
      status: "exact",
      prompt: "η συνάφεια",
      answer: "der Zusammenhang",
      articleCorrect: true,
      sessionId: "sess1",
      timestamp: t0 + 5000,
    });

    // Attempt 7: flashcard exposure
    word = applyAnswer(word, true, 1, {
      id: "sess1:q:6",
      mode: "flashcard",
      selfRating: "Gut",
      prompt: word.word,
      answer: "Gut",
      sessionId: "sess1",
      timestamp: t0 + 6000,
    });

    // Every single attempt preserved in evidence (7 entries including 1 neutral synonym)
    expect(word.evidence).toHaveLength(7);
    expect(word.evidence.every((e: { wordId: string }) => e.wordId === "42")).toBe(true);
    expect(word.learning.timesSeen).toBe(6); // 6 non-neutral attempts
    expect(word.learning.timesCorrect).toBe(4); // mc + 2 recall + flashcard Gut
    expect(word.learning.typedSeen).toBe(3); // 3 non-neutral recall attempts
    expect(word.learning.typedCorrect).toBe(2);
    expect(word.learning.lastReviewed).toBe(t0 + 6000);

    // Clean separation in wordHistorySummary: history vs Mastery evaluation
    const hist = wordHistorySummary(word);
    expect(hist.totalAttempts).toBe(6);
    expect(hist.recordedAttempts).toBe(6);
    expect(hist.scoredAttempts).toBe(5); // 2 mc + 3 recall (flashcard & synonym excluded from graded)
    expect(hist.correctAnswers).toBe(3); // 1 mc + 2 recall
    expect(hist.distinctEncounters).toBe(2); // "der Zusammenhang" + "η συνάφεια"
    expect(hist.activeContexts).toBe(1); // only 1 unique active context
    expect(hist.successfulUses).toBe(1); // 1 unique mode:context active success
    expect(hist.totalSuccessfulUses).toBe(2); // 2 total exact active recall successes
    expect(hist.knowledgeState).toBe("learning"); // Same-session triad does NOT grant long-term Mastery without cross-day verification
    expect(hist.lastReviewed).toBe(t0 + 6000);

    // Lossless mergeWordProgress never drops previously recorded attempts even if nextWord is stale
    const staleSnapshot: Word = {
      ...word,
      evidence: word.evidence.slice(0, 2),
      learning: { ...word.learning, timesSeen: 2, timesCorrect: 1, lastReviewed: t0 + 1000 },
    };
    const merged = mergeWordProgress(word, staleSnapshot);
    expect(merged.evidence).toHaveLength(7);
    expect(merged.learning.timesSeen).toBe(6);
    expect(merged.learning.lastReviewed).toBe(t0 + 6000);

    // Legacy word without evidence preserves legacy counters in wordHistorySummary
    const legacy = normalizeEntry({
      id: "legacy-1",
      word: "das Ergebnis",
      type: "Nomen",
      meaning: { greek: ["το αποτέλεσμα"] },
      learning: { confidence: 2, timesSeen: 9, timesCorrect: 7, nextReview: 0, lastReviewed: t0 },
    });
    const legacyHist = wordHistorySummary(legacy);
    expect(legacyHist.totalAttempts).toBe(9);
    expect(legacyHist.correctAnswers).toBe(7);
    expect(legacyHist.recordedAttempts).toBe(0);
    expect(legacyHist.successfulUses).toBe(0);
    expect(legacyHist.knowledgeState).toBe("learning");
    expect(legacyHist.lastReviewed).toBe(t0);
  });

  it("persists repetition history and states across localStorage reload and updates statistics accurately", () => {
    const t0 = Date.UTC(2026, 4, 15, 11, 0, 0);
    let activeB2 = normalizeEntry({
      id: "b2-active",
      word: "die Auswirkung",
      type: "Nomen",
      cefr: "B2",
      article: "die",
      meaning: { greek: ["η επίπτωση"] },
      exercise: { sentence: "Die ______ war enorm.", answer: "Auswirkung" },
      learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
    });
    activeB2 = applyAnswer(activeB2, true, 1, {
      id: "p1",
      mode: "mc",
      exact: true,
      prompt: activeB2.word,
      answer: "η επίπτωση",
      sessionId: "s1",
      timestamp: t0,
    });
    activeB2 = applyAnswer(activeB2, false, 0, {
      id: "p2",
      mode: "fill",
      exact: false,
      prompt: activeB2.exercise.sentence,
      answer: "Wirkung",
      sessionId: "s1",
      timestamp: t0 + 1000,
    });
    activeB2 = applyAnswer(activeB2, true, 1, {
      id: "p3",
      mode: "fill",
      exact: true,
      articleCorrect: true,
      prompt: activeB2.exercise.sentence,
      answer: "Auswirkung",
      sessionId: "s1",
      timestamp: t0 + 2000,
    });

    const knownB2 = applyPreviouslyKnownSelection(
      [
        normalizeEntry({
          id: "b2-known",
          word: "der Vorteil",
          type: "Nomen",
          cefr: "B2",
          article: "der",
          meaning: { greek: ["το πλεονέκτημα"] },
        }),
      ],
      ["b2-known"],
    )[0]!;

    const acquiredB2 = markWordAsAcquired(
      normalizeEntry({
        id: "b2-acq",
        word: "die Bedingung",
        type: "Nomen",
        cefr: "B2",
        article: "die",
        meaning: { greek: ["η προϋπόθεση"] },
      }),
    );

    const vocab = [activeB2, knownB2, acquiredB2];

    // Simulate localStorage save + full reload via hydrateVocabCollection
    localStorage.setItem(STORAGE_KEYS.VOCAB_LIST, JSON.stringify(vocab));
    const reloadedRaw = JSON.parse(localStorage.getItem(STORAGE_KEYS.VOCAB_LIST) || "[]") as Word[];
    const hydrated = hydrateVocabCollection(reloadedRaw, [], []);

    const reloadedActive = hydrated.vocab.find((w) => w.id === "b2-active")!;
    const reloadedKnown = hydrated.vocab.find((w) => w.id === "b2-known")!;
    const reloadedAcq = hydrated.vocab.find((w) => w.id === "b2-acq")!;

    expect(reloadedActive.evidence).toHaveLength(3);
    expect(reloadedActive.learning.timesSeen).toBe(3);
    expect(reloadedActive.learning.timesCorrect).toBe(2);
    expect(reloadedActive.learning.lastReviewed).toBe(t0 + 2000);
    expect(wordAcquisitionStatus(reloadedKnown)).toBe("previously_known");
    expect(wordAcquisitionStatus(reloadedAcq)).toBe("acquired");

    // Statistics clearly separate Known, Acquired, Learning, and Mastered without miscounting Acquired as New/Due/Mastered
    const stats = vocabProgressStats(hydrated.vocab, t0 + 5000);
    expect(stats.total).toBe(3);
    expect(stats.previouslyKnown).toBe(1);
    expect(stats.acquired).toBe(1);
    expect(stats.learning).toBe(1);
    expect(stats.newCount).toBe(0);
    expect(stats.mastered).toBe(0);
    expect(stats.overallScored).toBe(3);
    expect(stats.overallCorrect).toBe(2);
    expect(stats.overallAccuracy).toBe(67);

    const b2 = b2ProgressSummary(hydrated.vocab, t0 + 5000);
    expect(b2.total).toBe(3);
    expect(b2.previouslyKnown).toBe(1);
    expect(b2.acquired).toBe(1);
    expect(b2.learning).toBe(1);
    expect(b2.mastered).toBe(0);
    expect(b2.scoredAttempts).toBe(3);

    const home = homeProgressSummary(hydrated.vocab, { ...DEFAULT_META }, t0 + 5000);
    expect(home.daily.wordsPracticed).toBe(1);
    expect(home.daily.attempts).toBe(3);
    expect(home.daily.scored).toBe(3);
    expect(home.daily.correct).toBe(2);

    // safeMerge reconciles evidence & counters cleanly without duplicates
    const mergedBackup = safeMerge(
      { ...reloadedActive, learning: { ...reloadedActive.learning, timesSeen: 1 } },
      reloadedActive,
      true,
    );
    expect(mergedBackup.evidence).toHaveLength(3);
    expect(mergedBackup.learning.timesSeen).toBe(3);
    expect(mergedBackup.learning.lastReviewed).toBe(t0 + 2000);
  });

  it("preserves 100% of rich vocabulary fields (etymology, morphology, families, meanings, examples, synonyms, antonyms) across normalize, hydrate, backup, and restore", () => {
    const richWord: Word = {
      id: "w-rich-1",
      word: "die Entwicklung",
      type: "Nomen",
      cefr: "B2",
      article: "die",
      plural: "die Entwicklungen",
      meaning: { greek: ["η ανάπτυξη", "η εξέλιξη"], english: ["development", "evolution"] },
      usage: "με auf + Akk. ή in + Dat.",
      usageEn: "used with in + Dat.",
      etymology: "Από το ent- + wickeln (ξετυλίγω).",
      etymologyEn: "From ent- + wickeln (to unwrap/unfold).",
      memoryHook: "Ξετυλίγεις ένα ρολό → εξέλιξη.",
      memoryHookEn: "Unwrapping a scroll reveals development.",
      funFact: "Συγγενεύει με το entwickeln.",
      funFactEn: "Related to entwickeln.",
      forms: { genitive: "der Entwicklung", plural: "die Entwicklungen" },
      stem: "wickel",
      prefixFamily: [{ word: "entwickeln", meaning: "αναπτύσσω", meaningEn: "to develop" }],
      family: {
        root: "wickeln",
        verbs: [{ word: "entwickeln", meaning: "αναπτύσσω" }],
        nouns: [{ word: "die Entwicklung", meaning: "η ανάπτυξη" }],
        adjectives: [{ word: "entwicklungsfähig", meaning: "επιδεκτικός ανάπτυξης" }],
      },
      examples: [
        {
          de: "Die technische Entwicklung schreitet schnell voran.",
          el: "Η τεχνική εξέλιξη προχωρά γρήγορα.",
          en: "Technical development advances rapidly.",
        },
      ],
      synonyms: ["der Fortschritt", "der Werdegang"],
      antonyms: ["der Rückschritt", "der Stillstand"],
      exercise: { sentence: "Die ______ war beeindruckend.", answer: "Entwicklung" },
      tags: ["B2", "Arbeit", "Technik"],
      learning: { confidence: 2, timesSeen: 4, timesCorrect: 3, nextReview: 0 },
      evidence: [],
    };

    const normalized = normalizeEntry(richWord);
    const hydrated = hydrateVocabCollection([normalized], [], []);
    const backup = fullBackup(hydrated.vocab, { ...DEFAULT_META, xp: 100 });
    const parsed = parseImport(JSON.stringify(backup));
    const restored = restoreState(
      { vocab: [], meta: { ...DEFAULT_META }, extras: {}, stateExtras: {} },
      parsed,
    );

    const out = restored.vocab[0]!;
    expect(out.etymology).toBe(richWord.etymology);
    expect(out.etymologyEn).toBe(richWord.etymologyEn);
    expect(out.forms).toEqual(richWord.forms);
    expect(out.stem).toBe(richWord.stem);
    expect(out.prefixFamily).toEqual(richWord.prefixFamily);
    expect(out.family).toEqual(richWord.family);
    expect(out.meaning).toEqual(richWord.meaning);
    expect(out.examples).toEqual(richWord.examples);
    expect(out.synonyms).toEqual(richWord.synonyms);
    expect(out.antonyms).toEqual(richWord.antonyms);
    expect(out.usage).toBe(richWord.usage);
    expect(out.usageEn).toBe(richWord.usageEn);
    expect(out.memoryHook).toBe(richWord.memoryHook);
    expect(out.memoryHookEn).toBe(richWord.memoryHookEn);
    expect(out.funFact).toBe(richWord.funFact);
    expect(out.funFactEn).toBe(richWord.funFactEn);
    expect(out.plural).toBe(richWord.plural);
    expect(out.article).toBe(richWord.article);
    expect(out.tags).toEqual(richWord.tags);
    expect(out.exercise).toEqual(richWord.exercise);
  });

  it("supports modular daily bonus, fresh progress reset, and future B2 collection contracts", () => {
    const ts = Date.UTC(2026, 4, 2, 12, 0, 0);
    const nextMeta = applyDailyBonus({ ...DEFAULT_META }, ts);
    expect(nextMeta.dailyBonus?.extra).toBe(10);

    const w = normalizeEntry({ id: "r1", word: "das Ziel", type: "Nomen", meaning: { greek: ["ο στόχος"] } });
    const reset = applyFreshProgressReset([{ ...w, evidence: [{ id: "e1" }] }], { ...DEFAULT_META, xp: 500, deletedKeys: ["old"] });
    expect(reset.vocab[0]?.evidence).toBeUndefined();
    expect(reset.vocab[0]?.learning.timesSeen).toBe(0);
    expect(reset.meta.xp).toBe(0);
    expect(reset.meta.deletedKeys).toEqual(["old"]);

    // Type-level verification of future B2 collection & GitHub source contracts
    const source: B2VocabularySource = {
      id: "github-b2-main",
      kind: "github-remote",
      label: "Central B2 Vocabulary",
      url: "https://raw.githubusercontent.com/org/repo/main/b2-vocabulary.json",
    };
    const collection: B2DailyCollection = {
      id: "b2-col-2026-05-02",
      title: "Tag 1 — Beruf & Alltag",
      date: "2026-05-02",
      wordIds: ["w-1"],
      sourceId: source.id,
      createdAt: ts,
    };
    expect(collection.sourceId).toBe("github-b2-main");
  });

  it("computes the 6 explicit per-word mastery stages and 6 diagnostic dimensions accurately from evidence", async () => {
    const {
      getWordMasteryStage,
      computeSixStageBreakdown,
      computeDiagnosticDimensions,
    } = await import("@/modules/mastery-engine");

    const baseTs = Date.UTC(2026, 5, 1, 10, 0, 0);
    const makeSample = (id: string, word = "die Entscheidung", article = "die") =>
      normalizeEntry({
        id,
        word,
        type: "Nomen",
        cefr: "B2",
        article,
        meaning: { greek: ["η απόφαση"], english: ["decision"] },
        exercise: { sentence: "Das war eine schwere ______.", answer: "Entscheidung" },
      });

    const wNew = makeSample("st-1", "die Aufgabe");
    expect(getWordMasteryStage(wNew)).toBe("new");

    let wIntro = makeSample("st-2", "die Bedingung");
    wIntro = applyAnswer(wIntro, true, 1, {
      mode: "flashcard",
      selfRating: "moderate",
      prompt: wIntro.word,
      answer: "moderate",
      sessionId: "s1",
      timestamp: baseTs,
    });
    expect(getWordMasteryStage(wIntro)).toBe("introduced");

    let wRecog = makeSample("st-3", "die Chance");
    wRecog = applyAnswer(wRecog, true, 1, {
      mode: "mc",
      exact: true,
      prompt: wRecog.word,
      answer: "η ευκαιρία",
      sessionId: "s1",
      timestamp: baseTs,
    });
    expect(getWordMasteryStage(wRecog)).toBe("recognition");

    let wRecall = makeSample("st-4", "die Dauer");
    wRecall = applyAnswer(wRecall, true, 1, {
      mode: "recall",
      typed: true,
      exact: true,
      articleCorrect: true,
      prompt: "η διάρκεια",
      answer: "die Dauer",
      sessionId: "s1",
      timestamp: baseTs,
    });
    expect(getWordMasteryStage(wRecall)).toBe("recall");

    let wProd = makeSample("st-5", "der Erfolg", "der");
    wProd = applyAnswer(wProd, true, 1, {
      mode: "fill",
      typed: true,
      exact: true,
      articleCorrect: true,
      prompt: "Der ______ war groß.",
      answer: "Erfolg",
      sessionId: "s1",
      timestamp: baseTs,
    });
    expect(getWordMasteryStage(wProd)).toBe("production");

    let wMastered = makeSample("st-6", "die Freiheit");
    wMastered = applyAnswer(wMastered, true, 1, {
      mode: "flashcard",
      selfRating: "well",
      prompt: wMastered.word,
      answer: "well",
      sessionId: "s1",
      timestamp: baseTs,
    });
    wMastered = applyAnswer(wMastered, true, 1, {
      mode: "mc",
      exact: true,
      prompt: wMastered.word,
      answer: "η ελευθερία",
      sessionId: "s1",
      timestamp: baseTs + 1000,
    });
    wMastered = applyAnswer(wMastered, false, 0, {
      mode: "recall",
      typed: true,
      exact: false,
      status: "article",
      articleCorrect: false,
      prompt: "η ελευθερία",
      answer: "der Freiheit",
      sessionId: "s1",
      timestamp: baseTs + 2000,
    });
    wMastered = applyAnswer(wMastered, true, 1, {
      mode: "context",
      typed: true,
      exact: true,
      articleCorrect: true,
      newContext: true,
      prompt: "Sie genießen ihre ______.",
      answer: "Freiheit",
      sessionId: "s1",
      timestamp: baseTs + 3000,
    });
    // Same-day triad stays at "production", NOT mastered
    expect(getWordMasteryStage(wMastered)).toBe("production");
    expect(mastery(wMastered).mastered).toBe(false);

    // Cross-day clean recall upgrades to "mastered"
    wMastered = applyAnswer(wMastered, true, 1, {
      mode: "recall",
      typed: true,
      exact: true,
      articleCorrect: true,
      prompt: "η ελευθερία",
      answer: "die Freiheit",
      sessionId: "s2",
      timestamp: baseTs + 2 * DAY,
    });
    expect(getWordMasteryStage(wMastered)).toBe("mastered");

    const wKnown = applyPreviouslyKnownSelection([makeSample("st-7", "das Haus", "das")], ["st-7"])[0]!;
    const breakdown = computeSixStageBreakdown([
      wNew,
      wIntro,
      wRecog,
      wRecall,
      wProd,
      wMastered,
      wKnown,
    ]);
    expect(breakdown).toEqual({
      new: 1,
      introduced: 1,
      recognition: 1,
      recall: 1,
      production: 1,
      mastered: 1,
      knownExternal: 1,
      total: 7,
    });

    const diag = computeDiagnosticDimensions([wRecog, wRecall, wProd, wMastered]);
    expect(diag.meaningRecognition).toEqual({ key: "meaningRecognition", attempts: 2, correct: 2, accuracyPct: 100 });
    expect(diag.meaningRecall).toEqual({ key: "meaningRecall", attempts: 3, correct: 2, accuracyPct: 67 });
    // wMastered had 1 wrong article ("der Freiheit") + 3 exact articles (wRecall, wProd, wMastered x2) -> 4/5 = 80%
    expect(diag.article).toEqual({ key: "article", attempts: 5, correct: 4, accuracyPct: 80 });
    // spelling treats status="article" as right base noun spelling -> 5/5 = 100%
    expect(diag.spelling).toEqual({ key: "spelling", attempts: 5, correct: 5, accuracyPct: 100 });
    expect(diag.grammarSyntax).toEqual({ key: "grammarSyntax", attempts: 2, correct: 2, accuracyPct: 100 });
    expect(diag.semanticUse).toEqual({ key: "semanticUse", attempts: 1, correct: 1, accuracyPct: 100 });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AppContext, DEFAULT_META, LanguageProvider, type AppContextValue, type Word } from "@/core";
import { LearnScreen, TestSession } from "@/modules/games-practice";
import { B2GoalTracker } from "@/modules/b2-practice";
import {
  applyAnswer,
  applyWordFamiliarity,
  buildMasteryTestQuestions,
  buildSchreibenQuestions,
  getMasteryTestPool,
  getTodayStudyBriefing,
  groupVocabIntoStudyWeeks,
  makeEvidence,
  mastery,
  normalizeEntry,
  pickMasteryTestWords,
  selectRecallPrompt,
} from "@/lib/wortwerk-data";

const DAY = 86_400_000;

function makeB2Word(
  id: string,
  word: string,
  greek: string,
  english: string,
  fillSentence: string,
  answer: string,
  extraExample?: string,
): Word {
  const examples = [
    { de: fillSentence.replace("______", answer), el: `Παράδειγμα (${greek})` },
    {
      de: extraExample || `Im Alltag ist ${word} besonders wichtig.`,
      el: `Νέο συμφραζόμενο (${greek})`,
    },
  ];
  const entry = normalizeEntry({
    word,
    type: "Nomen",
    cefr: "B2",
    meaning: { greek: [greek], english: [english] },
    examples,
    exercise: { sentence: fillSentence, answer },
  });
  return { ...entry, id };
}

function makeCtx(vocab: Word[]): AppContextValue {
  return {
    vocab,
    toggleFav: vi.fn(),
    toggleAcquired: vi.fn(),
    importWords: () => ({ added: 0, upgraded: 0, skipped: 0 }),
    activateMore: () => 0,
    restoreBackup: () => ({ added: 0, upgraded: 0, skipped: 0 }),
    deleteWord: vi.fn(),
    queuedCount: 0,
  };
}

describe("B2 Category Play, LearnScreen Cleanup & Mastery-Targeted Tests", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("removes Heute lernen, merges writing games into unified Schreiben, and runs progressive scoped Module 1 Test to Mastered", () => {
    const mod1Word = makeB2Word(
      "m1-1",
      "die Voraussetzung",
      "η προϋπόθεση",
      "prerequisite",
      "Gute Kenntnisse sind eine ______ für den Job.",
      "Voraussetzung",
      "Diese Voraussetzung muss jeder Bewerber erfüllen.",
    );
    const otherB2Word = makeB2Word(
      "b2-other",
      "die Auswirkung",
      "η επίπτωση",
      "impact",
      "Das Gesetz hat eine große ______.",
      "Auswirkung",
    );

    let liveVocab = [mod1Word, otherB2Word];
    const updateVocab = vi.fn((updater: (prev: Word[]) => Word[]) => {
      liveVocab = updater(liveVocab);
    });

    const baseTestNow = Date.now();
    let mockNow = baseTestNow;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => mockNow);
    try {
      let metaState = { ...DEFAULT_META };
      const { rerender } = render(
      <LanguageProvider>
        <AppContext.Provider value={makeCtx(liveVocab)}>
          <LearnScreen
            vocab={liveVocab}
            updateVocab={updateVocab}
            meta={metaState}
            updateMeta={(next) => {
              metaState = next;
            }}
            practiceScope="b2"
            setPracticeScope={vi.fn()}
            scopedWordsOverride={[mod1Word]}
            activeSliceLabel="B2 · Module 1"
          />
        </AppContext.Provider>
      </LanguageProvider>,
    );

    // Heute lernen, redundant writing games, and duplicate Test CTA are completely absent on LearnScreen
    expect(screen.queryByText(/Ημερήσια Εξάσκηση/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Heute lernen/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ξεκίνα Τεστ/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Lückentext/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Νέο συμφραζόμενο/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Γράψιμο/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Schreiben\b/ })).toBeInTheDocument();

    // Test 1: Launching via pendingTestLaunch (from Home) starts on Flashcard (1 appearance per word)
    rerender(
      <LanguageProvider>
        <AppContext.Provider value={makeCtx(liveVocab)}>
          <LearnScreen
            vocab={liveVocab}
            updateVocab={updateVocab}
            meta={metaState}
            updateMeta={(next) => {
              metaState = next;
            }}
            pendingTestLaunch={{ words: [mod1Word], label: "B2 · Module 1", count: 1, nonce: 1 }}
            practiceScope="b2"
            setPracticeScope={vi.fn()}
            scopedWordsOverride={[mod1Word]}
            activeSliceLabel="B2 · Module 1"
          />
        </AppContext.Provider>
      </LanguageProvider>,
    );

    expect(screen.getByText(/B2 · Module 1/)).toBeInTheDocument();
    expect(screen.getByText(/1\/1/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByText((_c, el) => el?.classList.contains("ww-display") === true && el.textContent === "die Voraussetzung"),
    );
    fireEvent.click(screen.getByRole("button", { name: /Τη γνωρίζω καλά/ }));
    expect(screen.getByText(/Αποτέλεσμα τεστ · B2 · Module 1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Τέλος" }));

    // Launch Test 2 (from Home) -> advances to MC (1/1)
    rerender(
      <LanguageProvider>
        <AppContext.Provider value={makeCtx(liveVocab)}>
          <LearnScreen
            vocab={liveVocab}
            updateVocab={updateVocab}
            meta={metaState}
            updateMeta={(next) => {
              metaState = next;
            }}
            pendingTestLaunch={{ words: liveVocab.slice(0, 1), label: "B2 · Module 1", count: 1, nonce: 2 }}
            practiceScope="b2"
            setPracticeScope={vi.fn()}
            scopedWordsOverride={liveVocab.slice(0, 1)}
            activeSliceLabel="B2 · Module 1"
          />
        </AppContext.Provider>
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "η προϋπόθεση" }));
    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    fireEvent.click(screen.getByRole("button", { name: "Τέλος" }));

    // Launch Test 3 (next day, from Home) -> advances to Schreiben (1/1) -> Mastered!
    mockNow = baseTestNow + DAY;
    rerender(
      <LanguageProvider>
        <AppContext.Provider value={makeCtx(liveVocab)}>
          <LearnScreen
            vocab={liveVocab}
            updateVocab={updateVocab}
            meta={metaState}
            updateMeta={(next) => {
              metaState = next;
            }}
            pendingTestLaunch={{ words: liveVocab.slice(0, 1), label: "B2 · Module 1", count: 1, nonce: 3 }}
            practiceScope="b2"
            setPracticeScope={vi.fn()}
            scopedWordsOverride={liveVocab.slice(0, 1)}
            activeSliceLabel="B2 · Module 1"
          />
        </AppContext.Provider>
      </LanguageProvider>,
    );
    const input = screen.getByRole("textbox");
    const isCloze = Boolean(screen.queryByText(/______/));
    fireEvent.change(input, { target: { value: isCloze ? "Voraussetzung" : "die Voraussetzung" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));

      expect(screen.getByText(/1 νέα κατάκτηση \(Mastered\)!/)).toBeInTheDocument();
      const updatedMod1 = liveVocab.find((w) => w.id === "m1-1")!;
      expect(mastery(updatedMod1).mastered).toBe(true);
      expect(updatedMod1.evidence?.length).toBe(3);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("buildMasteryTestQuestions only emits active-recall modes (recall/fill/context) and never flashcard or mc", () => {
    const words = [
      makeB2Word("w1", "die Maßnahme", "το μέτρο", "measure", "Eine neue ______ ist nötig.", "Maßnahme"),
      makeB2Word("w2", "der Vorteil", "το πλεονέκτημα", "advantage", "Das ist ein klarer ______.", "Vorteil"),
      makeB2Word("w3", "das Ergebnis", "το αποτέλεσμα", "result", "Wir prüfen das ______.", "Ergebnis"),
    ];

    const questions = buildMasteryTestQuestions(words, { shuffleOrder: false });
    expect(questions).toHaveLength(3);
    for (const q of questions) {
      expect(["recall", "fill", "context"]).toContain(q.type);
      expect(q.type).not.toBe("flashcard");
      expect(q.type).not.toBe("mc");
    }
  });

  it("pickMasteryTestWords prioritizes open Mastery windows and in-progress words over unworked words", () => {
    const base = new Date(2026, 2, 1, 12).getTime();
    const inWindowWord = makeB2Word(
      "in-win",
      "die Entscheidung",
      "η απόφαση",
      "decision",
      "Das war eine kluge ______.",
      "Entscheidung",
    );
    inWindowWord.evidence = [
      makeEvidence(inWindowWord, true, {
        timestamp: base,
        mode: "recall",
        prompt: "η απόφαση",
        context: "η απόφαση",
        contextId: "recall:η απόφαση",
        answer: "die Entscheidung",
        exact: true,
        articleCorrect: true,
        sessionId: "s0",
      }),
    ];

    const unworkedWord = makeB2Word(
      "new-1",
      "der Zusammenhang",
      "η συνάφεια",
      "context",
      "Der ______ ist klar.",
      "Zusammenhang",
    );

    const day3 = base + 3 * DAY;
    const pool = getMasteryTestPool([unworkedWord, inWindowWord], day3);
    expect(pool.inWindow.map((w) => w.id)).toEqual(["in-win"]);
    expect(pool.unworked.map((w) => w.id)).toEqual(["new-1"]);

    const picked = pickMasteryTestWords([unworkedWord, inWindowWord], 1, day3);
    expect(picked.map((w) => w.id)).toEqual(["in-win"]);
  });

  it("completing Mastery-targeted tests across spaced windows takes a word all the way to Provisionally mastered and Retained", () => {
    const base = new Date(2026, 3, 1, 12).getTime();
    let word = makeB2Word(
      "journey-1",
      "die Voraussetzung",
      "η προϋπόθεση",
      "prerequisite",
      "Erfahrung ist eine wichtige ______ für diese Stelle.",
      "Voraussetzung",
      "Vertrauen bleibt die Voraussetzung jeder Zusammenarbeit.",
    );

    const testDays = [0, 1, 4, 11, 32];
    for (let step = 0; step < testDays.length; step++) {
      const ts = base + testDays[step]! * DAY;
      const [picked] = pickMasteryTestWords([word], 1, ts);
      expect(picked?.id).toBe("journey-1");

      const [q] = buildMasteryTestQuestions([picked!], { shuffleOrder: false });
      expect(q).toBeDefined();
      expect(["recall", "fill", "context"]).toContain(q!.type);

      const prompt =
        q!.type === "recall"
          ? selectRecallPrompt(word, "el").prompt
          : q!.word.exercise.sentence;
      const context = q!.context || prompt;

      word = applyAnswer(word, true, 1, {
        id: `test-journey-${step}`,
        timestamp: ts,
        mode: q!.type,
        prompt,
        context,
        contextId: `${q!.type}:${context}`,
        answer: q!.type === "recall" ? word.word : q!.word.exercise.answer,
        exact: true,
        articleCorrect: true,
        newContext: Boolean(q!.newContext),
        sessionId: `sess-day-${testDays[step]}`,
      });

      if (step === 3) {
        const rep = mastery(word);
        expect(rep.mastered).toBe(true);
        expect(rep.level).toBe("Provisionally mastered");
      }
      if (step === 4) {
        const rep = mastery(word);
        expect(rep.mastered).toBe(true);
        expect(rep.level).toBe("Retained");
      }
    }
  });

  it("TestSession announces newly Mastered word in its summary when the final criterion is met", () => {
    const nowTs = Date.now();
    const almostMastered = makeB2Word(
      "almost-1",
      "die Maßnahme",
      "το μέτρο",
      "measure",
      "Diese ______ wirkt sofort.",
      "Maßnahme",
      "Eine kluge Maßnahme spart viel Zeit.",
    );
    // Satisfy Day -11 (recall), Day -10 (context/novel), Day -7 (fill); today (Day 0) is inside the [7,14] window and needs 1 more context (4th context -> Mastered!)
    almostMastered.evidence = [
      makeEvidence(almostMastered, true, {
        timestamp: nowTs - 11 * DAY,
        mode: "recall",
        prompt: "το μέτρο",
        context: "το μέτρο",
        contextId: "recall:το μέτρο",
        answer: "die Maßnahme",
        exact: true,
        articleCorrect: true,
        sessionId: "s-11",
      }),
      makeEvidence(almostMastered, true, {
        timestamp: nowTs - 10 * DAY,
        mode: "context",
        prompt: "Eine kluge ______ spart viel Zeit.",
        context: "Eine kluge Maßnahme spart viel Zeit.",
        contextId: "context:Eine kluge Maßnahme spart viel Zeit.",
        answer: "Maßnahme",
        exact: true,
        articleCorrect: true,
        newContext: true,
        sessionId: "s-10",
      }),
      makeEvidence(almostMastered, true, {
        timestamp: nowTs - 7 * DAY,
        mode: "fill",
        prompt: "Diese ______ wirkt sofort.",
        context: "Diese ______ wirkt sofort.",
        contextId: "fill:Diese ______ wirkt sofort.",
        answer: "Maßnahme",
        exact: true,
        articleCorrect: true,
        sessionId: "s-7",
      }),
    ];

    expect(mastery(almostMastered).mastered).toBe(false);

    const onUpdateWords = vi.fn();
    const onFinish = vi.fn();

    render(
      <LanguageProvider>
        <AppContext.Provider value={makeCtx([almostMastered])}>
          <TestSession
            words={[almostMastered]}
            scope="b2"
            scopeLabel="B2 · Module 1"
            distractorPool={[almostMastered]}
            onUpdateWords={onUpdateWords}
            onFinish={onFinish}
            onExit={vi.fn()}
          />
        </AppContext.Provider>
      </LanguageProvider>,
    );

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "die Maßnahme" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));

    expect(screen.getByText(/Αποτέλεσμα τεστ · B2 · Module 1/)).toBeInTheDocument();
    expect(screen.getByText(/1 νέα κατάκτηση \(Mastered\)!/)).toBeInTheDocument();

    const updatedMap = onUpdateWords.mock.calls[0]?.[0] as Record<string, Word>;
    expect(mastery(updatedMap["almost-1"]!).mastered).toBe(true);
  });

  it("allows practicing an entire selected category (>15 words) without capping to 15", () => {
    const twentyWords: Word[] = Array.from({ length: 20 }, (_, i) =>
      makeB2Word(
        `full-cat-${i + 1}`,
        `die Prüfung${i + 1}`,
        `η εξέταση ${i + 1}`,
        `exam ${i + 1}`,
        `Das ist die ______ Nummer ${i + 1}.`,
        `Prüfung${i + 1}`,
      ),
    );
    const onPracticeModule = vi.fn();

    render(
      <LanguageProvider>
        <B2GoalTracker
          vocab={twentyWords}
          categoryName="Module 1"
          skipCefrFilter
          onPracticeModule={onPracticeModule}
        />
      </LanguageProvider>,
    );

    const btn = screen.getByRole("button", { name: /Εξάσκηση Module 1 \(20\)/ });
    fireEvent.click(btn);
    expect(onPracticeModule).toHaveBeenCalledTimes(1);
    expect((onPracticeModule.mock.calls[0]?.[0] as Word[]).length).toBe(20);
  });

  it("fixes Tests at 20 words, mixes fill/context/recall inside Schreiben, keeps 2 real cohorts intact despite stray dates, and logs XP for Flashcards", () => {
    const twentyFiveWords: Word[] = Array.from({ length: 25 }, (_, i) => ({
      ...makeB2Word(
        `mod-all-${i + 1}`,
        `die Aufgabe${i + 1}`,
        `η εργασία ${i + 1}`,
        `task ${i + 1}`,
        `Das ist die ______ Nummer ${i + 1}.`,
        `Aufgabe${i + 1}`,
      ),
      dateAdded: i < 10 ? "2026-03-01" : i < 18 ? "2026-03-10" : "2026-03-22",
    }));

    // 1. Unified Schreiben mixes fill, context, and recall cleanly
    const schreibenQs = buildSchreibenQuestions(twentyFiveWords.slice(0, 6), { shuffleOrder: false });
    expect(schreibenQs).toHaveLength(6);
    expect(new Set(schreibenQs.map((q) => q.type))).toEqual(new Set(["fill", "context", "recall"]));

    // 2. Study Weeks keeps real 3-batch set as 3 weeks (10, 8, 7) AND folds <7 stray dates with oversized >30 batches into strictly 2 weeks
    const weeks = groupVocabIntoStudyWeeks(twentyFiveWords);
    expect(weeks).toHaveLength(3);
    expect(weeks[0]?.words).toHaveLength(10);
    expect(weeks[1]?.words).toHaveLength(8);
    expect(weeks[2]?.words).toHaveLength(7);

    const mod1Like: Word[] = Array.from({ length: 85 }, (_, i) => ({
      ...makeB2Word(
        `m1-${i + 1}`,
        `die Regel${i + 1}`,
        `ο κανόνας ${i + 1}`,
        `rule ${i + 1}`,
        `Das ist die ______ Nummer ${i + 1}.`,
        `Regel${i + 1}`,
      ),
      dateAdded: i < 4 ? "2026-10-12" : i < 7 ? "" : i < 66 ? "2026-11-26" : "2026-11-27",
    }));
    const realMod1Weeks = groupVocabIntoStudyWeeks(mod1Like);
    expect(realMod1Weeks).toHaveLength(2);
    expect(realMod1Weeks[0]?.words).toHaveLength(66);
    expect(realMod1Weeks[1]?.words).toHaveLength(19);

    // 3. LearnScreen omits duplicate Test button, and Karteikarten awards XP in sessionLogs
    let metaState = { ...DEFAULT_META };
    const updateMeta = vi.fn((next) => {
      metaState = next;
    });
    const { unmount } = render(
      <LanguageProvider>
        <AppContext.Provider value={makeCtx(twentyFiveWords)}>
          <LearnScreen
            vocab={twentyFiveWords}
            updateVocab={vi.fn()}
            meta={metaState}
            updateMeta={updateMeta}
            practiceScope="b2"
            setPracticeScope={vi.fn()}
            scopedWordsOverride={[twentyFiveWords[0]!]}
            activeSliceLabel="B2 · Module 1"
          />
        </AppContext.Provider>
      </LanguageProvider>,
    );

    expect(screen.queryByRole("group", { name: "Πλήθος λέξεων τεστ" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ξεκίνα Τεστ/ })).not.toBeInTheDocument();

    // Play Karteikarten on 1 word and mark Gut -> awards 10 XP and records non-zero sessionLog
    fireEvent.click(screen.getByRole("button", { name: /Karteikarten/ }));
    fireEvent.click(screen.getByText("die Aufgabe1"));
    fireEvent.click(screen.getByRole("button", { name: /Τη γνωρίζω καλά/ }));

    expect(updateMeta).toHaveBeenCalled();
    expect(metaState.xp).toBe(10);
    expect(metaState.sessionLogs[0]).toMatchObject({ correct: 1, total: 1, xp: 10, kind: "vocab" });

    unmount();

    // 4. getTodayStudyBriefing classifies weakening, returning, and new words for Home
    const baseTs = new Date(2026, 4, 1, 12).getTime();
    let weakWord = makeB2Word("weak-1", "die Pflicht", "το καθήκον", "duty", "Das ist meine ______.", "Pflicht");
    weakWord = applyAnswer(weakWord, false, 1, {
      id: "w-err",
      timestamp: baseTs - 2 * DAY,
      mode: "recall",
      prompt: "το καθήκον",
      context: "το καθήκον",
      contextId: "recall:το καθήκον",
      answer: "wrong",
      exact: false,
      sessionId: "s-weak",
    });

    let returningWord = makeB2Word("ret-1", "der Antrag", "η αίτηση", "application", "Der ______ liegt vor.", "Antrag");
    returningWord = applyAnswer(returningWord, true, 1, {
      id: "r-ok",
      timestamp: baseTs - 3 * DAY,
      mode: "recall",
      prompt: "η αίτηση",
      context: "η αίτηση",
      contextId: "recall:η αίτηση",
      answer: "der Antrag",
      exact: true,
      articleCorrect: true,
      sessionId: "s-ret",
    });

    const freshWord = makeB2Word("fresh-1", "die Lösung", "η λύση", "solution", "Eine gute ______.", "Lösung");

    const briefing = getTodayStudyBriefing([weakWord, returningWord, freshWord], baseTs, 15);
    expect(briefing.weakening.map((w) => w.id)).toEqual(["weak-1"]);
    expect(briefing.returning.map((w) => w.id)).toEqual(["ret-1"]);
    expect(briefing.newToLearnToday.map((w) => w.id)).toEqual(["fresh-1"]);
    expect(briefing.todayQueue.map((w) => w.id)).toEqual(["weak-1", "ret-1", "fresh-1"]);

    // Marking a weak word as Master immediately removes it from weakening & todayQueue
    const afterManualMaster = applyWordFamiliarity([weakWord, returningWord, freshWord], "weak-1", "perfect");
    const briefingAfterManual = getTodayStudyBriefing(afterManualMaster, baseTs, 15);
    expect(briefingAfterManual.weakening).toEqual([]);
    expect(briefingAfterManual.todayQueue.map((w) => w.id)).toEqual(["ret-1", "fresh-1"]);

    // A word that completed WortWerk Triad Mastery is never classified as weakening even with a recent MC miss
    let masteredWithMcMiss = makeB2Word("master-mc", "erfüllen", "εκπληρώνω", "fulfill", "Er will die Pflicht ______.", "erfüllen");
    masteredWithMcMiss = applyAnswer(masteredWithMcMiss, true, 1, {
      id: "m-fc",
      timestamp: baseTs - 2 * DAY,
      mode: "flashcard",
      selfRating: "Gut",
      answer: "Gut",
      prompt: "erfüllen",
      context: "erfüllen",
      contextId: "fc:erfüllen",
      sessionId: "s-m1",
    });
    masteredWithMcMiss = applyAnswer(masteredWithMcMiss, true, 1, {
      id: "m-mc",
      timestamp: baseTs - 2 * DAY + 1000,
      mode: "mc",
      prompt: "erfüllen",
      context: "erfüllen",
      contextId: "mc:erfüllen",
      answer: "εκπληρώνω",
      sessionId: "s-m1",
    });
    masteredWithMcMiss = applyAnswer(masteredWithMcMiss, true, 1, {
      id: "m-rec",
      timestamp: baseTs - DAY - 3600_000,
      mode: "recall",
      prompt: "εκπληρώνω",
      context: "εκπληρώνω",
      contextId: "recall:εκπληρώνω",
      answer: "erfüllen",
      exact: true,
      sessionId: "s-m1b",
    });
    masteredWithMcMiss = applyAnswer(masteredWithMcMiss, false, 1, {
      id: "m-mc-miss",
      timestamp: baseTs - DAY,
      mode: "mc",
      prompt: "erfüllen",
      context: "erfüllen",
      contextId: "mc:erfüllen",
      answer: "wrong",
      sessionId: "s-m2",
    });
    expect(mastery(masteredWithMcMiss).mastered).toBe(true);
    expect(getTodayStudyBriefing([masteredWithMcMiss], baseTs, 15).weakening).toEqual([]);

    // 5. Fixed daily caps (10 new, 20 review, 10 weakening) & dynamic today -> tomorrow transitions
    const freshPool = Array.from({ length: 14 }, (_, i) =>
      makeB2Word(`cap-new-${i}`, `das Wort${i}`, `λέξη ${i}`, `word ${i}`, `Ein ______.`, `Wort${i}`),
    );
    const reviewPool = Array.from({ length: 24 }, (_, i) =>
      applyAnswer(
        makeB2Word(`cap-ret-${i}`, `der Fall${i}`, `περίπτωση ${i}`, `case ${i}`, `Ein ______.`, `Fall${i}`),
        true,
        1,
        {
          id: `r-old-${i}`,
          timestamp: baseTs - 3 * DAY,
          mode: "recall",
          prompt: `περίπτωση ${i}`,
          context: `περίπτωση ${i}`,
          contextId: `recall:περίπτωση ${i}`,
          answer: `der Fall${i}`,
          exact: true,
          articleCorrect: true,
          sessionId: "s-old",
        },
      ),
    );
    const capped = getTodayStudyBriefing([...freshPool, ...reviewPool], baseTs);
    expect(capped.newToLearnToday).toHaveLength(10);
    expect(capped.returning).toHaveLength(20);

    // Learning 6 new words cleanly today reduces today's remaining new quota to 4 and schedules those 6 for tomorrow's review,
    // while 2 day-0 misses stay inside today's newToLearnToday batch (NOT kicked out of learn-today).
    const learnedSubset = capped.newToLearnToday.slice(0, 6).map((w, i) =>
      applyAnswer(w, true, 1, {
        id: `learned-${i}`,
        timestamp: baseTs + 1000 + i,
        mode: "mc",
        prompt: w.word,
        context: w.word,
        contextId: `mc:${w.word}`,
        answer: `λέξη ${i}`,
        exact: true,
        sessionId: "s-today",
      }),
    );
    const unlearnedToday = capped.newToLearnToday.slice(6, 8).map((w, i) =>
      applyAnswer(w, false, 0, {
        id: `missed-${i}`,
        timestamp: baseTs + 2000 + i,
        mode: "mc",
        prompt: w.word,
        context: w.word,
        contextId: `mc:${w.word}`,
        answer: "wrong",
        exact: false,
        sessionId: "s-today",
      }),
    );
    const learnedIds = new Set(learnedSubset.map((w) => w.id));
    const unlearnedIds = new Set(unlearnedToday.map((w) => w.id));
    const updatedFreshPool = freshPool.map(
      (w) => learnedSubset.find((x) => x.id === w.id) || unlearnedToday.find((x) => x.id === w.id) || w,
    );

    const midDayBriefing = getTodayStudyBriefing(updatedFreshPool, baseTs + 5000);
    expect(midDayBriefing.completedTodayCount).toBe(6);
    expect(midDayBriefing.completedNewToday).toBe(6);
    expect(midDayBriefing.newTargetToday).toBe(10);
    expect(midDayBriefing.newToLearnToday).toHaveLength(4);
    expect(midDayBriefing.weakening).toEqual([]);
    for (const id of unlearnedIds) {
      expect(midDayBriefing.newToLearnToday.some((w) => w.id === id)).toBe(true);
    }
    for (const id of learnedIds) {
      expect(midDayBriefing.newToLearnToday.some((w) => w.id === id)).toBe(false);
    }

    // Next day (tomorrow): all 6 words learned yesterday appear in "Ενίσχυση γνωστών λέξεων" (returning)!
    const tomorrowBriefing = getTodayStudyBriefing(updatedFreshPool, baseTs + 2 * DAY);
    for (const id of learnedIds) {
      expect(tomorrowBriefing.returning.some((w) => w.id === id)).toBe(true);
    }
  });
});


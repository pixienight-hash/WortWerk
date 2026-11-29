import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AppContext, DEFAULT_META, LanguageProvider, type AppContextValue, type Word } from "@/core";
import { LearnScreen, TestSession } from "@/modules/games-practice";
import { B2GoalTracker } from "@/modules/b2-practice";
import {
  applyAnswer,
  buildMasteryTestQuestions,
  getMasteryTestPool,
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

  it("removes redundant Daily Practice card and Detailed B2 Progress button while keeping Heute lernen & category-scoped play", () => {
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

    render(
      <LanguageProvider>
        <AppContext.Provider value={makeCtx(liveVocab)}>
          <LearnScreen
            vocab={liveVocab}
            updateVocab={updateVocab}
            meta={{ ...DEFAULT_META }}
            updateMeta={vi.fn()}
            practiceScope="b2"
            setPracticeScope={vi.fn()}
            b2VocabOverride={[mod1Word]}
            b2CategoryLabel="Module 1"
            renderB2Tracker={({ onPracticeModule }) => (
              <B2GoalTracker
                vocab={[mod1Word]}
                categoryName="Module 1"
                skipCefrFilter
                onPracticeModule={onPracticeModule}
              />
            )}
          />
        </AppContext.Provider>
      </LanguageProvider>,
    );

    // Redundant Daily Practice card is gone; Heute lernen remains
    expect(screen.queryByText(/Ημερήσια Εξάσκηση/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ξεκίνα Heute lernen/ })).toBeInTheDocument();

    // Detailed B2 progress & Practice closest are gone; Module 1 category CTA is shown
    expect(screen.queryByRole("button", { name: /Αναλυτική πρόοδος B2/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Εξάσκηση πιο κοντινών/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Εξάσκηση Module 1 \(1\)/ })).toBeInTheDocument();

    // Category Test button is clearly scoped to Module 1 and enabled
    const testBtn = screen.getByRole("button", { name: /Ξεκίνα τεστ Module 1/ });
    expect(testBtn).toBeEnabled();
    fireEvent.click(testBtn);

    // Test runs strictly on Module 1 word (die Voraussetzung) with active recall (not otherB2Word)
    expect(screen.getByText(/B2 · Module 1/)).toBeInTheDocument();
    expect(screen.getByText(/η προϋπόθεση/)).toBeInTheDocument();
    expect(screen.queryByText(/η επίπτωση/)).not.toBeInTheDocument();

    // Answering in category test updates canonical word evidence ledger
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "die Voraussetzung" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(updateVocab).toHaveBeenCalledTimes(1);
    const updatedMod1 = liveVocab.find((w) => w.id === "m1-1")!;
    expect(updatedMod1.evidence?.length).toBe(1);
    expect(updatedMod1.evidence?.[0]?.mode).toBe("recall");
    expect(updatedMod1.evidence?.[0]?.exact).toBe(true);
    expect(updatedMod1.learning?.timesCorrect).toBe(1);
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

  it("practices ALL words (25) of a selected B2 Module across Free Practice games, Mastery Test, and Heute lernen without 10/20 caps", () => {
    const twentyFiveWords: Word[] = Array.from({ length: 25 }, (_, i) =>
      makeB2Word(
        `mod-all-${i + 1}`,
        `die Aufgabe${i + 1}`,
        `η εργασία ${i + 1}`,
        `task ${i + 1}`,
        `Das ist die ______ Nummer ${i + 1}.`,
        `Aufgabe${i + 1}`,
      ),
    );

    const { unmount } = render(
      <LanguageProvider>
        <AppContext.Provider value={makeCtx(twentyFiveWords)}>
          <LearnScreen
            vocab={twentyFiveWords}
            updateVocab={vi.fn()}
            meta={{ ...DEFAULT_META }}
            updateMeta={vi.fn()}
            practiceScope="b2"
            setPracticeScope={vi.fn()}
            b2VocabOverride={twentyFiveWords}
            b2CategoryLabel="Module 1"
          />
        </AppContext.Provider>
      </LanguageProvider>,
    );

    // 1. Free Practice defaults to "Όλες (25)" -> clicking Karteikarten launches all 25 words (not capped at 10)
    fireEvent.click(screen.getByRole("button", { name: /Karteikarten/ }));
    expect(screen.getByText(/1 \/ 25/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /← Έξοδος/ }));

    // 2. Mastery Test defaults to all 25 words (not capped at 20)
    fireEvent.click(screen.getByRole("button", { name: /Ξεκίνα τεστ Module 1 \(25\)/ }));
    expect(screen.getByText(/1 \/ 25/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /← Έξοδος/ }));

    // 3. Heute lernen offers "Όλες (25)" so all 25 Module words can be studied in one plan
    const heuteGroup = screen.getByRole("group", { name: "Ημερήσιος στόχος λέξεων" });
    const allHeuteBtn = Array.from(heuteGroup.querySelectorAll("button")).find((b) =>
      /Όλες \(25\)/.test(b.textContent || ""),
    );
    expect(allHeuteBtn).toBeDefined();
    fireEvent.click(allHeuteBtn!);
    expect(screen.getByRole("button", { name: /Ξεκίνα Heute lernen \(25\)/ })).toBeInTheDocument();

    unmount();
  });
});

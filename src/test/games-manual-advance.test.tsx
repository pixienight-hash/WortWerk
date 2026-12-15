import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AppContext, LanguageProvider, WordInspectorContext, type Word } from "@/core";
import {
  FillQ,
  FlashcardQ,
  IntensiveSession,
  McQ,
  RecallQ,
  TestSession,
  VocabSession,
  type PracticeQuestionItem,
} from "@/modules/games-practice";
import {
  SentencePracticeRunner,
  buildSentenceSession,
  normalizeSentenceEntry,
} from "@/modules/sentences";
import { ExpressionPracticeView, normalizeExpressionEntry } from "@/modules/expressions";

function makeWord(
  id: string,
  word: string,
  greek: string,
  sentence: string,
  answer: string,
  plural: string,
  etymology: string,
): Word {
  return {
    id,
    word,
    type: "Nomen",
    cefr: "B2",
    article: word.split(" ")[0] || "",
    plural,
    meaning: { greek: [greek], english: [`EN: ${word}`] },
    examples: [{ de: sentence.replace("______", answer), el: `Παράδειγμα: ${greek}` }],
    exercise: { sentence, answer },
    etymology,
    synonyms: [],
    antonyms: [],
    learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
    evidence: [],
  };
}

const POOL: Word[] = [
  makeWord(
    "w-1",
    "die Entscheidung",
    "η απόφαση",
    "Das war eine schwere ______.",
    "Entscheidung",
    "die Entscheidungen",
    "Από το ρήμα entscheiden (διακρίνω/αποφασίζω).",
  ),
  makeWord(
    "w-2",
    "die Maßnahme",
    "το μέτρο",
    "Die ______ war erfolgreich.",
    "Maßnahme",
    "die Maßnahmen",
    "Σύνθετο από Maß + nehmen.",
  ),
  makeWord(
    "w-3",
    "der Vorteil",
    "το πλεονέκτημα",
    "Das ist ein großer ______.",
    "Vorteil",
    "die Vorteile",
    "Σύνθετο από vor + Teil.",
  ),
  makeWord(
    "w-4",
    "das Ergebnis",
    "το αποτέλεσμα",
    "Wir warten auf das ______.",
    "Ergebnis",
    "die Ergebnisse",
    "Από το ergeben (αποδίδω).",
  ),
];

function wrap(ui: React.ReactNode, openWordDetail = vi.fn()) {
  return render(
    <LanguageProvider>
      <AppContext.Provider
        value={{
          vocab: POOL,
          toggleFav: vi.fn(),
          importWords: vi.fn(() => ({ added: 0 })),
          activateMore: vi.fn(() => 0),
          restoreBackup: vi.fn(() => ({ added: 0 })),
          deleteWord: vi.fn(),
          queuedCount: 0,
        }}
      >
        <WordInspectorContext.Provider
          value={{
            openWordDetail,
            openWordFamily: vi.fn(),
            closeAll: vi.fn(),
          }}
        >
          {ui}
        </WordInspectorContext.Provider>
      </AppContext.Provider>
    </LanguageProvider>,
  );
}

describe("Phase 1 — Unified Post-Answer Behavior Across All Games", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("FlashcardQ flips via card tap without a separate flip button, records once, and advances immediately on 4 self-ratings", () => {
    const onRecord = vi.fn();
    const onNext = vi.fn();
    const item: PracticeQuestionItem = { word: POOL[0]!, type: "flashcard" };

    wrap(<FlashcardQ item={item} onRecord={onRecord} onNext={onNext} />);

    // Flip card to inspect back and reveal rating buttons
    fireEvent.click(
      screen.getByText((_c, el) => el?.classList.contains("ww-display") === true && el.textContent === "die Entscheidung"),
    );

    // Verify full word info on back: article, plural, meaning, etymology, example
    expect(screen.getByText(/Άρθρο: die/)).toBeInTheDocument();
    expect(screen.getByText(/die Entscheidungen/)).toBeInTheDocument();
    expect(screen.getByText("η απόφαση")).toBeInTheDocument();
    expect(screen.getByText(/Από το ρήμα entscheiden/)).toBeInTheDocument();
    expect(screen.getByText(/Das war eine schwere Entscheidung\./)).toBeInTheDocument();

    // Redundant flip-to-front button must not exist
    expect(screen.queryByRole("button", { name: /Επιστροφή στην πρόσοψη/ })).not.toBeInTheDocument();

    // All 4 rating buttons exist
    expect(screen.getByRole("button", { name: /Δεν τη γνωρίζω/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Τη γνωρίζω μέτρια/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Τη γνωρίζω καλά/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Τη γνωρίζω τέλεια/ })).toBeInTheDocument();

    // Tapping the card itself flips back to front and back again freely before rating
    fireEvent.click(screen.getByText("η απόφαση"));
    expect(screen.getByText(/Πάτησε για αναστροφή κάρτας/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByText((_c, el) => el?.classList.contains("ww-display") === true && el.textContent === "die Entscheidung"),
    );
    expect(screen.getByText(/Από το ρήμα entscheiden/)).toBeInTheDocument();

    // Rating ("well" / Τη γνωρίζω καλά) immediately records ONCE and advances directly without an extra Next click
    fireEvent.click(screen.getByRole("button", { name: /Τη γνωρίζω καλά/ }));
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onRecord.mock.calls[0]?.[0]).toBe(true);
    expect(onRecord.mock.calls[0]?.[2]?.selfRating).toBe("well");
    expect(onNext).toHaveBeenCalledTimes(1);

    // Rapid second click never double-records or double-advances
    fireEvent.click(screen.getByRole("button", { name: /Τη γνωρίζω τέλεια/ }));
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("McQ shows immediate feedback + correct answer on wrong, allows card flip to inspect word info (article, plural, etymology, examples), and advances only on 'Επόμενο'", () => {
    vi.useFakeTimers();
    const onRecord = vi.fn();
    const onNext = vi.fn();
    const openDetail = vi.fn();
    const item: PracticeQuestionItem = { word: POOL[0]!, type: "mc" };

    wrap(<McQ item={item} allWords={POOL} onRecord={onRecord} onNext={onNext} />, openDetail);

    // Pick a WRONG option
    fireEvent.click(screen.getByRole("button", { name: "το μέτρο" }));

    // Wrong feedback + correct answer shown immediately; recorded once; question remains on screen
    expect(screen.getByText(/Λάθος — σωστό: η απόφαση/)).toBeInTheDocument();
    expect(screen.getByText("die Entscheidung")).toBeInTheDocument();
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onRecord.mock.calls[0]?.[0]).toBe(false);
    expect(onNext).not.toHaveBeenCalled();

    vi.advanceTimersByTime(10000);
    expect(onNext).not.toHaveBeenCalled();

    // Redundant flip button must not exist; tapping the card itself flips to inspect full info
    expect(screen.queryByRole("button", { name: /Αναστροφή κάρτας/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("die Entscheidung"));
    expect(screen.getByText(/Άρθρο: die/)).toBeInTheDocument();
    expect(screen.getByText(/die Entscheidungen/)).toBeInTheDocument();
    expect(screen.getByText(/Από το ρήμα entscheiden/)).toBeInTheDocument();
    expect(screen.getAllByText(/Παράδειγμα: η απόφαση/).length).toBeGreaterThanOrEqual(2);

    // Tap card back to return to question
    fireEvent.click(screen.getByText(/Πάτησε για επιστροφή στην ερώτηση/));
    expect(screen.getByText("die Entscheidung")).toBeInTheDocument();

    // Inspect word detail modal penalty-free
    fireEvent.click(screen.getByLabelText(/Πληροφορίες λέξης|Word details/));
    expect(openDetail).toHaveBeenCalledWith(POOL[0]);
    expect(item.helpUsed).toBeFalsy();

    // Advance manually via 'Επόμενο' without double-recording
    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onRecord).toHaveBeenCalledTimes(1);
  });

  it("McQ keeps option order frozen after selecting an option even when vocab/allWords re-renders", () => {
    const onRecord = vi.fn();
    const item: PracticeQuestionItem = { word: { ...POOL[0]! }, type: "mc" };
    const { rerender } = render(
      <LanguageProvider>
        <AppContext.Provider
          value={{
            vocab: POOL,
            toggleFav: vi.fn(),
            importWords: vi.fn(),
            activateMore: vi.fn(),
            restoreBackup: vi.fn(),
            queuedCount: 0,
          }}
        >
          <WordInspectorContext.Provider
            value={{ openWordDetail: vi.fn(), openWordFamily: vi.fn(), closeAll: vi.fn() }}
          >
            <McQ item={item} allWords={[...POOL]} onRecord={onRecord} onNext={vi.fn()} />
          </WordInspectorContext.Provider>
        </AppContext.Provider>
      </LanguageProvider>,
    );

    const expectedTexts = new Set(POOL.map((w) => w.meaning.greek[0]));
    const getOptionOrder = () =>
      screen
        .getAllByRole("button")
        .map((b) => b.textContent || "")
        .filter((txt) => expectedTexts.has(txt));

    const beforeOrder = getOptionOrder();
    expect(beforeOrder).toHaveLength(4);

    fireEvent.click(screen.getByRole("button", { name: "η απόφαση" }));
    expect(onRecord).toHaveBeenCalledTimes(1);

    // Simulate parent updating vocab/allWords references right after recording answer
    const nextPool = POOL.map((w) => ({ ...w }));
    rerender(
      <LanguageProvider>
        <AppContext.Provider
          value={{
            vocab: nextPool,
            toggleFav: vi.fn(),
            importWords: vi.fn(),
            activateMore: vi.fn(),
            restoreBackup: vi.fn(),
            queuedCount: 0,
          }}
        >
          <WordInspectorContext.Provider
            value={{ openWordDetail: vi.fn(), openWordFamily: vi.fn(), closeAll: vi.fn() }}
          >
            <McQ item={{ ...item, word: nextPool[0]! }} allWords={nextPool} onRecord={onRecord} onNext={vi.fn()} />
          </WordInspectorContext.Provider>
        </AppContext.Provider>
      </LanguageProvider>,
    );

    expect(getOptionOrder()).toEqual(beforeOrder);
  });

  it("FillQ (fill & context) keeps question on screen, supports flip card with full word info, records once, and advances only on 'Επόμενο'", () => {
    vi.useFakeTimers();
    const onRecord = vi.fn();
    const onNext = vi.fn();
    const openDetail = vi.fn();
    const item: PracticeQuestionItem = { word: POOL[0]!, type: "context" };

    wrap(<FillQ item={item} onRecord={onRecord} onNext={onNext} />, openDetail);

    fireEvent.change(screen.getByPlaceholderText(/Antwort eingeben/i), {
      target: { value: "Entscheidung" },
    });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(screen.getByText(/Σωστά!/)).toBeInTheDocument();
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onRecord.mock.calls[0]?.[0]).toBe(true);
    expect(onRecord.mock.calls[0]?.[2]?.exact).toBe(true);
    expect(onNext).not.toHaveBeenCalled();

    vi.advanceTimersByTime(10000);
    expect(onNext).not.toHaveBeenCalled();

    // Tap card to inspect article, plural, etymology, example (no redundant flip button)
    expect(screen.queryByRole("button", { name: /Αναστροφή κάρτας/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/Πάτησε την κάρτα για αναστροφή/));
    expect(screen.getByText(/Άρθρο: die/)).toBeInTheDocument();
    expect(screen.getByText(/die Entscheidungen/)).toBeInTheDocument();
    expect(screen.getByText(/Από το ρήμα entscheiden/)).toBeInTheDocument();

    // Open word info after answering — no penalty
    fireEvent.click(screen.getByLabelText(/Πληροφορίες λέξης|Word details/));
    expect(openDetail).toHaveBeenCalledWith(POOL[0]);
    expect(item.helpUsed).toBeFalsy();

    // Advance manually via 'Επόμενο'
    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onRecord).toHaveBeenCalledTimes(1);
  });

  it("RecallQ shows wrong feedback + correct answer, supports flip card with full word info, records once, and advances only on 'Επόμενο'", () => {
    vi.useFakeTimers();
    const onRecord = vi.fn();
    const onNext = vi.fn();
    const item: PracticeQuestionItem = { word: POOL[1]!, type: "recall" };

    wrap(<RecallQ item={item} allWords={POOL} onRecord={onRecord} onNext={onNext} />);

    fireEvent.change(screen.getByPlaceholderText(/der Tisch/i), {
      target: { value: "falsch" },
    });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(screen.getByText(/Λάθος απάντηση/)).toBeInTheDocument();
    expect(screen.getByText("die Maßnahme")).toBeInTheDocument();
    expect(onRecord).toHaveBeenCalledTimes(1);
    expect(onRecord.mock.calls[0]?.[0]).toBe(false);
    expect(onNext).not.toHaveBeenCalled();

    vi.advanceTimersByTime(10000);
    expect(onNext).not.toHaveBeenCalled();

    // Tap card to inspect word info (no redundant flip button)
    expect(screen.queryByRole("button", { name: /Αναστροφή κάρτας/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/Πάτησε την κάρτα για αναστροφή/));
    expect(screen.getByText(/Άρθρο: die/)).toBeInTheDocument();
    expect(screen.getByText(/die Maßnahmen/)).toBeInTheDocument();
    expect(screen.getByText(/Σύνθετο από Maß \+ nehmen/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onRecord).toHaveBeenCalledTimes(1);
  });

  it("VocabSession (including Daily & B2 Flashcard mode) records once immediately, advances directly on flashcard rating, and persists even on early Exit", () => {
    const onUpdateWords = vi.fn();
    const onFinish = vi.fn();
    const onExit = vi.fn();

    wrap(
      <VocabSession
        vocab={POOL}
        customWords={[POOL[0]!, POOL[1]!]}
        mode="flashcard"
        scopeLabel="Μόνο B2"
        onFinish={onFinish}
        onUpdateWords={onUpdateWords}
        onExit={onExit}
      />,
    );

    // Flip first flashcard and rate "well" -> records once and moves directly to card 2 / 2
    fireEvent.click(
      screen.getByText((_c, el) => el?.classList.contains("ww-display") === true && el.textContent === "die Entscheidung"),
    );
    fireEvent.click(screen.getByRole("button", { name: /Τη γνωρίζω καλά/ }));

    expect(onUpdateWords).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/2 \/ 2/)).toBeInTheDocument();
    expect(screen.getByText("die Maßnahme")).toBeInTheDocument();

    // Early exit preserves the recorded flashcard answer
    fireEvent.click(screen.getByRole("button", { name: /Έξοδος/ }));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(onUpdateWords).toHaveBeenCalledTimes(1);
  });

  it("VocabSession persists MC repetition even if the user exits before clicking 'Επόμενο'", () => {
    const onUpdateWords = vi.fn();
    const onFinish = vi.fn();
    const onExit = vi.fn();

    wrap(
      <VocabSession
        vocab={POOL}
        customWords={[POOL[0]!, POOL[1]!]}
        mode="mc"
        onFinish={onFinish}
        onUpdateWords={onUpdateWords}
        onExit={onExit}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "η απόφαση" }));
    expect(onUpdateWords).toHaveBeenCalledTimes(1);
    const updatedMap = onUpdateWords.mock.calls[0]?.[0] as Record<string, Word>;
    expect(updatedMap["w-1"]?.learning.timesSeen).toBe(1);
    expect(updatedMap["w-1"]?.learning.timesCorrect).toBe(1);
    expect(updatedMap["w-1"]?.evidence?.length).toBe(1);

    expect(screen.getByText(/1 \/ 2/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Έξοδος/ }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("IntensiveSession (Daily / Heute lernen) waits for 'Επόμενο' both on flashcard intro and on final graded pass", () => {
    const ts = Date.now();
    const almostDoneWord: Word = {
      ...POOL[0]!,
      learning: { confidence: 2, timesSeen: 2, timesCorrect: 2, nextReview: 0, lastReviewed: ts },
      evidence: [
        {
          id: "e1",
          wordId: "w-1",
          timestamp: ts - 2000,
          mode: "mc",
          contextId: "mc:die Entscheidung",
          context: "die Entscheidung",
          prompt: "die Entscheidung",
          answer: "η απόφαση",
          correct: true,
          exact: true,
          hintUsed: false,
          articleCorrect: true,
          sessionId: "s1",
          category: "recognition",
        },
        {
          id: "e2",
          wordId: "w-1",
          timestamp: ts - 1000,
          mode: "mc",
          contextId: "mc:die Entscheidung",
          context: "die Entscheidung",
          prompt: "die Entscheidung",
          answer: "η απόφαση",
          correct: true,
          exact: true,
          hintUsed: false,
          articleCorrect: true,
          sessionId: "s1",
          category: "recognition",
        },
      ],
    };

    const onUpdateWords = vi.fn();
    const onFinish = vi.fn();
    const onExit = vi.fn();

    wrap(
      <IntensiveSession
        initialWords={[almostDoneWord]}
        distractorPool={POOL}
        onUpdateWords={onUpdateWords}
        onFinish={onFinish}
        onExit={onExit}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText(/der Tisch/i), {
      target: { value: "die Entscheidung" },
    });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(onUpdateWords).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Σωστά!/)).toBeInTheDocument();
    expect(screen.queryByText(/Η σημερινή εξάσκηση ολοκληρώθηκε!/)).not.toBeInTheDocument();

    // Tap card to flip before moving on
    expect(screen.queryByRole("button", { name: /Αναστροφή κάρτας/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/Πάτησε την κάρτα για αναστροφή/));
    expect(screen.getByText(/die Entscheidungen/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    expect(screen.getByText(/Η σημερινή εξάσκηση ολοκληρώθηκε!/)).toBeInTheDocument();
  });

  it("TestSession (B2 scope) advances across Flashcard -> MC -> same-day Production -> cross-day Mastered with manual 'Επόμενο'", () => {
    vi.useFakeTimers();
    const day0 = new Date("2026-12-01T10:00:00.000Z");
    vi.setSystemTime(day0);

    let liveWord = POOL[0]!;
    const onUpdateWords = vi.fn((updates: Record<string, Word>) => {
      if (updates["w-1"]) liveWord = updates["w-1"]!;
    });
    const onFinish = vi.fn();
    const onExit = vi.fn();

    // Test 1: New word appears once on Flashcard -> tap well -> shows summary immediately
    const { unmount } = render(
      <LanguageProvider>
        <AppContext.Provider
          value={{
            vocab: POOL,
            toggleFav: vi.fn(),
            importWords: vi.fn(() => ({ added: 0 })),
            activateMore: vi.fn(() => 0),
            restoreBackup: vi.fn(() => ({ added: 0 })),
            deleteWord: vi.fn(),
            queuedCount: 0,
          }}
        >
          <WordInspectorContext.Provider
            value={{ openWordDetail: vi.fn(), openWordFamily: vi.fn(), closeAll: vi.fn() }}
          >
            <TestSession
              words={[liveWord]}
              scope="b2"
              distractorPool={POOL}
              onFinish={onFinish}
              onUpdateWords={onUpdateWords}
              onExit={onExit}
            />
          </WordInspectorContext.Provider>
        </AppContext.Provider>
      </LanguageProvider>,
    );

    expect(screen.getByText(/Πάτησε για αναστροφή κάρτας/)).toBeInTheDocument();
    expect(screen.getByText(/1\/1/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByText((_c, el) => el?.classList.contains("ww-display") === true && el.textContent === "die Entscheidung"),
    );
    fireEvent.click(screen.getByRole("button", { name: /Τη γνωρίζω καλά/ }));
    expect(onUpdateWords).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Αποτέλεσμα τεστ B2/)).toBeInTheDocument();
    unmount();

    // Test 2: Appears once on MC -> waits for manual 'Επόμενο' -> summary
    const r2 = wrap(
      <TestSession
        words={[liveWord]}
        scope="b2"
        distractorPool={POOL}
        onFinish={onFinish}
        onUpdateWords={onUpdateWords}
        onExit={onExit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "η απόφαση" }));
    expect(onUpdateWords).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Αποτέλεσμα τεστ B2/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    expect(screen.getByText(/Αποτέλεσμα τεστ B2/)).toBeInTheDocument();
    r2.unmount();

    // Test 3 (same day): Appears once on Schreiben -> enters Production (same-day recall never fakes long-term Mastered)
    const r3 = wrap(
      <TestSession
        words={[liveWord]}
        scope="b2"
        distractorPool={POOL}
        onFinish={onFinish}
        onUpdateWords={onUpdateWords}
        onExit={onExit}
      />,
    );
    const input3 = screen.getByRole("textbox");
    const isCloze3 = Boolean(screen.queryByText(/______/));
    fireEvent.change(input3, { target: { value: isCloze3 ? "Entscheidung" : "die Entscheidung" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onUpdateWords).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    expect(screen.getByText(/Αποτέλεσμα τεστ B2/)).toBeInTheDocument();
    expect(screen.queryByText(/1 νέα κατάκτηση \(Mastered\)!/)).not.toBeInTheDocument();
    r3.unmount();

    // Test 4 (+2 days): Cross-day active verification promotes the word cleanly to Mastered!
    vi.setSystemTime(new Date("2026-12-03T10:00:00.000Z"));
    wrap(
      <TestSession
        words={[liveWord]}
        scope="b2"
        distractorPool={POOL}
        onFinish={onFinish}
        onUpdateWords={onUpdateWords}
        onExit={onExit}
      />,
    );
    const input4 = screen.getByRole("textbox");
    const isCloze4 = Boolean(screen.queryByText(/______/));
    fireEvent.change(input4, { target: { value: isCloze4 ? "Entscheidung" : "die Entscheidung" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onUpdateWords).toHaveBeenCalledTimes(4);
    expect(screen.queryByText(/Αποτέλεσμα τεστ B2/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    expect(screen.getByText(/Αποτέλεσμα τεστ B2/)).toBeInTheDocument();
    expect(screen.getByText(/1 νέα κατάκτηση \(Mastered\)!/)).toBeInTheDocument();
    expect(onUpdateWords).toHaveBeenCalledTimes(4);
  });

  it("SentencePracticeRunner & ExpressionPracticeView support post-answer card flip, record once, and advance strictly on 'Επόμενο'", () => {
    const s1 = normalizeSentenceEntry(
      {
        id: "S1",
        sentence: "Das liegt auf der Hand.",
        type: "fixed_expression",
        cefr: "B2",
        meaning: { el: "Είναι προφανές.", en: "That is obvious." },
        grammar: "liegen auf + Dativ",
      },
      "S1",
    );
    const s2 = normalizeSentenceEntry(
      {
        id: "S2",
        sentence: "Das macht Sinn.",
        type: "everyday_expression",
        cefr: "B1",
        meaning: { el: "Αυτό βγάζει νόημα.", en: "That makes sense." },
      },
      "S2",
    );

    const onRecordSentence = vi.fn(() => s1);
    const onFinishSentence = vi.fn();
    const questions = buildSentenceSession([s1, s2], "schreiben", [s1, s2], {
      limit: 2,
      promptLanguage: "el",
    });

    const { unmount } = render(
      <LanguageProvider>
        <SentencePracticeRunner
          questions={questions}
          title="Test Sentences"
          onRecordAnswer={onRecordSentence}
          onFinish={onFinishSentence}
        />
      </LanguageProvider>,
    );

    fireEvent.change(screen.getByLabelText("Γερμανική πρόταση"), { target: { value: "Falsch" } });
    fireEvent.click(screen.getByRole("button", { name: "Έλεγχος απάντησης" }));

    expect(onRecordSentence).toHaveBeenCalledTimes(1);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();

    // Tap card to inspect sentence info (no redundant flip button)
    expect(screen.queryByRole("button", { name: /Αναστροφή κάρτας/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/Πάτησε την κάρτα για αναστροφή/));
    expect(screen.getByText(/Πάτησε για επιστροφή στην ερώτηση/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Πάτησε για επιστροφή στην ερώτηση/));
    expect(screen.getByText(/Πάτησε την κάρτα για αναστροφή/)).toBeInTheDocument();

    // Advance on 'Επόμενο'
    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    expect(onRecordSentence).toHaveBeenCalledTimes(1);

    unmount();

    // ExpressionPracticeView
    const e1 = normalizeExpressionEntry(
      {
        id: "S1",
        sentence: "Das liegt auf der Hand.",
        type: "fixed_expression",
        cefr: "B2",
        meaning: { el: "Είναι προφανές.", en: "That is obvious." },
        grammar: "liegen auf + Dativ",
      },
      "S1",
    );
    const e2 = normalizeExpressionEntry(
      {
        id: "S2",
        sentence: "Das macht Sinn.",
        type: "everyday_expression",
        cefr: "B1",
        meaning: { el: "Αυτό βγάζει νόημα.", en: "That makes sense." },
      },
      "S2",
    );
    const onRecordExpr = vi.fn(() => e1);
    render(
      <LanguageProvider>
        <ExpressionPracticeView expressions={[e1, e2]} onRecordAnswer={onRecordExpr} />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Schreiben/ }));
    fireEvent.change(screen.getByPlaceholderText(/Πληκτρολόγησε τη γερμανική έκφραση/), {
      target: { value: "Falsch" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Έλεγχος απάντησης" }));

    expect(onRecordExpr).toHaveBeenCalledTimes(1);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: /Αναστροφή κάρτας/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/Πάτησε την κάρτα για αναστροφή/));
    expect(screen.getByText(/Πάτησε για επιστροφή στην ερώτηση/)).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Πάτησε για επιστροφή στην ερώτηση/));
    expect(screen.getByText(/Πάτησε την κάρτα για αναστροφή/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    expect(onRecordExpr).toHaveBeenCalledTimes(1);
  });

  it("IntensiveSession runs Phase 1 Flip & Self-Rate across the wave before Phase 2 active verification and stops at the 30-word daily limit", () => {
    const twoFresh = [POOL[0]!, POOL[1]!];
    const onUpdateWords = vi.fn();
    const onFinish = vi.fn();
    const onNextWave = vi.fn();

    wrap(
      <IntensiveSession
        initialWords={twoFresh}
        distractorPool={POOL}
        scopeLabel="B2 · Modul 3"
        waveInfo={{
          current: 3,
          total: 3,
          nextWaveCount: 10,
          dailyNewCompleted: 30,
          dailyNewCap: 30,
          dailyCapReached: true,
          onNextWave,
        }}
        onUpdateWords={onUpdateWords}
        onFinish={onFinish}
        onExit={vi.fn()}
      />,
    );

    // Phase 1: Word 1 Flip & Self-Rate ("Τη γνωρίζω τέλεια") -> immediately shows Word 2 Flip & Self-Rate (NOT Word 1 active check!)
    expect(screen.getByText(/Φάση 1\/2 · Αναστροφή & αξιολόγηση/)).toBeInTheDocument();
    const w1Display = screen.getByText(
      (_c, el) => el?.classList.contains("ww-display") === true && el.textContent === "die Entscheidung",
    );
    expect(w1Display).toBeInTheDocument();
    fireEvent.click(w1Display);
    fireEvent.click(screen.getByRole("button", { name: /Τη γνωρίζω τέλεια/ }));

    expect(screen.getByText(/Φάση 1\/2 · Αναστροφή & αξιολόγηση/)).toBeInTheDocument();
    const w2Display = screen.getByText(
      (_c, el) => el?.classList.contains("ww-display") === true && el.textContent === "die Maßnahme",
    );
    expect(w2Display).toBeInTheDocument();
    fireEvent.click(w2Display);
    fireEvent.click(screen.getByRole("button", { name: /Τη γνωρίζω τέλεια/ }));

    // Phase 2: Now active Schreiben verification begins!
    expect(screen.getByText(/Φάση 2\/2 · Ενεργή εξάσκηση/)).toBeInTheDocument();
    for (let i = 0; i < 2; i++) {
      const input = screen.getByRole("textbox");
      const isW1 = Boolean(
        screen.queryByText(/η απόφαση/) || screen.queryByText(/schwere ______/),
      );
      const isCloze = Boolean(screen.queryByText(/______/));
      fireEvent.change(input, {
        target: {
          value: isCloze ? (isW1 ? "Entscheidung" : "Maßnahme") : isW1 ? "die Entscheidung" : "die Maßnahme",
        },
      });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
      fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    }

    // Reached 30-word daily limit -> displays clean memory ceiling message & omits "Επόμενο κύμα"
    expect(screen.getByText(/Ολοκληρώσατε το όριο των 30 νέων λέξεων!/)).toBeInTheDocument();
    expect(screen.getByText(/30\/30 νέες λέξεις — το βέλτιστο ημερήσιο όριο/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Επόμενο κύμα/ })).not.toBeInTheDocument();
  });
});

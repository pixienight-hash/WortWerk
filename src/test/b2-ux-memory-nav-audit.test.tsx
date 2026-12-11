import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import WortwerkApp from "@/components/WortwerkApp";
import { AppContext, DEFAULT_META, STORAGE_KEYS, storeGet, storeSet, wordEtymology, wordMemoryHook, wordUsage, type AppContextValue, type Word } from "@/core";
import { IntensiveSession, LearnScreen, VocabSession } from "@/modules/games-practice";
import { makeEvidence, normalizeEntry, wordHistorySummary } from "@/lib/wortwerk-data";

function buildRichB2Word(word: string, greek: string, sentence: string, answer: string): Word {
  return normalizeEntry({
    word,
    type: "Nomen",
    cefr: "B2",
    plural: `die ${answer}en`,
    meaning: { greek: [greek], english: [answer.toLowerCase()] },
    usage: `Τυπική χρήση B2 για ${word}`,
    memoryHook: `Μνημονικό για ${word}`,
    etymology: `Ετυμολογία για ${word}`,
    examples: [{ de: sentence.replace("______", answer), el: `Παράδειγμα (${greek})` }],
    exercise: { sentence, answer },
  });
}

function makeSimpleAppCtx(vocab: Word[]): AppContextValue {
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

describe("WortWerk B2 UX, Memory & Navigation Audit", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(STORAGE_KEYS.PROGRESS_RESET_V1, "1");
  });

  it("1 & 2. IntensiveSession never reveals the target German word or day/streak clutter below the progress bar while keeping evaluation and manual Next intact", () => {
    const targetWord = buildRichB2Word(
      "die Voraussetzung",
      "η προϋπόθεση",
      "Gute Sprachkenntnisse sind eine wichtige ______ für die Stelle.",
      "Voraussetzung",
    );
    // Give 1 exposure + 2 prior non-active passes today so pickIntensiveType selects recall/fill (active recall), not flashcard
    const nowTs = Date.now();
    targetWord.evidence = [
      makeEvidence(targetWord, true, {
        timestamp: nowTs - 60000,
        mode: "flashcard",
        selfRating: "Gut",
        prompt: targetWord.word,
        answer: "Gut",
        sessionId: "s-pre",
      }),
      makeEvidence(targetWord, true, {
        timestamp: nowTs - 30000,
        mode: "mc",
        exact: true,
        prompt: targetWord.word,
        answer: "η προϋπόθεση",
        contextId: "mc:pre",
        sessionId: "s-pre",
      }),
      makeEvidence(targetWord, true, {
        timestamp: nowTs - 15000,
        mode: "mc",
        exact: true,
        prompt: targetWord.word,
        answer: "η προϋπόθεση",
        contextId: "mc:pre2",
        sessionId: "s-pre",
      }),
    ];

    const onUpdateWords = vi.fn();
    render(
      <AppContext.Provider value={makeSimpleAppCtx([targetWord])}>
        <IntensiveSession
          initialWords={[targetWord]}
          distractorPool={[targetWord]}
          onUpdateWords={onUpdateWords}
          onFinish={vi.fn()}
          onExit={vi.fn()}
        />
      </AppContext.Provider>,
    );

    // Issue 1: Target German word MUST NOT be revealed anywhere before answering
    expect(screen.queryByText(/die Voraussetzung/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Voraussetzung/i)).not.toBeInTheDocument();

    // Issue 2: No day ("σήμερα"/"today") or streak ("σερί"/"streak"/"Tage Serie") clutter in exercise view
    expect(screen.queryByText(/σήμερα|today/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/σερί|streak|Tage Serie/i)).not.toBeInTheDocument();

    // Progress counter still displays cleanly without day label
    expect(screen.getByText(/0\/1 · \d+%/)).toBeInTheDocument();

    // Typing the correct answer still works, records progress, and waits for manual "Επόμενο"
    const input = screen.getByRole("textbox");
    const answerText =
      input.getAttribute("placeholder")?.includes("Tisch") ? "die Voraussetzung" : "Voraussetzung";
    fireEvent.change(input, { target: { value: answerText } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(onUpdateWords).toHaveBeenCalledTimes(1);
    const updatedWord = (onUpdateWords.mock.calls[0]?.[0] as Word[])[0]!;
    expect(updatedWord.evidence?.length).toBe(4);
    expect(screen.getByRole("button", { name: "Επόμενο" })).toBeInTheDocument();
  });

  it("1 & 2. B2 LearnScreen hides daily streak badge and VocabSession recall/fill never spoil the target word", () => {
    const b2Word = buildRichB2Word(
      "die Maßnahme",
      "το μέτρο",
      "Die Regierung ergreift eine neue ______ gegen den Klimawandel.",
      "Maßnahme",
    );
    const meta = { ...DEFAULT_META, streak: 12 };

    const { unmount } = render(
      <AppContext.Provider value={makeSimpleAppCtx([b2Word])}>
        <LearnScreen
          vocab={[b2Word]}
          updateVocab={vi.fn()}
          meta={meta}
          updateMeta={vi.fn()}
          practiceScope="b2"
          setPracticeScope={vi.fn()}
          scopedWordsOverride={[b2Word]}
        />
      </AppContext.Provider>,
    );

    // Issue 2: Streak badge hidden on B2 practice screen (internal meta.streak untouched)
    expect(screen.queryByText(/Tage Serie|day streak/i)).not.toBeInTheDocument();
    expect(meta.streak).toBe(12);
    unmount();

    // VocabSession in recall mode never leaks the target German word before answer
    render(
      <AppContext.Provider value={makeSimpleAppCtx([b2Word])}>
        <VocabSession
          vocab={[b2Word]}
          mode="recall"
          customWords={[b2Word]}
          scopeLabel="Μόνο B2"
          onFinish={vi.fn()}
          onUpdateWords={vi.fn()}
        />
      </AppContext.Provider>,
    );

    expect(screen.queryByText(/die Maßnahme/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Maßnahme/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/σερί|Tage Serie|day streak/i)).not.toBeInTheDocument();
  });

  it("3. persists B2 JSON imports, categories, multi-game right/wrong answers, repetition history and learning state across full app reload", async () => {
    const firstRender = render(<WortwerkApp />);

    // Wait for initial load and enter B2 on LevelWelcomeScreen
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Είσοδος στο B2/ })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Είσοδος στο B2/ }));

    // Navigate to Lernen -> B2 -> expand B2 Categories & JSON Import drawer
    const mainNav = screen.getByRole("navigation", { name: "Κύρια πλοήγηση" });
    fireEvent.click(within(mainNav).getByRole("button", { name: /Lernen/ }));
    const scopeGroup = screen.getByRole("group", { name: "Επιλογή επιπέδου εξάσκησης" });
    fireEvent.click(within(scopeGroup).getByRole("button", { name: /^B2\b/ }));
    fireEvent.click(screen.getByRole("button", { name: /Κατηγορίες B2 & Εισαγωγή JSON/ }));

    // Step 1 & 2: Import 2 brand-new B2 words via JSON and assign them to a new category
    fireEvent.click(screen.getByRole("button", { name: /^Εισαγωγή JSON$/ }));

    const importBatch = [
      {
        word: "die Kreislaufwirtschaft",
        type: "Nomen",
        cefr: "B2",
        plural: "die Kreislaufwirtschaften",
        meaning: { greek: ["η κυκλική οικονομία"], english: ["circular economy"] },
        usage: "Χρησιμοποιείται συχνά σε κείμενα B2 για περιβάλλον.",
        memoryHook: "Kreislauf + Wirtschaft = κυκλική οικονομία",
        etymology: "Από τη δασοκομία και την ανακύκλωση πόρων.",
        examples: [
          {
            de: "Die Kreislaufwirtschaft spielt in der Umweltpolitik eine große Rolle.",
            el: "Η κυκλική οικονομία παίζει σημαντικό ρόλο στην περιβαλλοντική πολιτική.",
          },
        ],
        exercise: {
          sentence: "Die ______ spielt in der Umweltpolitik eine große Rolle.",
          answer: "Kreislaufwirtschaft",
        },
      },
      {
        word: "die Resilienz",
        type: "Nomen",
        cefr: "B2",
        plural: "die Resilienzen",
        meaning: { greek: ["η ανθεκτικότητα"], english: ["resilience"] },
        usage: "Συχνά σε κείμενα ψυχολογίας και κοινωνίας.",
        memoryHook: "resilire (λατ.) = αναπηδώ πίσω",
        examples: [
          {
            de: "Das Training stärkt die Resilienz im Arbeitsalltag.",
            el: "Η εκπαίδευση ενισχύει την ανθεκτικότητα στην καθημερινή εργασία.",
          },
        ],
        exercise: {
          sentence: "Das Training stärkt die ______ im Arbeitsalltag.",
          answer: "Resilienz",
        },
      },
    ];

    fireEvent.change(screen.getByLabelText("Κείμενο JSON"), {
      target: { value: JSON.stringify(importBatch) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Συνέχεια σε επιλογή κατηγορίας" }));
    const createNewBtn = screen.queryByRole("button", { name: /Νέα κατηγορία/ });
    if (createNewBtn) fireEvent.click(createNewBtn);
    fireEvent.change(screen.getByLabelText("Όνομα νέας κατηγορίας"), {
      target: { value: "Audit B2 Batch" },
    });
    fireEvent.change(screen.getByLabelText("Περιγραφή νέας κατηγορίας"), {
      target: { value: "Δοκιμή persistence" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Επιβεβαίωση εισαγωγής" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Κλείσιμο" })[0]!);

    // Verify immediate persistence to real localStorage keys
    const storedAfterImport = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.VOCAB_LIST) || "[]",
    ) as Word[];
    const importedW1 = storedAfterImport.find((w) => w.word === "die Kreislaufwirtschaft");
    const importedW2 = storedAfterImport.find((w) => w.word === "die Resilienz");
    expect(importedW1).toBeTruthy();
    expect(importedW2).toBeTruthy();
    expect(wordUsage(importedW1, "el")).toContain("περιβάλλον");
    expect(wordMemoryHook(importedW1, "el")).toContain("Kreislauf + Wirtschaft");

    const storedCatsAfterImport = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.B2_CATEGORIES) || "{}",
    );
    const auditCat = (storedCatsAfterImport.categories as { id: string; name: string }[]).find(
      (c) => c.name === "Audit B2 Batch",
    );
    expect(auditCat).toBeTruthy();
    const auditCatId = auditCat!.id;
    expect(storedCatsAfterImport.memberships[auditCatId]).toEqual(
      expect.arrayContaining([String(importedW1?.id), String(importedW2?.id)]),
    );

    // Step 3 & 4 (Game 1 — Unified Schreiben): Answer W1 correctly and W2 wrongly, using manual Next
    fireEvent.click(screen.getByRole("button", { name: /^Schreiben\b/ }));

    for (let q = 0; q < 2; q++) {
      const promptIsW1 = Boolean(
        screen.queryByText(/η κυκλική οικονομία/) || screen.queryByText(/in der Umweltpolitik eine große Rolle/),
      );
      const isCloze = Boolean(screen.queryByText(/______/));
      // Target German word must NOT be spoiled before answering
      expect(screen.queryByText(/die Kreislaufwirtschaft/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/die Resilienz/i)).not.toBeInTheDocument();

      const input = screen.getByRole("textbox");
      // Answer W1 correctly and W2 wrongly to verify both outcomes persist
      fireEvent.change(input, {
        target: {
          value: promptIsW1
            ? isCloze
              ? "Kreislaufwirtschaft"
              : "die Kreislaufwirtschaft"
            : "falsche Antwort",
        },
      });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
      fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    }
    // Finish round summary
    fireEvent.click(screen.getByRole("button", { name: /Weiter|Continue/ }));

    // Step 3 & 4 (Game 2 — Multiple Choice): Practice again in a second game!
    fireEvent.click(screen.getByRole("button", { name: /Multiple Choice/ }));
    for (let q = 0; q < 2; q++) {
      const isW1 = Boolean(screen.queryByText("die Kreislaufwirtschaft"));
      fireEvent.click(
        screen.getByRole("button", { name: isW1 ? "η κυκλική οικονομία" : "η ανθεκτικότητα" }),
      );
      fireEvent.click(screen.getByRole("button", { name: "Επόμενο" }));
    }
    fireEvent.click(screen.getByRole("button", { name: /Weiter|Continue/ }));

    // Verify real localStorage persistence BEFORE reload
    const vocabBeforeReload = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.VOCAB_LIST) || "[]",
    ) as Word[];
    const metaBeforeReload = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.PROGRESS_META) || "{}",
    );
    const w1Before = vocabBeforeReload.find((w) => w.word === "die Kreislaufwirtschaft")!;
    const w2Before = vocabBeforeReload.find((w) => w.word === "die Resilienz")!;

    expect(w1Before.evidence?.length).toBe(2);
    expect(w1Before.evidence?.some((e: { mode: string }) => e.mode === "mc")).toBe(true);
    expect(
      w1Before.evidence?.some((e: { mode: string }) => ["fill", "context", "recall"].includes(e.mode)),
    ).toBe(true);
    expect(w1Before.evidence?.every((e: { correct: boolean }) => e.correct)).toBe(true);
    expect(w1Before.learning?.timesSeen).toBe(2);
    expect(w1Before.learning?.timesCorrect).toBe(2);

    expect(w2Before.evidence?.length).toBe(2);
    expect(w2Before.evidence?.some((e: { correct: boolean }) => e.correct === false)).toBe(true);
    expect(w2Before.evidence?.some((e: { correct: boolean }) => e.correct === true)).toBe(true);
    expect(w2Before.learning?.timesSeen).toBe(2);
    expect(w2Before.learning?.timesCorrect).toBe(1);
    expect(metaBeforeReload.sessionLogs?.length).toBe(2);

    // Step 5 & 6: Full unmount + remount simulating browser reload & returning to B2
    firstRender.unmount();
    render(<WortwerkApp />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Είσοδος στο B2/ })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Είσοδος στο B2/ }));

    const reloadedMainNav = screen.getByRole("navigation", { name: "Κύρια πλοήγηση" });
    fireEvent.click(within(reloadedMainNav).getByRole("button", { name: /Lernen/ }));
    const reloadedScopeGroup = screen.getByRole("group", { name: "Επιλογή επιπέδου εξάσκησης" });
    fireEvent.click(within(reloadedScopeGroup).getByRole("button", { name: /^B2\b/ }));
    fireEvent.click(screen.getByRole("button", { name: /Κατηγορίες B2 & Εισαγωγή JSON/ }));

    // Step 7: Category & words are restored in UI and storage
    const catButton = screen.getByRole("button", { name: /Audit B2 Batch/ });
    expect(catButton).toHaveTextContent("(2)");
    fireEvent.click(catButton);

    // Expand category word list and verify both words are still linked
    fireEvent.click(screen.getByRole("button", { name: /Προβολή λέξεων κατηγορίας \(2\)/ }));
    expect(screen.getByText("die Kreislaufwirtschaft")).toBeInTheDocument();
    expect(screen.getByText("die Resilienz")).toBeInTheDocument();

    // Verify stored records after full reload hydration kept all fields, history, and learning state
    const vocabAfterReload = JSON.parse(
      window.localStorage.getItem(STORAGE_KEYS.VOCAB_LIST) || "[]",
    ) as Word[];
    const w1After = vocabAfterReload.find((w) => w.word === "die Kreislaufwirtschaft")!;
    const w2After = vocabAfterReload.find((w) => w.word === "die Resilienz")!;
    expect(String(w1After.id)).toBe(String(w1Before.id));
    expect(String(w2After.id)).toBe(String(w2Before.id));
    expect(wordUsage(w1After, "el")).toBe(wordUsage(w1Before, "el"));
    expect(wordMemoryHook(w1After, "el")).toBe(wordMemoryHook(w1Before, "el"));
    expect(wordEtymology(w1After, "el")).toContain("δασοκομία");
    expect(w1After.examples).toEqual(w1Before.examples);

    const h1 = wordHistorySummary(w1After);
    const h2 = wordHistorySummary(w2After);
    expect(h1.totalAttempts).toBe(2);
    expect(h1.correctAnswers).toBe(2);
    expect(h1.knowledgeState).toBe("learning");
    expect(h2.totalAttempts).toBe(2);
    expect(h2.correctAnswers).toBe(1);
    expect(h2.knowledgeState).toBe("learning");
  }, 20000);

  it("3b. storage adapter preserves data via localStorage fallback if window.storage throws or returns null", async () => {
    const win = window as unknown as {
      storage?:
        | {
            get?: (key: string, shared?: boolean) => Promise<{ key: string; value: string } | null>;
            set?: (key: string, value: string, shared?: boolean) => Promise<{ key: string; value: string }>;
          }
        | undefined;
    };
    const originalStorage = win.storage;
    try {
      // Simulate a failing or out-of-sync external window.storage
      win.storage = {
        get: async () => null,
        set: async () => {
          throw new Error("Simulated window.storage failure");
        },
      };

      await storeSet(STORAGE_KEYS.B2_CATEGORIES, JSON.stringify({ version: 1, categories: [{ id: "c1", name: "Safe", createdAt: 1 }], memberships: { c1: ["w1"] } }));

      // Synchronous localStorage mirror received the write despite window.storage throwing
      expect(window.localStorage.getItem(STORAGE_KEYS.B2_CATEGORIES)).toContain("Safe");

      // storeGet falls back to localStorage when window.storage.get returns null
      const recovered = await storeGet(STORAGE_KEYS.B2_CATEGORIES);
      expect(recovered).toContain("Safe");
    } finally {
      win.storage = originalStorage;
    }
  });

  it("4. navigation renders 'Ausdrücke' exactly once and routes cleanly to both Sätze and Ausdrücke modules", async () => {
    render(<WortwerkApp />);

    const moduleNav = await waitFor(() =>
      screen.getByRole("navigation", { name: "Ενότητες WortWerk" }),
    );
    const navButtons = within(moduleNav).getAllByRole("button");
    expect(navButtons.map((b) => b.textContent?.trim())).toEqual([
      "Wörter",
      "Sätze",
      "Ausdrücke",
    ]);

    // "Ausdrücke" appears strictly ONCE in the navigation bar
    expect(within(moduleNav).getAllByRole("button", { name: /Ausdrücke/i })).toHaveLength(1);

    // Clicking "Sätze" opens SentencesModule
    fireEvent.click(within(moduleNav).getByRole("button", { name: "Sätze" }));
    expect(screen.getByText("Könnten Sie mir bitte das Salz reichen?")).toBeInTheDocument();

    // Clicking "Ausdrücke" opens ExpressionsModule
    fireEvent.click(within(moduleNav).getByRole("button", { name: "Ausdrücke" }));
    expect(screen.getByText("Ausdrücke & Redewendungen")).toBeInTheDocument();
    expect(screen.getByText("Die Quadratur des Kreises.")).toBeInTheDocument();
  });
});

import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AppContext, STORAGE_KEYS, type AppContextValue, type Word } from "@/core";
import {
  B2CategoriesPanel,
  B2CategoriesProvider,
  B2GoalTracker,
  B2JsonImportModal,
  B2ProgressPanel,
  EMPTY_B2_CATEGORY_STORE,
  assignWordsToB2Category,
  b2GoalProgress,
  b2ProgressSummary,
  createB2Category,
  deleteB2Category,
  filterVocabByB2Category,
  getCategoriesForWord,
  getCategoryWordIds,
  renameB2Category,
  setWordB2Categories,
  useB2Categories,
} from "@/modules/b2-practice";
import { applyImport, mergeIncoming, parseImport, reviewEntries } from "@/modules/vocabulary";
import { makeEvidence, normalizeEntry, wordAcquisitionStatus } from "@/lib/wortwerk-data";

const DAY = 86400000;
const BASE_TS = new Date(2026, 2, 1, 12).getTime();

function buildMasteredB2Word(word: string, greek: string, english: string): Word {
  const entry = normalizeEntry({
    word,
    type: "Nomen",
    cefr: "B2",
    meaning: { greek: [greek], english: [english] },
  });
  entry.evidence = [0, 1, 4, 11, 11, 11, 11].map((day, i) =>
    makeEvidence(entry, true, {
      timestamp: BASE_TS + day * DAY,
      mode: ["recall", "fill", "context"][i % 3],
      contextId: `${word}-${i}`,
      context: `${word}-ctx-${i}`,
      prompt: `${word}-p-${i}`,
      answer: word,
      exact: true,
      articleCorrect: true,
      sessionId: `sess-${word}-${day}`,
      newContext: i % 3 === 2,
    }),
  );
  entry.learning = {
    ...(entry.learning || {}),
    reps: 7,
    ease: 2.6,
    interval: 14,
  };
  return entry;
}

function makeTestAppContext(
  vocab: Word[],
  setVocab: (next: Word[]) => void,
): AppContextValue {
  return {
    vocab,
    toggleFav: vi.fn(),
    toggleAcquired: vi.fn(),
    importWords: (incoming: Word[], decisions?: Word[]) => {
      const res = mergeIncoming(vocab, incoming, decisions);
      setVocab(res.next);
      return {
        added: res.added,
        upgraded: res.upgraded,
        updated: res.upgraded,
        skipped: res.skipped,
        next: res.next,
        resolvedWordIds: res.resolvedWordIds,
      };
    },
    activateMore: () => 0,
    restoreBackup: () => ({ added: 0, upgraded: 0, updated: 0, skipped: 0, resolvedWordIds: [] }),
    deleteWord: vi.fn(),
    queuedCount: 0,
  };
}

function B2ImportTestHarness({
  initialVocab,
  onVocabChange,
  onCategoryState,
  defaultCategoryId = null,
}: {
  initialVocab: Word[];
  onVocabChange?: (next: Word[]) => void;
  onCategoryState?: (state: ReturnType<typeof useB2Categories>) => void;
  defaultCategoryId?: string | null;
}) {
  const [vocab, setVocabState] = useState<Word[]>(initialVocab);
  const setVocab = (next: Word[]) => {
    setVocabState(next);
    onVocabChange?.(next);
  };
  const ctx = makeTestAppContext(vocab, setVocab);

  return (
    <AppContext.Provider value={ctx}>
      <B2CategoriesProvider>
        <CategoryObserver onState={onCategoryState} />
        <B2JsonImportModal defaultCategoryId={defaultCategoryId} onClose={vi.fn()} />
      </B2CategoriesProvider>
    </AppContext.Provider>
  );
}

function CategoryObserver({
  onState,
}: {
  onState?: ((state: ReturnType<typeof useB2Categories>) => void) | undefined;
}) {
  const state = useB2Categories();
  onState?.(state);
  return null;
}

describe("B2 Bulk Import Categorization", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("1. imports multiple words from standard WortWerk JSON into an existing category in one action without mutating word data", () => {
    // Seed an existing category in storage
    const seeded = createB2Category(EMPTY_B2_CATEGORY_STORE, {
      name: "Wirtschaft & Arbeit",
      description: "B2 Beruf & Wirtschaft",
    });
    window.localStorage.setItem(STORAGE_KEYS.B2_CATEGORIES, JSON.stringify(seeded.store));

    let latestVocab: Word[] = [];
    let latestCats: ReturnType<typeof useB2Categories> | null = null;

    render(
      <B2ImportTestHarness
        initialVocab={[]}
        defaultCategoryId={seeded.category.id}
        onVocabChange={(v) => {
          latestVocab = v;
        }}
        onCategoryState={(s) => {
          latestCats = s;
        }}
      />,
    );

    // Exact Code für Worte JSON schema — NO category or categoryIds field
    const standardJson = JSON.stringify([
      {
        word: "die Maßnahme",
        type: "Nomen",
        cefr: "B2",
        meaning: { greek: ["το μέτρο"], english: ["measure"] },
      },
      {
        word: "die Voraussetzung",
        type: "Nomen",
        cefr: "B2",
        meaning: { greek: ["η προϋπόθεση"], english: ["prerequisite"] },
      },
      {
        word: "verhandeln",
        type: "Verb",
        cefr: "B2",
        meaning: { greek: ["διαπραγματεύομαι"], english: ["negotiate"] },
      },
    ]);

    fireEvent.change(screen.getByLabelText("Κείμενο JSON"), { target: { value: standardJson } });
    fireEvent.click(screen.getByRole("button", { name: "Συνέχεια σε επιλογή κατηγορίας" }));

    expect(screen.getByText("Assign all imported words to a category")).toBeInTheDocument();
    const select = screen.getByLabelText("Επιλογή κατηγορίας B2") as HTMLSelectElement;
    expect(select.value).toBe(seeded.category.id);

    fireEvent.click(screen.getByRole("button", { name: "Επιβεβαίωση εισαγωγής" }));

    expect(latestVocab).toHaveLength(3);
    // Word objects remain completely clean of category fields
    for (const w of latestVocab) {
      expect("category" in w).toBe(false);
      expect("categoryIds" in w).toBe(false);
    }

    const memberIds = getCategoryWordIds(latestCats!.store, seeded.category.id);
    expect(memberIds).toHaveLength(3);
    expect(new Set(memberIds)).toEqual(new Set(latestVocab.map((w) => String(w.id))));
  });

  it("2. creates a new category inline during import and assigns the entire batch to it", () => {
    let latestVocab: Word[] = [];
    let latestCats: ReturnType<typeof useB2Categories> | null = null;

    render(
      <B2ImportTestHarness
        initialVocab={[]}
        onVocabChange={(v) => {
          latestVocab = v;
        }}
        onCategoryState={(s) => {
          latestCats = s;
        }}
      />,
    );

    const standardJson = JSON.stringify([
      {
        word: "die Nachhaltigkeit",
        type: "Nomen",
        cefr: "B2",
        meaning: { greek: ["η βιωσιμότητα"], english: ["sustainability"] },
      },
      {
        word: "verringern",
        type: "Verb",
        cefr: "B2",
        meaning: { greek: ["μειώνω"], english: ["reduce"] },
      },
    ]);

    fireEvent.change(screen.getByLabelText("Κείμενο JSON"), { target: { value: standardJson } });
    fireEvent.click(screen.getByRole("button", { name: "Συνέχεια σε επιλογή κατηγορίας" }));

    // With no existing categories, "Νέα κατηγορία" is active by default
    fireEvent.change(screen.getByLabelText("Όνομα νέας κατηγορίας"), {
      target: { value: "Umwelt & Klima" },
    });
    fireEvent.change(screen.getByLabelText("Περιγραφή νέας κατηγορίας"), {
      target: { value: "Κεφάλαιο 4 · Περιβάλλον" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Επιβεβαίωση εισαγωγής" }));

    expect(latestVocab).toHaveLength(2);
    expect(latestCats!.categories).toHaveLength(1);
    const created = latestCats!.categories[0]!;
    expect(created.id).toBeTruthy();
    expect(created.name).toBe("Umwelt & Klima");
    expect(created.description).toBe("Κεφάλαιο 4 · Περιβάλλον");
    expect(typeof created.createdAt).toBe("number");
    expect(latestCats!.selectedCategoryId).toBe(created.id);

    const assigned = filterVocabByB2Category(latestVocab, latestCats!.store, created.id);
    expect(assigned.map((w) => w.word).sort()).toEqual(["die Nachhaltigkeit", "verringern"]);
  });

  it("3. reuses the canonical word ID without creating duplicates or altering Mastery/repetition history when importing an existing word", () => {
    const existingMastered = buildMasteredB2Word("die Qualifikation", "προσόν", "qualification");
    const originalId = String(existingMastered.id);
    const originalEvidenceSnapshot = JSON.stringify(existingMastered.evidence);
    const originalLearningSnapshot = JSON.stringify(existingMastered.learning);
    expect(wordAcquisitionStatus(existingMastered)).toBe("mastered");

    let latestVocab: Word[] = [existingMastered];
    let latestCats: ReturnType<typeof useB2Categories> | null = null;

    render(
      <B2ImportTestHarness
        initialVocab={[existingMastered]}
        onVocabChange={(v) => {
          latestVocab = v;
        }}
        onCategoryState={(s) => {
          latestCats = s;
        }}
      />,
    );

    // Batch contains BOTH the already-mastered word AND a brand-new word
    const batchJson = JSON.stringify([
      {
        word: "die Qualifikation",
        type: "Nomen",
        cefr: "B2",
        meaning: { greek: ["προσόν"], english: ["qualification"] },
      },
      {
        word: "die Bewerbung",
        type: "Nomen",
        cefr: "B2",
        meaning: { greek: ["η αίτηση εργασίας"], english: ["application"] },
      },
    ]);

    fireEvent.change(screen.getByLabelText("Κείμενο JSON"), { target: { value: batchJson } });
    fireEvent.click(screen.getByRole("button", { name: "Συνέχεια σε επιλογή κατηγορίας" }));
    fireEvent.change(screen.getByLabelText("Όνομα νέας κατηγορίας"), {
      target: { value: "Karriere" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Επιβεβαίωση εισαγωγής" }));

    // Exactly 2 words total (no duplicate created for "die Qualifikation")
    expect(latestVocab).toHaveLength(2);
    const matching = latestVocab.filter((w) => w.word === "die Qualifikation");
    expect(matching).toHaveLength(1);
    const persistedWord = matching[0]!;
    expect(String(persistedWord.id)).toBe(originalId);
    expect(JSON.stringify(persistedWord.evidence)).toBe(originalEvidenceSnapshot);
    expect(JSON.stringify(persistedWord.learning)).toBe(originalLearningSnapshot);
    expect(wordAcquisitionStatus(persistedWord)).toBe("mastered");

    // Both canonical IDs (existing + new) are assigned to the category
    const catId = latestCats!.categories[0]!.id;
    const memberIds = getCategoryWordIds(latestCats!.store, catId);
    expect(memberIds).toHaveLength(2);
    expect(memberIds).toContain(originalId);
  });

  it("4. supports a single canonical word belonging to multiple categories simultaneously", () => {
    const sharedWord = normalizeEntry({
      word: "die Entscheidung",
      type: "Nomen",
      cefr: "B2",
      meaning: { greek: ["η απόφαση"], english: ["decision"] },
    });
    const uniqueA = normalizeEntry({
      word: "der Umsatz",
      type: "Nomen",
      cefr: "B2",
      meaning: { greek: ["ο τζίρος"], english: ["turnover"] },
    });
    const uniqueB = normalizeEntry({
      word: "die Regierung",
      type: "Nomen",
      cefr: "B2",
      meaning: { greek: ["η κυβέρνηση"], english: ["government"] },
    });

    // Import batch 1 and batch 2 through real parseImport -> reviewEntries -> applyImport
    const batch1 = parseImport(JSON.stringify([sharedWord, uniqueA])).vocab;
    const res1 = applyImport([], reviewEntries([], batch1));
    expect(res1.next).toHaveLength(2);

    const batch2 = parseImport(JSON.stringify([sharedWord, uniqueB])).vocab;
    const res2 = applyImport(res1.next, reviewEntries(res1.next, batch2));
    // Still only 3 canonical entries — sharedWord was NOT duplicated
    expect(res2.next).toHaveLength(3);

    const c1 = createB2Category(EMPTY_B2_CATEGORY_STORE, { name: "Wirtschaft" });
    const c2 = createB2Category(c1.store, { name: "Politik" });
    let store = assignWordsToB2Category(c2.store, c1.category.id, res1.resolvedWordIds);
    store = assignWordsToB2Category(store, c2.category.id, res2.resolvedWordIds);

    const canonicalShared = res2.next.find((w: Word) => w.word === "die Entscheidung")!;
    const wordCats = getCategoriesForWord(store, canonicalShared.id);
    expect(wordCats.map((c) => c.name).sort()).toEqual(["Politik", "Wirtschaft"]);

    expect(
      filterVocabByB2Category(res2.next, store, c1.category.id).map((w) => w.word),
    ).toContain("die Entscheidung");
    expect(
      filterVocabByB2Category(res2.next, store, c2.category.id).map((w) => w.word),
    ).toContain("die Entscheidung");

    // Can also update via setWordB2Categories (used by WordDetailSheet)
    const c3 = createB2Category(store, { name: "Alltag B2" });
    const updatedStore = setWordB2Categories(c3.store, canonicalShared.id, [
      c1.category.id,
      c3.category.id,
    ]);
    expect(getCategoriesForWord(updatedStore, canonicalShared.id).map((c) => c.name).sort()).toEqual(
      ["Alltag B2", "Wirtschaft"],
    );
  });

  it("5. deletes a category via UI and service without losing any words, Mastery progress, or other category memberships", () => {
    const mastered = buildMasteredB2Word("die Verantwortung", "ευθύνη", "responsibility");
    const learning = normalizeEntry({
      word: "beeinflussen",
      type: "Verb",
      cefr: "B2",
      meaning: { greek: ["επηρεάζω"], english: ["influence"] },
    });
    const vocab = [mastered, learning];

    const c1 = createB2Category(EMPTY_B2_CATEGORY_STORE, {
      name: "Gesellschaft",
      description: "Κοινωνία",
    });
    const c2 = createB2Category(c1.store, { name: "Ethik" });
    let seededStore = assignWordsToB2Category(c2.store, c1.category.id, [mastered.id, learning.id]);
    seededStore = assignWordsToB2Category(seededStore, c2.category.id, [mastered.id]);
    window.localStorage.setItem(STORAGE_KEYS.B2_CATEGORIES, JSON.stringify(seededStore));

    const originalMasteredSnapshot = JSON.stringify(mastered);
    let latestCats: ReturnType<typeof useB2Categories> | null = null;

    const ctx = makeTestAppContext(vocab, vi.fn());
    render(
      <AppContext.Provider value={ctx}>
        <B2CategoriesProvider>
          <CategoryObserver
            onState={(s) => {
              latestCats = s;
            }}
          />
          <B2CategoriesPanel allVocab={vocab} b2Vocab={vocab} />
        </B2CategoriesProvider>
      </AppContext.Provider>,
    );

    // Select "Gesellschaft" category
    fireEvent.click(screen.getByRole("button", { name: /Gesellschaft/ }));

    // Rename works cleanly first
    fireEvent.click(screen.getByRole("button", { name: "Μετονομασία κατηγορίας" }));
    fireEvent.change(screen.getByLabelText("Νέο όνομα κατηγορίας"), {
      target: { value: "Gesellschaft & Medien" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Αποθήκευση" }));
    expect(screen.getAllByText(/Gesellschaft & Medien/).length).toBeGreaterThan(0);

    // Now delete the renamed category
    fireEvent.click(screen.getByRole("button", { name: "Διαγραφή κατηγορίας" }));
    expect(
      screen.getByText(/καμία λέξη και καμία πρόοδος δεν θα χαθεί/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Επιβεβαίωση διαγραφής" }));

    // Category removed, second category intact
    expect(latestCats!.categories.map((c) => c.name)).toEqual(["Ethik"]);
    expect(latestCats!.selectedCategoryId).toBeNull();
    expect(getCategoryWordIds(latestCats!.store, c2.category.id)).toEqual([String(mastered.id)]);

    // Vocab and Mastery progress are 100% untouched
    expect(vocab).toHaveLength(2);
    expect(JSON.stringify(mastered)).toBe(originalMasteredSnapshot);
    expect(wordAcquisitionStatus(mastered)).toBe("mastered");

    // Pure function delete check
    const afterPureDelete = deleteB2Category(latestCats!.store, c2.category.id);
    expect(afterPureDelete.categories).toHaveLength(0);
    expect(Object.keys(afterPureDelete.memberships)).toHaveLength(0);
  });

  it("6. persists categories, renames, and memberships across reload in independent storage without altering existing keys", async () => {
    window.localStorage.setItem(STORAGE_KEYS.VOCAB_LIST, JSON.stringify([{ id: "keep-me" }]));
    window.localStorage.setItem(STORAGE_KEYS.PROGRESS_META, JSON.stringify({ streak: 9 }));

    const w1 = normalizeEntry({
      word: "die Herausforderung",
      type: "Nomen",
      cefr: "B2",
      meaning: { greek: ["η πρόκληση"], english: ["challenge"] },
    });

    function Writer() {
      const { createCategory, renameCategory, assignWordsToCategory } = useB2Categories();
      return (
        <button
          type="button"
          onClick={() => {
            const cat = createCategory({ name: "Studium", description: "Πανεπιστήμιο" });
            renameCategory(cat.id, "Studium & Forschung", "Ακαδημαϊκά");
            assignWordsToCategory(cat.id, [w1.id]);
          }}
        >
          seed-persist
        </button>
      );
    }

    const firstMount = render(
      <B2CategoriesProvider>
        <Writer />
      </B2CategoriesProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "seed-persist" }));
    firstMount.unmount();

    // Verify independent storage key was written and existing keys untouched
    const rawStored = window.localStorage.getItem(STORAGE_KEYS.B2_CATEGORIES);
    expect(rawStored).toBeTruthy();
    expect(window.localStorage.getItem(STORAGE_KEYS.VOCAB_LIST)).toBe(
      JSON.stringify([{ id: "keep-me" }]),
    );
    expect(window.localStorage.getItem(STORAGE_KEYS.PROGRESS_META)).toBe(
      JSON.stringify({ streak: 9 }),
    );

    // Fresh mount simulating full app reload
    let reloadedState: ReturnType<typeof useB2Categories> | null = null;
    render(
      <B2CategoriesProvider>
        <CategoryObserver
          onState={(s) => {
            reloadedState = s;
          }}
        />
      </B2CategoriesProvider>,
    );

    await waitFor(() => {
      expect(reloadedState?.loaded).toBe(true);
    });

    expect(reloadedState!.categories).toHaveLength(1);
    const restoredCat = reloadedState!.categories[0]!;
    expect(restoredCat.name).toBe("Studium & Forschung");
    expect(restoredCat.description).toBe("Ακαδημαϊκά");
    expect(getCategoryWordIds(reloadedState!.store, restoredCat.id)).toEqual([String(w1.id)]);
  });

  it("7. computes independent progress & goal tracking per selected category without mixing other categories", () => {
    const masteredA = buildMasteredB2Word("die Strategie", "στρατηγική", "strategy");
    const untouchedA = normalizeEntry({
      word: "der Konflikt",
      type: "Nomen",
      cefr: "B2",
      meaning: { greek: ["η σύγκρουση"], english: ["conflict"] },
    });
    const untouchedB = normalizeEntry({
      word: "die Forschung",
      type: "Nomen",
      cefr: "B2",
      meaning: { greek: ["η έρευνα"], english: ["research"] },
    });
    const vocab = [masteredA, untouchedA, untouchedB];

    const cA = createB2Category(EMPTY_B2_CATEGORY_STORE, { name: "Management" });
    const cB = createB2Category(cA.store, { name: "Wissenschaft" });
    let store = assignWordsToB2Category(cB.store, cA.category.id, [masteredA.id, untouchedA.id]);
    store = assignWordsToB2Category(store, cB.category.id, [untouchedB.id]);
    window.localStorage.setItem(STORAGE_KEYS.B2_CATEGORIES, JSON.stringify(store));

    const catAWords = filterVocabByB2Category(vocab, store, cA.category.id);
    const catBWords = filterVocabByB2Category(vocab, store, cB.category.id);

    const summaryA = b2ProgressSummary(catAWords, Date.now(), { skipCefrFilter: true });
    const summaryB = b2ProgressSummary(catBWords, Date.now(), { skipCefrFilter: true });
    const goalA = b2GoalProgress(catAWords, Date.now(), { skipCefrFilter: true });
    const goalB = b2GoalProgress(catBWords, Date.now(), { skipCefrFilter: true });

    expect(summaryA.total).toBe(2);
    expect(summaryA.mastered).toBe(1);
    expect(goalA.masteredPct).toBe(50);

    expect(summaryB.total).toBe(1);
    expect(summaryB.mastered).toBe(0);
    expect(goalB.masteredPct).toBe(0);

    // Rename pure function check
    const renamedStore = renameB2Category(store, cA.category.id, "Management B2");
    expect(renamedStore.categories.find((c) => c.id === cA.category.id)?.name).toBe(
      "Management B2",
    );

    // UI verification: B2GoalTracker and B2ProgressPanel reflect category-scoped progress
    render(
      <B2CategoriesProvider>
        <B2GoalTracker vocab={catAWords} categoryName="Management" skipCefrFilter />
        <B2ProgressPanel vocab={vocab} testLogs={[]} />
      </B2CategoriesProvider>,
    );

    const ring = screen.getByRole("progressbar", { name: "Πρόοδος κατάκτησης λέξεων B2" });
    expect(ring).toHaveAttribute("aria-valuenow", "1");
    expect(ring).toHaveAttribute("aria-valuemax", "2");
    expect(ring).toHaveAttribute("aria-valuetext", "1 από 2 κατακτημένες λέξεις B2 (50%)");
    expect(screen.getByText("1 / 2 λέξεις")).toBeInTheDocument();

    // Switching category inside B2ProgressPanel updates its displayed metrics to Wissenschaft (0/1)
    fireEvent.click(screen.getByRole("button", { name: /Wissenschaft/ }));
    expect(screen.getByText(/Πρόοδος B2 · Wissenschaft/)).toBeInTheDocument();
    expect(screen.getAllByText("1 λέξεις").length).toBeGreaterThanOrEqual(1);
  });
});

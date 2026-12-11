import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_META,
  STORAGE_KEYS,
  isExpressionEntry,
  readStoredPhraseList,
  readStoredPhraseMeta,
  writeStoredPhraseList,
  writeStoredPhraseMeta,
  type SentenceEntry,
} from "@/core";
import {
  addOrUpdateExpressionsNonDestructive,
  applyExpressionAnswer,
  filterExpressions,
  loadExpressionStore,
  saveExpressionStore,
  updateExpressionMeta,
} from "@/modules/expressions";
import {
  applySentenceAnswer,
  applySentenceImport,
  mergeSentenceSeed,
  normalizeSentenceEntry,
  reviewSentenceImport,
  sentenceIdentityKey,
  updateSentenceMetaOnAnswer,
} from "@/modules/sentences";

function makeSentence(id: string, text: string, type: SentenceEntry["type"] = "sentence"): SentenceEntry {
  return normalizeSentenceEntry(
    {
      id,
      sentence: text,
      type,
      cefr: "B2",
      meaning: { el: `Σημασία ${id}`, en: `Meaning ${id}` },
      usage: "Test usage",
      context: "Alltag",
      grammar: "",
      structure: "",
      examples: [{ de: text, el: `Παράδειγμα ${id}` }],
      alternatives: [],
      synonyms: [],
      memoryHook: "",
      tags: ["test"],
    },
    id,
  );
}

describe("Storage Isolation — Sentences vs Expressions (shared localStorage key)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("allows Expressions CRUD and practice without corrupting or dropping Sentence entries in the shared key", () => {
    const vocabSnapshot = JSON.stringify([{ id: "v-1", word: "die Freiheit" }]);
    const metaSnapshot = JSON.stringify({ ...DEFAULT_META, xp: 420 });
    localStorage.setItem(STORAGE_KEYS.VOCAB_LIST, vocabSnapshot);
    localStorage.setItem(STORAGE_KEYS.PROGRESS_META, metaSnapshot);

    const s1 = makeSentence("S9001", "Könnten Sie das bitte wiederholen?", "polite_request");
    const s2 = makeSentence("S9002", "Ich melde mich morgen bei Ihnen.", "sentence");
    const e1 = makeSentence("S9003", "Das macht nichts.", "everyday_expression");
    writeStoredPhraseList([s1, s2, e1]);
    writeStoredPhraseMeta({ streak: 2, lastDate: "2026-04-01", dailyLog: {}, deletedKeys: [] });

    // Load via Expressions service and add a new idiom non-destructively
    const loaded = loadExpressionStore();
    const addedRes = addOrUpdateExpressionsNonDestructive(loaded.allEntries, [
      {
        sentence: "Auf jeden Fall!",
        type: "idiom",
        cefr: "B1",
        meaning: { el: "Οπωσδήποτε!", en: "Definitely!" },
      },
    ]);
    expect(addedRes.added).toBe(1);

    // Practice the existing expression and persist via Expressions module
    const practicedExpr = applyExpressionAnswer(
      addedRes.nextAll.find((x) => x.id === "S9003")!,
      {
        mode: "schreiben",
        verdict: "exact",
        hintUsed: false,
        promptKey: "expr:S9003",
        timestamp: Date.UTC(2026, 3, 2, 10, 0, 0),
      },
    );
    const updatedList = addedRes.nextAll.map((x) => (x.id === practicedExpr.id ? practicedExpr : x));
    const updatedMeta = updateExpressionMeta(
      loaded.meta,
      practicedExpr.id,
      true,
      "schreiben",
      Date.UTC(2026, 3, 2, 10, 0, 0),
    );
    saveExpressionStore(updatedList, updatedMeta);

    // Verify Sentence entries in the shared key are completely untouched
    const rawAfter = readStoredPhraseList();
    expect(rawAfter).not.toBeNull();
    const afterS1 = rawAfter!.find((x) => x.id === "S9001");
    const afterS2 = rawAfter!.find((x) => x.id === "S9002");
    expect(afterS1?.sentence).toBe("Könnten Sie das bitte wiederholen?");
    expect(afterS1?.learning.timesSeen).toBe(0);
    expect(afterS2?.sentence).toBe("Ich melde mich morgen bei Ihnen.");
    expect(afterS2?.learning.timesSeen).toBe(0);

    // Verify new idiom and practiced expression are saved properly
    const exprsAfter = filterExpressions(rawAfter!);
    expect(exprsAfter.some((x) => x.sentence === "Auf jeden Fall!" && x.type === "idiom")).toBe(true);
    const savedE1 = exprsAfter.find((x) => x.id === "S9003");
    expect(savedE1?.learning.timesSeen).toBe(1);
    expect(savedE1?.learning.timesCorrect).toBe(1);

    // Verify unrelated vocabulary storage keys were never touched
    expect(localStorage.getItem(STORAGE_KEYS.VOCAB_LIST)).toBe(vocabSnapshot);
    expect(localStorage.getItem(STORAGE_KEYS.PROGRESS_META)).toBe(metaSnapshot);
  });

  it("allows Sentences import, practice, and deletion without overwriting or deleting Expressions entries", () => {
    const s1 = makeSentence("S9101", "Darf ich Ihnen helfen?", "polite_question");
    const e1 = makeSentence("S9102", "Alles klar!", "everyday_expression");
    const e2 = makeSentence("S9103", "Ins Schwarze treffen.", "idiom");
    writeStoredPhraseList([s1, e1, e2]);
    writeStoredPhraseMeta({ streak: 1, lastDate: "2026-04-01", dailyLog: {}, deletedKeys: [] });

    // Import a new sentence using Sentences engine
    const stored = readStoredPhraseList()!;
    const incoming: Record<string, unknown>[] = [
      {
        id: "S9104",
        sentence: "Es wäre mir eine große Hilfe.",
        type: "sentence_pattern",
        cefr: "B2",
        meaning: { el: "Θα μου ήταν μεγάλη βοήθεια.", en: "That would be a great help." },
      },
    ];
    const review = reviewSentenceImport(stored, incoming);
    const imported = applySentenceImport(stored, review);
    expect(imported.added).toBe(1);

    // Practice a sentence via Sentences engine
    const practicedSentence = applySentenceAnswer(
      imported.next.find((x) => x.id === "S9101")!,
      {
        mode: "schreiben",
        verdict: "exact",
        hintUsed: false,
        promptKey: "sent:S9101",
        timestamp: Date.UTC(2026, 3, 2, 12, 0, 0),
      },
    );
    const afterPractice = imported.next.map((x) =>
      x.id === practicedSentence.id ? practicedSentence : x,
    );

    // Delete ONLY sentence S9101 and record its deletedKey
    const deletedKey = sentenceIdentityKey(practicedSentence.sentence);
    const afterDelete = afterPractice.filter((x) => x.id !== "S9101");
    const nextMeta = updateSentenceMetaOnAnswer(
      { ...readStoredPhraseMeta(), deletedKeys: [deletedKey] },
      "S9104",
      true,
      "schreiben",
      Date.UTC(2026, 3, 2, 12, 5, 0),
    );
    writeStoredPhraseList(afterDelete);
    writeStoredPhraseMeta(nextMeta);

    // Confirm Expressions survived intact and were not marked deleted
    const reloaded = loadExpressionStore();
    const exprs = filterExpressions(reloaded.allEntries);
    expect(exprs.some((x) => x.id === "S9102" && x.sentence === "Alles klar!")).toBe(true);
    expect(exprs.some((x) => x.id === "S9103" && x.sentence === "Ins Schwarze treffen.")).toBe(true);
    expect(reloaded.allEntries.some((x) => x.id === "S9104")).toBe(true);
    expect(reloaded.allEntries.some((x) => x.id === "S9101")).toBe(false);
    expect(isExpressionEntry(e1)).toBe(true);
    expect(isExpressionEntry(s1)).toBe(false);
  });

  it("deleting an Expression only removes that expression and preserves all Sentence entries across seed re-hydration", () => {
    const s1Raw: Record<string, unknown> = {
      id: "S9201",
      sentence: "Wie spät ist es?",
      type: "sentence",
      cefr: "A1",
      meaning: { el: "Τι ώρα είναι;", en: "What time is it?" },
    };
    const e1Raw: Record<string, unknown> = {
      id: "S9202",
      sentence: "Schwein haben.",
      type: "idiom",
      cefr: "B1",
      meaning: { el: "Είμαι τυχερός.", en: "To be lucky." },
    };
    const s1 = makeSentence("S9201", "Wie spät ist es?", "sentence");
    const e1 = makeSentence("S9202", "Schwein haben.", "idiom");
    const merged = mergeSentenceSeed([s1, e1], [s1Raw, e1Raw], []);
    writeStoredPhraseList(merged);
    writeStoredPhraseMeta({ streak: 0, lastDate: "", dailyLog: {}, deletedKeys: [] });

    // Expressions deletes e1
    const store = loadExpressionStore();
    const remaining = store.allEntries.filter((x) => x.id !== "S9202");
    const nextMeta = {
      ...store.meta,
      deletedKeys: [...store.meta.deletedKeys, sentenceIdentityKey(e1.sentence)],
    };
    saveExpressionStore(remaining, nextMeta);

    // Reload via Sentences seed merge: deleted expression stays gone, sentence s1 remains intact
    const storedAfter = readStoredPhraseList()!;
    const metaAfter = readStoredPhraseMeta();
    const rehydrated = mergeSentenceSeed(storedAfter, [s1Raw, e1Raw], metaAfter.deletedKeys);
    expect(rehydrated.some((x) => x.id === "S9201")).toBe(true);
    expect(rehydrated.some((x) => x.id === "S9202")).toBe(false);
  });

  it("preserves all 7 protected storage keys and restores morphologyColors, 6-stage evidence, and 4-rating flashcards losslessly", async () => {
    const {
      applyAnswer,
      fullBackup,
      getWordMasteryStage,
      normalizeEntry,
      parseImport,
      restoreState,
    } = await import("@/lib/wortwerk-data");

    expect(STORAGE_KEYS.VOCAB_LIST).toBe("vocab-list");
    expect(STORAGE_KEYS.PROGRESS_META).toBe("progress-meta");
    expect(STORAGE_KEYS.BACKUP_EXTRAS).toBe("backup-extras");
    expect(STORAGE_KEYS.PROGRESS_RESET_V1).toBe("progress-reset-v1");
    expect(STORAGE_KEYS.APP_LANG).toBe("wortwerk-app-lang");
    expect(STORAGE_KEYS.SENTENCES_LIST).toBe("wortwerk-sentences-list");
    expect(STORAGE_KEYS.SENTENCES_META).toBe("wortwerk-sentences-meta");

    const baseWord = applyAnswer(
      applyAnswer(
        normalizeEntry({
          id: "bk-1",
          word: "die Verantwortung",
          type: "Nomen",
          cefr: "B2",
          meaning: { greek: ["η ευθύνη"], english: ["responsibility"] },
        }),
        true,
        0,
        {
          id: "ev-fc-mod",
          timestamp: Date.now() - 2000,
          mode: "flashcard",
          selfRating: "moderate",
          prompt: "die Verantwortung",
          context: "die Verantwortung",
          contextId: "fc:bk-1",
          answer: "moderate",
          sessionId: "s-bk",
        },
      ),
      true,
      1,
      {
        id: "ev-rec-1",
        timestamp: Date.now() - 1000,
        mode: "recall",
        typed: true,
        exact: true,
        articleCorrect: true,
        prompt: "η ευθύνη",
        context: "η ευθύνη",
        contextId: "recall:bk-1",
        answer: "die Verantwortung",
        sessionId: "s-bk",
      },
    );

    const backupObj = fullBackup(
      [baseWord],
      { ...DEFAULT_META, streak: 7, xp: 350, morphologyColors: false },
      { customNote: "keep-me" },
      { activePanel: "b2" },
    );
    const parsed = parseImport(JSON.stringify(backupObj));
    const restored = restoreState({ vocab: [], meta: DEFAULT_META, extras: {}, stateExtras: {} }, parsed);

    expect(restored.meta.morphologyColors).toBe(false);
    expect(restored.meta.streak).toBe(7);
    expect(restored.meta.xp).toBe(350);
    expect(restored.extras.customNote).toBe("keep-me");
    expect(restored.stateExtras.activePanel).toBe("b2");
    expect(restored.vocab).toHaveLength(1);
    expect(getWordMasteryStage(restored.vocab[0]!)).toBe("recall");
    expect(restored.vocab[0]!.evidence).toHaveLength(2);
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { render, waitFor } from "@testing-library/react";
import VOCAB_SEED from "@/data/vocab-seed.json";
import MODULE1_SEED from "@/data/b2-module1-seed.json";
import {
  STORAGE_KEYS,
  hasGreekText,
  localizeInlineNote,
  normalizedWord,
  wordPrimaryMeanings,
  type Word,
} from "@/core";
import {
  B2CategoriesProvider,
  EMPTY_B2_CATEGORY_STORE,
  assignWordsToB2Category,
  createB2Category,
  deleteB2Category,
  ensureSeededB2Categories,
  filterVocabByB2Category,
  getCategoryWordIds,
  useB2Categories,
} from "@/modules/b2-practice";
import { hydrateVocabCollection, normalizeEntry } from "@/modules/vocabulary";
import {
  findAllContextExamples,
  hasFillExercise,
  makeEvidence,
  wordAcquisitionStatus,
} from "@/lib/wortwerk-data";

const DAY = 86_400_000;
const BASE_TS = new Date(2026, 2, 1, 12).getTime();

const EXISTING_MATCHED_WORDS = [
  "der Einfluss",
  "die Erwartung",
  "die Voraussetzung",
  "der Mangel",
  "sich sehnen",
  "die Ausbildung",
  "das Unternehmen",
] as const;

describe("B2 Module 1 Import & Category Seeding", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("contains exactly 533 deduplicated seed words (455 original + 78 new) with zero duplicate canonical IDs", () => {
    const normalized = (VOCAB_SEED as Word[]).map(normalizeEntry);
    expect(normalized).toHaveLength(533);

    const ids = normalized.map((w) => String(w.id));
    expect(new Set(ids).size).toBe(533);

    // Every existing matched word appears exactly once (no duplicate created for variants like "sich sehnen nach", "der Einfluss auf", etc.)
    for (const existingWord of EXISTING_MATCHED_WORDS) {
      const matches = normalized.filter((w) => normalizedWord(w.word) === normalizedWord(existingWord));
      expect(matches, `Expected exactly 1 canonical entry for ${existingWord}`).toHaveLength(1);
    }

    // No category or categoryIds fields leaked onto Word objects (schema preserved strictly)
    for (const w of VOCAB_SEED as Record<string, unknown>[]) {
      expect("category" in w).toBe(false);
      expect("categoryIds" in w).toBe(false);
    }
  });

  it("links all 85 Module 1 words (78 new + 7 existing) via ensureSeededB2Categories with valid Fill and Context exercises", () => {
    const normalized = (VOCAB_SEED as Word[]).map(normalizeEntry);
    expect(MODULE1_SEED.name).toBe("Module 1");
    expect(MODULE1_SEED.words).toHaveLength(85);

    const seeded = ensureSeededB2Categories(EMPTY_B2_CATEGORY_STORE, normalized);
    expect(seeded.changed).toBe(true);
    expect(seeded.store.categories).toHaveLength(1);
    expect(seeded.store.categories[0]!.name).toBe("Module 1");

    const module1Words = filterVocabByB2Category(normalized, seeded.store, seeded.store.categories[0]!.id);
    expect(module1Words).toHaveLength(85);

    // All 7 existing canonical words are linked inside Module 1
    const module1NormSet = new Set(module1Words.map((w) => normalizedWord(w.word)));
    for (const existingWord of EXISTING_MATCHED_WORDS) {
      expect(module1NormSet.has(normalizedWord(existingWord))).toBe(true);
    }

    // All 85 Module 1 words have valid Fill exercises, >= 2 Context examples, and clean English meanings
    for (const w of module1Words) {
      expect(hasFillExercise(w), `Missing Fill exercise for ${w.word}`).toBe(true);
      expect(
        findAllContextExamples(w).length,
        `Expected >= 2 Context examples for ${w.word}`,
      ).toBeGreaterThanOrEqual(2);
      expect(wordPrimaryMeanings(w, "en").length, `Missing EN meaning for ${w.word}`).toBeGreaterThan(0);
      expect(hasGreekText(wordPrimaryMeanings(w, "en").join(" "))).toBe(false);
      for (const syn of w.synonyms || []) {
        expect(hasGreekText(localizeInlineNote(syn, "en"))).toBe(false);
      }
      for (const ant of w.antonyms || []) {
        expect(hasGreekText(localizeInlineNote(ant, "en"))).toBe(false);
      }
    }

    // Idempotent second call makes zero changes
    const again = ensureSeededB2Categories(seeded.store, normalized);
    expect(again.changed).toBe(false);
  });

  it("reuses an existing Module 1 category without duplicating it, keeps existing memberships, and leaves other categories untouched", () => {
    const normalized = (VOCAB_SEED as Word[]).map(normalizeEntry);
    const customWord = normalized[0]!;
    const otherCatWord = normalized[1]!;

    const cOther = createB2Category(EMPTY_B2_CATEGORY_STORE, {
      name: "Wirtschaft & Beruf",
      description: "Custom user category",
    });
    const cExistingMod1 = createB2Category(cOther.store, {
      name: "module 1",
      description: "User existing Module 1",
    });
    let initialStore = assignWordsToB2Category(cExistingMod1.store, cOther.category.id, [otherCatWord.id]);
    initialStore = assignWordsToB2Category(initialStore, cExistingMod1.category.id, [customWord.id]);

    const res = ensureSeededB2Categories(initialStore, normalized);
    expect(res.changed).toBe(true);
    // Still only 2 categories (no duplicate "Module 1")
    expect(res.store.categories).toHaveLength(2);
    // Other category is completely untouched
    expect(getCategoryWordIds(res.store, cOther.category.id)).toEqual([String(otherCatWord.id)]);
    // Existing Module 1 kept its ID, description, custom word, and gained all 85 Module 1 canonical words
    const reused = res.store.categories.find((c) => c.id === cExistingMod1.category.id)!;
    expect(reused.description).toBe("User existing Module 1");
    const mod1Ids = getCategoryWordIds(res.store, reused.id);
    expect(mod1Ids).toContain(String(customWord.id));
    expect(mod1Ids.length).toBe(86);
  });

  it("preserves existing stored user Mastery/evidence on matched words during hydration and links their exact canonical IDs to Module 1", () => {
    const base455 = (VOCAB_SEED as Word[]).slice(0, 455).map(normalizeEntry);
    // Give existing "sich sehnen" and "das Unternehmen" full Mastered evidence + custom learning history
    const storedVocab = base455.map((w) => {
      if (w.word !== "sich sehnen" && w.word !== "das Unternehmen") return w;
      const copy = { ...w };
      copy.evidence = [0, 1, 4, 11].map((day, i) =>
        makeEvidence(copy, true, {
          timestamp: BASE_TS + day * DAY,
          mode: ["recall", "fill", "context", "context"][i]!,
          contextId: `${w.word}-${i}`,
          context: `${w.word}-ctx-${i}`,
          prompt: `${w.word}-p-${i}`,
          answer: w.word,
          exact: true,
          articleCorrect: true,
          sessionId: `sess-${w.word}-${day}`,
          newContext: i >= 2,
        }),
      );
      copy.learning = { timesSeen: 12, timesCorrect: 11, confidence: 5, nextReview: BASE_TS + 20 * DAY };
      return copy;
    });

    const hydrated = hydrateVocabCollection(storedVocab, VOCAB_SEED as Word[], []);
    expect(hydrated.vocab).toHaveLength(533);

    for (const target of ["sich sehnen", "das Unternehmen"]) {
      const before = storedVocab.find((w) => w.word === target)!;
      const after = hydrated.vocab.find((w) => w.word === target)!;
      expect(after.id).toBe(before.id);
      expect(after.learning).toEqual(before.learning);
      expect(after.evidence).toEqual(before.evidence);
      expect(wordAcquisitionStatus(after)).toBe("mastered");
    }

    const seeded = ensureSeededB2Categories(EMPTY_B2_CATEGORY_STORE, hydrated.vocab);
    const mod1Words = filterVocabByB2Category(hydrated.vocab, seeded.store, seeded.store.categories[0]!.id);
    const sehnenInMod1 = mod1Words.find((w) => w.word === "sich sehnen")!;
    const unternehmenInMod1 = mod1Words.find((w) => w.word === "das Unternehmen")!;
    expect(wordAcquisitionStatus(sehnenInMod1)).toBe("mastered");
    expect(wordAcquisitionStatus(unternehmenInMod1)).toBe("mastered");
  });

  it("respects explicit deletion of Module 1 without re-creating it on subsequent loads", () => {
    const normalized = (VOCAB_SEED as Word[]).map(normalizeEntry);
    const seeded = ensureSeededB2Categories(EMPTY_B2_CATEGORY_STORE, normalized);
    const mod1Id = seeded.store.categories[0]!.id;

    const afterDelete = deleteB2Category(seeded.store, mod1Id);
    expect(afterDelete.categories).toHaveLength(0);
    expect(afterDelete.dismissedSeedIds).toContain(mod1Id);

    const rehydrated = ensureSeededB2Categories(afterDelete, normalized);
    expect(rehydrated.changed).toBe(false);
    expect(rehydrated.store.categories).toHaveLength(0);
  });

  it("auto-hydrates Module 1 inside B2CategoriesProvider when enableDefaultSeeds is true", async () => {
    const normalized = (VOCAB_SEED as Word[]).map(normalizeEntry);
    let latestState: ReturnType<typeof useB2Categories> | null = null;

    function Observer() {
      latestState = useB2Categories();
      return null;
    }

    render(
      <B2CategoriesProvider vocab={normalized} enableDefaultSeeds>
        <Observer />
      </B2CategoriesProvider>,
    );

    await waitFor(() => {
      expect(latestState?.loaded).toBe(true);
      expect(latestState?.categories.some((c) => c.name === "Module 1")).toBe(true);
    });

    const mod1 = latestState!.categories.find((c) => c.name === "Module 1")!;
    expect(getCategoryWordIds(latestState!.store, mod1.id)).toHaveLength(85);
    expect(window.localStorage.getItem(STORAGE_KEYS.B2_CATEGORIES)).toContain("Module 1");
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { VOCAB_SEED } from "@/test/helpers/composed-seed";
import MODUL1_SEED from "@/data/b2-module3-seed.json";
import MODUL2_SEED from "@/data/b2-module4-seed.json";
import {
  STORAGE_KEYS,
  hasGreekText,
  localizeInlineNote,
  normalizedWord,
  wordPrimaryMeanings,
  type Word,
} from "@/core";
import {
  B2_DEFAULT_CATEGORY_SEEDS,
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
  hasFillExercise,
  makeEvidence,
  wordAcquisitionStatus,
} from "@/lib/wortwerk-data";

const DAY = 86_400_000;
const BASE_TS = new Date(2026, 2, 1, 12).getTime();

const MERGED_LEGACY_MODULE1_WORDS = [
  "der Einfluss",
  "der Bedarf an",
  "der Anspruch auf",
  "die Voraussetzung",
  "der Mangel",
  "sich sehnen",
  "die Ausbildung",
  "das Unternehmen",
  "das Heimweh",
] as const;

const MERGED_LEGACY_MODULE2_WORDS = [
  "werte",
  "werten",
  "integriert",
  "die interkulturelle Bildung",
  "zur Verfügung stellen",
  "Beratung anbieten",
  "der Wert",
  "die Bewältigung",
  "verraten",
  "wahlweise",
  "sich aufhalten",
  "Heiratsantrag machen",
  "die Rutsche",
  "die Leitung",
].filter((w) => w !== "werte");

describe("B2 Seeded Modules Import & Auto-Discovered Category Seeding", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("contains deduplicated seed words (>= 572) with zero duplicate canonical IDs and zero category fields on Word objects", () => {
    const normalized = (VOCAB_SEED as Word[]).map(normalizeEntry);
    expect(normalized.length).toBeGreaterThanOrEqual(572);

    const ids = normalized.map((w) => String(w.id));
    expect(new Set(ids).size).toBe(normalized.length);

    for (const existingWord of [
      ...MERGED_LEGACY_MODULE1_WORDS,
      ...MERGED_LEGACY_MODULE2_WORDS,
      "nachweisen",
    ]) {
      const matches = normalized.filter((w) => normalizedWord(w.word) === normalizedWord(existingWord));
      expect(matches, `Expected exactly 1 canonical entry for ${existingWord}`).toHaveLength(1);
    }

    // No category or categoryIds fields leaked onto Word objects (schema preserved strictly)
    for (const w of VOCAB_SEED as Record<string, unknown>[]) {
      expect("category" in w).toBe(false);
      expect("categoryIds" in w).toBe(false);
    }
  });

  it("auto-discovers only Modul 1..8 (retiring duplicate Module 1/2) while keeping 100% of merged words with valid Fill and EN data", () => {
    const normalized = (VOCAB_SEED as Word[]).map(normalizeEntry);
    expect(B2_DEFAULT_CATEGORY_SEEDS).toHaveLength(8);
    expect(B2_DEFAULT_CATEGORY_SEEDS.some((s) => s.id === "b2cat-module-1" || s.id === "b2cat-module-2")).toBe(
      false,
    );
    expect(MODUL1_SEED.name).toBe("Modul 1 · Alltag & Migration");
    expect(MODUL1_SEED.words).toHaveLength(184);
    expect(MODUL2_SEED.name).toBe("Modul 2 · Beruf & Medien");
    expect(MODUL2_SEED.words).toHaveLength(150);

    const seeded = ensureSeededB2Categories(EMPTY_B2_CATEGORY_STORE, normalized);
    expect(seeded.changed).toBe(true);
    expect(seeded.store.categories).toHaveLength(B2_DEFAULT_CATEGORY_SEEDS.length);
    expect(seeded.store.categories.map((c) => c.name)).toEqual(
      B2_DEFAULT_CATEGORY_SEEDS.map((s) => s.name),
    );

    const mod1Cat = seeded.store.categories.find((c) => c.id === "b2cat-module-3")!;
    const mod2Cat = seeded.store.categories.find((c) => c.id === "b2cat-module-4")!;

    const module1Words = filterVocabByB2Category(normalized, seeded.store, mod1Cat.id);
    const module2Words = filterVocabByB2Category(normalized, seeded.store, mod2Cat.id);
    expect(module1Words).toHaveLength(MODUL1_SEED.words.length);
    expect(module2Words).toHaveLength(MODUL2_SEED.words.length);

    // Non-common words from retired Module 1 are merged into Modul 1 · Alltag & Migration
    const module1NormSet = new Set(module1Words.map((w) => normalizedWord(w.word)));
    for (const existingWord of MERGED_LEGACY_MODULE1_WORDS) {
      expect(module1NormSet.has(normalizedWord(existingWord))).toBe(true);
    }

    // Non-common words from retired Module 2 are merged into Modul 2 · Beruf & Medien
    const module2NormSet = new Set(module2Words.map((w) => normalizedWord(w.word)));
    for (const existingWord of MERGED_LEGACY_MODULE2_WORDS) {
      expect(module2NormSet.has(normalizedWord(existingWord))).toBe(true);
    }

    // Every single auto-discovered seeded module resolves 100% of its words with valid Fill and EN data
    for (const seed of B2_DEFAULT_CATEGORY_SEEDS) {
      const cat = seeded.store.categories.find((c) => c.id === seed.id)!;
      const catWords = filterVocabByB2Category(normalized, seeded.store, cat.id);
      expect(catWords, `Unresolved words in ${seed.name}`).toHaveLength(seed.words.length);
      for (const w of catWords) {
        expect(hasFillExercise(w), `Missing Fill exercise for ${w.word}`).toBe(true);
        expect(wordPrimaryMeanings(w, "en").length, `Missing EN meaning for ${w.word}`).toBeGreaterThan(0);
        expect(hasGreekText(wordPrimaryMeanings(w, "en").join(" "))).toBe(false);
        for (const syn of w.synonyms || []) {
          expect(hasGreekText(localizeInlineNote(syn, "en"))).toBe(false);
        }
        for (const ant of w.antonyms || []) {
          expect(hasGreekText(localizeInlineNote(ant, "en"))).toBe(false);
        }
      }
    }

    // Idempotent second call makes zero changes
    const again = ensureSeededB2Categories(seeded.store, normalized);
    expect(again.changed).toBe(false);
  });

  it("reuses an existing Modul 1 category without duplicating it, migrates retired Module 1/2 stores cleanly, and leaves custom categories untouched", () => {
    const normalized = (VOCAB_SEED as Word[]).map(normalizeEntry);
    const customWord = normalized[0]!;
    const otherCatWord = normalized[1]!;

    const cOther = createB2Category(EMPTY_B2_CATEGORY_STORE, {
      name: "Wirtschaft & Beruf",
      description: "Custom user category",
    });
    const cExistingMod1 = createB2Category(cOther.store, {
      name: "modul 1 · alltag & migration",
      description: "User existing Modul 1",
    });
    const cLegacyMod1 = createB2Category(cExistingMod1.store, {
      id: "b2cat-module-1",
      name: "Module 1",
      description: "Legacy Module 1",
    });
    const cLegacyMod2 = createB2Category(cLegacyMod1.store, {
      id: "b2cat-module-2",
      name: "Module 2",
      description: "Legacy Module 2",
    });
    let initialStore = assignWordsToB2Category(cLegacyMod2.store, cOther.category.id, [otherCatWord.id]);
    initialStore = assignWordsToB2Category(initialStore, cExistingMod1.category.id, [customWord.id]);

    const res = ensureSeededB2Categories(initialStore, normalized);
    expect(res.changed).toBe(true);
    // Custom category + 8 seeded categories (legacy b2cat-module-1 and b2cat-module-2 retired cleanly)
    expect(res.store.categories).toHaveLength(1 + B2_DEFAULT_CATEGORY_SEEDS.length);
    expect(res.store.categories.some((c) => c.id === "b2cat-module-1" || c.id === "b2cat-module-2")).toBe(false);
    // Other category is completely untouched
    expect(getCategoryWordIds(res.store, cOther.category.id)).toEqual([String(otherCatWord.id)]);
    // Existing Modul 1 kept its ID, description, custom word, and gained all 184 Modul 1 canonical words
    const reused = res.store.categories.find((c) => c.id === cExistingMod1.category.id)!;
    expect(reused.description).toBe("User existing Modul 1");
    const mod1Ids = getCategoryWordIds(res.store, reused.id);
    expect(mod1Ids).toContain(String(customWord.id));
    expect(mod1Ids.length).toBe(MODUL1_SEED.words.length + 1);
    // Modul 2 was added alongside with all 150 canonical words
    const mod2 = res.store.categories.find((c) => c.name === "Modul 2 · Beruf & Medien")!;
    expect(getCategoryWordIds(res.store, mod2.id)).toHaveLength(MODUL2_SEED.words.length);
  });

  it("preserves existing stored user Mastery/evidence on matched words during hydration and links their exact canonical IDs to Modul 1 and Modul 2", () => {
    const preModule2 = (VOCAB_SEED as Word[]).slice(0, 533).map(normalizeEntry);
    const trackedTargets = ["sich sehnen", "das Unternehmen", "sich niederlassen", "das Fernweh"];
    // Give existing words full Mastered evidence + custom learning history
    const storedVocab = preModule2.map((w) => {
      if (!trackedTargets.includes(w.word)) return w;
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
    expect(hydrated.vocab).toHaveLength((VOCAB_SEED as Word[]).length);

    for (const target of trackedTargets) {
      const before = storedVocab.find((w) => w.word === target)!;
      const after = hydrated.vocab.find((w) => w.word === target)!;
      expect(after.id).toBe(before.id);
      expect(after.learning).toEqual(before.learning);
      expect(after.evidence).toEqual(before.evidence);
      expect(wordAcquisitionStatus(after)).toBe("mastered");
    }

    const seeded = ensureSeededB2Categories(EMPTY_B2_CATEGORY_STORE, hydrated.vocab);
    const mod1Cat = seeded.store.categories.find((c) => c.id === "b2cat-module-3")!;

    const mod1Words = filterVocabByB2Category(hydrated.vocab, seeded.store, mod1Cat.id);
    expect(wordAcquisitionStatus(mod1Words.find((w) => w.word === "sich sehnen")!)).toBe("mastered");
    expect(wordAcquisitionStatus(mod1Words.find((w) => w.word === "das Unternehmen")!)).toBe("mastered");
    expect(wordAcquisitionStatus(mod1Words.find((w) => w.word === "sich niederlassen")!)).toBe("mastered");
    expect(wordAcquisitionStatus(mod1Words.find((w) => w.word === "das Fernweh")!)).toBe("mastered");
  });

  it("respects explicit deletion of seeded modules without re-creating them on subsequent loads", () => {
    const normalized = (VOCAB_SEED as Word[]).map(normalizeEntry);
    const seeded = ensureSeededB2Categories(EMPTY_B2_CATEGORY_STORE, normalized);
    const totalSeeds = B2_DEFAULT_CATEGORY_SEEDS.length;
    const mod1Id = seeded.store.categories.find((c) => c.id === "b2cat-module-3")!.id;
    const mod2Id = seeded.store.categories.find((c) => c.id === "b2cat-module-4")!.id;

    const afterDeleteMod1 = deleteB2Category(seeded.store, mod1Id);
    expect(afterDeleteMod1.categories).toHaveLength(totalSeeds - 1);
    expect(afterDeleteMod1.categories.some((c) => c.id === mod1Id)).toBe(false);
    expect(afterDeleteMod1.dismissedSeedIds).toContain(mod1Id);

    const rehydrated1 = ensureSeededB2Categories(afterDeleteMod1, normalized);
    expect(rehydrated1.changed).toBe(false);
    expect(rehydrated1.store.categories).toHaveLength(totalSeeds - 1);

    const afterDeleteMod2 = deleteB2Category(rehydrated1.store, mod2Id);
    expect(afterDeleteMod2.categories).toHaveLength(totalSeeds - 2);
    expect(afterDeleteMod2.dismissedSeedIds).toContain(mod2Id);

    const rehydrated2 = ensureSeededB2Categories(afterDeleteMod2, normalized);
    expect(rehydrated2.changed).toBe(false);
    expect(rehydrated2.store.categories).toHaveLength(totalSeeds - 2);
  });

  it("auto-hydrates all 8 seeded modules inside B2CategoriesProvider when enableDefaultSeeds is true", async () => {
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
      expect(latestState?.categories).toHaveLength(B2_DEFAULT_CATEGORY_SEEDS.length);
    });

    const mod1 = latestState!.categories.find((c) => c.id === "b2cat-module-3")!;
    const mod2 = latestState!.categories.find((c) => c.id === "b2cat-module-4")!;
    expect(getCategoryWordIds(latestState!.store, mod1.id)).toHaveLength(MODUL1_SEED.words.length);
    expect(getCategoryWordIds(latestState!.store, mod2.id)).toHaveLength(MODUL2_SEED.words.length);
    const saved = window.localStorage.getItem(STORAGE_KEYS.B2_CATEGORIES);
    expect(saved).toContain("Modul 1 · Alltag & Migration");
    expect(saved).toContain("Modul 2 · Beruf & Medien");
  });
});

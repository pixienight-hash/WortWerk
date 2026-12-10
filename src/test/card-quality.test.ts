import { describe, it, expect } from "vitest";
import { VOCAB_SEED as vocabSeed, SENTENCES_SEED as sentencesSeed } from "@/test/helpers/composed-seed";
import {
  sanitizeArticleWord,
  normalizeEntry,
  mergeSeedEnrichments,
} from "@/lib/wortwerk-data";
import { mergeSentenceSeed, normalizeSentenceEntry } from "@/lib/sentences-data";
import {
  wordUsage,
  wordMemoryHook,
  wordEtymology,
  wordFunFact,
  exampleTranslation,
  familyItemMeaning,
  localizeInlineNote,
  sentenceUsage,
  sentenceMemoryHook,
} from "@/lib/i18n";

const GREEK_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;
const DUP_ARTICLE_RE = /\b(der|die|das)\s+(?:\/\s*(?:der|die|das)\s+)?(der|die|das)\b/i;

describe("Article deduplication & auto-healing", () => {
  it("heals redundant compound article prefixes without losing learning state", () => {
    const learning = { interval: 7, reps: 4, ef: 2.6, nextReview: "2026-12-01" };
    const evidence = { activePassed: ["type", "mcq"], distinctDays: ["2026-11-20", "2026-11-21"] };

    const mod = sanitizeArticleWord({
      word: "der / die der Moderator / die Moderatorin",
      article: "der / die",
      type: "Nomen",
      learning,
      evidence,
    });
    expect(mod.word).toBe("der Moderator / die Moderatorin");
    expect(mod.article).toBe("der");
    expect(mod.learning).toEqual(learning);
    expect(mod.evidence).toEqual(evidence);

    const ang = sanitizeArticleWord({
      word: "der / die der/die Angehörige",
      article: "der / die",
      type: "Nomen",
    });
    expect(ang.word).toBe("der/die Angehörige");
    expect(ang.article).toBe("");
  });

  it("collapses repeated or mismatched consecutive articles and cleans plural duplicates", () => {
    expect(
      sanitizeArticleWord({ word: "der der Tisch", article: "der", plural: "die die Tische", type: "Nomen" }),
    ).toMatchObject({
      word: "der Tisch",
      article: "der",
      plural: "die Tische",
    });

    expect(
      sanitizeArticleWord({ word: "der die Zeit", article: "der", type: "Nomen" }),
    ).toMatchObject({
      word: "die Zeit",
      article: "die",
    });
  });

  it("preserves nouns whose stem starts with article-like letters (e.g. der Dieb)", () => {
    const res = sanitizeArticleWord({ word: "der Dieb", article: "der", type: "Nomen" });
    expect(res.word).toBe("der Dieb");
    expect(res.article).toBe("der");
  });

  it("clears stray articles from multi-word sentence expressions without duplicating", () => {
    const expr = normalizeEntry({
      word: "Die Gene machen 50 Prozent aus, die Umweltfaktoren die anderen 50 Prozent.",
      article: "die",
      type: "Ausdruck",
      meaning: { greek: ["Τα γονίδια αποτελούν το 50%"], english: ["Genes make up 50%"] },
    });
    expect(expr.word).toBe("Die Gene machen 50 Prozent aus, die Umweltfaktoren die anderen 50 Prozent.");
    expect(expr.article).toBe("");
  });
});

describe("Bilingual enrichment hydration preserves user progress", () => {
  it("propagates English vocabulary card fields without modifying learning or evidence", () => {
    const stored = {
      word: "die Erfahrung",
      type: "Nomen",
      article: "die",
      meaning: { greek: ["εμπειρία"], english: ["experience"] },
      usage: "Χρησιμοποιείται για προσωπική εμπειρία.",
      memoryHook: "erfahren = μαθαίνω από εμπειρία",
      etymology: "Από το fahren.",
      funFact: "Συχνό στον πληθυντικό.",
      examples: [{ de: "Ich habe gute Erfahrungen gemacht.", el: "Είχα καλές εμπειρίες." }],
      prefixFamily: [{ prefix: "er-", word: "erfahren", meaning: "μαθαίνω" }],
      family: { verbs: [{ word: "erfahren", meaning: "μαθαίνω" }], nouns: [], adjectives: [] },
      learning: { interval: 14, reps: 6, ef: 2.5, nextReview: "2026-12-10" },
      evidence: { distinctDays: ["2026-11-01", "2026-11-05"], totalCorrect: 8 },
    };

    const seed = {
      ...stored,
      usageEn: "Used for personal experience.",
      memoryHookEn: "erfahren = to learn through experience",
      etymologyEn: "From fahren.",
      funFactEn: "Common in the plural.",
      examples: [
        {
          de: "Ich habe gute Erfahrungen gemacht.",
          el: "Είχα καλές εμπειρίες.",
          en: "I had good experiences.",
        },
      ],
      prefixFamily: [{ prefix: "er-", word: "erfahren", meaning: "μαθαίνω", meaningEn: "to find out" }],
      family: {
        verbs: [{ word: "erfahren", meaning: "μαθαίνω", meaningEn: "to find out" }],
        nouns: [],
        adjectives: [],
      },
      learning: { interval: 1, reps: 0, ef: 2.5, nextReview: "2026-01-01" },
    };

    const merged = mergeSeedEnrichments(stored, seed);
    expect(wordUsage(merged, "en")).toBe("Used for personal experience.");
    expect(wordMemoryHook(merged, "en")).toBe("erfahren = to learn through experience");
    expect(wordEtymology(merged, "en")).toBe("From fahren.");
    expect(wordFunFact(merged, "en")).toBe("Common in the plural.");
    expect(exampleTranslation(merged.examples[0], "en")).toBe("I had good experiences.");
    expect(familyItemMeaning(merged.prefixFamily[0], "en")).toBe("to find out");
    expect(familyItemMeaning(merged.family.verbs[0], "en")).toBe("to find out");
    expect(localizeInlineNote("gleichgültig (ανάλογα με τα συμφραζόμενα)", "en")).toBe(
      "gleichgültig (depending on context)",
    );
    // Exact preservation of learning & evidence
    expect(merged.learning).toEqual(stored.learning);
    expect(merged.evidence).toEqual(stored.evidence);
  });

  it("propagates English sentence fields while preserving learning & evidence", () => {
    const sampleSeed = sentencesSeed[0] as Record<string, unknown>;
    const storedEntry = normalizeSentenceEntry(
      {
        ...sampleSeed,
        usageEn: "",
        memoryHookEn: "",
        examples: (sampleSeed.examples as Array<{ de: string; el: string; en?: string }>).map(
          ({ de, el }) => ({ de, el }),
        ),
        learning: {
          status: "mastered",
          repetitions: 5,
          intervalDays: 21,
          easeFactor: 2.6,
          nextReviewDate: "2026-12-20",
          lastReviewDate: "2026-11-20",
        },
      },
      String(sampleSeed.id),
    );

    const merged = mergeSentenceSeed([storedEntry], [sampleSeed]);
    expect(merged).toHaveLength(1);
    expect(sentenceUsage(merged[0], "en")).toBe(sampleSeed.usageEn);
    expect(sentenceMemoryHook(merged[0], "en")).toBe(sampleSeed.memoryHookEn);
    expect(merged[0].examples[0].en).toBeTruthy();
    expect(merged[0].learning).toEqual(storedEntry.learning);
  });
});

describe("Seed dataset quality invariants", () => {
  it("vocab-seed.json has 100% English card translations on curated base entries and zero duplicate articles or EN Greek leakage across all 533 entries", () => {
    expect(vocabSeed.length).toBeGreaterThanOrEqual(533);
    interface SeedVocabItem {
      word?: string;
      plural?: string;
      meaning?: { greek?: string[]; english?: string[] };
      usage?: string;
      usageEn?: string;
      memoryHook?: string;
      memoryHookEn?: string;
      etymology?: string;
      etymologyEn?: string;
      funFact?: string;
      funFactEn?: string;
      synonyms?: string[];
      antonyms?: string[];
      examples?: Array<{ de?: string; el?: string; en?: string }>;
      prefixFamily?: Array<{ word?: string; meaning?: string; meaningEn?: string }>;
      family?: {
        verbs?: Array<{ word?: string; meaning?: string; meaningEn?: string }>;
        nouns?: Array<{ word?: string; meaning?: string; meaningEn?: string }>;
        adjectives?: Array<{ word?: string; meaning?: string; meaningEn?: string }>;
      };
    }
    const allEntries = vocabSeed as SeedVocabItem[];
    for (let idx = 0; idx < allEntries.length; idx++) {
      const entry = allEntries[idx]!;
      const isBaseCurated = idx < 455;
      if (entry.meaning?.greek?.length) {
        expect(entry.meaning?.english?.length, `${entry.word} missing meaning.english`).toBeGreaterThan(0);
        for (const enMeaning of entry.meaning.english || []) {
          expect(GREEK_RE.test(enMeaning), `${entry.word} meaning.english has Greek`).toBe(false);
        }
      }
      if (isBaseCurated) {
        if (entry.usage) {
          expect(entry.usageEn, `${entry.word} missing usageEn`).toBeTruthy();
          expect(GREEK_RE.test(entry.usageEn || ""), `${entry.word} usageEn has Greek`).toBe(false);
        }
        if (entry.memoryHook) {
          expect(entry.memoryHookEn, `${entry.word} missing memoryHookEn`).toBeTruthy();
          expect(GREEK_RE.test(entry.memoryHookEn || ""), `${entry.word} memoryHookEn has Greek`).toBe(false);
        }
        if (entry.etymology) {
          expect(entry.etymologyEn, `${entry.word} missing etymologyEn`).toBeTruthy();
          expect(GREEK_RE.test(entry.etymologyEn || ""), `${entry.word} etymologyEn has Greek`).toBe(false);
        }
        if (entry.funFact) {
          expect(entry.funFactEn, `${entry.word} missing funFactEn`).toBeTruthy();
          expect(GREEK_RE.test(entry.funFactEn || ""), `${entry.word} funFactEn has Greek`).toBe(false);
        }
        for (const ex of entry.examples || []) {
          if (ex.el) {
            expect(ex.en, `${entry.word} example missing en`).toBeTruthy();
            expect(GREEK_RE.test(ex.en || ""), `${entry.word} example.en has Greek`).toBe(false);
          }
        }
        for (const pf of entry.prefixFamily || []) {
          if (pf.meaning) {
            expect(pf.meaningEn, `${entry.word} prefixFamily ${pf.word} missing meaningEn`).toBeTruthy();
            expect(GREEK_RE.test(pf.meaningEn || ""), `${entry.word} prefixFamily meaningEn has Greek`).toBe(false);
          }
        }
        if (entry.family) {
          for (const group of ["verbs", "nouns", "adjectives"] as const) {
            for (const item of entry.family[group] || []) {
              if (item.meaning) {
                expect(item.meaningEn, `${entry.word} family.${group} ${item.word} missing meaningEn`).toBeTruthy();
                expect(GREEK_RE.test(item.meaningEn || ""), `${entry.word} family meaningEn has Greek`).toBe(false);
              }
            }
          }
        }
      }
      // Every entry (including newly imported Module 1 entries) must have zero Greek leakage in EN mode
      expect(GREEK_RE.test(wordUsage(entry, "en")), `${entry.word} EN usage leaks Greek`).toBe(false);
      expect(GREEK_RE.test(wordMemoryHook(entry, "en")), `${entry.word} EN memoryHook leaks Greek`).toBe(false);
      expect(GREEK_RE.test(wordEtymology(entry, "en")), `${entry.word} EN etymology leaks Greek`).toBe(false);
      expect(GREEK_RE.test(wordFunFact(entry, "en")), `${entry.word} EN funFact leaks Greek`).toBe(false);
      for (const ex of entry.examples || []) {
        expect(GREEK_RE.test(exampleTranslation(ex, "en")), `${entry.word} EN example leaks Greek`).toBe(false);
      }
      for (const pf of entry.prefixFamily || []) {
        expect(GREEK_RE.test(familyItemMeaning(pf, "en")), `${entry.word} EN prefixFamily leaks Greek`).toBe(false);
      }
      for (const syn of entry.synonyms || []) {
        expect(GREEK_RE.test(localizeInlineNote(syn, "en")), `${entry.word} EN synonym leaks Greek`).toBe(false);
      }
      for (const ant of entry.antonyms || []) {
        expect(GREEK_RE.test(localizeInlineNote(ant, "en")), `${entry.word} EN antonym leaks Greek`).toBe(false);
      }
      expect(DUP_ARTICLE_RE.test(entry.word || ""), `${entry.word} has duplicate article`).toBe(false);
      if (typeof entry.plural === "string") {
        expect(DUP_ARTICLE_RE.test(entry.plural), `${entry.word} plural has duplicate article`).toBe(false);
      }
    }
  });

  it("sentences.json has 100% English translations with zero Greek leakage", () => {
    expect(sentencesSeed.length).toBeGreaterThanOrEqual(24);
    interface SeedSentenceItem {
      id?: string;
      meaning?: { el?: string; en?: string };
      usage?: string;
      usageEn?: string;
      memoryHook?: string;
      memoryHookEn?: string;
      examples?: Array<{ de?: string; el?: string; en?: string }>;
    }
    for (const s of sentencesSeed as SeedSentenceItem[]) {
      expect(s.meaning?.en, `${s.id} missing meaning.en`).toBeTruthy();
      expect(GREEK_RE.test(s.meaning.en), `${s.id} meaning.en has Greek`).toBe(false);
      if (s.usage) {
        expect(s.usageEn, `${s.id} missing usageEn`).toBeTruthy();
        expect(GREEK_RE.test(s.usageEn), `${s.id} usageEn has Greek`).toBe(false);
      }
      if (s.memoryHook) {
        expect(s.memoryHookEn, `${s.id} missing memoryHookEn`).toBeTruthy();
        expect(GREEK_RE.test(s.memoryHookEn), `${s.id} memoryHookEn has Greek`).toBe(false);
      }
      for (const ex of s.examples || []) {
        if (ex.el) {
          expect(ex.en, `${s.id} example missing en`).toBeTruthy();
          expect(GREEK_RE.test(ex.en), `${s.id} example.en has Greek`).toBe(false);
        }
      }
    }
  });
});

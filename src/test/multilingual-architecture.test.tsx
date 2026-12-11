import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import VOCAB_CORE from "@/data/core/vocab-core.json";
import SENTENCES_CORE from "@/data/core/sentences-core.json";
import PREFIXES_CORE from "@/data/core/prefixes-core.json";
import EL_PACK from "@/data/packs/el.pack.json";
import EN_PACK from "@/data/packs/en.pack.json";
import MODULE1_SEED from "@/data/b2-module1-seed.json";
import {
  LanguageProvider,
  useAppLang,
  wordPrimaryMeanings,
  wordSecondaryMeanings,
  wordUsage,
  wordMemoryHook,
  wordEtymology,
  wordFunFact,
  wordExampleTranslation,
  wordFamilyMemberMeaning,
  wordSynonymOrAntonymText,
  wordTypeLabel,
  phraseTypeLabel,
  prefixMeaning,
  sentencePrimaryMeaning,
  sentenceUsage,
  phraseExampleTranslation,
} from "@/core/i18n";
import {
  LANGUAGE_PACK_FORMAT,
  LANGUAGE_PACK_SCHEMA_VERSION,
  auditLanguagePackCompleteness,
  clearLanguageEngineCacheForTest,
  composeLegacyPhrases,
  composeLegacyVocab,
  composePhraseWithPacks,
  composeWordWithPacks,
  ensureLanguagePackLoaded,
  exportLanguagePack,
  getLoadedLanguagePack,
  getRegisteredLanguages,
  importLanguagePack,
  isLanguagePackLoaded,
  preloadAllBuiltinPacks,
  resetRegistryToDefaultsForTest,
  validateLanguagePack,
  type LanguagePackV1,
} from "@/core/language-engine";
import {
  PHRASES_MULTILINGUAL_MIGRATED_KEY,
  migrateStoredPhrasesToMultilingual,
  stripPhraseTranslations,
  type SentenceEntry,
} from "@/core/storage/phrase-store";
import {
  fullBackup,
  makeEvidence,
  mastery,
  migrateStoredVocabToMultilingual,
  normalizeEntry,
  parseImport,
  restoreState,
  stripWordTranslations,
} from "@/lib/wortwerk-data";
import { normalizeSentenceEntry } from "@/lib/sentences-data";

const GREEK_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;

describe("Multilingual Architecture & Language Packs", () => {
  beforeEach(async () => {
    window.localStorage.clear();
    clearLanguageEngineCacheForTest();
    resetRegistryToDefaultsForTest();
    await preloadAllBuiltinPacks();
  });

  afterEach(async () => {
    window.localStorage.clear();
    clearLanguageEngineCacheForTest();
    resetRegistryToDefaultsForTest();
    await preloadAllBuiltinPacks();
  });

  it("keeps German Core 100% free of Greek and preserves canonical IDs, EN purity, and lossless round-trip", () => {
    expect(VOCAB_CORE.length).toBeGreaterThanOrEqual(1661);
    expect(SENTENCES_CORE.length).toBe(24);
    expect(Object.keys(PREFIXES_CORE).length).toBe(24);

    expect(GREEK_RE.test(JSON.stringify(VOCAB_CORE))).toBe(false);
    expect(GREEK_RE.test(JSON.stringify(SENTENCES_CORE))).toBe(false);
    expect(GREEK_RE.test(JSON.stringify(PREFIXES_CORE))).toBe(false);
    expect(GREEK_RE.test(JSON.stringify(EN_PACK))).toBe(false);

    // Every core vocab word has a stable unique ID
    const vocabIds = new Set(VOCAB_CORE.map((w) => w.id));
    expect(vocabIds.size).toBe(VOCAB_CORE.length);

    // Every core phrase has a canonical S-ID
    const phraseIds = new Set(SENTENCES_CORE.map((s) => s.id));
    expect(phraseIds.size).toBe(24);
    for (const s of SENTENCES_CORE) {
      expect(s.id).toMatch(/^S\d{4}$/);
    }

    // Reconstruct full legacy-shaped vocab & phrases
    const legacyVocab = composeLegacyVocab(
      VOCAB_CORE as any[],
      EL_PACK as unknown as LanguagePackV1,
      EN_PACK as unknown as LanguagePackV1,
    );
    const legacyPhrases = composeLegacyPhrases(
      SENTENCES_CORE as any[],
      EL_PACK as unknown as LanguagePackV1,
      EN_PACK as unknown as LanguagePackV1,
    );

    expect(legacyVocab).toHaveLength(VOCAB_CORE.length);
    expect(legacyPhrases).toHaveLength(24);
    for (let i = 0; i < legacyVocab.length; i++) {
      expect(legacyVocab[i]!.id).toBe(VOCAB_CORE[i]!.id);
      expect(legacyVocab[i]!.word).toBe(VOCAB_CORE[i]!.word);
    }
    for (let i = 0; i < legacyPhrases.length; i++) {
      expect(legacyPhrases[i]!.id).toBe(SENTENCES_CORE[i]!.id);
      expect(legacyPhrases[i]!.sentence).toBe(SENTENCES_CORE[i]!.sentence);
      expect(legacyPhrases[i]!.meaning?.el.length).toBeGreaterThan(0);
      expect(legacyPhrases[i]!.meaning?.en.length).toBeGreaterThan(0);
    }
  });

  it("lazy-loads only the requested Language Pack and deduplicates concurrent loads", async () => {
    clearLanguageEngineCacheForTest();
    resetRegistryToDefaultsForTest();

    expect(isLanguagePackLoaded("el")).toBe(false);
    expect(isLanguagePackLoaded("en")).toBe(false);

    const pEn = await ensureLanguagePackLoaded("en");
    expect(pEn?.lang).toBe("en");
    expect(isLanguagePackLoaded("en")).toBe(true);
    expect(isLanguagePackLoaded("el")).toBe(false);

    const [pEl1, pEl2] = await Promise.all([
      ensureLanguagePackLoaded("el"),
      ensureLanguagePackLoaded("el"),
    ]);
    expect(pEl1).toBe(pEl2);
    expect(isLanguagePackLoaded("el")).toBe(true);
  });

  it("dynamically adds a 3rd Language Pack (mock Russian in test) without touching Core or User Progress", () => {
    const coreSample = VOCAB_CORE[0]!;
    const trackedWord = normalizeEntry({
      ...coreSample,
      learning: { timesSeen: 5, timesCorrect: 5, confidence: 4, nextReview: 999_999 },
      fav: true,
    });
    trackedWord.evidence = [
      makeEvidence(trackedWord, true, {
        timestamp: 1_700_000_000_000,
        mode: "recall",
        contextId: "c1",
        context: "c1",
        prompt: "p",
        answer: trackedWord.word,
        exact: true,
        articleCorrect: true,
        sessionId: "s1",
      }),
    ];
    const masteryBefore = mastery(trackedWord);

    const mockRuPack: LanguagePackV1 = {
      format: LANGUAGE_PACK_FORMAT,
      schemaVersion: LANGUAGE_PACK_SCHEMA_VERSION,
      lang: "ru",
      nativeName: "Русский",
      shortLabel: "RU",
      version: "1.0.0",
      wordTypes: { Adverb: "Наречие", Nomen: "Существительное", Sonstiges: "Другое" },
      phraseTypes: { polite_request: "Вежливая просьба" },
      prefixes: { "be-": { label: "be-", meaning: "Направляет действие на объект." } },
      ui: {
        "sentenceEval.exact": "Совершенно верно!",
        "Word Detail": "Детали слова",
      },
      vocab: {
        [String(coreSample.id)]: {
          meanings: ["тогда", "в то время"],
          usage: "Относится к моменту в прошлом.",
          memoryHook: "da + mal",
          etymology: "Из средневерхненемецкого",
          funFact: "Факт о слове damals",
          exampleTranslations: { "0": "Тогда всё было иначе." },
        },
      },
      phrases: {
        S0001: {
          meaning: "Не могли бы вы передать соль?",
          usage: "Вежливая просьба за столом.",
          exampleTranslations: { "0": "Простите, передайте соль." },
        },
      },
    };

    const res = importLanguagePack(JSON.stringify(mockRuPack));
    expect(res.ok).toBe(true);
    expect(getRegisteredLanguages().some((d) => d.code === "ru")).toBe(true);

    // Strictly serves Russian with zero Greek/English mixing
    expect(wordPrimaryMeanings(trackedWord, "ru")).toEqual(["тогда", "в то время"]);
    expect(wordSecondaryMeanings(trackedWord, "ru")).toEqual([]);
    expect(wordUsage(trackedWord, "ru")).toBe("Относится к моменту в прошлом.");
    expect(wordExampleTranslation(trackedWord, 0, coreSample.examples[0], "ru")).toBe(
      "Тогда всё было иначе.",
    );
    expect(wordTypeLabel(coreSample.type, "ru")).toBe("Другое");
    expect(wordTypeLabel("Adverb", "ru")).toBe("Наречие");
    expect(phraseTypeLabel("polite_request", "ru")).toBe("Вежливая просьба");
    expect(prefixMeaning("be-", "ru")?.meaning).toBe("Направляет действие на объект.");
    expect(sentencePrimaryMeaning({ id: "S0001", sentence: SENTENCES_CORE[0]!.sentence }, "ru")).toBe(
      "Не могли бы вы передать соль?",
    );

    // Core data & mastery state stay identical
    expect(trackedWord.word).toBe(coreSample.word);
    expect(mastery(trackedWord)).toEqual(masteryBefore);

    // Renders dynamically in LanguageProvider switcher & consumes UI strings
    function Harness() {
      const { lang, availableLanguages, setLang, t } = useAppLang();
      return (
        <div>
          <span data-testid="active-lang">{lang}</span>
          <span data-testid="langs">{availableLanguages.map((l) => l.code).join(",")}</span>
          <span data-testid="label">{t("Λεπτομέρειες", "Word Detail")}</span>
          <button type="button" onClick={() => setLang("ru")}>
            switch-ru
          </button>
        </div>
      );
    }

    render(
      <LanguageProvider>
        <Harness />
      </LanguageProvider>,
    );

    expect(screen.getByTestId("langs").textContent).toContain("ru");
    act(() => {
      screen.getByText("switch-ru").click();
    });
    expect(screen.getByTestId("active-lang").textContent).toBe("ru");
    expect(screen.getByTestId("label").textContent).toBe("Детали слова");

    // Re-exporting ru pack preserves translations
    const exportedRu = exportLanguagePack("ru");
    expect(exportedRu.vocab[String(coreSample.id)]?.meanings).toEqual(["тогда", "в то время"]);
  });

  it("performs idempotent & reversible progress migration for both vocab and phrases while keeping custom edits", () => {
    const coreWord = VOCAB_CORE[0]!;
    const legacySeedWord = composeWordWithPacks(coreWord as any);
    const customEditedCore = {
      ...legacySeedWord,
      usage: "Η δική μου προσαρμοσμένη σημείωση",
      learning: { timesSeen: 4, timesCorrect: 3, confidence: 3, nextReview: 456_789 },
      fav: true,
    };
    const userCustomWord = normalizeEntry({
      word: "der Sonnenuntergang",
      type: "Nomen",
      article: "der",
      meaning: { greek: ["ηλιοβασίλεμα"], english: ["sunset"] },
      examples: [{ de: "Der Sonnenuntergang ist schön.", el: "Το ηλιοβασίλεμα είναι όμορφο.", en: "The sunset is beautiful." }],
      learning: { timesSeen: 2, timesCorrect: 2, confidence: 2, nextReview: 789 },
    });

    const elPack = getLoadedLanguagePack("el");
    const enPack = getLoadedLanguagePack("en");

    // 1st Vocab Migration
    const mig1 = migrateStoredVocabToMultilingual(
      [customEditedCore, userCustomWord],
      VOCAB_CORE as any[],
      { el: elPack, en: enPack },
    );
    expect(mig1.changed).toBe(true);
    expect(mig1.vocab[0]!.meaning).toBeUndefined();
    expect(mig1.vocab[0]!.usage).toBeUndefined();
    expect(mig1.vocab[0]!.learning).toEqual(customEditedCore.learning);
    expect(mig1.vocab[0]!.fav).toBe(true);
    expect(mig1.overlayUpdates.el?.[String(coreWord.id)]?.usage).toBe("Η δική μου προσαρμοσμένη σημείωση");
    expect(mig1.overlayUpdates.el?.[userCustomWord.id]?.meanings).toEqual(["ηλιοβασίλεμα"]);
    expect(mig1.overlayUpdates.en?.[userCustomWord.id]?.meanings).toEqual(["sunset"]);

    // 2nd Vocab Migration -> Strictly Idempotent
    const mig2 = migrateStoredVocabToMultilingual(
      mig1.vocab,
      VOCAB_CORE as any[],
      { el: elPack, en: enPack },
    );
    expect(mig2.changed).toBe(false);
    expect(Object.keys(mig2.overlayUpdates)).toHaveLength(0);

    // Phrases Migration
    const corePhrase = normalizeSentenceEntry(composePhraseWithPacks(SENTENCES_CORE[0] as any), "S0001");
    const customPhrase: SentenceEntry = normalizeSentenceEntry(
      {
        id: "S0999",
        sentence: "Ende gut, alles gut.",
        type: "idiom",
        cefr: "B1",
        meaning: { el: "Τέλος καλό, όλα καλά.", en: "All's well that ends well." },
        usage: "Παροιμία",
        examples: [{ de: "Ende gut, alles gut!", el: "Τέλος καλό, όλα καλά!", en: "All's well that ends well!" }],
      },
      "S0999",
    );
    const pMig1 = migrateStoredPhrasesToMultilingual(
      [corePhrase, customPhrase],
      SENTENCES_CORE as any[],
      { el: elPack, en: enPack },
    );
    expect(pMig1.changed).toBe(true);
    expect(pMig1.phrases[0]!.meaning).toEqual({ el: "", en: "" });
    expect(pMig1.overlayUpdates.el?.S0999?.meaning).toBe("Τέλος καλό, όλα καλά.");
    expect(pMig1.overlayUpdates.en?.S0999?.meaning).toBe("All's well that ends well.");
    // Identical built-in phrase doesn't pollute overlay
    expect(pMig1.overlayUpdates.el?.S0001).toBeUndefined();

    // 2nd Phrases Migration -> Idempotent
    const pMig2 = migrateStoredPhrasesToMultilingual(
      pMig1.phrases,
      SENTENCES_CORE as any[],
      { el: elPack, en: enPack },
    );
    expect(pMig2.changed).toBe(false);
    expect(stripPhraseTranslations(customPhrase).examples).toEqual([{ de: "Ende gut, alles gut!" }]);
    expect(PHRASES_MULTILINGUAL_MIGRATED_KEY).toBe("wortwerk-phrases-migrated-v1");

    // Full backup export enriches stripped vocab back cleanly & restores without data loss
    const strippedBack = stripWordTranslations(customEditedCore);
    const backup = fullBackup([strippedBack], { xp: 77, streak: 4 });
    expect(backup.state.vocab[0].meaning.greek).toEqual(legacySeedWord.meaning.greek);
    const parsed = parseImport(JSON.stringify(backup));
    const restored = restoreState({ vocab: [], meta: {} }, parsed);
    expect(restored.vocab[0].learning).toEqual(customEditedCore.learning);
    expect(restored.vocab[0].fav).toBe(true);
    expect(restored.meta.xp).toBe(77);
  });

  it("maintains compatibility with B2 Module JSON, legacy DE+EL+EN JSON, and rejects malformed Language Packs safely", () => {
    // B2 module JSON still parses and normalizes cleanly
    const mod1First = MODULE1_SEED.words[0]!;
    const parsedMod = parseImport(JSON.stringify([mod1First]));
    expect(parsedMod.vocab).toHaveLength(1);
    expect(parsedMod.vocab[0]!.word).toBe(mod1First.word);

    // Invalid packs rejected cleanly
    const badFormat = validateLanguagePack({ format: "wrong", schemaVersion: 1, lang: "fr" });
    expect(badFormat.valid).toBe(false);
    expect(badFormat.errors.length).toBeGreaterThan(0);

    const badVersion = validateLanguagePack({
      format: LANGUAGE_PACK_FORMAT,
      schemaVersion: 99,
      lang: "fr",
    });
    expect(badVersion.valid).toBe(false);

    // Unknown IDs warn rather than crash or invent records
    const partialWithUnknown = validateLanguagePack({
      format: LANGUAGE_PACK_FORMAT,
      schemaVersion: LANGUAGE_PACK_SCHEMA_VERSION,
      lang: "es",
      nativeName: "Español",
      shortLabel: "ES",
      wordTypes: {},
      phraseTypes: {},
      prefixes: {},
      ui: {},
      vocab: { "non-existent-id": { meanings: ["prueba"] } },
      phrases: { S9999: { meaning: "inexistente" } },
    });
    expect(partialWithUnknown.valid).toBe(true);
    expect(partialWithUnknown.warnings.length).toBe(2);
    expect(partialWithUnknown.stats.unknownVocabIds).toEqual(["non-existent-id"]);
    expect(partialWithUnknown.stats.unknownPhraseIds).toEqual(["S9999"]);

    // Completeness audit reports accurate stats
    const prefixKeys = (Array.isArray(PREFIXES_CORE) ? PREFIXES_CORE : Object.keys(PREFIXES_CORE)) as string[];
    const elAudit = auditLanguagePackCompleteness(
      "el",
      VOCAB_CORE as any[],
      SENTENCES_CORE as any[],
      prefixKeys,
    );
    const enAudit = auditLanguagePackCompleteness(
      "en",
      VOCAB_CORE as any[],
      SENTENCES_CORE as any[],
      prefixKeys,
    );
    expect(elAudit.totalVocab).toBe(VOCAB_CORE.length);
    // 21 entries in Module 5 source JSON had Arabic instead of Greek, so Greek was intentionally left empty
    expect(elAudit.vocabTranslated).toBe(VOCAB_CORE.length - 21);
    expect(elAudit.vocabPct).toBeGreaterThanOrEqual(98);
    expect(elAudit.phrasesPct).toBe(100);
    expect(elAudit.prefixesTranslated).toBe(24);
    expect(enAudit.vocabPct).toBe(100);
    expect(enAudit.phrasesPct).toBe(100);
    expect(enAudit.prefixesTranslated).toBe(24);
  });

  it("enforces strict EL/EN separation across all active resolvers", () => {
    for (const w of VOCAB_CORE as any[]) {
      expect(wordSecondaryMeanings(w, "en")).toEqual([]);
      expect(wordSecondaryMeanings(w, "el")).toEqual([]);

      const enTexts = [
        ...wordPrimaryMeanings(w, "en"),
        wordUsage(w, "en"),
        wordMemoryHook(w, "en"),
        wordEtymology(w, "en"),
        wordFunFact(w, "en"),
        ...(Array.isArray(w.examples)
          ? w.examples.map((ex: any, idx: number) => wordExampleTranslation(w, idx, ex, "en"))
          : []),
        ...(Array.isArray(w.prefixFamily)
          ? w.prefixFamily.map((pf: any, idx: number) =>
              wordFamilyMemberMeaning(w, pf, "en", "prefixFamily", idx),
            )
          : []),
        ...(Array.isArray(w.synonyms)
          ? w.synonyms.map((s: string, idx: number) =>
              wordSynonymOrAntonymText(w, s, idx, "synonyms", "en"),
            )
          : []),
        ...(Array.isArray(w.antonyms)
          ? w.antonyms.map((a: string, idx: number) =>
              wordSynonymOrAntonymText(w, a, idx, "antonyms", "en"),
            )
          : []),
      ];
      for (const txt of enTexts) {
        expect(GREEK_RE.test(txt), `Greek leaked into EN view for ${w.word}: ${txt}`).toBe(false);
      }
    }

    for (const p of SENTENCES_CORE as any[]) {
      const enPhraseTexts = [
        sentencePrimaryMeaning(p, "en"),
        sentenceUsage(p, "en"),
        ...(Array.isArray(p.examples)
          ? p.examples.map((ex: any, idx: number) => phraseExampleTranslation(p, idx, ex, "en"))
          : []),
      ];
      for (const txt of enPhraseTexts) {
        expect(GREEK_RE.test(txt), `Greek leaked into EN phrase ${p.id}: ${txt}`).toBe(false);
      }
    }
  });

  it("registers built-in Russian (РУ) pack, lazy-loads it, resolves remapped B2/B1 words & UI without Greek leakage", async () => {
    clearLanguageEngineCacheForTest();
    resetRegistryToDefaultsForTest();

    const langs = getRegisteredLanguages();
    expect(langs.map((l) => l.code)).toEqual(["el", "en", "ru"]);
    expect(langs.find((l) => l.code === "ru")?.shortLabel).toBe("РУ");
    expect(langs.find((l) => l.code === "ru")?.nativeName).toBe("Русский");
    expect(isLanguagePackLoaded("ru")).toBe(false);

    const ruPack = await ensureLanguagePackLoaded("ru");
    expect(ruPack).not.toBeNull();
    expect(isLanguagePackLoaded("ru")).toBe(true);

    const validation = validateLanguagePack(ruPack);
    expect(validation.valid).toBe(true);
    expect(validation.stats.unknownVocabIds).toEqual([]);
    expect(validation.stats.vocabEntries).toBe(1180);
    expect(validation.stats.prefixesCount).toBe(24);

    // Remapped canonical Core word from Module 1 ("das Unternehmen") resolves Russian cleanly
    const unternehmen = (VOCAB_CORE as any[]).find((w) => w.word === "das Unternehmen");
    expect(unternehmen).toBeDefined();
    expect(wordPrimaryMeanings(unternehmen, "ru")).toEqual(["предприятие", "начинание"]);
    expect(wordEtymology(unternehmen, "ru")).toContain("unternehmen");
    expect(wordTypeLabel("Nomen", "ru")).toBe("Существительное");
    expect(prefixMeaning("be-", "ru")?.meaning).toBeTruthy();

    // No Greek leakage across Russian vocab resolvers or UI strings
    for (const w of VOCAB_CORE as any[]) {
      const ruTexts = [
        ...wordPrimaryMeanings(w, "ru"),
        wordUsage(w, "ru"),
        wordMemoryHook(w, "ru"),
        wordEtymology(w, "ru"),
        wordFunFact(w, "ru"),
        ...(Array.isArray(w.examples)
          ? w.examples.map((ex: any, idx: number) => wordExampleTranslation(w, idx, ex, "ru"))
          : []),
      ];
      for (const txt of ruTexts) {
        expect(
          GREEK_RE.test(txt.replace(/\*χ/g, "*x")),
          `Greek leaked into RU view for ${w.word}: ${txt}`,
        ).toBe(false);
      }
    }

    const prefixKeys = (Array.isArray(PREFIXES_CORE) ? PREFIXES_CORE : Object.keys(PREFIXES_CORE)) as string[];
    const ruAudit = auditLanguagePackCompleteness(
      "ru",
      VOCAB_CORE as any[],
      SENTENCES_CORE as any[],
      prefixKeys,
    );
    expect(ruAudit.vocabTranslated).toBe(1180);
    expect(ruAudit.prefixesTranslated).toBe(24);
    expect(ruAudit.uiPct).toBe(100);

    // LanguageProvider switching to "ru" renders Russian UI strings cleanly
    function RuHarness() {
      const { lang, setLang, t, availableLanguages } = useAppLang();
      return (
        <div>
          <span data-testid="ru-langs">{availableLanguages.map((d) => d.shortLabel).join(",")}</span>
          <span data-testid="ru-lang">{lang}</span>
          <span data-testid="ru-home">{t("Αρχική", "Home")}</span>
          <span data-testid="ru-title">{t("Επιλέξτε το επίπεδο μελέτης σας", "Choose your study level")}</span>
          <button type="button" onClick={() => setLang("ru")}>
            pick-ru
          </button>
        </div>
      );
    }

    render(
      <LanguageProvider>
        <RuHarness />
      </LanguageProvider>,
    );

    expect(screen.getByTestId("ru-langs").textContent).toBe("ΕΛ,EN,РУ");
    act(() => {
      screen.getByText("pick-ru").click();
    });
    expect(screen.getByTestId("ru-lang").textContent).toBe("ru");
    expect(screen.getByTestId("ru-home").textContent).toBe("Главная");
    expect(screen.getByTestId("ru-title").textContent).toBe("Выберите уровень обучения");
  });
});

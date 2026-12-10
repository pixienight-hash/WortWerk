import { describe, expect, it, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { VOCAB_SEED as vocabSeed, SENTENCES_SEED as sentencesSeed } from "@/test/helpers/composed-seed";
import {
  APP_LANG_STORAGE_KEY,
  LanguageProvider,
  auditSentenceEnglishLocalization,
  auditVocabEnglishLocalization,
  auditWordEnglishLocalization,
  exampleTranslation,
  familyItemMeaning,
  hasGreekText,
  localizeInlineNote,
  sentenceMemoryHook,
  sentencePrimaryMeaning,
  sentenceSecondaryMeaning,
  sentenceUsage,
  wordEtymology,
  wordFunFact,
  wordMemoryHook,
  wordPrimaryMeanings,
  wordSecondaryMeanings,
  wordUsage,
  type AppLang,
  type Word,
} from "@/core";
import { WordCardBack } from "@/modules/games-practice/components/games/WordCardBack";
import { FlashcardQ } from "@/modules/games-practice/components/games/FlashcardQ";
import { selectRecallPrompt } from "@/modules/games-practice/services/question-builder";
import { WordDetailSheet } from "@/modules/vocabulary/components/WordDetailSheet";
import { WordFamilyModal } from "@/modules/word-families/components/WordFamilyModal";
import { hydrateVocabCollection, normalizeEntry, safeMerge } from "@/modules/vocabulary/services/normalize";
import { parseImport } from "@/modules/vocabulary/services/import-parser";
import {
  buildSentenceQuestion,
  normalizeSentenceEntry,
  type SentenceEntry,
} from "@/modules/sentences/services/sentence-engine";
import {
  DEFAULT_SENTENCE_META,
  isExpressionEntry,
  isSentenceOnlyEntry,
} from "@/core/storage/phrase-store";
import { buildExpressionSession } from "@/modules/expressions/services/expressions-service";
import SentenceLearnView from "@/modules/sentences/components/SentenceLearnView";
import { ExpressionPracticeView } from "@/modules/expressions/components/ExpressionPracticeView";

function renderWithLang(lang: AppLang, ui: React.ReactElement) {
  window.localStorage.setItem(APP_LANG_STORAGE_KEY, lang);
  return render(<LanguageProvider>{ui}</LanguageProvider>);
}

describe("Flashcard & Vocabulary English Localization Audit", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  const sampleB2Word: Word = vocabSeed.find((w) => w.word === "verurteilen") as Word;
  const sampleB1Word: Word = vocabSeed.find((w) => w.word === "vorzeitig") as Word;
  const sampleSynonymNoteWord: Word = vocabSeed.find((w) => w.word === "ignorant") as Word;

  it("renders all back-side flashcard fields in English with zero Greek leakage for B2 & B1 words", () => {
    expect(sampleB2Word).toBeTruthy();
    const { container, unmount } = renderWithLang(
      "en",
      <WordCardBack word={sampleB2Word} flipHint="Tap to flip back" />,
    );

    const text = container.textContent || "";
    expect(text).toContain("verurteilen");
    expect(text).toContain("to condemn");
    expect(text).toContain("Regular: verurteilt");
    expect(text).toContain("He was sentenced to five years in prison.");
    expect(text).toContain("Er wurde zu fünf Jahren Gefängnis verurteilt.");
    expect(text).toContain("Word Family:");
    expect(text).toContain("to judge");
    expect(text).toContain("Etymology:");
    expect(text).toContain("Good to know:");
    expect(hasGreekText(text)).toBe(false);
    expect(screen.queryByTestId("missing-en-translation-notice")).toBeNull();
    unmount();

    // Also verify B1 word with inline Greek parenthetical note in antonyms
    expect(sampleB1Word).toBeTruthy();
    const b1Res = renderWithLang("en", <WordCardBack word={sampleB1Word} />);
    const b1Text = b1Res.container.textContent || "";
    expect(b1Text).toContain("termingerecht (depending on context)");
    expect(hasGreekText(b1Text)).toBe(false);
    b1Res.unmount();
  });

  it("preserves full Greek flashcard back-side behavior when app language is Greek", () => {
    const { container, unmount } = renderWithLang(
      "el",
      <WordCardBack word={sampleB2Word} flipHint="Πάτησε για επιστροφή" />,
    );

    const text = container.textContent || "";
    expect(text).toContain("verurteilen");
    expect(text).toContain("καταδικάζω");
    expect(text).toContain("Καταδικάστηκε σε πέντε χρόνια φυλάκιση.");
    expect(text).toContain("Ετυμολογία:");
    expect(text).toContain("Οικογένεια λέξεων:");
    expect(hasGreekText(text)).toBe(true);
    unmount();
  });

  it("flips FlashcardQ cleanly in English with zero Greek characters on front or back", () => {
    const { container, unmount } = renderWithLang(
      "en",
      <FlashcardQ
        item={{ word: sampleSynonymNoteWord, type: "flashcard" }}
        onRecord={() => {}}
        onNext={() => {}}
      />,
    );

    expect(hasGreekText(container.textContent || "")).toBe(false);
    expect(container.textContent).toContain("ignorant");
    fireEvent.click(screen.getByText("Tap to flip card"));

    const flippedText = container.textContent || "";
    expect(flippedText).toContain("gleichgültig (depending on context)");
    expect(flippedText).toContain("Etymology:");
    expect(hasGreekText(flippedText)).toBe(false);
    unmount();
  });

  it("renders WordDetailSheet and WordFamilyModal in English without leaking Greek", () => {
    const detail = renderWithLang(
      "en",
      <WordDetailSheet word={sampleB2Word} vocab={[sampleB2Word]} onClose={() => {}} />,
    );
    const detailText = document.body.textContent || "";
    expect(detailText).toContain("verurteilen");
    expect(detailText).toContain("Origin & Etymology");
    expect(detailText).toContain("Good to know");
    expect(detailText).toContain("Word family");
    expect(hasGreekText(detailText)).toBe(false);
    detail.unmount();

    const fam = renderWithLang(
      "en",
      <WordFamilyModal word={sampleB2Word} vocab={[sampleB2Word]} onClose={() => {}} />,
    );
    const famText = document.body.textContent || "";
    expect(famText).toContain("Word Family");
    expect(famText).toContain("separable");
    expect(famText).toContain("to condemn");
    expect(hasGreekText(famText)).toBe(false);
    fam.unmount();
  });

  it("does NOT silently fall back to Greek in English mode for imported words lacking English translations", () => {
    const greekOnlyImportedB2: Word = normalizeEntry({
      word: "die Nachhaltigkeit",
      type: "Nomen",
      cefr: "B2",
      article: "die",
      plural: "die Nachhaltigkeiten",
      meaning: { greek: ["βιωσιμότητα"], english: [] },
      usage: "Χρησιμοποιείται συχνά για το περιβάλλον και την οικονομία.",
      memoryHook: "Σκέψου κάτι που κρατάει (halten) για καιρό μετά (nach).",
      etymology: "Από το επίθετο nachhaltig (μακροπρόθεσμος, βιώσιμος).",
      funFact: "Ο όρος προέρχεται από τη γερμανική δασοκομία του 18ου αιώνα.",
      examples: [
        {
          de: "Nachhaltigkeit spielt heute eine zentrale Rolle.",
          el: "Η βιωσιμότητα παίζει σήμερα κεντρικό ρόλο.",
        },
      ],
      prefixFamily: [
        { prefix: "nach-", word: "nachhalten", meaning: "διαρκώ, έχω διάρκεια", separable: true },
      ],
      synonyms: ["die Zukunftsfähigkeit"],
      antonyms: ["die Verschwendung"],
    });

    // Pure helpers must return empty / no Greek in EN, and full Greek in EL
    expect(wordPrimaryMeanings(greekOnlyImportedB2, "en")).toEqual([]);
    expect(wordSecondaryMeanings(greekOnlyImportedB2, "en")).toEqual([]);
    expect(wordUsage(greekOnlyImportedB2, "en")).toBe("");
    expect(wordMemoryHook(greekOnlyImportedB2, "en")).toBe("");
    expect(wordEtymology(greekOnlyImportedB2, "en")).toBe("");
    expect(wordFunFact(greekOnlyImportedB2, "en")).toBe("");
    expect(exampleTranslation(greekOnlyImportedB2.examples[0], "en")).toBe("");
    expect(familyItemMeaning(greekOnlyImportedB2.prefixFamily[0], "en")).toBe("");

    // Greek mode stays intact
    expect(wordPrimaryMeanings(greekOnlyImportedB2, "el")).toEqual(["βιωσιμότητα"]);
    expect(wordEtymology(greekOnlyImportedB2, "el")).toContain("Από το επίθετο nachhaltig");

    // Audit detector accurately reports all missing English fields without inventing translations
    const audit = auditWordEnglishLocalization(greekOnlyImportedB2);
    expect(audit.hasMissingTranslations).toBe(true);
    expect(audit.missingFields).toEqual(
      expect.arrayContaining([
        "meaning.english",
        "usageEn",
        "memoryHookEn",
        "etymologyEn",
        "funFactEn",
        "examples.en",
        "prefixFamily.meaningEn",
      ]),
    );

    // Rendered English flashcard back keeps German word & German example, shows missing notice, zero Greek
    const { container, unmount } = renderWithLang(
      "en",
      <WordCardBack word={greekOnlyImportedB2} />,
    );
    const rendered = container.textContent || "";
    expect(rendered).toContain("die Nachhaltigkeit");
    expect(rendered).toContain("Nachhaltigkeit spielt heute eine zentrale Rolle.");
    expect(screen.getByTestId("missing-en-translation-notice")).toBeTruthy();
    expect(hasGreekText(rendered)).toBe(false);
    unmount();
  });

  it("never falls back to Greek cues in selectRecallPrompt when app language is English", () => {
    const wordWithPriorSuccess: Word = {
      ...sampleSynonymNoteWord,
      evidence: [
        {
          mode: "recall",
          status: "exact",
          prompt: "ignorant · uninformed",
          contextId: "ignorant · uninformed",
          timestamp: Date.now() - 10_000,
        },
      ],
    };
    const cue = selectRecallPrompt(wordWithPriorSuccess, "en");
    expect(cue.cueLabel).not.toBe("EL");
    expect(hasGreekText(cue.prompt)).toBe(false);
  });

  it("hydrates verified English enrichments onto legacy stored words even when Greek sense wording shifted", () => {
    const legacyStoredWord: Word = {
      word: "verurteilen",
      type: "Verb",
      cefr: "B2",
      meaning: { greek: ["καταδικάζω (παλιά εγγραφή)"], english: [] },
      usage: "regelmäßig: verurteilt, verurteilte, hat verurteilt",
      etymology: "Παλιά ελληνική ετυμολογία.",
      examples: [
        {
          de: "Er wurde zu fünf Jahren Gefängnis verurteilt.",
          el: "Καταδικάστηκε σε πέντε χρόνια φυλάκιση.",
        },
      ],
      learning: { confidence: 4, timesSeen: 12, timesCorrect: 11, nextReview: 9999999999 },
      evidence: [{ id: "ev-1", mode: "recall", status: "exact", timestamp: 1700000000000 }],
    };

    const { vocab } = hydrateVocabCollection([legacyStoredWord], [sampleB2Word]);
    const hydrated = vocab.find((w) => w.word === "verurteilen")!;
    expect(hydrated).toBeTruthy();
    expect(wordPrimaryMeanings(hydrated, "en")).toEqual(["to condemn", "to sentence"]);
    expect(wordEtymology(hydrated, "en")).toContain("Old High German");
    expect(wordFunFact(hydrated, "en")).toContain("Outside court");
    expect(exampleTranslation(hydrated.examples[0], "en")).toBe(
      "He was sentenced to five years in prison.",
    );
    // Learning & evidence preserved verbatim
    expect(hydrated.learning).toEqual(legacyStoredWord.learning);
    expect(hydrated.evidence).toEqual(legacyStoredWord.evidence);
    // Original Greek wording preserved
    expect(hydrated.meaning.greek).toEqual(["καταδικάζω (παλιά εγγραφή)"]);
  });

  it("supports optional English snake_case aliases in normalizeEntry without changing JSON schema", () => {
    const entry = normalizeEntry({
      word: "die Verantwortung",
      type: "Nomen",
      cefr: "B2",
      meaning_el: "ευθύνη",
      meaning_en: "responsibility",
      usage_en: "Commonly used with tragen or übernehmen.",
      etymology_en: "From verantworten (to answer for).",
      fun_fact_en: "Literally 'answering before someone'.",
      memory_hook_en: "Antwort (answer) inside Verantwortung.",
      example_de: "Sie trägt große Verantwortung.",
      example_el: "Φέρει μεγάλη ευθύνη.",
      example_en: "She bears great responsibility.",
    });

    expect(wordPrimaryMeanings(entry, "en")).toEqual(["responsibility"]);
    expect(wordUsage(entry, "en")).toBe("Commonly used with tragen or übernehmen.");
    expect(wordEtymology(entry, "en")).toBe("From verantworten (to answer for).");
    expect(wordFunFact(entry, "en")).toBe("Literally 'answering before someone'.");
    expect(wordMemoryHook(entry, "en")).toBe("Antwort (answer) inside Verantwortung.");
    expect(exampleTranslation(entry.examples[0], "en")).toBe("She bears great responsibility.");
  });

  it("localizes Sentence & Expression flashcards and quiz options in English without Greek leakage", () => {
    const normalizedEntries: SentenceEntry[] = sentencesSeed.map((s, idx) =>
      normalizeSentenceEntry(s as unknown as Record<string, unknown>, `seed-${idx}`),
    );
    const sentenceItems = normalizedEntries.filter(isSentenceOnlyEntry);
    const exprItems = normalizedEntries.filter(isExpressionEntry);
    expect(sentenceItems.length).toBeGreaterThan(0);
    expect(exprItems.length).toBeGreaterThan(0);

    // Sentence quiz bedeutung in EN must have no Greek label or sublabel
    const q = buildSentenceQuestion(sentenceItems[0]!, "bedeutung", sentenceItems, {
      promptLanguage: "en",
      rng: () => 0.25,
    });
    for (const opt of q.options || []) {
      expect(hasGreekText(opt.label)).toBe(false);
      expect(hasGreekText(opt.sublabel || "")).toBe(false);
    }

    // Expression session in EN must have no Greek option label
    const exprQs = buildExpressionSession(exprItems, "bedeutung", "en", 4);
    for (const eq of exprQs) {
      for (const opt of eq.options || []) {
        expect(hasGreekText(opt.label)).toBe(false);
      }
    }

    // SentenceLearnView flashcard flip in EN
    const sl = renderWithLang(
      "en",
      <SentenceLearnView
        sentences={sentenceItems}
        meta={DEFAULT_SENTENCE_META}
        onRecordAnswer={() => null}
        onOpenExercises={() => {}}
      />,
    );
    fireEvent.click(screen.getByText(/Flashcards \(Study deck\)/i));
    fireEvent.click(screen.getByText(/Tap the card to reveal/i));
    expect(hasGreekText(sl.container.textContent || "")).toBe(false);
    sl.unmount();

    // ExpressionPracticeView flashcard flip in EN
    const ep = renderWithLang(
      "en",
      <ExpressionPracticeView
        expressions={exprItems}
        onRecordAnswer={() => null}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Flashcards/i }));
    fireEvent.click(screen.getByText(/Tap to reveal meaning/i));
    expect(hasGreekText(ep.container.textContent || "")).toBe(false);
    ep.unmount();

    // Secondary meaning is empty in both EN and EL so English translations only appear in EN mode
    expect(sentenceSecondaryMeaning(sentenceItems[0], "en")).toBe("");
    expect(sentenceSecondaryMeaning(sentenceItems[0], "el")).toBe("");
  });

  it("shows English translations from imported JSON ONLY in EN mode and never in EL mode, and merges cleanly", () => {
    const rawJson = JSON.stringify([
      {
        word: "die Zuverlässigkeit",
        type: "Nomen",
        cefr: "B2",
        article: "die",
        meaning: {
          greek: ["αξιοπιστία"],
          english: ["reliability", "dependability"],
        },
        usage: "Χρησιμοποιείται για πρόσωπα και συστήματα.",
        usageEn: "Used for both people and technical systems.",
        memoryHook: "Κάποιος στον οποίο μπορείς να βασιστείς.",
        memoryHookEn: "Someone you can rely (verlassen) on.",
        etymology: "Από το επίθετο zuverlässig.",
        etymologyEn: "From the adjective zuverlässig (reliable).",
        funFactEn: "English-only note that must stay hidden in Greek mode.",
        examples: [
          {
            de: "Ihre Zuverlässigkeit wird im Team sehr geschätzt.",
            el: "Η αξιοπιστία της εκτιμάται πολύ στην ομάδα.",
            en: "Her reliability is highly valued in the team.",
          },
          {
            de: "Die Zuverlässigkeit der Daten ist entscheidend.",
            english: "The reliability of the data is crucial.",
          },
        ],
      },
    ]);

    const parsed = parseImport(rawJson);
    expect(parsed.vocab).toHaveLength(1);
    const imported = parsed.vocab[0]!;

    // Greek mode (EL): Greek appears, NO English translations or English-only fields appear
    expect(wordPrimaryMeanings(imported, "el")).toEqual(["αξιοπιστία"]);
    expect(wordSecondaryMeanings(imported, "el")).toEqual([]);
    expect(wordFunFact(imported, "el")).toBe("");
    expect(exampleTranslation(imported.examples[1], "el")).toBe("");

    const elCard = renderWithLang("el", <WordCardBack word={imported} />);
    const elCardText = elCard.container.textContent || "";
    expect(elCardText).toContain("αξιοπιστία");
    expect(elCardText).toContain("Η αξιοπιστία της εκτιμάται πολύ στην ομάδα.");
    expect(elCardText).not.toContain("reliability");
    expect(elCardText).not.toContain("dependability");
    expect(elCardText).not.toContain("Her reliability is highly valued");
    expect(elCardText).not.toContain("The reliability of the data is crucial.");
    expect(elCardText).not.toContain("English-only note");
    elCard.unmount();

    const elSheet = renderWithLang(
      "el",
      <WordDetailSheet word={imported} vocab={[imported]} onClose={() => {}} />,
    );
    const elSheetText = document.body.textContent || "";
    expect(elSheetText).toContain("αξιοπιστία");
    expect(elSheetText).not.toContain("reliability");
    expect(elSheetText).not.toContain("dependability");
    expect(elSheetText).not.toContain("English-only note");
    elSheet.unmount();

    // English mode (EN): All imported English translations appear cleanly with zero Greek
    const enCard = renderWithLang("en", <WordCardBack word={imported} />);
    const enCardText = enCard.container.textContent || "";
    expect(enCardText).toContain("reliability · dependability");
    expect(enCardText).toContain("Used for both people and technical systems.");
    expect(enCardText).toContain("Her reliability is highly valued in the team.");
    expect(enCardText).toContain("The reliability of the data is crucial.");
    expect(enCardText).toContain("English-only note that must stay hidden in Greek mode.");
    expect(hasGreekText(enCardText)).toBe(false);
    enCard.unmount();

    // Merging English fields into an existing Greek-only word enriches examples without duplicating them
    const existingGreekOnly = normalizeEntry({
      word: "die Zuverlässigkeit",
      type: "Nomen",
      cefr: "B2",
      article: "die",
      meaning: { greek: ["αξιοπιστία"], english: [] },
      examples: [
        {
          de: "Ihre Zuverlässigkeit wird im Team sehr geschätzt.",
          el: "Η αξιοπιστία της εκτιμάται πολύ στην ομάδα.",
        },
      ],
      learning: { confidence: 3, timesSeen: 5, timesCorrect: 4, nextReview: 9999999 },
    });
    const merged = safeMerge(existingGreekOnly, imported);
    expect(merged.meaning.greek).toEqual(["αξιοπιστία"]);
    expect(merged.meaning.english).toEqual(["reliability", "dependability"]);
    expect(merged.examples).toHaveLength(2);
    expect(merged.examples[0]).toEqual({
      de: "Ihre Zuverlässigkeit wird im Team sehr geschätzt.",
      el: "Η αξιοπιστία της εκτιμάται πολύ στην ομάδα.",
      en: "Her reliability is highly valued in the team.",
    });
    expect(merged.learning).toEqual(existingGreekOnly.learning);
  });

  it("confirms 100% English localization coverage on curated base corpus (455 words), zero EN Greek leakage across all seed words, and 100% coverage on sentences.json (24 entries)", () => {
    const allVocab = vocabSeed as Word[];
    expect(allVocab.length).toBeGreaterThanOrEqual(572);

    const baseAudit = auditVocabEnglishLocalization(allVocab.slice(0, 455));
    expect(baseAudit.totalWords).toBe(455);
    expect(baseAudit.affectedWords).toBe(0);

    // Every single word across the entire corpus (including all imported B2 Module words)
    // must have clean English primary meaning and ZERO Greek leakage in EN mode.
    for (const w of allVocab) {
      expect(wordPrimaryMeanings(w, "en").length, `${w.word} EN meaning`).toBeGreaterThan(0);
      expect(wordSecondaryMeanings(w, "en")).toEqual([]);
      expect(hasGreekText(wordPrimaryMeanings(w, "en").join(" "))).toBe(false);
      expect(hasGreekText(wordUsage(w, "en"))).toBe(false);
      expect(hasGreekText(wordMemoryHook(w, "en"))).toBe(false);
      expect(hasGreekText(wordEtymology(w, "en"))).toBe(false);
      expect(hasGreekText(wordFunFact(w, "en"))).toBe(false);
      for (const ex of w.examples || []) {
        expect(hasGreekText(exampleTranslation(ex, "en"))).toBe(false);
      }
      for (const s of w.synonyms || []) {
        expect(hasGreekText(localizeInlineNote(s, "en"))).toBe(false);
      }
      for (const a of w.antonyms || []) {
        expect(hasGreekText(localizeInlineNote(a, "en"))).toBe(false);
      }
    }

    const sentAudit = auditSentenceEnglishLocalization(sentencesSeed);
    expect(sentAudit.total).toBe(24);
    expect(sentAudit.affected).toBe(0);
    for (const s of sentencesSeed) {
      expect(hasGreekText(sentencePrimaryMeaning(s, "en"))).toBe(false);
      expect(hasGreekText(sentenceUsage(s, "en"))).toBe(false);
      expect(hasGreekText(sentenceMemoryHook(s, "en"))).toBe(false);
    }
  });
});

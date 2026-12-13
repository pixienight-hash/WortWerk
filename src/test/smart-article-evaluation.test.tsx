import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AppContext, LanguageProvider, WordInspectorContext, type Word } from "@/core";
import {
  FillQ,
  RecallQ,
  analyzeArticleContext,
  checkTyped,
  diagnoseTyped,
  getDefiniteArticle,
  hasFillExercise,
  isValidDefiniteArticleFor,
  possibleCasesForDefiniteArticle,
  type PracticeQuestionItem,
} from "@/modules/games-practice";

function makeNoun(
  id: string,
  word: string,
  article: "der" | "die" | "das",
  greek: string,
  sentence: string,
  answer: string,
  plural = "",
): Word {
  return {
    id,
    word,
    type: "Nomen",
    cefr: "B2",
    article,
    plural,
    meaning: { greek: [greek], english: [`EN: ${word}`] },
    examples: sentence ? [{ de: sentence.replace(/_{3,}/, answer), el: greek }] : [],
    exercise: sentence ? { sentence, answer } : undefined,
    synonyms: [],
    antonyms: [],
    learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
    evidence: [],
  };
}

const HUND = makeNoun("n-hund", "der Hund", "der", "ο σκύλος", "Ich sehe den ______.", "Hund", "die Hunde");
const FRAU = makeNoun("n-frau", "die Frau", "die", "η γυναίκα", "Ich helfe der ______.", "Frau", "die Frauen");
const KIND = makeNoun("n-kind", "das Kind", "das", "το παιδί", "Ich helfe dem ______.", "Kind", "die Kinder");
const TISCH = makeNoun("n-tisch", "der Tisch", "der", "το τραπέζι", "Der ______ ist neu.", "Tisch", "die Tische");
const WERKSTATT = makeNoun(
  "n-werkstatt",
  "die Werkstatt",
  "die",
  "το εργαστήριο",
  "In der kleinen ______ repariert er alte Möbel.",
  "Werkstatt",
  "die Werkstätten",
);
const KRANKENHAUS = makeNoun(
  "n-krankenhaus",
  "das Krankenhaus",
  "das",
  "το νοσοκομείο",
  "Er wurde ins ______ gebracht.",
  "Krankenhaus",
  "die Krankenhäuser",
);
const MASSNAHME = makeNoun(
  "n-massnahme",
  "die Maßnahme",
  "die",
  "το μέτρο",
  "Die ______ war erfolgreich.",
  "Maßnahme",
  "die Maßnahmen",
);
const ENTSCHEIDUNG = makeNoun(
  "n-entscheidung",
  "die Entscheidung",
  "die",
  "η απόφαση",
  "Das war eine schwere ______.",
  "Entscheidung",
  "die Entscheidungen",
);
const NUETZLICHE = makeNoun(
  "n-nuetzliche",
  "das Nützliche",
  "das",
  "το χρήσιμο",
  "Er verbindet gern ______ mit dem Angenehmen.",
  "das Nützliche",
);
const BUCH = makeNoun("n-buch", "das Buch", "das", "το βιβλίο", "Der Mann gibt der Frau ______.", "Buch", "die Bücher");
const LOESUNG = makeNoun(
  "n-loesung",
  "die Lösung",
  "die",
  "η λύση",
  "Die Frau, die ______ sucht, wartet.",
  "Lösung",
  "die Lösungen",
);
const DIRNE = makeNoun(
  "n-dirne",
  "die Dirne",
  "die",
  "η ιερόδουλη",
  "In historischen Texten bezeichnete das Wort ______ eine Prostituierte.",
  "Dirne",
  "die Dirnen",
);

const ALL_WORDS = [HUND, FRAU, KIND, TISCH, WERKSTATT, KRANKENHAUS, MASSNAHME, ENTSCHEIDUNG, NUETZLICHE, BUCH, LOESUNG, DIRNE];

function wrap(ui: React.ReactNode) {
  return render(
    <LanguageProvider>
      <AppContext.Provider
        value={{
          vocab: ALL_WORDS,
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
            openWordDetail: vi.fn(),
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

describe("Phase 3 — Smart Article Evaluation", () => {
  describe("1. Article already visible in prompt (must NOT be re-evaluated)", () => {
    it("detects visible Nominativ, Akkusativ, Dativ, and Genitiv articles in complete sentences and noun blanks", () => {
      const nomFull = analyzeArticleContext({
        sentence: "Der Hund ist groß.",
        word: HUND,
        requireContextArticle: true,
      });
      expect(nomFull.articleVisibleInPrompt).toBe(true);
      expect(nomFull.detectedArticle).toBe("der");
      expect(nomFull.detectedCases).toEqual(["nominativ"]);
      expect(nomFull.shouldEvaluateArticle).toBe(false);

      const akkFull = analyzeArticleContext({
        sentence: "Ich sehe den Hund.",
        word: HUND,
        requireContextArticle: true,
      });
      expect(akkFull.articleVisibleInPrompt).toBe(true);
      expect(akkFull.detectedArticle).toBe("den");
      expect(akkFull.detectedCases).toEqual(["akkusativ"]);
      expect(akkFull.shouldEvaluateArticle).toBe(false);

      const akkBlank = analyzeArticleContext({
        sentence: "Ich sehe den ______.",
        target: "Hund",
        word: HUND,
        requireContextArticle: true,
      });
      expect(akkBlank.role).toBe("noun_blank");
      expect(akkBlank.articleVisibleInPrompt).toBe(true);
      expect(akkBlank.detectedArticle).toBe("den");
      expect(akkBlank.shouldEvaluateArticle).toBe(false);
      expect(akkBlank.showArticleSelector).toBe(false);

      const datBlank = analyzeArticleContext({
        sentence: "Ich helfe dem ______.",
        target: "Hund",
        word: HUND,
        requireContextArticle: true,
      });
      expect(datBlank.articleVisibleInPrompt).toBe(true);
      expect(datBlank.detectedArticle).toBe("dem");
      expect(datBlank.detectedCases).toEqual(["dativ"]);
      expect(datBlank.shouldEvaluateArticle).toBe(false);

      const genBlank = analyzeArticleContext({
        sentence: "Das Haus des ______ ist alt.",
        target: "Hundes",
        word: HUND,
        requireContextArticle: true,
      });
      expect(genBlank.articleVisibleInPrompt).toBe(true);
      expect(genBlank.detectedArticle).toBe("des");
      expect(genBlank.detectedCases).toEqual(["genitiv"]);
      expect(genBlank.shouldEvaluateArticle).toBe(false);
    });

    it("detects visible articles across intervening attributive adjectives, degree adverbs, and contractions", () => {
      const femDatAdj = analyzeArticleContext({
        sentence: "In der kleinen ______ repariert er alte Möbel.",
        target: "Werkstatt",
        word: WERKSTATT,
        requireContextArticle: true,
      });
      expect(femDatAdj.articleVisibleInPrompt).toBe(true);
      expect(femDatAdj.detectedArticle).toBe("der");
      expect(femDatAdj.detectedCases).toEqual(["dativ", "genitiv"]);
      expect(femDatAdj.shouldEvaluateArticle).toBe(false);

      const multiAdj = analyzeArticleContext({
        sentence: "Der alte, sehr große ______ bellt laut.",
        target: "Hund",
        word: HUND,
        requireContextArticle: true,
      });
      expect(multiAdj.articleVisibleInPrompt).toBe(true);
      expect(multiAdj.detectedArticle).toBe("der");
      expect(multiAdj.shouldEvaluateArticle).toBe(false);

      const insContraction = analyzeArticleContext({
        sentence: "Er wurde ins ______ gebracht.",
        target: "Krankenhaus",
        word: KRANKENHAUS,
        requireContextArticle: true,
      });
      expect(insContraction.articleVisibleInPrompt).toBe(true);
      expect(insContraction.visibleDeterminer).toBe("ins");
      expect(insContraction.visibleDeterminerKind).toBe("contraction");
      expect(insContraction.detectedArticle).toBe("das");
      expect(insContraction.detectedCases).toEqual(["akkusativ"]);
      expect(insContraction.shouldEvaluateArticle).toBe(false);

      const imContraction = analyzeArticleContext({
        sentence: "Er wartet im großen ______.",
        target: "Krankenhaus",
        word: KRANKENHAUS,
        requireContextArticle: true,
      });
      expect(imContraction.articleVisibleInPrompt).toBe(true);
      expect(imContraction.visibleDeterminer).toBe("im");
      expect(imContraction.detectedArticle).toBe("dem");
      expect(imContraction.shouldEvaluateArticle).toBe(false);
    });

    it("grades bare noun as exact without asking for the article when visible in prompt", () => {
      const diag = diagnoseTyped("Hund", HUND, {
        target: "Hund",
        sentence: "Ich sehe den ______.",
        requireContextArticle: true,
      });
      expect(diag.status).toBe("exact");

      const diagContraction = diagnoseTyped("Krankenhaus", KRANKENHAUS, {
        target: "Krankenhaus",
        sentence: "Er wurde ins ______ gebracht.",
        requireContextArticle: true,
      });
      expect(diagContraction.status).toBe("exact");
    });

    it("FillQ hides the article selector when article is visible and records exact + articleCorrect: true", () => {
      const onRecord = vi.fn();
      const item: PracticeQuestionItem = {
        word: HUND,
        type: "context",
        newContext: true,
      };
      wrap(<FillQ item={item} onRecord={onRecord} onNext={vi.fn()} />);

      expect(screen.queryByRole("combobox", { name: /Άρθρο|Article/i })).toBeNull();

      const input = screen.getByRole("textbox");
      fireEvent.change(input, { target: { value: "Hund" } });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));

      expect(onRecord).toHaveBeenCalledTimes(1);
      const [ok, boost, info] = onRecord.mock.calls[0]!;
      expect(ok).toBe(true);
      expect(boost).toBe(1);
      expect(info.status).toBe("exact");
      expect(info.articleCorrect).toBe(true);
    });
  });

  describe("2. Article hidden with blank (MUST be asked and evaluated)", () => {
    it("evaluates article-only blanks with Nominativ, Akkusativ, Dativ, and Genitiv", () => {
      // Nominativ: "___ Hund ist groß." -> der
      const nomCtx = analyzeArticleContext({
        sentence: "___ Hund ist groß.",
        target: "der",
        word: HUND,
      });
      expect(nomCtx.role).toBe("article_only_blank");
      expect(nomCtx.articleVisibleInPrompt).toBe(false);
      expect(nomCtx.articleHiddenByBlank).toBe(true);
      expect(nomCtx.shouldEvaluateArticle).toBe(true);
      expect(nomCtx.expectedArticle).toBe("der");
      expect(nomCtx.expectedCase).toBe("nominativ");

      expect(
        diagnoseTyped("der", HUND, { sentence: "___ Hund ist groß.", target: "der" }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("den", HUND, { sentence: "___ Hund ist groß.", target: "der" }),
      ).toMatchObject({ status: "article", article: "der", inputArticle: "den", reason: "article_wrong" });

      // Akkusativ: "Ich sehe ___ Hund." -> den (including automatic case inference when target is omitted)
      const akkInferred = analyzeArticleContext({
        sentence: "Ich sehe ___ Hund.",
        word: HUND,
      });
      expect(akkInferred.role).toBe("article_only_blank");
      expect(akkInferred.expectedCase).toBe("akkusativ");
      expect(akkInferred.expectedArticle).toBe("den");

      expect(
        diagnoseTyped("den", HUND, { sentence: "Ich sehe ___ Hund.", target: "den" }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("der", HUND, { sentence: "Ich sehe ___ Hund.", target: "den" }),
      ).toMatchObject({ status: "article", article: "den", inputArticle: "der", reason: "article_wrong" });

      // Dativ: "Ich helfe ___ Hund." -> dem
      const datInferred = analyzeArticleContext({
        sentence: "Ich helfe ___ Hund.",
        word: HUND,
      });
      expect(datInferred.expectedCase).toBe("dativ");
      expect(datInferred.expectedArticle).toBe("dem");
      expect(
        diagnoseTyped("dem", HUND, { sentence: "Ich helfe ___ Hund.", target: "dem" }),
      ).toEqual({ status: "exact" });

      // Genitiv: "Das Haus ___ Hundes." -> des
      const genInferred = analyzeArticleContext({
        sentence: "Das Haus ___ Hundes.",
        word: HUND,
      });
      expect(genInferred.expectedCase).toBe("genitiv");
      expect(genInferred.expectedArticle).toBe("des");
      expect(
        diagnoseTyped("des", HUND, { sentence: "Das Haus ___ Hundes.", target: "des" }),
      ).toEqual({ status: "exact" });
    });

    it("evaluates article + noun hidden together inside the blank strictly", () => {
      const ctx = analyzeArticleContext({
        sentence: "Er verbindet gern ______ mit dem Angenehmen.",
        target: "das Nützliche",
        word: NUETZLICHE,
      });
      expect(ctx.role).toBe("article_and_noun_blank");
      expect(ctx.articleHiddenByBlank).toBe(true);
      expect(ctx.shouldEvaluateArticle).toBe(true);
      expect(ctx.expectedArticle).toBe("das");
      expect(ctx.showArticleSelector).toBe(false);

      // Correct article + noun -> exact
      expect(
        diagnoseTyped("das Nützliche", NUETZLICHE, {
          sentence: "Er verbindet gern ______ mit dem Angenehmen.",
          target: "das Nützliche",
        }),
      ).toEqual({ status: "exact" });

      // Wrong article -> status: "article" (previously falsely graded as exact!)
      expect(
        diagnoseTyped("die Nützliche", NUETZLICHE, {
          sentence: "Er verbindet gern ______ mit dem Angenehmen.",
          target: "das Nützliche",
        }),
      ).toMatchObject({
        status: "article",
        article: "das",
        inputArticle: "die",
        reason: "article_wrong",
      });

      // Missing article -> near / article_missing
      expect(
        diagnoseTyped("Nützliche", NUETZLICHE, {
          sentence: "Er verbindet gern ______ mit dem Angenehmen.",
          target: "das Nützliche",
        }),
      ).toMatchObject({
        status: "near",
        note: "article",
        reason: "article_missing",
        article: "das",
      });

      // Inflected Akkusativ article + noun inside blank
      expect(
        diagnoseTyped("den Hund", HUND, { sentence: "Ich sehe ______.", target: "den Hund" }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("der Hund", HUND, { sentence: "Ich sehe ______.", target: "den Hund" }),
      ).toMatchObject({ status: "article", article: "den", inputArticle: "der", reason: "article_wrong" });
    });

    it("FillQ renders 3-underscore article blanks and grades case-specific articles accurately", () => {
      const artBlankWord = makeNoun(
        "n-hund-akk",
        "der Hund",
        "der",
        "ο σκύλος",
        "Ich sehe ___ Hund.",
        "den",
        "die Hunde",
      );
      expect(hasFillExercise(artBlankWord)).toBe(true);

      const onRecord = vi.fn();
      wrap(
        <FillQ
          item={{ word: artBlankWord, type: "fill", expectedCase: "akkusativ" }}
          onRecord={onRecord}
          onNext={vi.fn()}
        />,
      );

      // Article is typed inside the blank itself, so no duplicate Nominativ dropdown
      expect(screen.queryByRole("combobox", { name: /Άρθρο|Article/i })).toBeNull();

      const input = screen.getByRole("textbox");
      fireEvent.change(input, { target: { value: "der" } });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));

      expect(onRecord).toHaveBeenCalledTimes(1);
      const [ok, , info] = onRecord.mock.calls[0]!;
      expect(ok).toBe(false);
      expect(info.status).toBe("article");
      expect(info.reason).toBe("article_wrong");
      expect(info.articleCorrect).toBe(false);
    });
  });

  describe("3. Full German cases & genders coverage (masculine, feminine, neuter, plural)", () => {
    it("matches the complete definite article declension paradigm", () => {
      expect(getDefiniteArticle("masculine", "nominativ")).toBe("der");
      expect(getDefiniteArticle("masculine", "akkusativ")).toBe("den");
      expect(getDefiniteArticle("masculine", "dativ")).toBe("dem");
      expect(getDefiniteArticle("masculine", "genitiv")).toBe("des");

      expect(getDefiniteArticle("feminine", "nominativ")).toBe("die");
      expect(getDefiniteArticle("feminine", "akkusativ")).toBe("die");
      expect(getDefiniteArticle("feminine", "dativ")).toBe("der");
      expect(getDefiniteArticle("feminine", "genitiv")).toBe("der");

      expect(getDefiniteArticle("neuter", "nominativ")).toBe("das");
      expect(getDefiniteArticle("neuter", "akkusativ")).toBe("das");
      expect(getDefiniteArticle("neuter", "dativ")).toBe("dem");
      expect(getDefiniteArticle("neuter", "genitiv")).toBe("des");

      expect(getDefiniteArticle("plural", "nominativ")).toBe("die");
      expect(getDefiniteArticle("plural", "akkusativ")).toBe("die");
      expect(getDefiniteArticle("plural", "dativ")).toBe("den");
      expect(getDefiniteArticle("plural", "genitiv")).toBe("der");

      expect(possibleCasesForDefiniteArticle("der", "feminine")).toEqual(["dativ", "genitiv"]);
      expect(possibleCasesForDefiniteArticle("den", "plural")).toEqual(["dativ"]);
      expect(isValidDefiniteArticleFor("des", "neuter", "genitiv")).toBe(true);
      expect(isValidDefiniteArticleFor("den", "neuter", "akkusativ")).toBe(false);
    });

    it("handles all prompt examples: der/den/dem/des Hund(es), die/der Frau, das/dem Kind, die/den Kinder(n)", () => {
      const visibleCases: Array<{
        sentence: string;
        word: Word;
        expectedDetected: string;
        expectedCase: string;
      }> = [
        { sentence: "Der Hund schläft.", word: HUND, expectedDetected: "der", expectedCase: "nominativ" },
        { sentence: "Ich sehe den Hund.", word: HUND, expectedDetected: "den", expectedCase: "akkusativ" },
        { sentence: "Ich helfe dem Hund.", word: HUND, expectedDetected: "dem", expectedCase: "dativ" },
        { sentence: "Das Haus des Hundes.", word: HUND, expectedDetected: "des", expectedCase: "genitiv" },
        { sentence: "Die Frau lächelt.", word: FRAU, expectedDetected: "die", expectedCase: "nominativ" },
        { sentence: "Ich helfe der Frau.", word: FRAU, expectedDetected: "der", expectedCase: "dativ" },
        { sentence: "Das Kind spielt.", word: KIND, expectedDetected: "das", expectedCase: "nominativ" },
        { sentence: "Ich helfe dem Kind.", word: KIND, expectedDetected: "dem", expectedCase: "dativ" },
        { sentence: "Die Kinder spielen.", word: KIND, expectedDetected: "die", expectedCase: "nominativ" },
        { sentence: "Ich helfe den Kindern.", word: KIND, expectedDetected: "den", expectedCase: "dativ" },
      ];

      for (const tc of visibleCases) {
        const res = analyzeArticleContext({
          sentence: tc.sentence,
          word: tc.word,
          requireContextArticle: true,
        });
        expect(res.articleVisibleInPrompt).toBe(true);
        expect(res.detectedArticle).toBe(tc.expectedDetected);
        expect(res.detectedCases).toContain(tc.expectedCase);
        expect(res.shouldEvaluateArticle).toBe(false);
      }

      // Plural hidden article blanks: "___ Kinder spielen." -> die, "Ich helfe ___ Kindern." -> den
      const plNom = analyzeArticleContext({ sentence: "___ Kinder spielen.", word: KIND });
      expect(plNom.isPlural).toBe(true);
      expect(plNom.gender).toBe("plural");
      expect(plNom.expectedArticle).toBe("die");

      const plDat = analyzeArticleContext({ sentence: "Ich helfe ___ Kindern.", word: KIND });
      expect(plDat.isPlural).toBe(true);
      expect(plDat.gender).toBe("plural");
      expect(plDat.expectedCase).toBe("dativ");
      expect(plDat.expectedArticle).toBe("den");
      expect(
        diagnoseTyped("den", KIND, { sentence: "Ich helfe ___ Kindern.", target: "den" }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("die", KIND, { sentence: "Ich helfe ___ Kindern.", target: "den" }),
      ).toMatchObject({ status: "article", article: "den", inputArticle: "die", reason: "article_wrong" });
    });
  });

  describe("4. Exercises explicitly practicing articles", () => {
    it("allows explicitArticlePractice override even when the sentence contains a visible article", () => {
      const ctx = analyzeArticleContext({
        sentence: "Ich sehe den ______.",
        target: "Hund",
        word: HUND,
        requireContextArticle: true,
        explicitArticlePractice: true,
      });
      expect(ctx.articleVisibleInPrompt).toBe(true);
      expect(ctx.shouldEvaluateArticle).toBe(true);
      expect(ctx.showArticleSelector).toBe(true);

      const onRecord = vi.fn();
      wrap(
        <FillQ
          item={{ word: HUND, type: "context", explicitArticlePractice: true }}
          onRecord={onRecord}
          onNext={vi.fn()}
        />,
      );
      const selector = screen.getByRole("combobox", { name: /Άρθρο|Article/i });
      expect(selector).toBeInTheDocument();

      fireEvent.change(selector, { target: { value: "die" } });
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "Hund" } });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));

      expect(onRecord).toHaveBeenCalledTimes(1);
      const [ok, , info] = onRecord.mock.calls[0]!;
      expect(ok).toBe(false);
      expect(info.status).toBe("article");
      expect(info.articleCorrect).toBe(false);
    });

    it("RecallQ evaluates Nominativ article and catches inflected wrong articles like 'den Tisch'", () => {
      expect(checkTyped("den Tisch", TISCH)).toEqual({ status: "article", article: "der" });
      expect(diagnoseTyped("den Tisch", TISCH)).toMatchObject({
        status: "article",
        article: "der",
        inputArticle: "den",
        reason: "article_wrong",
      });

      const onRecord = vi.fn();
      wrap(<RecallQ item={{ word: TISCH, type: "recall" }} allWords={ALL_WORDS} onRecord={onRecord} onNext={vi.fn()} />);

      fireEvent.change(screen.getByRole("textbox"), { target: { value: "den Tisch" } });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));

      expect(onRecord).toHaveBeenCalledTimes(1);
      const [ok, , info] = onRecord.mock.calls[0]!;
      expect(ok).toBe(false);
      expect(info.status).toBe("article");
      expect(info.reason).toBe("article_wrong");
      expect(info.articleCorrect).toBe(false);
    });
  });

  describe("5. Exercises that must NOT re-evaluate vs indefinite context exercises", () => {
    it("hides article selector in FillQ context mode for 'Die ______ war erfolgreich.'", () => {
      const onRecord = vi.fn();
      wrap(<FillQ item={{ word: MASSNAHME, type: "context" }} onRecord={onRecord} onNext={vi.fn()} />);

      expect(screen.queryByRole("combobox", { name: /Άρθρο|Article/i })).toBeNull();
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "Maßnahme" } });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));

      const [ok, boost, info] = onRecord.mock.calls[0]!;
      expect(ok).toBe(true);
      expect(boost).toBe(1);
      expect(info.status).toBe("exact");
      expect(info.articleCorrect).toBe(true);
    });

    it("does NOT force an extra Nominativ article dropdown in FillQ context mode when 'eine' already precedes the blank, unless explicitArticlePractice is enabled", () => {
      const ctx = analyzeArticleContext({
        sentence: "Das war eine schwere ______.",
        target: "Entscheidung",
        word: ENTSCHEIDUNG,
        requireContextArticle: true,
      });
      expect(ctx.articleVisibleInPrompt).toBe(false);
      expect(ctx.shouldEvaluateArticle).toBe(true);
      expect(ctx.showArticleSelector).toBe(true);

      const onRecord = vi.fn();
      wrap(<FillQ item={{ word: ENTSCHEIDUNG, type: "context" }} onRecord={onRecord} onNext={vi.fn()} />);

      // Default context sentence does not force a separate Nominativ article selector
      expect(screen.queryByRole("combobox", { name: /Άρθρο|Article/i })).not.toBeInTheDocument();

      fireEvent.change(screen.getByRole("textbox"), { target: { value: "Entscheidung" } });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));

      const [ok, boost, info] = onRecord.mock.calls[0]!;
      expect(ok).toBe(true);
      expect(boost).toBe(1);
      expect(info.status).toBe("exact");
      expect(info.articleCorrect).toBe(true);
    });
  });

  describe("6. Article belonging to a DIFFERENT noun & slash-variant lemma grading", () => {
    it("does NOT confuse an earlier noun's article with the target blank's article and only shows selector on explicitArticlePractice", () => {
      const s1 = analyzeArticleContext({
        sentence: "Der Mann sieht ______.",
        target: "Hund",
        word: HUND,
        requireContextArticle: true,
      });
      expect(s1.articleVisibleInPrompt).toBe(false);
      expect(s1.shouldEvaluateArticle).toBe(true);
      expect(s1.showArticleSelector).toBe(true);

      const s2 = analyzeArticleContext({
        sentence: "Der Mann gibt der Frau ______.",
        target: "Buch",
        word: BUCH,
        requireContextArticle: true,
      });
      expect(s2.articleVisibleInPrompt).toBe(false);
      expect(s2.shouldEvaluateArticle).toBe(true);
      expect(s2.showArticleSelector).toBe(true);

      const s3 = analyzeArticleContext({
        sentence: "In historischen Texten bezeichnete das Wort ______ eine Prostituierte.",
        target: "Dirne",
        word: DIRNE,
        requireContextArticle: true,
      });
      expect(s3.articleVisibleInPrompt).toBe(false);
      expect(s3.shouldEvaluateArticle).toBe(true);
      expect(s3.showArticleSelector).toBe(true);

      // Verify FillQ renders the selector when explicitArticlePractice is requested
      wrap(
        <FillQ
          item={{ word: BUCH, type: "context", explicitArticlePractice: true }}
          onRecord={vi.fn()}
          onNext={vi.fn()}
        />,
      );
      expect(screen.getByRole("combobox", { name: /Άρθρο|Article/i })).toBeInTheDocument();
    });

    it("accepts either gender variant for slash-separated nouns and clean base forms for annotated lemmas", () => {
      const gastarbeiter = {
        id: "ga-1",
        word: "der Gastarbeiter / die Gastarbeiterin",
        type: "Nomen",
        article: "der / die",
        meaning: { greek: ["ο/η φιλοξενούμενος/-η εργάτης/-τρια"] },
      };
      expect(diagnoseTyped("der Gastarbeiter", gastarbeiter).status).toBe("exact");
      expect(diagnoseTyped("die Gastarbeiterin", gastarbeiter).status).toBe("exact");
      expect(diagnoseTyped("die Gastarbeiter", gastarbeiter)).toMatchObject({
        status: "article",
        article: "der",
        reason: "article_wrong",
      });
      expect(diagnoseTyped("der Gastarbeiterin", gastarbeiter)).toMatchObject({
        status: "article",
        article: "die",
        reason: "article_wrong",
      });

      const einheimische = {
        id: "eh-1",
        word: "der/die Einheimische",
        type: "Nomen",
        article: "der / die",
        meaning: { greek: ["ο/η ντόπιος/-α"] },
      };
      expect(diagnoseTyped("der Einheimische", einheimische).status).toBe("exact");
      expect(diagnoseTyped("die Einheimische", einheimische).status).toBe("exact");
      expect(diagnoseTyped("das Einheimische", einheimische).status).toBe("article");

      const begeisterung = {
        id: "bg-1",
        word: "die Begeisterung (nur Sg.) für + Akk.",
        type: "Nomen",
        article: "die",
        meaning: { greek: ["ο ενθουσιασμός για"] },
      };
      expect(diagnoseTyped("die Begeisterung", begeisterung).status).toBe("exact");
      expect(diagnoseTyped("die Begeisterung für", begeisterung).status).toBe("exact");
    });
  });

  describe("7. Relative & demonstrative pronouns (no false positive)", () => {
    it("does NOT treat demonstrative or relative pronouns as the target noun's article", () => {
      const demonstrative = analyzeArticleContext({
        sentence: "Das ist ______.",
        target: "Hund",
        word: HUND,
        requireContextArticle: true,
      });
      expect(demonstrative.articleVisibleInPrompt).toBe(false);
      expect(demonstrative.shouldEvaluateArticle).toBe(true);

      const relDirect = analyzeArticleContext({
        sentence: "Die Frau, die ______ sucht, wartet.",
        target: "Lösung",
        word: LOESUNG,
        requireContextArticle: true,
      });
      expect(relDirect.articleVisibleInPrompt).toBe(false);
      expect(relDirect.ignoredRelativePronoun).toBe(true);
      expect(relDirect.shouldEvaluateArticle).toBe(true);

      const relDative = analyzeArticleContext({
        sentence: "Der Mann, dem ______ gehört, ist weg.",
        target: "Buch",
        word: BUCH,
        requireContextArticle: true,
      });
      expect(relDative.articleVisibleInPrompt).toBe(false);
      expect(relDative.ignoredRelativePronoun).toBe(true);
      expect(relDative.shouldEvaluateArticle).toBe(true);

      const relPrep = analyzeArticleContext({
        sentence: "Das Buch, in dem ______ steht, ist alt.",
        target: "Lösung",
        word: LOESUNG,
        requireContextArticle: true,
      });
      expect(relPrep.articleVisibleInPrompt).toBe(false);
      expect(relPrep.ignoredRelativePronoun).toBe(true);
      expect(relPrep.shouldEvaluateArticle).toBe(true);
    });
  });

  describe("8. Multi-noun sentences & false-positive / false-negative safeguards", () => {
    it("distinguishes when the blank is inside a determined NP vs after a completed NP in multi-noun sentences", () => {
      const insideNP = analyzeArticleContext({
        sentence: "Der Tischler repariert in der kleinen ______ die alten Holzmöbel.",
        target: "Werkstatt",
        word: WERKSTATT,
        requireContextArticle: true,
      });
      expect(insideNP.articleVisibleInPrompt).toBe(true);
      expect(insideNP.detectedArticle).toBe("der");
      expect(insideNP.shouldEvaluateArticle).toBe(false);

      const outsideNP = analyzeArticleContext({
        sentence: "Der Tischler repariert in der kleinen Werkstatt ______.",
        target: "Tisch",
        word: TISCH,
        requireContextArticle: true,
      });
      expect(outsideNP.articleVisibleInPrompt).toBe(false);
      expect(outsideNP.shouldEvaluateArticle).toBe(true);
    });

    it("catches a voluntarily typed conflicting article even when prompt already shows the article, while accepting bare noun or matching article", () => {
      // Bare noun -> exact
      expect(
        diagnoseTyped("Hund", HUND, {
          sentence: "Ich sehe den ______.",
          target: "Hund",
          requireContextArticle: true,
        }),
      ).toEqual({ status: "exact" });

      // Matching inflected article -> exact
      expect(
        diagnoseTyped("den Hund", HUND, {
          sentence: "Ich sehe den ______.",
          target: "Hund",
          requireContextArticle: true,
        }),
      ).toEqual({ status: "exact" });

      // Voluntarily typed WRONG article -> article_wrong
      expect(
        diagnoseTyped("das Hund", HUND, {
          sentence: "Ich sehe den ______.",
          target: "Hund",
          requireContextArticle: true,
        }),
      ).toMatchObject({
        status: "article",
        article: "den",
        inputArticle: "das",
        reason: "article_wrong",
      });
    });
  });

  describe("9. Slash-separated plurals and dual-gender nouns in Fill & Context exercises", () => {
    const ARBEITNEHMER: Word = {
      id: "ww-h4645z",
      word: "der Arbeitnehmer / die Arbeitnehmerin",
      type: "Nomen",
      cefr: "B2",
      article: "der / die",
      plural: "die Arbeitnehmer / Arbeitnehmerinnen",
      meaning: {
        greek: ["ο εργαζόμενος / η εργαζόμενη"],
        english: ["employee"],
      },
      examples: [{ de: "Die Arbeitnehmerinnen forderten bessere Arbeitsbedingungen." }],
      exercise: {
        sentence: "Das passende Wort ist „___“.",
        answer: "Arbeitnehmer/Arbeitnehmerin",
      },
      synonyms: [],
      antonyms: [],
      learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
      evidence: [],
    };

    const ANWOHNER: Word = {
      id: "ww-1uiwfzh",
      word: "der Anwohner / die Anwohnerin",
      type: "Nomen",
      cefr: "B2",
      article: "der / die",
      plural: "Anwohner / Anwohnerinnen",
      meaning: { greek: ["ο κάτοικος / η κάτοικος"], english: ["resident"] },
      examples: [{ de: "Die Anwohnerinnen und Anwohner wünschen sich mehr Grünflächen." }],
      exercise: {
        sentence: "Die _____ wünschen sich mehr Grünflächen.",
        answer: "Anwohnerinnen und Anwohner",
      },
      synonyms: [],
      antonyms: [],
      learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
      evidence: [],
    };

    const GASTARBEITER: Word = {
      id: "ww-8v9lqc",
      word: "der Gastarbeiter / die Gastarbeiterin",
      type: "Nomen",
      cefr: "B2",
      article: "der / die",
      plural: "die Gastarbeiter / die Gastarbeiterinnen",
      meaning: { greek: ["ο/η φιλοξενούμενος/-η εργάτης/-τρια"], english: ["guest worker"] },
      examples: [{ de: "In den 1960er-Jahren kamen viele Gastarbeiter nach Deutschland." }],
      exercise: {
        sentence: "In den 1960er-Jahren kamen viele ______ nach Deutschland.",
        answer: "Gastarbeiter",
      },
      synonyms: [],
      antonyms: [],
      learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
      evidence: [],
    };

    const TEAMLEITER: Word = {
      id: "ww-1hkxhdz",
      word: "der Teamleiter / die Teamleiterin",
      type: "Nomen",
      cefr: "B2",
      article: "der / die",
      plural: "die Teamleiter / die Teamleiterinnen",
      meaning: { greek: ["ο/η επικεφαλής ομάδας"], english: ["team leader"] },
      examples: [{ de: "Die Teamleiterin verteilt die Aufgaben gerecht." }],
      exercise: {
        sentence: "Die ___ verteilt die Aufgaben gerecht.",
        answer: "Teamleiterin",
      },
      synonyms: [],
      antonyms: [],
      learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
      evidence: [],
    };

    it("detects slash-separated plurals accurately and accepts any valid plural form (e.g. Arbeitnehmerinnen and die Arbeitnehmer)", () => {
      const sentence = "Die ______ forderten bessere Arbeitsbedingungen.";
      const ctx = analyzeArticleContext({
        sentence,
        target: "Arbeitnehmerinnen",
        word: ARBEITNEHMER,
      });
      expect(ctx.isPlural).toBe(true);
      expect(ctx.gender).toBe("plural");
      expect(ctx.detectedArticle).toBe("die");
      expect(ctx.expectedArticle).toBe("die");
      expect(ctx.shouldEvaluateArticle).toBe(false);

      expect(
        diagnoseTyped("Arbeitnehmerinnen", ARBEITNEHMER, { sentence, target: "Arbeitnehmerinnen" }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("die Arbeitnehmerinnen", ARBEITNEHMER, { sentence, target: "Arbeitnehmerinnen" }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("Arbeitnehmer", ARBEITNEHMER, { sentence, target: "Arbeitnehmerinnen" }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("die Arbeitnehmer", ARBEITNEHMER, { sentence, target: "Arbeitnehmerinnen" }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("der Arbeitnehmer", ARBEITNEHMER, { sentence, target: "Arbeitnehmerinnen" }),
      ).toMatchObject({ status: "article", article: "die", inputArticle: "der", reason: "article_wrong" });
      expect(
        diagnoseTyped("Arbeitnehmerin", ARBEITNEHMER, { sentence, target: "Arbeitnehmerinnen" }).status,
      ).toBe("wrong");

      const onRecord = vi.fn();
      wrap(
        <FillQ
          item={{
            word: {
              ...ARBEITNEHMER,
              exercise: { sentence, answer: "Arbeitnehmerinnen" },
            },
            type: "context",
          }}
          onRecord={onRecord}
          onNext={vi.fn()}
        />,
      );
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "die Arbeitnehmer" } });
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
      expect(onRecord).toHaveBeenCalledTimes(1);
      const [ok, boost, info] = onRecord.mock.calls[0]!;
      expect(ok).toBe(true);
      expect(boost).toBe(1);
      expect(info.status).toBe("exact");
      expect(info.articleCorrect).toBe(true);
    });

    it("accepts either slash option and plural forms on meta-fill prompts like 'Das passende Wort ist „___“.'", () => {
      const sentence = "Das passende Wort ist „___“.";
      const target = "Arbeitnehmer/Arbeitnehmerin";

      expect(diagnoseTyped("Arbeitnehmer", ARBEITNEHMER, { sentence, target })).toEqual({ status: "exact" });
      expect(diagnoseTyped("der Arbeitnehmer", ARBEITNEHMER, { sentence, target })).toEqual({ status: "exact" });
      expect(diagnoseTyped("die Arbeitnehmer", ARBEITNEHMER, { sentence, target })).toEqual({ status: "exact" });
      expect(diagnoseTyped("Arbeitnehmerin", ARBEITNEHMER, { sentence, target })).toEqual({ status: "exact" });
      expect(diagnoseTyped("die Arbeitnehmerin", ARBEITNEHMER, { sentence, target })).toEqual({ status: "exact" });
      expect(diagnoseTyped("Arbeitnehmerinnen", ARBEITNEHMER, { sentence, target })).toEqual({ status: "exact" });
      expect(diagnoseTyped("die Arbeitnehmerinnen", ARBEITNEHMER, { sentence, target })).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("der Arbeitnehmerin", ARBEITNEHMER, { sentence, target }),
      ).toMatchObject({ status: "article", article: "die", inputArticle: "der", reason: "article_wrong" });
    });

    it("handles plural quantifiers and coordinated plural phrases across other dual-gender words", () => {
      const gastSentence = "In den 1960er-Jahren kamen viele ______ nach Deutschland.";
      const gastCtx = analyzeArticleContext({
        sentence: gastSentence,
        target: "Gastarbeiter",
        word: GASTARBEITER,
      });
      expect(gastCtx.isPlural).toBe(true);
      expect(diagnoseTyped("Gastarbeiter", GASTARBEITER, { sentence: gastSentence, target: "Gastarbeiter" })).toEqual({
        status: "exact",
      });
      expect(diagnoseTyped("Gastarbeiterinnen", GASTARBEITER, { sentence: gastSentence, target: "Gastarbeiter" })).toEqual({
        status: "exact",
      });

      const anwohnerSentence = "Die _____ wünschen sich mehr Grünflächen.";
      const anwohnerTarget = "Anwohnerinnen und Anwohner";
      expect(
        diagnoseTyped("die Anwohner", ANWOHNER, { sentence: anwohnerSentence, target: anwohnerTarget }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("Anwohner", ANWOHNER, { sentence: anwohnerSentence, target: anwohnerTarget }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("Anwohnerinnen", ANWOHNER, { sentence: anwohnerSentence, target: anwohnerTarget }),
      ).toEqual({ status: "exact" });
      expect(
        diagnoseTyped("Anwohner und Anwohnerinnen", ANWOHNER, { sentence: anwohnerSentence, target: anwohnerTarget }),
      ).toEqual({ status: "exact" });
    });

    it("does NOT falsely accept masculine singular in feminine-singular contexts", () => {
      const sentence = "Die ___ verteilt die Aufgaben gerecht.";
      const ctx = analyzeArticleContext({
        sentence,
        target: "Teamleiterin",
        word: TEAMLEITER,
        requireContextArticle: true,
      });
      expect(ctx.isPlural).toBe(false);
      expect(ctx.gender).toBe("feminine");
      expect(ctx.expectedArticle).toBe("die");

      expect(diagnoseTyped("Teamleiterin", TEAMLEITER, { sentence, target: "Teamleiterin" })).toEqual({
        status: "exact",
      });
      expect(diagnoseTyped("die Teamleiterin", TEAMLEITER, { sentence, target: "Teamleiterin" })).toEqual({
        status: "exact",
      });
      expect(diagnoseTyped("Teamleiter", TEAMLEITER, { sentence, target: "Teamleiterin" }).status).toBe("wrong");
      expect(diagnoseTyped("die Teamleiter", TEAMLEITER, { sentence, target: "Teamleiterin" }).status).toBe("wrong");
    });
  });
});

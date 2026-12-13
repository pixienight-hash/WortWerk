import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/core/i18n";
import { ensureLanguagePackLoaded } from "@/core/language-engine";
import { EtymologyText, GermanWordSplit, MeaningHierarchy, splitGermanWordPrefixStem } from "@/core/ui";
import { AppContext, DEFAULT_META, type ProgressMeta, type Word } from "@/core";
import { normalizeEntry } from "@/lib/wortwerk-data";
import { applyAnswer } from "@/modules/mastery-engine";
import { FamilyMemberCard } from "@/modules/word-families/components/FamilyMemberCard";
import { WordFamilyModal } from "@/modules/word-families/components/WordFamilyModal";
import { WordCardBack } from "@/modules/games-practice/components/games/WordCardBack";
import { LevelWelcomeScreen } from "@/modules/statistics/components/LevelWelcomeScreen";
import { HomeScreen } from "@/modules/statistics/components/HomeScreen";
import VOCAB_CORE from "@/data/core/vocab-core.json";

function wrap(ui: React.ReactNode) {
  return render(<LanguageProvider>{ui}</LanguageProvider>);
}

const META: ProgressMeta = {
  ...DEFAULT_META,
  streak: 3,
};

const SAMPLE_WORD: Word = {
  id: 1,
  word: "entscheiden",
  stem: "scheiden",
  cefr: "B2",
  type: "Verb",
  meanings: ["αποφασίζω", "κρίνω", "διαλέγω"],
  meaningsEn: ["to decide", "to judge", "to choose"],
  examples: [{ de: "Wir müssen uns entscheiden.", el: "Πρέπει να αποφασίσουμε." }],
  family: {
    verbs: [{ id: 101, word: "entscheiden", prefix: "ent-", type: "Verb", meanings: ["αποφασίζω"] }],
    nouns: [{ id: 102, word: "die Entscheidung", prefix: "Ent-", type: "Nomen", meanings: ["η απόφαση"] }],
    adjectives: [
      { id: 103, word: "entscheidend", prefix: "ent-", type: "Adjektiv", meanings: ["καθοριστικός", "αποφασιστικός"] },
    ],
  },
  stats: { seen: 0, right: 0 },
  learning: {
    status: "mastered",
    box: 4,
    nextReviewAt: Date.now() + 86_400_000 * 5,
    lastReviewedAt: Date.now(),
    reviewCount: 4,
  },
};

describe("UI refinements — uniform prefix+stem, meaning hierarchy, welcome backdrop & gilded seals", () => {
  it("highlights prefixes uniformly in #6E242B with #784A10 complementary stem across words and etymology", () => {
    const { container } = wrap(
      <div>
        <div data-testid="split-noun">
          <GermanWordSplit word="die Entscheidung" stem="scheiden" />
        </div>
        <div data-testid="split-compound">
          <GermanWordSplit word="hinterfragen" stem="fragen" />
        </div>
        <div data-testid="split-hervor">
          <GermanWordSplit word="hervorragend" stem="ragen" />
        </div>
        <div data-testid="etym">
          <EtymologyText text="Από το 'gegenüber-' (απέναντι) + 'stehen' (στέκομαι)." />
        </div>
      </div>,
    );

    const nounPrefix = container.querySelector('[data-testid="split-noun"] [data-word-prefix="true"]') as HTMLElement;
    const nounStem = container.querySelector('[data-testid="split-noun"] [data-word-stem="true"]') as HTMLElement;
    expect(nounPrefix).toHaveTextContent("Ent");
    expect(nounStem).toHaveTextContent("scheidung");
    expect(nounPrefix.style.color).toBe("rgb(110, 36, 43)");
    expect(nounStem.style.color).toBe("rgb(120, 74, 16)");

    // Compound prefixes hinter- and hervor- split intact rather than hin-/her-
    expect(container.querySelector('[data-testid="split-compound"] [data-word-prefix="true"]')).toHaveTextContent(
      "hinter",
    );
    expect(container.querySelector('[data-testid="split-hervor"] [data-word-prefix="true"]')).toHaveTextContent(
      "hervor",
    );

    // Long etymology prefix & paired + base stem highlighting
    const etymPrefix = container.querySelector('[data-testid="etym"] [data-etym-prefix="true"]') as HTMLElement;
    const etymStem = container.querySelector('[data-testid="etym"] [data-etym-stem="true"]') as HTMLElement;
    expect(etymPrefix).toHaveTextContent("'gegenüber-' (απέναντι)");
    expect(etymPrefix.style.color).toBe("rgb(110, 36, 43)");
    expect(etymStem).toHaveTextContent("'stehen' (στέκομαι)");
    expect(etymStem.style.color).toBe("rgb(120, 74, 16)");

    // Non-prefix stems must not be falsely split
    expect(splitGermanWordPrefixStem("abonnieren", null, "abonn")).toBeNull();
    expect(splitGermanWordPrefixStem("herrschen", null, "herrsch")).toBeNull();
    expect(splitGermanWordPrefixStem("der Besserwisser", null, "wiss")).toBeNull();
  });

  it("uses the same uniform prefix badge color across Verb, Noun, and Adjective FamilyMemberCards", () => {
    const verbItem = SAMPLE_WORD.family!.verbs![0]!;
    const nounItem = SAMPLE_WORD.family!.nouns![0]!;
    const adjItem = SAMPLE_WORD.family!.adjectives![0]!;

    const { container } = wrap(
      <div>
        <FamilyMemberCard item={verbItem} isBase={false} familyStem="scheiden" onNavigate={vi.fn()} />
        <FamilyMemberCard item={nounItem} isBase={false} familyStem="scheiden" onNavigate={vi.fn()} />
        <FamilyMemberCard item={adjItem} isBase={false} familyStem="scheiden" onNavigate={vi.fn()} />
      </div>,
    );

    const prefixSpans = Array.from(container.querySelectorAll('[data-word-prefix="true"]')) as HTMLElement[];
    expect(prefixSpans).toHaveLength(3);
    for (const el of prefixSpans) {
      expect(el.style.color).toBe("rgb(110, 36, 43)");
    }
  });

  it("renders MeaningHierarchy with dominant first meaning and calmer secondary meanings", () => {
    wrap(<MeaningHierarchy meanings={["η απόφαση", "η κρίση", "το συμπέρασμα"]} />);
    const primary = screen.getByText("η απόφαση");
    const secondary = screen.getByText(/η κρίση · το συμπέρασμα/);
    expect(primary.style.fontWeight).toBe("700");
    expect(secondary.style.fontWeight).toBe("400");
    expect(secondary.style.fontSize).toBe("0.8em");
  });

  it("renders atmospheric library backdrop on LevelWelcomeScreen alongside B1 and B2 gateway cards", () => {
    const { container } = wrap(
      <LevelWelcomeScreen
        b1Vocab={[SAMPLE_WORD]}
        b2Vocab={[SAMPLE_WORD]}
        b2ModuleCount={3}
        meta={META}
        onSelectLevel={vi.fn()}
      />,
    );
    const backdropImg = container.querySelector('img[src*="level_welcome_backdrop"]');
    expect(backdropImg).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Είσοδος στο B1/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Είσοδος στο B2/ })).toBeInTheDocument();
  });

  it("omits 'ΣΗΜΕΡΙΝΗ ΠΟΡΕΙΑ' and renders gilded GoalClaspMedallion & CompletionWaxSeal on completed goals", () => {
    const nowTs = Date.now();
    const baseDone = normalizeEntry({
      id: 42,
      word: "die Entscheidung",
      stem: "scheiden",
      type: "Nomen",
      cefr: "B1",
      meaning: { greek: ["η απόφαση"], english: ["the decision"] },
    });
    const completedTodayWord = applyAnswer(baseDone, true, 1, {
      id: "ev-42",
      timestamp: nowTs - 1000,
      mode: "mc",
      prompt: "die Entscheidung",
      context: "die Entscheidung",
      contextId: "mc:42",
      answer: "η απόφαση",
      exact: true,
      sessionId: "s-done",
    });

    const { container } = wrap(
      <HomeScreen
        vocab={[completedTodayWord]}
        meta={META}
        goTo={vi.fn()}
        selectedLevel="b1"
        selectedB2CategoryId={null}
        b2ModuleOptions={[]}
        b1Vocab={[completedTodayWord]}
        b2Vocab={[]}
        onSelectLevel={vi.fn()}
        onSelectB2Module={vi.fn()}
        onStartTest={vi.fn()}
        onOpenLearn={vi.fn()}
      />,
    );

    expect(screen.queryByText(/ΣΗΜΕΡΙΝΗ ΠΟΡΕΙΑ/)).not.toBeInTheDocument();
    expect(screen.getByText("Ολοκληρώσατε τους στόχους της ημέρας!")).toBeInTheDocument();
    expect(screen.getAllByText(/Κλειδωμένο έως αύριο/).length).toBeGreaterThan(0);
    // Plain Lucide checkmark svg should not be present on locked goal card
    expect(container.querySelector("svg.lucide-check")).not.toBeInTheDocument();
    // Gilded wax seal SVG present
    expect(container.querySelector("svg.ww-seal-enter")).toBeInTheDocument();
  });

  it("highlights suffixes cleanly, obeys shared MorphologySettingsContext toggle, and keeps prompts uncolored while coloring corrections", async () => {
    const { MorphologySettingsContext } = await import("@/core/ui");
    const { FillQ } = await import("@/modules/games-practice/components/games/FillQ");
    const { TypedFeedback } = await import("@/modules/games-practice/components/games/TypedFeedback");

    const { container, rerender } = render(
      <LanguageProvider>
        <MorphologySettingsContext.Provider value={{ enabled: true }}>
          <div data-testid="morph-on">
            <GermanWordSplit word="die Entscheidung" stem="scheiden" />
            <div data-testid="adj">
              <GermanWordSplit word="freundlich" />
            </div>
            <div data-testid="etym-suf">
              <EtymologyText text="zusammen + fassen + '-end' (μετοχή)." />
            </div>
            <div data-testid="prompt">
              <FillQ
                item={{
                  word: {
                    ...SAMPLE_WORD,
                    word: "entscheiden",
                    exercise: { sentence: "Wir müssen das heute ____.", answer: "entscheiden" },
                  },
                  type: "fill",
                }}
              />
            </div>
            <div data-testid="feedback">
              <TypedFeedback
                result="wrong"
                answer="die Entscheidung"
                word={{ ...SAMPLE_WORD, word: "die Entscheidung" }}
              />
            </div>
          </div>
        </MorphologySettingsContext.Provider>
      </LanguageProvider>,
    );

    // Suffix highlighting on word and etymology
    const suffixEl = container.querySelector('[data-testid="morph-on"] [data-word-suffix="true"]') as HTMLElement;
    expect(suffixEl).toHaveTextContent("ung");
    expect(suffixEl.style.color).toBe("rgb(42, 88, 90)");

    const adjStem = container.querySelector('[data-testid="adj"] [data-word-stem="true"]') as HTMLElement;
    const adjSuffix = container.querySelector('[data-testid="adj"] [data-word-suffix="true"]') as HTMLElement;
    expect(adjStem).toHaveTextContent("freund");
    expect(adjSuffix).toHaveTextContent("lich");

    const etymSuffix = container.querySelector('[data-testid="etym-suf"] [data-etym-suffix="true"]') as HTMLElement;
    expect(etymSuffix).toHaveTextContent("'-end' (μετοχή)");

    // Active FillQ prompt has no morphology highlights, while TypedFeedback correction DOES
    expect(container.querySelectorAll('[data-testid="prompt"] [data-word-prefix="true"]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-testid="prompt"] [data-word-stem="true"]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-testid="feedback"] [data-word-prefix="true"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-testid="feedback"] [data-word-suffix="true"]')).toHaveLength(1);

    // Turning shared morphology toggle OFF removes all educational morphology highlights everywhere
    rerender(
      <LanguageProvider>
        <MorphologySettingsContext.Provider value={{ enabled: false }}>
          <div data-testid="morph-off">
            <GermanWordSplit word="die Entscheidung" stem="scheiden" />
            <EtymologyText text="Από το 'gegenüber-' (απέναντι) + 'stehen' (στέκομαι)." />
            <TypedFeedback
              result="wrong"
              answer="die Entscheidung"
              word={{ ...SAMPLE_WORD, word: "die Entscheidung" }}
            />
          </div>
        </MorphologySettingsContext.Provider>
      </LanguageProvider>,
    );

    expect(container.querySelectorAll('[data-testid="morph-off"] [data-word-prefix="true"]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-testid="morph-off"] [data-word-suffix="true"]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-testid="morph-off"] [data-etym-prefix="true"]')).toHaveLength(0);
  });

  it("renders 6 mastery stages, 6 diagnostic dimensions, and morphology switch in StatsScreen", async () => {
    const { StatsScreen } = await import("@/modules/statistics/components/StatsScreen");
    const wordRec = applyAnswer(
      normalizeEntry({
        id: "st-1",
        word: "die Entscheidung",
        stem: "scheiden",
        type: "Nomen",
        cefr: "B2",
        meaning: { greek: ["η απόφαση"], english: ["decision"] },
      }),
      true,
      1,
      {
        id: "ev-st-1",
        timestamp: Date.now() - 1000,
        mode: "mc",
        prompt: "die Entscheidung",
        context: "die Entscheidung",
        contextId: "mc:st-1",
        answer: "η απόφαση",
        exact: true,
        sessionId: "s-1",
      },
    );

    wrap(<StatsScreen vocab={[wordRec]} meta={META} />);

    // Shared morphology toggle switch is present
    expect(screen.getByRole("switch", { name: "Εναλλαγή χρωμάτων μορφολογίας" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    // 6 Word Mastery Stages region
    const stagesRegion = screen.getByRole("region", { name: "6 Στάδια Κατάκτησης Λέξεων" });
    expect(stagesRegion).toHaveTextContent("Νέες");
    expect(stagesRegion).toHaveTextContent("Γνωριμία");
    expect(stagesRegion).toHaveTextContent("Αναγνώριση");
    expect(stagesRegion).toHaveTextContent("Ανάκληση");
    expect(stagesRegion).toHaveTextContent("Παραγωγή");
    expect(stagesRegion).toHaveTextContent("Κατάκτηση");

    // 6 Diagnostic Skill Dimensions region (with neutral untested fallback when attempts === 0)
    const diagRegion = screen.getByRole("region", { name: "6 Διαγνωστικές Διαστάσεις Δεξιοτήτων" });
    expect(diagRegion).toHaveTextContent("Αναγνώριση σημασίας");
    expect(diagRegion).toHaveTextContent("Ανάκληση σημασίας");
    expect(diagRegion).toHaveTextContent("Άρθρο (der/die/das)");
    expect(diagRegion).toHaveTextContent("Ορθογραφία");
    expect(diagRegion).toHaveTextContent("Γραμματική & Σύνταξη");
    expect(diagRegion).toHaveTextContent("Σημασιολογική χρήση");
    expect(diagRegion).toHaveTextContent("Δεν έχει ελεγχθεί ακόμη");
  });

  it("renders WordDetailSheet without B2 module clutter and with a styled known-word button", async () => {
    const { WordDetailSheet } = await import("@/modules/vocabulary/components/WordDetailSheet");
    const toggleAcquired = vi.fn();
    wrap(
      <AppContext.Provider
        value={{
          vocab: [SAMPLE_WORD],
          toggleFav: vi.fn(),
          toggleAcquired,
          importWords: vi.fn(),
          activateMore: vi.fn(),
          restoreBackup: vi.fn(),
          queuedCount: 0,
        }}
      >
        <WordDetailSheet word={SAMPLE_WORD} vocab={[SAMPLE_WORD]} onClose={vi.fn()} />
      </AppContext.Provider>,
    );

    expect(screen.queryByText(/Κατηγορίες B2 \(πολλαπλή επιλογή\)/)).not.toBeInTheDocument();
    const knownBtn = screen.getByRole("button", { name: "Γνωρίζω τη λέξη" });
    expect(knownBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(knownBtn);
    expect(toggleAcquired).toHaveBeenCalledWith(String(SAMPLE_WORD.id));
  });

  it("displays word family members and translations directly inline in WordDetailSheet, WordCardBack, and WordFamilyModal", async () => {
    await ensureLanguagePackLoaded("el");
    const { WordDetailSheet } = await import("@/modules/vocabulary/components/WordDetailSheet");
    const coreWords = VOCAB_CORE as unknown as Word[];
    const verurteilen = coreWords.find((w) => w.word === "verurteilen")!;
    expect(verurteilen).toBeTruthy();
    const memberWithoutOwnFamily: Word = {
      id: "member-beurteilen",
      word: "beurteilen",
      type: "Verb",
      cefr: "B2",
      meaning: { greek: ["κρίνω", "αξιολογώ"] },
      examples: [],
    };
    const vocabList = [verurteilen, memberWithoutOwnFamily];

    // 1. WordDetailSheet on owner shows family directly (no button click required) + pack translations for non-linked members
    const onOpenWord = vi.fn();
    const ownerView = wrap(
      <AppContext.Provider
        value={{
          vocab: vocabList,
          toggleFav: vi.fn(),
          importWords: vi.fn(),
          activateMore: vi.fn(),
          restoreBackup: vi.fn(),
          deleteWord: vi.fn(),
          queuedCount: 0,
        }}
      >
        <WordDetailSheet
          word={verurteilen}
          vocab={vocabList}
          onClose={vi.fn()}
          onOpenWord={onOpenWord}
        />
      </AppContext.Provider>,
    );
    const familySection = screen.getByTestId("word-detail-family");
    expect(familySection).toHaveTextContent("Οικογένεια λέξεων");
    expect(familySection).toHaveTextContent("urteilen");
    expect(familySection).toHaveTextContent("κρίνω · σχηματίζω γνώμη (γενικά)");
    expect(familySection).toHaveTextContent("das Urteil");
    expect(familySection).toHaveTextContent("η (δικαστική) απόφαση");
    fireEvent.click(screen.getByRole("button", { name: /beurteilen/i }));
    expect(onOpenWord).toHaveBeenCalledWith(memberWithoutOwnFamily);
    ownerView.unmount();

    // 2. WordDetailSheet on member word resolves owner's family bidirectionally and displays it directly
    const memberView = wrap(
      <AppContext.Provider
        value={{
          vocab: vocabList,
          toggleFav: vi.fn(),
          importWords: vi.fn(),
          activateMore: vi.fn(),
          restoreBackup: vi.fn(),
          deleteWord: vi.fn(),
          queuedCount: 0,
        }}
      >
        <WordDetailSheet
          word={memberWithoutOwnFamily}
          vocab={vocabList}
          onClose={vi.fn()}
        />
      </AppContext.Provider>,
    );
    const memberFamilySection = screen.getByTestId("word-detail-family");
    expect(memberFamilySection).toHaveTextContent("verurteilen");
    expect(memberFamilySection).toHaveTextContent("vorurteilsfrei");
    expect(memberFamilySection).toHaveTextContent("απροκατάληπτος");
    memberView.unmount();

    // 3. WordCardBack resolves bidirectional family from AppContext.vocab + translations
    const cardBack = wrap(
      <AppContext.Provider
        value={{
          vocab: vocabList,
          toggleFav: vi.fn(),
          importWords: vi.fn(),
          activateMore: vi.fn(),
          restoreBackup: vi.fn(),
          deleteWord: vi.fn(),
          queuedCount: 0,
        }}
      >
        <WordCardBack word={memberWithoutOwnFamily} />
      </AppContext.Provider>,
    );
    expect(cardBack.container.textContent).toContain("Οικογένεια λέξεων:");
    expect(cardBack.container.textContent).toContain("urteilen");
    expect(cardBack.container.textContent).toContain("κρίνω");
    cardBack.unmount();

    // 4. WordFamilyModal resolves pack translations for non-linked members too
    const modalView = wrap(
      <WordFamilyModal word={verurteilen} vocab={[verurteilen]} onClose={vi.fn()} />,
    );
    expect(document.body.textContent).toContain("απροκατάληπτος");
    modalView.unmount();
  });
});

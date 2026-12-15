import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import VOCAB_CORE_RAW from "@/data/core/vocab-core.json";
import WortwerkApp from "@/components/WortwerkApp";
import { matchesWordSearch, wordPrimaryMeanings, type Word } from "@/core";
import { LanguageProvider } from "@/core/i18n";
import { B2CategoriesProvider, B2ProgressPanel } from "@/modules/b2-practice";
import { stripWordTranslations } from "@/modules/vocabulary";

const VOCAB_CORE = VOCAB_CORE_RAW as Word[];

describe("Full corpus & search visibility audit", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("progress-reset-v1", "1");
  });

  it("ensures every single word in vocab-core.json has meanings and matches German + tonos-free Greek queries", () => {
    expect(VOCAB_CORE.length).toBe(1682);

    for (const w of VOCAB_CORE) {
      const elMeanings = wordPrimaryMeanings(w, "el");
      const enMeanings = wordPrimaryMeanings(w, "en");
      expect(elMeanings.length).toBeGreaterThan(0);
      expect(enMeanings.length).toBeGreaterThan(0);

      const candidates = [w.word, w.plural, ...elMeanings, ...enMeanings];
      expect(matchesWordSearch(candidates, w.word)).toBe(true);

      const stripTonos = elMeanings[0]!
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      expect(matchesWordSearch(candidates, stripTonos)).toBe(true);
    }
  });

  it("handles German ß/ss, umlauts, wrong-article queries, Greek tonos/sigma, and empty/punctuation guards", () => {
    expect(matchesWordSearch(["die Straße"], "strasse")).toBe(true);
    expect(matchesWordSearch(["der Urgroßvater"], "urgrossvater")).toBe(true);
    expect(matchesWordSearch(["die Änderung"], "anderung")).toBe(true);
    expect(matchesWordSearch(["die Änderung"], "aenderung")).toBe(true);
    expect(matchesWordSearch(["für"], "fur")).toBe(true);
    expect(matchesWordSearch(["für"], "fuer")).toBe(true);
    expect(matchesWordSearch(["für"], "neu")).toBe(false);
    expect(matchesWordSearch(["die Straße"], "der Straße")).toBe(true);
    expect(matchesWordSearch(["η απόφαση"], "αποφαση")).toBe(true);
    expect(matchesWordSearch(["το τέλος"], "τελοσ")).toBe(true);
    expect(matchesWordSearch(["das Haus"], "der ")).toBe(false);
    expect(matchesWordSearch(["das Haus"], "...")).toBe(false);
  });

  it("makes all A1, A2, B1, B2, and C1 words searchable in Wörter even when studying B2", async () => {
    render(<WortwerkApp />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Είσοδος στο B2/ })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Είσοδος στο B2/ }));

    const nav = await waitFor(() => screen.getByRole("navigation", { name: "Κύρια πλοήγηση" }));
    fireEvent.click(within(nav).getByRole("button", { name: "Wörter" }));

    expect(screen.getByText(/1682 λέξεις/)).toBeInTheDocument();
    const searchInput = screen.getByPlaceholderText(/Αναζήτηση \(Deutsch \/ Ελληνικά\)/);

    // A1 word
    fireEvent.change(searchInput, { target: { value: "helfen" } });
    expect(screen.getByText("βοηθάω")).toBeInTheDocument();

    // A2 word
    fireEvent.change(searchInput, { target: { value: "damals" } });
    expect(screen.getByText("τότε")).toBeInTheDocument();

    // B1 word inside B2 Module 1 using ß -> ss folding
    fireEvent.change(searchInput, { target: { value: "urgrossvater" } });
    expect(screen.getByText("προπάππους")).toBeInTheDocument();

    // C1 word
    fireEvent.change(searchInput, { target: { value: "Zauberbild" } });
    expect(screen.getByText("μαγική εικόνα")).toBeInTheDocument();

    // Greek query WITHOUT tonos (απόφαση -> αποφαση)
    fireEvent.change(searchInput, { target: { value: "αποφαση" } });
    expect(screen.getAllByText("απόφαση").length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain("Entscheidung");
  }, 30000);

  it("searches stripped B2 words in B2ProgressPanel using pack English meanings, tonos-free Greek, and ß/ss", () => {
    const strippedSample = VOCAB_CORE.filter(
      (w) => w.cefr === "B2" && (w.word === "die Entscheidung" || w.word === "die Maßnahme"),
    ).map(stripWordTranslations);

    render(
      <LanguageProvider>
        <B2CategoriesProvider vocab={strippedSample}>
          <B2ProgressPanel vocab={strippedSample} testLogs={[]} />
        </B2CategoriesProvider>
      </LanguageProvider>,
    );

    const searchInput = screen.getByLabelText("Αναζήτηση B2 λέξης");

    // Search via tonos-free Greek
    fireEvent.change(searchInput, { target: { value: "αποφαση" } });
    expect(screen.getByText("die Entscheidung")).toBeInTheDocument();
    expect(screen.queryByText("die Maßnahme")).not.toBeInTheDocument();

    // Search via English pack meaning (previously broken on stripped runtime vocab)
    fireEvent.change(searchInput, { target: { value: "decision" } });
    expect(screen.getByText("die Entscheidung")).toBeInTheDocument();
    expect(screen.queryByText("die Maßnahme")).not.toBeInTheDocument();

    // Search via ß -> ss
    fireEvent.change(searchInput, { target: { value: "massnahme" } });
    expect(screen.getByText("die Maßnahme")).toBeInTheDocument();
  });
});

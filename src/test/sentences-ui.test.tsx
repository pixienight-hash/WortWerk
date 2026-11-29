import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import WortwerkApp from "@/components/WortwerkApp";
import { SENTENCES_STORAGE_KEY, SENTENCES_META_KEY } from "@/lib/sentences-data";

describe("Sätze – UI integration, strict separation from Ausdrücke, persistence & Wörter isolation", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("progress-reset-v1", "1");
  });

  it("opens Sätze with all 5 tabs, keeps expressions exclusively in Ausdrücke, imports JSON with duplicate warnings, persists across reload, and keeps Wörter isolated", async () => {
    const { unmount } = render(<WortwerkApp />);

    // Wait for WortWerk to finish loading
    const moduleNav = await waitFor(() =>
      screen.getByRole("navigation", { name: "Ενότητες WortWerk" }),
    );
    const vocabSnapshotBefore = localStorage.getItem("vocab-list");

    // Switch to Sätze
    fireEvent.click(within(moduleNav).getByRole("button", { name: "Sätze" }));

    // Verify all 5 dedicated sub-tabs
    const sentenceNav = screen.getByRole("navigation", { name: "Πλοήγηση Sätze" });
    const tabs = within(sentenceNav).getAllByRole("button");
    expect(tabs.map((b) => b.textContent?.replace(/\d+/g, "").trim())).toEqual([
      "Alle Sätze",
      "Neue hinzufügen",
      "Lernen",
      "Übungen",
      "Fortschritt",
    ]);

    // Sätze renders ONLY sentence-only seed entries (12) and excludes expressions/idioms
    expect(screen.getByText("Könnten Sie mir bitte das Salz reichen?")).toBeInTheDocument();
    expect(screen.queryByText("Die Quadratur des Kreises.")).not.toBeInTheDocument();
    expect(screen.queryByText("Gerade noch geschafft!")).not.toBeInTheDocument();

    // Switch to Ausdrücke and verify opposite strict separation (expressions present, sentences excluded)
    fireEvent.click(within(moduleNav).getByRole("button", { name: "Ausdrücke" }));
    expect(screen.getByText("Die Quadratur des Kreises.")).toBeInTheDocument();
    expect(screen.getByText("Gerade noch geschafft!")).toBeInTheDocument();
    expect(screen.queryByText("Könnten Sie mir bitte das Salz reichen?")).not.toBeInTheDocument();

    // Return to Sätze -> Neue hinzufügen and test JSON import + duplicate detection
    fireEvent.click(within(moduleNav).getByRole("button", { name: "Sätze" }));
    const sentenceNavBack = screen.getByRole("navigation", { name: "Πλοήγηση Sätze" });
    fireEvent.click(within(sentenceNavBack).getByRole("button", { name: "Neue hinzufügen" }));
    const textarea = screen.getByLabelText("JSON προτάσεων");
    const importPayload = JSON.stringify([
      {
        sentence: "  könnten sie mir bitte das salz reichen ",
        type: "polite_request",
        cefr: "A2",
        meaning: { el: "Διπλότυπο", en: "Duplicate" },
      },
      {
        sentence: "Könnten Sie das bitte noch einmal erklären?",
        type: "polite_request",
        cefr: "B1",
        meaning: {
          el: "Θα μπορούσατε να το εξηγήσετε άλλη μία φορά, παρακαλώ;",
          en: "Could you please explain that one more time?",
        },
      },
    ]);
    fireEvent.change(textarea, { target: { value: importPayload } });
    fireEvent.click(screen.getByRole("button", { name: /Έλεγχος JSON/ }));

    // Duplicate warning must be displayed
    expect(screen.getByRole("alert")).toHaveTextContent(/διπλότυπες προτάσεις/i);

    // Confirm import (skips duplicate, adds new)
    fireEvent.click(screen.getByRole("button", { name: /Επιβεβαίωση εισαγωγής/ }));
    expect(screen.getByRole("status")).toHaveTextContent(/1 νέες προστέθηκαν/);

    // Verify stored in independent localStorage key alongside untouched expressions, while Wörter storage is untouched
    const storedSentences = JSON.parse(localStorage.getItem(SENTENCES_STORAGE_KEY) || "[]");
    expect(
      storedSentences.some(
        (s: { sentence: string }) => s.sentence === "Könnten Sie das bitte noch einmal erklären?",
      ),
    ).toBe(true);
    expect(
      storedSentences.some((s: { sentence: string }) => s.sentence === "Die Quadratur des Kreises."),
    ).toBe(true);
    expect(localStorage.getItem("vocab-list")).toBe(vocabSnapshotBefore);

    // Simulate full reload: unmount and remount
    unmount();
    render(<WortwerkApp />);

    const reloadedNav = await waitFor(() =>
      screen.getByRole("navigation", { name: "Ενότητες WortWerk" }),
    );
    fireEvent.click(within(reloadedNav).getByRole("button", { name: "Sätze" }));
    expect(screen.getByText("Könnten Sie das bitte noch einmal erklären?")).toBeInTheDocument();
    expect(screen.queryByText("Die Quadratur des Kreises.")).not.toBeInTheDocument();

    // Complete an active exercise (Schreiben) and verify Fortschritt updates independently
    const reloadedSentenceNav = screen.getByRole("navigation", {
      name: "Πλοήγηση Sätze",
    });
    fireEvent.click(within(reloadedSentenceNav).getByRole("button", { name: "Übungen" }));
    fireEvent.click(screen.getByRole("button", { name: /Schreiben/ }));

    const input = screen.getByLabelText("Γερμανική πρόταση");
    fireEvent.change(input, { target: { value: "Falsche Antwort hier" } });
    fireEvent.click(screen.getByRole("button", { name: "Έλεγχος απάντησης" }));
    expect(
      screen.getByText(/Λανθασμένη απάντηση|Λείπουν λέξεις|Υπάρχουν επιπλέον/),
    ).toBeInTheDocument();

    // Close exercise and inspect Fortschritt
    fireEvent.click(screen.getByRole("button", { name: "Κλείσιμο άσκησης" }));
    fireEvent.click(within(reloadedSentenceNav).getByRole("button", { name: "Fortschritt" }));
    expect(screen.getByText("Ανεξάρτητα στατιστικά προτάσεων")).toBeInTheDocument();
    expect(screen.getByText("0/1 απαντήσεις")).toBeInTheDocument();

    // Independent meta persisted and Wörter untouched
    const savedMeta = JSON.parse(localStorage.getItem(SENTENCES_META_KEY) || "{}");
    expect(savedMeta.streak).toBe(1);
    expect(localStorage.getItem("vocab-list")).toBe(vocabSnapshotBefore);

    // Go back to Alle Sätze, open imported sentence detail, and delete with confirmation
    fireEvent.click(within(reloadedSentenceNav).getByRole("button", { name: "Alle Sätze" }));
    fireEvent.click(screen.getByText("Könnten Sie das bitte noch einmal erklären?"));
    const dialog = screen.getByRole("dialog", {
      name: "Könnten Sie das bitte noch einmal erklären?",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: /Διαγραφή/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Επιβεβαίωση διαγραφής" }));
    expect(
      screen.queryByText("Könnten Sie das bitte noch einmal erklären?"),
    ).not.toBeInTheDocument();

    const storedAfterDelete = JSON.parse(localStorage.getItem(SENTENCES_STORAGE_KEY) || "[]");
    expect(
      storedAfterDelete.some(
        (s: { sentence: string }) => s.sentence === "Könnten Sie das bitte noch einmal erklären?",
      ),
    ).toBe(false);
    // Expressions remain completely intact after deleting a sentence
    expect(
      storedAfterDelete.some(
        (s: { sentence: string }) => s.sentence === "Die Quadratur des Kreises.",
      ),
    ).toBe(true);
  }, 20000);
});

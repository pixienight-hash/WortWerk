import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import WortwerkApp from "@/components/WortwerkApp";

describe("Navigation, Home progress overview, and Fortschritt layout", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("progress-reset-v1", "1");
  });

  it("renders 5 bottom nav tabs, keeps daily/monthly progress in Fortschritt (not Home), enforces 2 weeks for Module 1 & 2, fixed 20-word Test, and Home word list Know/Study toggles", async () => {
    render(<WortwerkApp />);

    const nav = await waitFor(() => screen.getByRole("navigation", { name: "Κύρια πλοήγηση" }));
    const navButtons = within(nav).getAllByRole("button");
    expect(navButtons).toHaveLength(5);
    expect(navButtons.map((b) => b.textContent?.replace(/\d+/g, "").trim())).toEqual([
      "Home",
      "Wörter",
      "Lernen",
      "Οικογένειες",
      "Fortschritt",
    ]);
    expect(within(nav).queryByText("Neu")).not.toBeInTheDocument();

    // Wait for B2 seeded modules to hydrate on Home
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Module 1/ })).toBeInTheDocument();
    });

    // Home shows Level selection (B1 / B2), B2 Module buttons (Module 1, Module 2, Όλο το B2), fixed 20-word Test, NO weeks and NO Daily/Monthly progress
    expect(screen.getByRole("group", { name: "Επιλογή επιπέδου" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^B1\b/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^B2\b/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Module 2/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Όλο το B2/ })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Επιλογή εβδομάδας" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /1η Εβδομάδα/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /2η Εβδομάδα/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ξεκίνα Τεστ \(20\)/ })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Πλήθος λέξεων τεστ" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Ημερήσια & Μηνιαία πρόοδος/)).not.toBeInTheDocument();
    expect(screen.queryByText("Deine Wörter")).not.toBeInTheDocument();

    // Verify NO separate "Λίστα λέξεων" button and NO modal dialog
    expect(screen.queryByRole("button", { name: /Λίστα λέξεων/ })).not.toBeInTheDocument();

    // Home renders Today's Adaptive Study Briefing ("Τι να μάθεις σήμερα": weakening, returning, new today)
    const briefingSection = screen.getByRole("region", { name: "Τι να μάθεις σήμερα" });
    expect(within(briefingSection).getByRole("button", { name: /Γίνονται πιο αδύναμες/ })).toBeInTheDocument();
    expect(within(briefingSection).getByRole("button", { name: /Λέξεις που ξαναγυρνάνε/ })).toBeInTheDocument();
    const newTodayBtn = within(briefingSection).getByRole("button", { name: /Νέες για σήμερα/ });
    expect(newTodayBtn).toBeInTheDocument();
    fireEvent.click(newTodayBtn);
    expect(screen.getByRole("region", { name: /Λέξεις ενότητας · Νέες για σήμερα · B2 · Module 1$/ })).toBeInTheDocument();

    // Tapping "Module 1" opens Module 1 words inline directly underneath with 3 familiarity levels
    fireEvent.click(screen.getByRole("button", { name: /Module 1/ }));
    const inlineLedger = screen.getByRole("region", { name: /Λέξεις ενότητας · B2 · Module 1$/ });
    expect(screen.queryByRole("dialog", { name: /Λίστα λέξεων/ })).not.toBeInTheDocument();

    const recognizeButtons = within(inlineLedger).getAllByRole("button", { name: "Αναγνωρίζω" });
    const perfectButtons = within(inlineLedger).getAllByRole("button", { name: "Τέλεια" });
    expect(perfectButtons.length).toBeGreaterThan(20);

    // Mark B2-tagged Module 1 words ("sich sehnen" & "der Bedarf an") as "Αναγνωρίζω" and "Τέλεια"
    fireEvent.click(recognizeButtons[5]!);
    fireEvent.click(perfectButtons[7]!);
    expect(within(inlineLedger).getByRole("button", { name: "Αναγνωρίζω (1)" })).toBeInTheDocument();
    expect(within(inlineLedger).getByRole("button", { name: "Τέλεια (1)" })).toBeInTheDocument();

    // Verify row-level classification badges & Home overall progress reflect both selections
    expect(within(inlineLedger).getByText("Γνωστή")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Module 1/ })).toHaveTextContent(/1\/\d+\s·\s[1-9]\d*%/);
    expect(screen.getByRole("button", { name: /^B2\b/ })).toHaveTextContent(/1\/\d+\s\([1-9]\d*%\)/);

    // Tapping "Module 2" switches the inline ledger directly to Module 2 words
    fireEvent.click(screen.getByRole("button", { name: /Module 2/ }));
    expect(screen.getByRole("region", { name: /Λέξεις ενότητας · B2 · Module 2$/ })).toBeInTheDocument();

    // Tapping "B1" opens B1 words inline directly underneath
    fireEvent.click(screen.getByRole("button", { name: /^B1\b/ }));
    expect(screen.getByRole("region", { name: /Λέξεις ενότητας · B1$/ })).toBeInTheDocument();

    // Verify both familiarity levels persisted in localStorage
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem("vocab-list") || "[]");
      expect(saved.filter((w: { status?: string }) => w.status === "previously_known")).toHaveLength(1);
      expect(saved.filter((w: { familiarity?: string }) => w.familiarity === "recognized")).toHaveLength(1);
    });

    // Wörter tab keeps "+ Νέα λέξη" and "Γνωρίζω ήδη", and classifies recognized/known words
    fireEvent.click(within(nav).getByRole("button", { name: "Wörter" }));
    expect(screen.getByRole("button", { name: "Νέα λέξη" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Γνωρίζω ήδη" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Προσθήκη από κείμενο" })).not.toBeInTheDocument();

    // Fortschritt tab DOES render Daily & Monthly progress, omits "Μάθηση ανά λέξη", and reflects Recognized + Known
    fireEvent.click(within(nav).getByRole("button", { name: "Fortschritt" }));
    expect(screen.getByText(/Ημερήσια & Μηνιαία πρόοδος/)).toBeInTheDocument();
    expect(screen.getByLabelText("Ημερήσια πρόοδος")).toBeInTheDocument();
    expect(screen.getByLabelText("Μηνιαία πρόοδος")).toBeInTheDocument();
    expect(screen.queryByText("Μάθηση ανά λέξη")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Μάθηση ανά λέξη")).not.toBeInTheDocument();
    expect(screen.getByText("Recognized (Αναγνωρίζω)")).toBeInTheDocument();
    expect(screen.getByText("Known (Γνωρίζω ήδη / Τέλεια)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Μόνο B2/ }));
    expect(screen.getByRole("button", { name: /Γνωρίζω ήδη \/ Τέλεια/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Αναγνωρίζω\s*1$/ })).toBeInTheDocument();

    // Lernen tab is purely Free Practice Hall: 4 games + Favorites, ZERO duplicate Mastery Test card
    fireEvent.click(within(nav).getByRole("button", { name: /Lernen/ }));
    expect(screen.queryByText(/Heute lernen/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ξεκίνα Τεστ/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Karteikarten\b/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Multiple Choice\b/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Schreiben\b/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Mix\b/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Αγαπημένα/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Lückentext/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Νέο συμφραζόμενο/ })).not.toBeInTheDocument();
  }, 45000);

  it("allows selecting multiple words in Γνωρίζω ήδη, saving previously_known status, and undoing selections", async () => {
    render(<WortwerkApp />);

    const nav = await waitFor(() => screen.getByRole("navigation", { name: "Κύρια πλοήγηση" }));
    fireEvent.click(within(nav).getByRole("button", { name: "Wörter" }));

    // Open Γνωρίζω ήδη modal and verify all existing words are listed in Λίστα
    fireEvent.click(screen.getByRole("button", { name: "Γνωρίζω ήδη" }));
    const dialog = screen.getByRole("dialog", { name: "Γνωρίζω ήδη" });
    const initialBoxes = dialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    const initialCount = initialBoxes.length;
    expect(initialCount).toBeGreaterThan(100);
    expect(
      within(dialog).getByRole("button", { name: `Λίστα (${initialCount})` }),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Γνωστές (0)" })).toBeInTheDocument();

    // Selecting 2 words removes them from Λίστα and moves them to Γνωστές
    fireEvent.click(initialBoxes[0]!);
    const afterFirstBoxes = dialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(afterFirstBoxes.length).toBe(initialCount - 1);
    fireEvent.click(afterFirstBoxes[0]!);
    expect(
      within(dialog).getByRole("button", { name: `Λίστα (${initialCount - 2})` }),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Γνωστές (2)" })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Αποθήκευση" }));
    expect(screen.queryByRole("dialog", { name: "Γνωρίζω ήδη" })).not.toBeInTheDocument();

    // Verify previously_known status persisted in localStorage
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem("vocab-list") || "[]");
      const known = saved.filter((w: { status?: string }) => w.status === "previously_known");
      expect(known).toHaveLength(2);
    });

    // Reopen dialog, switch to Γνωστές, verify selections persisted, and undo one selection
    fireEvent.click(screen.getByRole("button", { name: "Γνωρίζω ήδη" }));
    const reopened = screen.getByRole("dialog", { name: "Γνωρίζω ήδη" });
    expect(
      within(reopened).getByRole("button", { name: `Λίστα (${initialCount - 2})` }),
    ).toBeInTheDocument();
    fireEvent.click(within(reopened).getByRole("button", { name: "Γνωστές (2)" }));
    const knownBoxes = reopened.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(knownBoxes).toHaveLength(2);
    expect(knownBoxes[0]).toBeChecked();
    expect(knownBoxes[1]).toBeChecked();

    fireEvent.click(knownBoxes[0]!);
    expect(
      within(reopened).getByRole("button", { name: `Λίστα (${initialCount - 1})` }),
    ).toBeInTheDocument();
    expect(within(reopened).getByRole("button", { name: "Γνωστές (1)" })).toBeInTheDocument();
    fireEvent.click(within(reopened).getByRole("button", { name: "Αποθήκευση" }));

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem("vocab-list") || "[]");
      const known = saved.filter((w: { status?: string }) => w.status === "previously_known");
      expect(known).toHaveLength(1);
    });
  }, 15000);
});

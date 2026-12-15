import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import WortwerkApp from "@/components/WortwerkApp";
import { DEFAULT_META, STORAGE_KEYS, wordPrimaryMeanings, type Word } from "@/core";
import { applyAnswer } from "@/modules/mastery-engine";
import { normalizeEntry } from "@/lib/wortwerk-data";
import { HomeScreen } from "@/modules/statistics";

describe("Navigation, Level Welcome Gateway, Daily Goals, and Fortschritt layout", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("progress-reset-v1", "1");
  });

  it("renders LevelWelcomeScreen on launch without B1/B2 clutter, loads only selected level, renders 1->2->3 Στόχοι ημέρας with info popover, and preserves Fortschritt/Learn flows", async () => {
    render(<WortwerkApp />);

    // Level Selection Welcome Gateway renders first on every launch (NO BottomNav yet, NO 'Θεμέλιο'/'Ανώτερο')
    await waitFor(() => {
      expect(screen.getByText("Επιλέξτε το επίπεδο μελέτης σας")).toBeInTheDocument();
    });
    expect(screen.queryByRole("navigation", { name: "Κύρια πλοήγηση" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Θεμέλιο|Ανώτερο/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Είσοδος στο B1/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Είσοδος στο B2/ })).toBeInTheDocument();

    // Enter B2
    fireEvent.click(screen.getByRole("button", { name: /Είσοδος στο B2/ }));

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

    // Wait for B2 seeded modules to hydrate on Home
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Modul 1 · Alltag & Migration/ })).toBeInTheDocument();
    });

    // Home is scoped cleanly to B2 (unified Modul 1..8 + Όλο το B2, NO duplicate Module 1/2)
    expect(screen.getByRole("button", { name: /Αλλαγή επιπέδου/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Τεστ γνώσεων \(20\)/ })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Επιλογή επιπέδου" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /01 Module 1\b/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /02 Module 2\b/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Modul 2 · Beruf & Medien/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Όλο το B2/ })).toBeInTheDocument();

    // Verify DOM order: "Στόχοι ημέρας" -> B2 Modules -> Hero ("Τεστ γνώσεων")
    const goalsSection = screen.getByRole("region", { name: "Στόχοι ημέρας" });
    const levelModuleSection = screen.getByRole("region", { name: "Επιλογή ενότητας B2" });
    const heroSection = screen.getByRole("region", { name: "Εξώφυλλο μελέτης WortWerk" });
    expect(
      goalsSection.compareDocumentPosition(levelModuleSection) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      levelModuleSection.compareDocumentPosition(heroSection) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Info icon (i) toggles repetition explanation cleanly without cluttering default screen
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    const infoBtn = within(goalsSection).getByRole("button", { name: "Επεξήγηση επαναλήψεων" });
    fireEvent.click(infoBtn);
    expect(screen.getByRole("note")).toHaveTextContent(/1, 3, 7, 14 και 30 ημέρες/);
    fireEvent.click(screen.getByRole("button", { name: "Κλείσιμο επεξήγησης" }));
    expect(screen.queryByRole("note")).not.toBeInTheDocument();

    // Verify 3 daily goal cards strictly in order 1 -> 2 -> 3
    const goalGroup = within(goalsSection).getByRole("group", { name: "Κατηγορίες σημερινής μελέτης" });
    const goalCards = within(goalGroup).getAllByRole("button");
    expect(goalCards).toHaveLength(3);
    expect(goalCards[0]).toHaveTextContent(/Μάθετε 10 νέες λέξεις/);
    expect(goalCards[0]).toHaveTextContent("10 λέξεις");
    expect(goalCards[0]).toHaveTextContent(/Πρώτο/);
    expect(goalCards[1]).toHaveTextContent(/Θυμηθείτε έως 10 λέξεις/);
    expect(goalCards[2]).toHaveTextContent(/Ενίσχυση γνωστών λέξεων/);

    // Clicking Step 1 launches directly into IntensiveSession (Phase 1 Flip & Self-Rate, 10-word wave)
    fireEvent.click(goalCards[0]!);
    expect(screen.getByText(/Μάθετε 10 νέες λέξεις · B2 · Modul 1 · Alltag & Migration/)).toBeInTheDocument();
    expect(screen.getByText(/0\/10 · 0%/)).toBeInTheDocument();
    expect(screen.getByText(/Φάση 1\/2 · Αναστροφή & αξιολόγηση/)).toBeInTheDocument();
    expect(screen.getByText(/Πάτησε για αναστροφή κάρτας/)).toBeInTheDocument();

    // Exiting returns cleanly to Home
    fireEvent.click(screen.getByRole("button", { name: /← Έξοδος/ }));
    expect(screen.getByRole("region", { name: "Στόχοι ημέρας" })).toBeInTheDocument();

    // Switching level returns to Welcome Gateway, choosing B1 loads ONLY B1 with guided 10-word wave learning
    fireEvent.click(screen.getByRole("button", { name: /Αλλαγή επιπέδου/ }));
    expect(screen.getByText("Επιλέξτε το επίπεδο μελέτης σας")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Είσοδος στο B1/ }));
    expect(screen.getByRole("button", { name: /Εκμάθηση B1/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Προβολή λίστας B1/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Modul 1 · Alltag & Migration/ })).not.toBeInTheDocument();

    // Open B1 modal -> guided wave card shown instead of legacy Mix/MC/Schreiben bar
    fireEvent.click(screen.getByRole("button", { name: /Προβολή λίστας B1/ }));
    const b1Dialog = screen.getByRole("dialog", { name: /Επιλογή ενότητας · B1$/ });
    expect(within(b1Dialog).getByRole("button", { name: /Εκμάθηση B1/ })).toBeInTheDocument();
    expect(within(b1Dialog).queryByRole("button", { name: "Mix" })).not.toBeInTheDocument();

    // Launching Εκμάθηση B1 enters IntensiveSession Wave 1/3 Phase 1 Flip & Self-Rate
    fireEvent.click(within(b1Dialog).getByRole("button", { name: /Εκμάθηση B1/ }));
    expect(screen.getByText(/Κύμα 1\/3/)).toBeInTheDocument();
    expect(screen.getByText(/Φάση 1\/2 · Αναστροφή & αξιολόγηση/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /← Έξοδος/ }));

    // Switch back to B2 to inspect Modul 1 popup dialog & Know/Study classification
    fireEvent.click(screen.getByRole("button", { name: /Αλλαγή επιπέδου/ }));
    fireEvent.click(screen.getByRole("button", { name: /Είσοδος στο B2/ }));

    fireEvent.click(screen.getByRole("button", { name: /Modul 1 · Alltag & Migration/ }));
    const moduleDialog = screen.getByRole("dialog", {
      name: /Επιλογή ενότητας · B2 · Modul 1 · Alltag & Migration$/,
    });
    const modalLedger = within(moduleDialog).getByRole("region", {
      name: /Λέξεις ενότητας · B2 · Modul 1 · Alltag & Migration$/,
    });
    const recognizeButtons = within(modalLedger).getAllByRole("button", { name: "Αναγνωρίσιμη" });
    const perfectButtons = within(modalLedger).getAllByRole("button", { name: "Master" });
    expect(perfectButtons.length).toBeGreaterThan(20);

    fireEvent.click(recognizeButtons[5]!);
    fireEvent.click(perfectButtons[7]!);
    expect(within(modalLedger).getByRole("button", { name: "Αναγνωρίσιμες (1)" })).toBeInTheDocument();
    expect(within(modalLedger).getByRole("button", { name: "Master (1)" })).toBeInTheDocument();

    fireEvent.click(within(moduleDialog).getByRole("button", { name: "Κλείσιμο παραθύρου" }));
    expect(screen.queryByRole("dialog", { name: /Επιλογή ενότητας/ })).not.toBeInTheDocument();

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem("vocab-list") || "[]");
      expect(saved.filter((w: { status?: string }) => w.status === "previously_known")).toHaveLength(1);
      expect(saved.filter((w: { familiarity?: string }) => w.familiarity === "recognized")).toHaveLength(1);
    });

    // Wörter & Fortschritt stay scoped to selected level (B2)
    const activeNav = screen.getByRole("navigation", { name: "Κύρια πλοήγηση" });
    fireEvent.click(within(activeNav).getByRole("button", { name: "Wörter" }));
    expect(screen.getByRole("button", { name: "Νέα λέξη" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Γνωρίζω ήδη" })).toBeInTheDocument();

    fireEvent.click(within(activeNav).getByRole("button", { name: "Fortschritt" }));
    expect(screen.getByText(/Ημερήσια & Μηνιαία πρόοδος/)).toBeInTheDocument();
    expect(screen.getByText("Αξιολόγηση Λεξιλογίου")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Αναλυτικά B2/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Μόνο B2/ }));
    expect(screen.getByText("Αξιολόγηση B2")).toBeInTheDocument();

    // Lernen tab has Free Practice Hall without duplicate Test
    fireEvent.click(within(activeNav).getByRole("button", { name: /Lernen/ }));
    expect(screen.queryByRole("button", { name: /Τεστ γνώσεων/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Karteikarten\b/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Multiple Choice\b/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Schreiben\b/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Mix\b/ })).toBeInTheDocument();
  }, 45000);

  it("locks finished daily goals and shows Completion Wax Seal with polite Free Practice / Test guidance", () => {
    const nowTs = Date.now();
    const completed10Words: Word[] = Array.from({ length: 10 }, (_, i) => {
      const base = normalizeEntry({
        id: `done-${i}`,
        word: `das Ziel${i}`,
        type: "Nomen",
        cefr: "B2",
        meaning: { greek: [`στόχος ${i}`], english: [`goal ${i}`] },
      });
      return applyAnswer(base, true, 1, {
        id: `ev-${i}`,
        timestamp: nowTs - 1000 + i,
        mode: "mc",
        prompt: `das Ziel${i}`,
        context: `das Ziel${i}`,
        contextId: `mc:${i}`,
        answer: `στόχος ${i}`,
        exact: true,
        sessionId: "s-done",
      });
    });

    render(
      <HomeScreen
        vocab={completed10Words}
        meta={{ ...DEFAULT_META, streak: 2 }}
        goTo={() => {}}
        selectedLevel="b2"
        selectedB2CategoryId="m1"
        b2ModuleOptions={[{ id: "m1", label: "Module 1", words: completed10Words }]}
        b1Vocab={[]}
        b2Vocab={completed10Words}
        onSelectLevel={() => {}}
        onSelectB2Module={() => {}}
        onStartTest={() => {}}
        onStartPractice={() => {}}
        onOpenLearn={() => {}}
      />,
    );

    // Step 1 card is locked & completed for today
    const step1Btn = screen.getByRole("button", { name: /Μάθετε 10 νέες λέξεις/ });
    expect(step1Btn).toBeDisabled();
    expect(step1Btn).toHaveTextContent("10/10");
    expect(step1Btn).toHaveTextContent(/Ολοκληρώθηκε/);
    expect(step1Btn).toHaveTextContent(/Κλειστό/);

    // Refined Completion Wax Seal banner appears with polite next-step guidance
    const sealBanner = screen.getByLabelText("Στόχος ολοκλήρωσης ημέρας");
    expect(sealBanner).toHaveTextContent("Ολοκληρώσατε τους στόχους της ημέρας!");
    expect(sealBanner).toHaveTextContent(/Αίθουσα ελεύθερης εξάσκησης ή κάντε το Τεστ γνώσεων/);
  });

  it("allows selecting multiple words in Γνωρίζω ήδη, saving previously_known status, and undoing selections", async () => {
    render(<WortwerkApp />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Είσοδος στο B2/ })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Είσοδος στο B2/ }));

    const nav = await waitFor(() => screen.getByRole("navigation", { name: "Κύρια πλοήγηση" }));
    fireEvent.click(within(nav).getByRole("button", { name: "Wörter" }));

    fireEvent.click(screen.getByRole("button", { name: "Γνωρίζω ήδη" }));
    const dialog = screen.getByRole("dialog", { name: "Γνωρίζω ήδη" });
    const initialBoxes = dialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    const initialCount = initialBoxes.length;
    expect(initialCount).toBeGreaterThan(100);
    expect(
      within(dialog).getByRole("button", { name: `Λίστα (${initialCount})` }),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Γνωστές (0)" })).toBeInTheDocument();

    fireEvent.click(initialBoxes[0]!);
    const afterFirstBoxes = dialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    fireEvent.click(afterFirstBoxes[0]!);
    fireEvent.click(within(dialog).getByRole("button", { name: "Αποθήκευση" }));
    expect(screen.queryByRole("dialog", { name: "Γνωρίζω ήδη" })).not.toBeInTheDocument();

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem("vocab-list") || "[]");
      const known = saved.filter((w: { status?: string }) => w.status === "previously_known");
      expect(known).toHaveLength(2);
    });

    fireEvent.click(screen.getByRole("button", { name: "Γνωρίζω ήδη" }));
    const reopened = screen.getByRole("dialog", { name: "Γνωρίζω ήδη" });
    fireEvent.click(within(reopened).getByRole("button", { name: "Γνωστές (2)" }));
    const knownBoxes = reopened.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(knownBoxes).toHaveLength(2);
    fireEvent.click(knownBoxes[0]!);
    fireEvent.click(within(reopened).getByRole("button", { name: "Αποθήκευση" }));

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem("vocab-list") || "[]");
      const known = saved.filter((w: { status?: string }) => w.status === "previously_known");
      expect(known).toHaveLength(1);
    });
  }, 30000);

  it("supports module-only exercises and inline hidden-word German evaluation that persists and counts toward progress", async () => {
    render(<WortwerkApp />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Είσοδος στο B2/ })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Είσοδος στο B2/ }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Modul 1 · Alltag & Migration/ })).toBeInTheDocument();
    });

    // Click Modul 1 -> opens module popup with single Module Mastery game + word ledger + hide-German toggle
    fireEvent.click(screen.getByRole("button", { name: /Modul 1 · Alltag & Migration/ }));
    const moduleDialog = screen.getByRole("dialog", {
      name: /Επιλογή ενότητας · B2 · Modul 1 · Alltag & Migration$/,
    });
    expect(within(moduleDialog).queryByText("ΕΠΙΛΟΓΗ MODULE & ΕΥΡΕΤΗΡΙΟ")).not.toBeInTheDocument();
    expect(within(moduleDialog).queryByRole("group", { name: "Εναλλαγή ενότητας B2" })).not.toBeInTheDocument();

    const ledger = within(moduleDialog).getByRole("region", {
      name: /Λέξεις ενότητας · B2 · Modul 1 · Alltag & Migration$/,
    });

    // Only a single Module Mastery game is shown for a specific module (no MC/Mix/Schreiben/Κάρτες clutter)
    expect(within(ledger).getByRole("button", { name: /Εκμάθηση Module/ })).toBeInTheDocument();
    expect(within(ledger).queryByRole("button", { name: "MC" })).not.toBeInTheDocument();
    expect(within(ledger).queryByRole("button", { name: "Mix" })).not.toBeInTheDocument();
    expect(within(ledger).queryByRole("button", { name: "Schreiben" })).not.toBeInTheDocument();
    expect(within(ledger).queryByRole("button", { name: "Κάρτες" })).not.toBeInTheDocument();

    const firstRow = ledger.querySelector("ul li")!;
    const firstWordText = firstRow
      .querySelector("button.text-\\[15\\.5px\\], span.text-\\[15\\.5px\\]")!
      .textContent!.replace(/\s+/g, " ")
      .trim();
    expect(firstWordText.length).toBeGreaterThan(2);

    // Clicking the module row info button opens word details (examples, etymology, known button without B2 module wall)
    fireEvent.click(within(firstRow as HTMLElement).getByRole("button", { name: new RegExp(`Πληροφορίες για`) }));
    expect(screen.getByRole("button", { name: "Γνωρίζω τη λέξη" })).toBeInTheDocument();
    expect(screen.queryByText(/Κατηγορίες B2 \(πολλαπλή επιλογή\)/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Κλείσιμο" }));

    // Toggle Hide German words -> hides German words and reveals inline typing boxes
    fireEvent.click(within(ledger).getByRole("button", { name: /Απόκρυψη γερμανικής λέξης/ }));
    expect(within(ledger).queryByText(firstWordText)).not.toBeInTheDocument();
    const quickInputs = within(ledger).getAllByPlaceholderText(/Γράψε στα γερμανικά/);
    expect(quickInputs.length).toBeGreaterThan(5);
    const firstWordId = quickInputs[0]!.getAttribute("data-word-id") || "";

    // Type exact German word and press Enter -> auto-evaluates as Master, reveals word, persists to memory & progress
    fireEvent.change(quickInputs[0]!, { target: { value: firstWordText } });
    fireEvent.keyDown(quickInputs[0]!, { key: "Enter", code: "Enter" });

    expect(within(ledger).getByText("✓ Αυτόματα: Master")).toBeInTheDocument();
    expect(within(ledger).getByRole("button", { name: "Master (1)" })).toBeInTheDocument();

    // Type wrong German word on second word -> auto-evaluates as Άγνωστη
    fireEvent.change(quickInputs[1]!, { target: { value: "zzzzzz" } });
    fireEvent.keyDown(quickInputs[1]!, { key: "Enter", code: "Enter" });
    expect(within(ledger).getByText("✕ Αυτόματα: Άγνωστη")).toBeInTheDocument();

    await waitFor(() => {
      const savedAfter = JSON.parse(localStorage.getItem("vocab-list") || "[]") as Word[];
      const updated = savedAfter.find((w) => String(w.id) === firstWordId)!;
      expect(updated.status).toBe("previously_known");
      expect(updated.evidence?.some((e: { mode?: string; exact?: boolean }) => e.mode === "recall" && e.exact === true)).toBe(true);
    });

    // Launch the single Module Learning wave game strictly scoped to Modul 1 (IntensiveSession Phase 1, NOT cold TestSession)
    fireEvent.click(within(ledger).getByRole("button", { name: /Εκμάθηση Module/ }));
    expect(screen.queryByRole("dialog", { name: /Επιλογή ενότητας/ })).not.toBeInTheDocument();
    expect(screen.getByText(/B2 · Modul 1 · Alltag & Migration/)).toBeInTheDocument();
    expect(screen.getByText(/Κύμα 1\/3/)).toBeInTheDocument();
    expect(screen.getByText(/Φάση 1\/2 · Αναστροφή & αξιολόγηση/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /← Έξοδος/ })).toBeInTheDocument();
  }, 30000);
});

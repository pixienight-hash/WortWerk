import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import WortwerkApp from "@/components/WortwerkApp";
import { SENTENCES_STORAGE_KEY } from "@/core/storage/phrase-store";
import {
  addOrUpdateExpressionsNonDestructive,
  applyExpressionAnswer,
  computeExpressionMasteryStatus,
  computeExpressionStats,
  evaluateExpressionAnswer,
  filterExpressions,
  normalizeExpressionEntry,
} from "@/modules/expressions";

describe("Independent Expressions module", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("progress-reset-v1", "1");
  });

  it("partitions expressions from sentences without losing sentence entries", () => {
    const sentenceEntry = normalizeExpressionEntry(
      {
        id: "S0001",
        sentence: "Könnten Sie mir bitte helfen?",
        type: "polite_request",
        cefr: "A2",
        meaning: { el: "Θα μπορούσατε να με βοηθήσετε;", en: "Could you please help me?" },
      },
      "S0001",
    );
    const idiomEntry = normalizeExpressionEntry(
      {
        id: "S0002",
        sentence: "Die Quadratur des Kreises.",
        type: "idiom",
        cefr: "C1",
        meaning: { el: "Ο τετραγωνισμός του κύκλου.", en: "Squaring the circle." },
      },
      "S0002",
    );

    const all = [sentenceEntry, idiomEntry];
    const onlyExpressions = filterExpressions(all);
    expect(onlyExpressions).toHaveLength(1);
    expect(onlyExpressions[0]?.sentence).toBe("Die Quadratur des Kreises.");

    // Adding a new expression preserves the sentence entry untouched
    const res = addOrUpdateExpressionsNonDestructive(all, [
      {
        sentence: "Auf keinen Fall!",
        type: "everyday_expression",
        cefr: "B1",
        meaning: { el: "Σε καμία περίπτωση!", en: "No way!" },
      },
    ]);
    expect(res.added).toBe(1);
    expect(res.nextAll).toHaveLength(3);
    expect(res.nextAll.some((e) => e.sentence === "Könnten Sie mir bitte helfen?")).toBe(true);
    expect(filterExpressions(res.nextAll)).toHaveLength(2);
  });

  it("evaluates expression answers and updates mastery stats independently", () => {
    const base = normalizeExpressionEntry(
      {
        id: "S0010",
        sentence: "Das liegt auf der Hand.",
        type: "fixed_expression",
        cefr: "B2",
        meaning: { el: "Είναι προφανές.", en: "That is obvious." },
        alternatives: ["Das ist offensichtlich."],
      },
      "S0010",
    );

    expect(evaluateExpressionAnswer("Das liegt auf der Hand.", base.sentence, base.alternatives).verdict).toBe("exact");
    expect(evaluateExpressionAnswer("Das ist offensichtlich", base.sentence, base.alternatives).verdict).toBe("exact");
    expect(evaluateExpressionAnswer("Das ligt auf der Hand", base.sentence, base.alternatives).verdict).toBe("typo");
    expect(evaluateExpressionAnswer("Ganz falsch", base.sentence, base.alternatives).verdict).toBe("wrong");

    const dayMs = 24 * 60 * 60 * 1000;
    const t0 = Date.now() - 10 * dayMs;
    let cur = applyExpressionAnswer(base, {
      mode: "erinnern",
      verdict: "exact",
      hintUsed: false,
      promptKey: "k1",
      timestamp: t0,
    });
    cur = applyExpressionAnswer(cur, {
      mode: "schreiben",
      verdict: "exact",
      hintUsed: false,
      promptKey: "k2",
      timestamp: t0 + 2 * dayMs,
    });
    cur = applyExpressionAnswer(cur, {
      mode: "schreiben",
      verdict: "exact",
      hintUsed: false,
      promptKey: "k3",
      timestamp: t0 + 6 * dayMs,
    });

    expect(computeExpressionMasteryStatus(cur).status).toBe("mastered");
    const stats = computeExpressionStats([cur]);
    expect(stats.byStatus.mastered).toBe(1);
    expect(stats.byType.fixed_expression).toBe(1);
  });

  it("renders dedicated Ausdrücke module tab and persists new expressions alongside sentences", async () => {
    render(<WortwerkApp />);

    const moduleNav = await waitFor(() =>
      screen.getByRole("navigation", { name: "Ενότητες WortWerk" }),
    );
    fireEvent.click(within(moduleNav).getByRole("button", { name: "Ausdrücke" }));

    expect(screen.getByText("Ausdrücke & Redewendungen")).toBeInTheDocument();
    expect(screen.getByText("Die Quadratur des Kreises.")).toBeInTheDocument();

    const stored = JSON.parse(localStorage.getItem(SENTENCES_STORAGE_KEY) || "[]");
    expect(stored.length).toBeGreaterThan(0);
  });
});

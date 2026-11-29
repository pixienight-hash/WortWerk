import { localDay, type Word, useAppLang } from "@/core";
import { mastery, todayAccuracy, wordHistorySummary } from "@/modules/mastery-engine/services/mastery";

function knowledgeStateLabel(state: string, t: (el: string, en: string) => string): string {
  switch (state) {
    case "retained":
      return t("Mastered · Διατηρημένη", "Mastered · Retained");
    case "mastered":
      return "Mastered";
    case "acquired":
      return t("Acquired (εκτός Mastered)", "Acquired (not Mastered)");
    case "previously_known":
      return t("Known · Γνωρίζω ήδη", "Known · Already know");
    case "learning":
      return t("Learning · Εκμάθηση", "Learning");
    default:
      return t("New · Νέα", "New");
  }
}

export default function MasteryEvidence({ word }: { word: Word }) {
  const { t } = useAppLang();
  const m = mastery(word);
  const history = wordHistorySummary(word);
  const today = todayAccuracy(word);
  const lastReviewedLabel = history.lastReviewed ? localDay(history.lastReviewed) : "—";
  return (
    <section
      className="my-4 space-y-2 border-t border-border pt-4 text-sm text-foreground"
      aria-label={t("Evidence κατάκτησης", "Mastery evidence")}
    >
      <strong>
        {knowledgeStateLabel(history.knowledgeState, t)} · {m.level}
        {m.mastered ? " · MASTERED" : ""}
      </strong>
      <p className="text-muted-foreground">
        {t(
          `Ιστορικό: ${history.totalAttempts} επαναλήψεις · ${history.correctAnswers} σωστές${history.scoredAttempts > 0 ? `/${history.scoredAttempts}` : ""} · ${history.distinctEncounters} συναντήσεις · Τελευταία: ${lastReviewedLabel}`,
          `History: ${history.totalAttempts} attempts · ${history.correctAnswers} correct${history.scoredAttempts > 0 ? `/${history.scoredAttempts}` : ""} · ${history.distinctEncounters} encounters · Last: ${lastReviewedLabel}`,
        )}
      </p>
      <p>
        {t(
          `${m.activities}/3 διαφορετικά παιχνίδια (1ο επίπεδο) · ${m.contexts}/3 συμφραζόμενα · ${m.successes}/3 ενεργές ανακλήσεις`,
          `${m.activities}/3 different games (Level 1) · ${m.contexts}/3 contexts · ${m.successes}/3 active recalls`,
        )}
      </p>
      <p>
        {t(
          `${m.days}/3 ημέρες · ${m.delayed}/2 έλεγχοι διατήρησης (~3 & ~10 ημέρες)`,
          `${m.days}/3 days · ${m.delayed}/2 retention checks (~3 & ~10 days)`,
        )}
      </p>
      <p>
        {m.typed ? "✓" : "—"}{" "}
        {t(
          "Γραφή χωρίς βοήθεια (Recall), σωστή μορφή και άρθρο",
          "Unaided typed recall with exact form and article",
        )}{" "}
        · {m.novel ? "✓" : "—"} {t("Χρήση σε πρόταση (Κενό / Συμφραζόμενο)", "Sentence use (Cloze / Context)")}
      </p>
      {m.failed && (
        <p className="text-destructive">
          {t(
            "Αποτυχία καθυστερημένου ελέγχου: χρειάζεται νέα επιβεβαίωση διατήρησης.",
            "Delayed check failed: requires a new retention confirmation.",
          )}
        </p>
      )}
      <p className="text-muted-foreground">
        {t("Σήμερα:", "Today:")}{" "}
        {today.attempts
          ? t(
              `${Math.round(today.pct * 100)}% ακριβείς χωρίς βοήθεια (${today.attempts} βαθμολογημένες προσπάθειες)`,
              `${Math.round(today.pct * 100)}% accurate unaided (${today.attempts} graded attempts)`,
            )
          : t("καμία βαθμολογημένη προσπάθεια", "no graded attempts")}
        .{" "}
        {t(
          "1ο επίπεδο: σωστά σε 3 διαφορετικά παιχνίδια (επιλογή, γραφή, πρόταση). Master: επιβεβαίωση σε ~3 και ~10 ημέρες.",
          "Level 1: correct in 3 different games (choice, typing, sentence). Mastered: confirmed at ~3 and ~10 days.",
        )}
      </p>
      {word.learning?.timesSeen > 0 && !word.evidence?.length && (
        <p className="text-muted-foreground">
          {t(
            "Η παλιά πρόοδος διατηρήθηκε· δεν περιέχει τεκμήρια για πιστοποίηση κατάκτησης.",
            "Legacy progress was preserved; it does not contain evidence for mastery certification.",
          )}
        </p>
      )}
    </section>
  );
}

import { Button } from "@/components/ui/button";
import { useAppLang, wordPrimaryMeanings, type Word } from "@/core";
import {
  assessWordCompleteness,
  type WordCompletenessWarning,
} from "@/modules/vocabulary/services/import-parser";

export default function ImportReview({
  rows,
  onChange,
  onConfirm,
  onCancel,
}: {
  rows: Word[];
  onChange: (rows: Word[]) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { lang, t } = useAppLang();
  const labels: Record<string, string> = {
    new: t("Νέα", "New"),
    exact: t("Ακριβές διπλότυπο", "Exact duplicate"),
    mergeable: t("Προς συγχώνευση", "Mergeable"),
    near: t("Πιθανό διπλότυπο", "Near duplicate"),
  };
  const enrichedRows = rows.map((r) => ({
    row: r,
    warnings: (Array.isArray(r.warnings)
      ? r.warnings
      : assessWordCompleteness(r.entry)) as WordCompletenessWarning[],
  }));
  const flaggedCount = enrichedRows.filter((x) => x.warnings.length > 0).length;

  return (
    <section
      className="my-4 space-y-3 text-foreground"
      aria-label={t("Έλεγχος εισαγωγής", "Import review")}
    >
      <p className="text-sm">
        {Object.entries(labels)
          .map(([k, label]) => `${label}: ${rows.filter((r) => r.kind === k).length}`)
          .join(" · ")}
      </p>
      {flaggedCount > 0 && (
        <div
          role="status"
          className="rounded-lg border border-amber-600/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-950 dark:text-amber-200"
        >
          {t(
            `${flaggedCount} λήμματα έχουν ελλιπή στοιχεία (π.χ. <2 παραδείγματα ή ελλιπείς μεταφράσεις) και επισημάνθηκαν για έλεγχο.`,
            `${flaggedCount} entries have incomplete data (e.g. <2 examples or missing translations) and were flagged for review.`,
          )}
        </div>
      )}
      <div className="max-h-80 divide-y divide-border overflow-auto">
        {enrichedRows.map(({ row: r, warnings }, i) => (
          <div key={i} className="space-y-2 py-3">
            <div className="break-words text-sm font-semibold">
              {r.entry.word} · {labels[r.kind] || r.kind}
            </div>
            {warnings.length > 0 && (
              <ul className="space-y-0.5 text-xs text-amber-800 dark:text-amber-300">
                {warnings.map((w) => (
                  <li key={w.code}>• {t(w.el, w.en)}</li>
                ))}
              </ul>
            )}
            {r.match && (
              <p className="text-xs text-muted-foreground">
                {r.match.word} · {wordPrimaryMeanings(r.match, lang).join(", ")}
              </p>
            )}
            <select
              aria-label={t(`Απόφαση ${r.entry.word}`, `Action for ${r.entry.word}`)}
              className="w-full rounded-md border border-input bg-background p-2 text-sm"
              value={r.action}
              onChange={(e) =>
                onChange(rows.map((row, j) => (j === i ? { ...row, action: e.target.value } : row)))
              }
            >
              <option value="skip">{t("Παράλειψη", "Skip")}</option>
              {["exact", "mergeable"].includes(r.kind) && (
                <option value="merge">{t("Συγχώνευση", "Merge")}</option>
              )}
              {!["exact", "mergeable"].includes(r.kind) && (
                <option value="add">
                  {r.kind === "new" ? t("Προσθήκη", "Add") : t("Ξεχωριστή εγγραφή", "Separate entry")}
                </option>
              )}
            </select>
            {r.kind !== "new" && r.action === "add" && (
              <input
                aria-label={t(`Αιτιολόγηση ${r.entry.word}`, `Reason for ${r.entry.word}`)}
                className="w-full rounded-md border border-input bg-background p-2 text-sm"
                value={r.reason}
                placeholder={t(
                  "Διαφορετική σημασία / μορφή: αιτιολόγηση",
                  "Different meaning / form: reason",
                )}
                onChange={(e) =>
                  onChange(
                    rows.map((row, j) => (j === i ? { ...row, reason: e.target.value } : row)),
                  )
                }
              />
            )}
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <Button onClick={onConfirm}>{t("Επιβεβαίωση εισαγωγής", "Confirm import")}</Button>
        <Button variant="outline" onClick={onCancel}>
          {t("Ακύρωση", "Cancel")}
        </Button>
      </div>
    </section>
  );
}

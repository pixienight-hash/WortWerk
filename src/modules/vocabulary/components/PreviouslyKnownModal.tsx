import { useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { normalizedWord, useAppLang, wordPrimaryMeanings, wordTypeLabel, type Word } from "@/core";
import { isPreviouslyKnown } from "@/modules/mastery-engine";

type Props = {
  vocab: Word[];
  onClose: () => void;
  onSave: (selectedIds: Set<string>) => void;
};

export default function PreviouslyKnownModal({ vocab, onClose, onSave }: Props) {
  const { lang, t } = useAppLang();
  const initialSelected = useMemo(
    () => new Set((vocab || []).filter(isPreviouslyKnown).map((w) => String(w.id))),
    [vocab],
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(initialSelected));
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "known">("list");

  const listCount = Math.max(0, (vocab || []).length - selectedIds.size);

  const filtered = useMemo(() => {
    const q = normalizedWord(query);
    return (vocab || []).filter((w) => {
      const isSelected = selectedIds.has(String(w.id));
      if (viewMode === "list" && isSelected) return false;
      if (viewMode === "known" && !isSelected) return false;
      if (!q) return true;
      const hitWord = normalizedWord(w.word).includes(q);
      const searchable = [
        ...wordPrimaryMeanings(w, lang),
        ...wordPrimaryMeanings(w, "el"),
        ...wordPrimaryMeanings(w, "en"),
        ...((w.meaning && w.meaning.greek) || []),
        ...((w.meaning && w.meaning.english) || []),
      ];
      return hitWord || searchable.some((m: string) => normalizedWord(m).includes(q));
    });
  }, [vocab, query, viewMode, selectedIds, lang]);

  const changesCount = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const id of selectedIds) {
      if (!initialSelected.has(id)) added++;
    }
    for (const id of initialSelected) {
      if (!selectedIds.has(id)) removed++;
    }
    return { added, removed, total: added + removed };
  }, [initialSelected, selectedIds]);

  function toggleWord(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Γνωρίζω ήδη", "Already know")}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#181210]/55 sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-[#DDD3C1] border-t-2 border-t-[#6E242B]/80 bg-[#FCF9F2] text-[#211B18] shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E3DAC8] px-5 pb-3.5 pt-5">
          <div className="min-w-0">
            <h2 className="ww-display text-[22px] font-bold leading-tight text-[#211B18]">
              {t("Γνωρίζω ήδη", "Already know")}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#5C5149]">
              {t(
                "Επίλεξε λέξεις που ήδη ξέρεις καλά. Θα εμφανίζονται σπάνια στα τεστ (~10%) χωρίς να μετρούν ως κατάκτηση του WortWerk.",
                "Select words you already know well. They will appear rarely in tests (~10%) without counting as WortWerk mastery.",
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Κλείσιμο", "Close")}
            className="ww-icon-btn h-9 w-9 shrink-0"
          >
            <X size={17} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-[#E3DAC8] bg-[#F3ECE0] px-5 py-3">
          <div className="relative">
            <Search
              size={15}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#84776D]"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t("Αναζήτηση στη λίστα λέξεων", "Search word list")}
              placeholder={t(
                "Αναζήτηση λέξης (Deutsch / Ελληνικά)…",
                "Search word (German / English)…",
              )}
              className="h-10 w-full rounded-xl border border-[#DDD3C1] bg-[#FCF9F2] pl-9 pr-3 text-sm text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>

          <div
            role="group"
            aria-label={t("Φίλτρο προβολής", "View filter")}
            className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg border border-[#DDD3C1] bg-[#EAE2D3] p-1"
          >
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              className={`min-h-[34px] rounded-md px-2 text-xs font-semibold transition-colors ${
                viewMode === "list"
                  ? "bg-[#FCF9F2] text-[#211B18] shadow-xs"
                  : "text-[#5C5149] hover:text-[#211B18]"
              }`}
            >
              {t("Λίστα", "List")} ({listCount})
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "known"}
              onClick={() => setViewMode("known")}
              className={`min-h-[34px] rounded-md px-2 text-xs font-semibold transition-colors ${
                viewMode === "known"
                  ? "bg-[#FCF9F2] text-[#211B18] shadow-xs"
                  : "text-[#5C5149] hover:text-[#211B18]"
              }`}
            >
              {t("Γνωστές", "Known")} ({selectedIds.size})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#5C5149]">
              {viewMode === "known"
                ? t(
                    "Δεν έχεις προσθέσει ακόμα γνωστές λέξεις.",
                    "You haven't marked any known words yet.",
                  )
                : query.trim()
                  ? t("Δεν βρέθηκαν λέξεις.", "No words found.")
                  : t("Όλες οι λέξεις βρίσκονται στις Γνωστές.", "All words are in Known.")}
            </div>
          ) : (
            <ul className="divide-y divide-[#ECE4D5]">
              {filtered.map((w) => {
                const id = String(w.id);
                const checked = selectedIds.has(id);
                const meaningLine = wordPrimaryMeanings(w, lang).join(", ");
                const metaLine = [w.cefr, w.type ? wordTypeLabel(w.type, lang) : ""]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li key={id}>
                    <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-[#F7F2E7]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleWord(id)}
                        className="h-5 w-5 shrink-0 cursor-pointer rounded border-[#C9C1B2] accent-[#6E242B]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[14.5px] font-semibold text-[#211B18]">
                            {w.word}
                          </span>
                          {metaLine && (
                            <span className="ww-mono shrink-0 text-[10.5px] text-[#84776D]">
                              {metaLine}
                            </span>
                          )}
                        </div>
                        {meaningLine && (
                          <div className="truncate text-xs text-[#5C5149]">{meaningLine}</div>
                        )}
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-[#E3DAC8] bg-[#F3ECE0] px-5 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3">
          <div className="mb-2.5 flex items-center justify-between text-xs text-[#5C5149] tabular-nums">
            <span>
              {t("Γνωστές", "Known")}:{" "}
              <strong className="font-semibold text-[#211B18]">{selectedIds.size}</strong>
            </span>
            {changesCount.total > 0 && (
              <span className="ww-mono text-[11px] font-semibold text-[#6E242B]">
                {changesCount.added > 0 ? `+${changesCount.added}` : ""}
                {changesCount.added > 0 && changesCount.removed > 0 ? " / " : ""}
                {changesCount.removed > 0 ? `-${changesCount.removed}` : ""}
              </span>
            )}
          </div>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="ww-btn-secondary min-h-[44px] flex-1 bg-[#FCF9F2] px-4 text-sm font-semibold text-[#3D3530]"
            >
              {t("Ακύρωση", "Cancel")}
            </button>
            <button
              type="button"
              onClick={() => onSave(selectedIds)}
              className="ww-btn-primary flex min-h-[44px] flex-1 items-center justify-center gap-1.5 px-4 text-sm font-bold"
            >
              <Check size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>{t("Αποθήκευση", "Save")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

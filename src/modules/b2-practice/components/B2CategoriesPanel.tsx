import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  FolderOpen,
  FolderPlus,
  Pencil,
  Play,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { localDay, useAppLang, useWordInspector, wordPrimaryMeanings, type Word } from "@/core";
import {
  hasWorkedOnWord,
  isPreviouslyKnown,
  mastery,
  masteryScheduleState,
  wordAcquisitionStatus,
} from "@/modules/mastery-engine";
import { useB2Categories } from "../context/B2CategoriesContext";
import { b2GoalProgress } from "../services/b2-analytics";
import { filterVocabByB2Category, getCategoriesForWord } from "../services/b2-categories";
import { B2JsonImportModal } from "./B2JsonImportModal";

export interface B2CategoriesPanelProps {
  allVocab: Word[];
  b2Vocab: Word[];
  onPracticeCategory?: (words: Word[]) => void;
}

export function B2CategoriesPanel({
  allVocab,
  b2Vocab,
  onPracticeCategory,
}: B2CategoriesPanelProps) {
  const { lang, t } = useAppLang();
  const inspector = useWordInspector();
  const {
    store,
    categories,
    selectedCategoryId,
    setSelectedCategoryId,
    createCategory,
    renameCategory,
    deleteCategory,
    removeWordFromCategory,
  } = useB2Categories();

  const [showImportModal, setShowImportModal] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showCategoryWords, setShowCategoryWords] = useState(false);

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId],
  );

  const categoryStats = useMemo(() => {
    const map = new Map<string, { count: number; mastered: number; covered: number; pct: number }>();
    for (const cat of categories) {
      const words = filterVocabByB2Category(allVocab, store, cat.id);
      const goal = b2GoalProgress(words, Date.now(), { skipCefrFilter: true });
      map.set(cat.id, {
        count: words.length,
        mastered: goal.mastered,
        covered: goal.covered,
        pct: goal.overallProgressPct,
      });
    }
    return map;
  }, [categories, allVocab, store]);

  const activeCategoryWords = useMemo(
    () => (activeCategory ? filterVocabByB2Category(allVocab, store, activeCategory.id) : []),
    [activeCategory, allVocab, store],
  );

  const prioritizedCategoryWords = useMemo(() => {
    if (!activeCategoryWords.length) return [];
    const nowTs = Date.now();
    const inWindow: Word[] = [];
    const inProgress: Word[] = [];
    const unworked: Word[] = [];
    const rest: Word[] = [];

    for (const w of activeCategoryWords) {
      if (w.queued) continue;
      if (!isPreviouslyKnown(w) && masteryScheduleState(w, nowTs).inWindow) {
        inWindow.push(w);
      } else if (!isPreviouslyKnown(w) && !mastery(w).mastered) {
        if (hasWorkedOnWord(w)) inProgress.push(w);
        else unworked.push(w);
      } else {
        rest.push(w);
      }
    }
    return [...inWindow, ...inProgress, ...unworked, ...rest];
  }, [activeCategoryWords]);

  function handleCreateCategory() {
    setFormError(null);
    if (!newName.trim()) {
      setFormError(t("Δώσε όνομα κατηγορίας.", "Please enter a category name."));
      return;
    }
    try {
      const created = createCategory({
        name: newName.trim(),
        ...(newDesc.trim() ? { description: newDesc.trim() } : {}),
      });
      setNewName("");
      setNewDesc("");
      setShowCreateForm(false);
      setSelectedCategoryId(created.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    }
  }

  function startEditing() {
    if (!activeCategory) return;
    setEditingId(activeCategory.id);
    setEditName(activeCategory.name);
    setEditDesc(activeCategory.description || "");
    setEditError(null);
    setConfirmDeleteId(null);
  }

  function handleSaveRename() {
    if (!editingId) return;
    setEditError(null);
    try {
      renameCategory(editingId, editName, editDesc);
      setEditingId(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : String(err));
    }
  }

  function handleConfirmDelete() {
    if (!confirmDeleteId) return;
    deleteCategory(confirmDeleteId);
    setConfirmDeleteId(null);
    setEditingId(null);
    setShowCategoryWords(false);
  }

  return (
    <section
      aria-label={t("Κατηγορίες B2", "B2 Categories")}
      className="ww-tag-card mb-4 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <FolderOpen size={15} className="text-[#6E242B]" aria-hidden="true" />
          <span className="ww-mono text-[11px] font-bold uppercase tracking-wider text-[#6E242B]">
            {t("Κατηγορίες B2", "B2 Categories")}
          </span>
          {categories.length > 0 && (
            <span className="ww-mono text-[11px] text-[#5C5149]">({categories.length})</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowCreateForm((v) => !v);
              setFormError(null);
            }}
            className="ww-btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-[11.5px] font-semibold"
          >
            <FolderPlus size={13} strokeWidth={1.9} aria-hidden="true" />
            <span>{t("Νέα", "New")}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="ww-btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-[11.5px] font-bold"
          >
            <Upload size={13} strokeWidth={2} aria-hidden="true" />
            <span>{t("Εισαγωγή JSON", "Import JSON")}</span>
          </button>
        </div>
      </div>

      {showCreateForm && (
        <div className="mt-3 rounded-xl border border-[#DDD3C1] bg-[#F3ECE0] p-3">
          <div className="text-xs font-bold text-[#6E242B]">
            {t("Νέα κατηγορία B2", "New B2 category")}
          </div>
          <input
            type="text"
            aria-label={t("Όνομα κατηγορίας", "Category name")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("π.χ. Wirtschaft & Arbeit", "e.g. Wirtschaft & Arbeit")}
            className="mt-2 w-full rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-2 text-xs text-[#211B18] outline-none focus:border-[#6E242B]"
          />
          <input
            type="text"
            aria-label={t("Περιγραφή κατηγορίας", "Category description")}
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder={t("Περιγραφή (προαιρετική)", "Description (optional)")}
            className="mt-1.5 w-full rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-2 text-xs text-[#211B18] outline-none focus:border-[#6E242B]"
          />
          {formError && <p className="mt-1.5 text-[11.5px] font-medium text-[#A63428]">{formError}</p>}
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={handleCreateCategory}
              className="rounded-lg bg-[#6E242B] px-3 py-1.5 text-xs font-bold text-[#FAF5EB]"
            >
              {t("Δημιουργία", "Create")}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreateForm(false);
                setFormError(null);
              }}
              className="rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-3 py-1.5 text-xs font-semibold text-[#5C5149]"
            >
              {t("Ακύρωση", "Cancel")}
            </button>
          </div>
        </div>
      )}

      <div
        role="group"
        aria-label={t("Φίλτρο κατηγορίας B2", "B2 category filter")}
        className="mt-3 flex flex-wrap gap-1.5"
      >
        <button
          type="button"
          aria-pressed={selectedCategoryId === null}
          onClick={() => {
            setSelectedCategoryId(null);
            setEditingId(null);
            setConfirmDeleteId(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors"
          style={{
            borderColor: selectedCategoryId === null ? "#6E242B" : "#DDD3C1",
            background: selectedCategoryId === null ? "#6E242B" : "#F3ECE0",
            color: selectedCategoryId === null ? "#FAF5EB" : "#3D3530",
          }}
        >
          <span>{t("Όλες οι B2", "All B2")}</span>
          <span className="ww-mono text-[10.5px] opacity-80">({b2Vocab.length})</span>
        </button>

        {categories.map((cat) => {
          const stat = categoryStats.get(cat.id) || { count: 0, mastered: 0, pct: 0 };
          const active = selectedCategoryId === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setSelectedCategoryId(cat.id);
                setEditingId(null);
                setConfirmDeleteId(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors"
              style={{
                borderColor: active ? "#6E242B" : "#DDD3C1",
                background: active ? "#6E242B" : "#F3ECE0",
                color: active ? "#FAF5EB" : "#211B18",
              }}
            >
              <span>{cat.name}</span>
              <span className="ww-mono text-[10.5px] opacity-85">({stat.count})</span>
            </button>
          );
        })}
      </div>

      {categories.length === 0 && !showCreateForm && (
        <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#5C5149]">
          {t(
            "Οργάνωσε τις B2 λέξεις σε θεματικές κατηγορίες ή εισήγαγε ένα αρχείο JSON απευθείας σε νέα κατηγορία.",
            "Organize B2 words into thematic categories or import a JSON file directly into a new category.",
          )}
        </p>
      )}

      {activeCategory && (
        <div className="mt-3 rounded-xl border border-[#DDD3C1] bg-[#F3ECE0] p-3">
          {editingId === activeCategory.id ? (
            <div className="space-y-2">
              <input
                type="text"
                aria-label={t("Νέο όνομα κατηγορίας", "Rename category")}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-1.5 text-xs font-semibold text-[#211B18] outline-none focus:border-[#6E242B]"
              />
              <input
                type="text"
                aria-label={t("Νέα περιγραφή κατηγορίας", "Edit category description")}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                placeholder={t("Περιγραφή (προαιρετική)", "Description (optional)")}
                className="w-full rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-1.5 text-xs text-[#211B18] outline-none focus:border-[#6E242B]"
              />
              {editError && <p className="text-[11.5px] font-medium text-[#A63428]">{editError}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSaveRename}
                  className="rounded-lg bg-[#6E242B] px-3 py-1.5 text-xs font-bold text-[#FAF5EB]"
                >
                  {t("Αποθήκευση", "Save")}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-3 py-1.5 text-xs font-semibold text-[#5C5149]"
                >
                  {t("Ακύρωση", "Cancel")}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#211B18]">{activeCategory.name}</div>
                  {activeCategory.description && (
                    <div className="mt-0.5 text-xs text-[#5C5149]">{activeCategory.description}</div>
                  )}
                  <div className="ww-mono mt-1 text-[10.5px] text-[#5C5149]">
                    {activeCategoryWords.length} {t("λέξεις", "words")} ·{" "}
                    {categoryStats.get(activeCategory.id)?.covered ?? 0} {t("γνωστές & κατακτημένες", "known & mastered")} (
                    {categoryStats.get(activeCategory.id)?.pct ?? 0}%) ·{" "}
                    {t("Δημιουργία:", "Created:")} {localDay(activeCategory.createdAt)}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={t("Μετονομασία κατηγορίας", "Rename category")}
                    onClick={startEditing}
                    className="rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] p-1.5 text-[#3D3530] hover:bg-[#EAE2D3]"
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label={t("Διαγραφή κατηγορίας", "Delete category")}
                    onClick={() => setConfirmDeleteId(activeCategory.id)}
                    className="rounded-lg border border-[#A63428]/30 bg-[#FCF9F2] p-1.5 text-[#A63428] hover:bg-[#A63428]/10"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {confirmDeleteId === activeCategory.id && (
                <div className="mt-2.5 rounded-lg border border-[#A63428]/30 bg-[#A63428]/8 p-2.5 text-xs text-[#7B261E]">
                  <p className="font-medium leading-relaxed">
                    {t(
                      `Διαγραφή της κατηγορίας «${activeCategory.name}»; Θα αφαιρεθεί μόνο η κατηγορία — καμία λέξη και καμία πρόοδος δεν θα χαθεί.`,
                      `Delete category “${activeCategory.name}”? Only the category link is removed — no words or progress will be lost.`,
                    )}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmDelete}
                      className="rounded-lg bg-[#A63428] px-3 py-1.5 text-xs font-bold text-[#FAF5EB]"
                    >
                      {t("Επιβεβαίωση διαγραφής", "Confirm delete")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-3 py-1.5 text-xs font-semibold text-[#3D3530]"
                    >
                      {t("Ακύρωση", "Cancel")}
                    </button>
                  </div>
                </div>
              )}

              {onPracticeCategory && prioritizedCategoryWords.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPracticeCategory(prioritizedCategoryWords)}
                  className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#6E242B] px-3 py-2 text-xs font-bold text-[#FAF5EB] transition-opacity hover:opacity-95"
                >
                  <Play size={13} aria-hidden="true" />
                  <span>
                    {t(
                      `Δούλεψε όλο το ${activeCategory.name} (${prioritizedCategoryWords.length} λέξεις)`,
                      `Study all of ${activeCategory.name} (${prioritizedCategoryWords.length} words)`,
                    )}
                  </span>
                </button>
              )}

              <div className="mt-2.5 border-t border-[#DDD3C1] pt-2">
                <button
                  type="button"
                  aria-expanded={showCategoryWords}
                  onClick={() => setShowCategoryWords((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-semibold text-[#6E242B]"
                >
                  <span>
                    {t(
                      `Προβολή λέξεων κατηγορίας (${activeCategoryWords.length})`,
                      `View category words (${activeCategoryWords.length})`,
                    )}
                  </span>
                  {showCategoryWords ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>

                {showCategoryWords && (
                  <div className="mt-2 max-h-64 divide-y divide-[#EAE2D3] overflow-y-auto rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5">
                    {activeCategoryWords.length === 0 ? (
                      <div className="py-4 text-center text-xs text-[#5C5149]">
                        {t(
                          "Δεν υπάρχουν λέξεις σε αυτή την κατηγορία ακόμα.",
                          "No words in this category yet.",
                        )}
                      </div>
                    ) : (
                      activeCategoryWords.map((w) => {
                        const otherCats = getCategoriesForWord(store, w.id).filter(
                          (c) => c.id !== activeCategory.id,
                        );
                        const st = wordAcquisitionStatus(w);
                        return (
                          <div
                            key={w.id}
                            className="flex items-center justify-between gap-2 py-2"
                          >
                            <button
                              type="button"
                              onClick={() => inspector.openWordDetail(w)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-[#211B18]">
                                  {w.word}
                                </span>
                                {(st === "mastered" || st === "retained") && (
                                  <span className="text-[10px] font-semibold text-[#2F5E45]">
                                    Mastered
                                  </span>
                                )}
                                {st === "previously_known" && (
                                  <span className="text-[10px] font-semibold text-[#6E242B]">
                                    {t("γνωστή", "known")}
                                  </span>
                                )}
                                {st === "recognized" && (
                                  <span className="text-[10px] font-semibold text-[#784A10]">
                                    {t("αναγνωρίζω", "recognized")}
                                  </span>
                                )}
                                {st === "acquired" && (
                                  <span className="text-[10px] font-semibold text-[#9A6B2F]">
                                    Acquired
                                  </span>
                                )}
                                {otherCats.map((oc) => (
                                  <span
                                    key={oc.id}
                                    className="rounded bg-[#EAE2D3] px-1.5 py-0.5 text-[9.5px] font-medium text-[#5C5149]"
                                  >
                                    +{oc.name}
                                  </span>
                                ))}
                              </div>
                              <div className="truncate text-[11px] text-[#5C5149]">
                                {wordPrimaryMeanings(w, lang).join(", ")}
                              </div>
                            </button>
                            <button
                              type="button"
                              aria-label={t(
                                `Αφαίρεση ${w.word} από την κατηγορία`,
                                `Remove ${w.word} from category`,
                              )}
                              onClick={() => removeWordFromCategory(activeCategory.id, w.id)}
                              className="shrink-0 rounded-md p-1 text-[#84776D] hover:bg-[#EAE2D3] hover:text-[#A63428]"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {showImportModal && (
        <B2JsonImportModal
          defaultCategoryId={selectedCategoryId}
          onClose={() => setShowImportModal(false)}
        />
      )}
    </section>
  );
}

export default B2CategoriesPanel;

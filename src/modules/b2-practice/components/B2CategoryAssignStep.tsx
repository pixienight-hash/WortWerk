import { FolderPlus, Layers, Tag } from "lucide-react";
import { useAppLang } from "@/core/i18n";
import type { B2Category } from "../model/types";

export type B2CategoryAssignMode = "none" | "existing" | "new";

export interface B2CategoryAssignStepProps {
  categories: B2Category[];
  mode: B2CategoryAssignMode;
  onModeChange: (mode: B2CategoryAssignMode) => void;
  selectedCategoryId: string;
  onSelectedCategoryIdChange: (id: string) => void;
  newName: string;
  onNewNameChange: (name: string) => void;
  newDescription: string;
  onNewDescriptionChange: (desc: string) => void;
  wordCount: number;
  error?: string | null | undefined;
}

export function B2CategoryAssignStep({
  categories,
  mode,
  onModeChange,
  selectedCategoryId,
  onSelectedCategoryIdChange,
  newName,
  onNewNameChange,
  newDescription,
  onNewDescriptionChange,
  wordCount,
  error,
}: B2CategoryAssignStepProps) {
  const { t } = useAppLang();

  return (
    <section
      aria-label={t(
        "Ανάθεση όλων των εισαγόμενων λέξεων σε κατηγορία",
        "Assign all imported words to a category",
      )}
      className="my-3 rounded-xl border border-[#DDD3C1] bg-[#F3ECE0] p-3.5 text-[#211B18]"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#6E242B]">
            <Tag size={14} aria-hidden="true" />
            <span>
              {t(
                "Assign all imported words to a category",
                "Assign all imported words to a category",
              )}
            </span>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[#5C5149]">
            {t(
              `Εφαρμόζεται και στις ${wordCount} λέξεις αυτής της εισαγωγής (χωρίς αλλαγή στο JSON ή στα δεδομένα των λέξεων).`,
              `Applied to all ${wordCount} words in this import batch (without modifying the JSON or word data).`,
            )}
          </p>
        </div>
      </div>

      <div
        role="group"
        aria-label={t("Επιλογή τρόπου κατηγοριοποίησης", "Category assignment mode")}
        className="mt-2.5 grid grid-cols-3 gap-1.5"
      >
        <button
          type="button"
          aria-pressed={mode === "existing"}
          disabled={categories.length === 0}
          onClick={() => {
            onModeChange("existing");
            if (!selectedCategoryId && categories[0]) {
              onSelectedCategoryIdChange(categories[0].id);
            }
          }}
          className="flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
          style={{
            borderColor: mode === "existing" ? "#6E242B" : "#DDD3C1",
            background: mode === "existing" ? "#6E242B" : "#FCF9F2",
            color: mode === "existing" ? "#FAF5EB" : "#3D3530",
          }}
        >
          <Layers size={12} aria-hidden="true" />
          <span>{t("Υπάρχουσα", "Existing")}</span>
        </button>

        <button
          type="button"
          aria-pressed={mode === "new"}
          onClick={() => onModeChange("new")}
          className="flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11.5px] font-semibold transition-colors"
          style={{
            borderColor: mode === "new" ? "#6E242B" : "#DDD3C1",
            background: mode === "new" ? "#6E242B" : "#FCF9F2",
            color: mode === "new" ? "#FAF5EB" : "#3D3530",
          }}
        >
          <FolderPlus size={12} aria-hidden="true" />
          <span>{t("Νέα κατηγορία", "New category")}</span>
        </button>

        <button
          type="button"
          aria-pressed={mode === "none"}
          onClick={() => onModeChange("none")}
          className="flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11.5px] font-semibold transition-colors"
          style={{
            borderColor: mode === "none" ? "#211B18" : "#DDD3C1",
            background: mode === "none" ? "#211B18" : "#FCF9F2",
            color: mode === "none" ? "#FAF5EB" : "#3D3530",
          }}
        >
          <span>{t("Καμία", "None")}</span>
        </button>
      </div>

      {mode === "existing" && categories.length > 0 && (
        <div className="mt-2.5">
          <label className="block text-[11px] font-semibold text-[#3D3530]">
            {t("Επιλογή υπάρχουσας κατηγορίας B2", "Select existing B2 category")}
          </label>
          <select
            aria-label={t("Επιλογή κατηγορίας B2", "Select B2 category")}
            value={selectedCategoryId}
            onChange={(e) => onSelectedCategoryIdChange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-2 text-xs font-medium text-[#211B18] outline-none focus:border-[#6E242B]"
          >
            <option value="">{t("— Επίλεξε κατηγορία —", "— Choose category —")}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {mode === "new" && (
        <div className="mt-2.5 space-y-2">
          <div>
            <label className="block text-[11px] font-semibold text-[#3D3530]">
              {t("Όνομα νέας κατηγορίας *", "New category name *")}
            </label>
            <input
              type="text"
              aria-label={t("Όνομα νέας κατηγορίας", "New category name")}
              value={newName}
              onChange={(e) => onNewNameChange(e.target.value)}
              placeholder={t("π.χ. Wirtschaft & Arbeit", "e.g. Wirtschaft & Arbeit")}
              className="mt-1 w-full rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-2 text-xs text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#3D3530]">
              {t("Περιγραφή (προαιρετική)", "Description (optional)")}
            </label>
            <input
              type="text"
              aria-label={t("Περιγραφή νέας κατηγορίας", "New category description")}
              value={newDescription}
              onChange={(e) => onNewDescriptionChange(e.target.value)}
              placeholder={t("π.χ. Κεφάλαιο 3 · Β2 κείμενα", "e.g. Chapter 3 · B2 texts")}
              className="mt-1 w-full rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-2 text-xs text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>
        </div>
      )}

      {error && <p className="mt-2 text-xs font-medium text-[#A63428]">{error}</p>}
    </section>
  );
}

export default B2CategoryAssignStep;

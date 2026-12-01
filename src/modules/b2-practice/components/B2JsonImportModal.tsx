import { useRef, useState, type ChangeEvent } from "react";
import { Upload, X } from "lucide-react";
import { MAX_JSON_BYTES, localDay, now, useAppContext, useAppLang, type Word } from "@/core";
import {
  ImportReview,
  isBackupImportPayload,
  parseImport,
  reviewEntries,
  stampImportedWordsDate,
} from "@/modules/vocabulary";
import { useB2Categories } from "../context/B2CategoriesContext";
import { B2CategoryAssignStep, type B2CategoryAssignMode } from "./B2CategoryAssignStep";

export interface B2JsonImportModalProps {
  onClose: () => void;
  defaultCategoryId?: string | null | undefined;
  onImported?: ((info: { categoryId: string | null; assignedCount: number }) => void) | undefined;
}

export function B2JsonImportModal({
  onClose,
  defaultCategoryId = null,
  onImported,
}: B2JsonImportModalProps) {
  const ctx = useAppContext();
  const { t } = useAppLang();
  const { categories, createCategory, assignWordsToCategory, setSelectedCategoryId } =
    useB2Categories();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const today = localDay(now());

  const [jsonText, setJsonText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [review, setReview] = useState<Word[] | null>(null);
  const [importPayload, setImportPayload] = useState<Word | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const initialCatId =
    defaultCategoryId && categories.some((c) => c.id === defaultCategoryId)
      ? defaultCategoryId
      : categories[0]?.id || "";
  const [assignMode, setAssignMode] = useState<B2CategoryAssignMode>(
    initialCatId ? "existing" : "new",
  );
  const [targetCategoryId, setTargetCategoryId] = useState<string>(initialCatId);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryDesc, setNewCategoryDesc] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);

  function parseTextToReview(rawText: string) {
    try {
      const parsed = parseImport(rawText);
      const payload = JSON.parse(rawText.replace(/^\uFEFF/, ""));
      const isBackup = isBackupImportPayload(payload);
      setImportPayload(isBackup ? payload : null);
      const entries = isBackup ? parsed.vocab : stampImportedWordsDate(parsed.vocab, today);
      setReview(reviewEntries(ctx.vocab, entries));
      setMsg(null);
      setCategoryError(null);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_JSON_BYTES) {
      setMsg({
        ok: false,
        text: t("Το αρχείο υπερβαίνει το όριο 10 MiB.", "File exceeds the 10 MiB limit."),
      });
      e.target.value = "";
      return;
    }
    setFileName(file.name);
    const reader = new FileReader();
    reader.onerror = () =>
      setMsg({ ok: false, text: t("Δεν διαβάστηκε το αρχείο.", "Could not read the file.") });
    reader.onload = () => {
      const text = String(reader.result || "");
      setJsonText(text);
      parseTextToReview(text);
    };
    reader.readAsText(file, "UTF-8");
    e.target.value = "";
  }

  function handleConfirmImport() {
    if (!review) return;
    setCategoryError(null);

    if (assignMode === "existing" && !targetCategoryId) {
      setCategoryError(
        t(
          "Επίλεξε μία υπάρχουσα κατηγορία ή επίλεξε «Νέα κατηγορία» / «Καμία».",
          "Please select an existing category or choose 'New category' / 'None'.",
        ),
      );
      return;
    }

    if (assignMode === "new" && !newCategoryName.trim()) {
      setCategoryError(
        t("Δώσε όνομα για τη νέα κατηγορία.", "Please enter a name for the new category."),
      );
      return;
    }

    let finalCategoryId: string | null = null;
    let finalCategoryName = "";

    try {
      if (assignMode === "new") {
        const created = createCategory({
          name: newCategoryName.trim(),
          ...(newCategoryDesc.trim() ? { description: newCategoryDesc.trim() } : {}),
        });
        finalCategoryId = created.id;
        finalCategoryName = created.name;
      } else if (assignMode === "existing") {
        finalCategoryId = targetCategoryId;
        finalCategoryName = categories.find((c) => c.id === targetCategoryId)?.name || "";
      }
    } catch (err) {
      setCategoryError(err instanceof Error ? err.message : String(err));
      return;
    }

    try {
      const confirmedRows = review;
      const res = importPayload
        ? ctx.restoreBackup(importPayload, confirmedRows)
        : ctx.importWords(
            confirmedRows.map((r) => r.entry),
            confirmedRows,
          );
      const resolvedIds = res.resolvedWordIds || [];
      if (finalCategoryId && resolvedIds.length > 0) {
        assignWordsToCategory(finalCategoryId, resolvedIds);
        setSelectedCategoryId(finalCategoryId);
      } else if (finalCategoryId) {
        setSelectedCategoryId(finalCategoryId);
      }

      const summaryParts: string[] = [];
      if (res.added) summaryParts.push(t(`${res.added} νέες`, `${res.added} new`));
      if (res.upgraded || res.updated) {
        summaryParts.push(
          t(
            `${res.upgraded || res.updated} συγχωνεύθηκαν`,
            `${res.upgraded || res.updated} merged`,
          ),
        );
      }
      if (res.skipped) {
        summaryParts.push(
          t(`${res.skipped} υπήρχαν ήδη`, `${res.skipped} already existed`),
        );
      }
      if (finalCategoryId) {
        summaryParts.push(
          t(
            `${resolvedIds.length} στην κατηγορία «${finalCategoryName}»`,
            `${resolvedIds.length} assigned to “${finalCategoryName}”`,
          ),
        );
      }

      setReview(null);
      setJsonText("");
      setFileName(null);
      setMsg({
        ok: true,
        text: `✓ ${summaryParts.join(" · ")}`,
      });
      onImported?.({ categoryId: finalCategoryId, assignedCount: resolvedIds.length });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
    }
  }

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t("Εισαγωγή JSON στο B2", "B2 JSON Import")}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(10,12,16,0.6)",
        zIndex: 70,
        display: "flex",
        alignItems: "flex-end",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ww-pop"
        style={{
          width: "100%",
          maxHeight: "90vh",
          overflowY: "auto",
          background: "#FFFFFF",
          borderRadius: "20px 20px 0 0",
          padding: "20px 22px 32px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div className="ww-display" style={{ fontSize: 19, fontWeight: 700, color: "#211F1C" }}>
              {t("Εισαγωγή JSON στο B2", "B2 JSON Import")}
            </div>
            <div style={{ fontSize: 11.5, color: "#6B655B", marginTop: 2 }}>
              {t(
                "Ίδιο WortWerk JSON format — χωρίς πεδίο κατηγορίας. Οι αγγλικές μεταφράσεις (meaning.english, examples[].en, usageEn) εμφανίζονται μόνο στην έκδοση EN.",
                "Exact WortWerk JSON format — no category field needed. English translations (meaning.english, examples[].en, usageEn) appear only in EN mode.",
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label={t("Κλείσιμο", "Close")}
            onClick={onClose}
            style={{
              background: "#ECE4D3",
              border: "none",
              borderRadius: "50%",
              width: 30,
              height: 30,
              color: "#4A453D",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {msg && (
          <div
            className="ww-pop mt-3 rounded-xl border px-3 py-2.5 text-xs font-medium leading-relaxed"
            style={{
              background: msg.ok ? "rgba(47,111,78,0.10)" : "rgba(184,59,46,0.08)",
              borderColor: msg.ok ? "rgba(47,111,78,0.28)" : "rgba(184,59,46,0.28)",
              color: msg.ok ? "#1E5C52" : "#B83B2E",
            }}
          >
            {msg.text}
          </div>
        )}

        {review ? (
          <div className="mt-3">
            <B2CategoryAssignStep
              categories={categories}
              mode={assignMode}
              onModeChange={(next) => {
                setAssignMode(next);
                setCategoryError(null);
              }}
              selectedCategoryId={targetCategoryId}
              onSelectedCategoryIdChange={(id) => {
                setTargetCategoryId(id);
                setCategoryError(null);
              }}
              newName={newCategoryName}
              onNewNameChange={(val) => {
                setNewCategoryName(val);
                setCategoryError(null);
              }}
              newDescription={newCategoryDesc}
              onNewDescriptionChange={setNewCategoryDesc}
              wordCount={review.length}
              error={categoryError}
            />
            <ImportReview
              rows={review}
              onChange={setReview}
              onCancel={() => {
                setReview(null);
                setCategoryError(null);
              }}
              onConfirm={handleConfirmImport}
            />
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              style={{ display: "none" }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#4FA091] bg-[#F5FAF8] py-3 text-xs font-bold text-[#1E5C52] transition-colors hover:bg-[#EAF5F2]"
            >
              <Upload size={15} aria-hidden="true" />
              <span>
                {fileName
                  ? t(`Επιλεγμένο αρχείο: ${fileName}`, `Selected file: ${fileName}`)
                  : t("Επιλογή αρχείου JSON (.json)", "Choose JSON file (.json)")}
              </span>
            </button>

            <div>
              <label className="block text-[11.5px] font-medium text-[#6B655B]">
                {t("Ή επικόλλησε JSON απευθείας:", "Or paste JSON directly:")}
              </label>
              <textarea
                aria-label={t("Κείμενο JSON", "JSON text")}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                placeholder='[{"word": "die Maßnahme", "cefr": "B2", "meaning": {"greek": ["το μέτρο"], "english": ["measure"]}}]'
                style={{
                  width: "100%",
                  minHeight: 170,
                  marginTop: 6,
                  padding: "11px 12px",
                  borderRadius: 10,
                  border: "1px solid #E8E0CE",
                  background: "#F5F0E6",
                  color: "#211F1C",
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 12,
                  outline: "none",
                  resize: "vertical",
                }}
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={!jsonText.trim()}
                onClick={() => parseTextToReview(jsonText)}
                style={{
                  flex: 1,
                  padding: "13px 0",
                  borderRadius: 12,
                  background: jsonText.trim() ? "#246E62" : "#D9D2C0",
                  border: "none",
                  color: jsonText.trim() ? "#FFFFFF" : "#6B655B",
                  fontWeight: 700,
                  fontSize: 13.5,
                }}
              >
                {t("Συνέχεια σε επιλογή κατηγορίας", "Continue to category selection")}
              </button>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: "13px 16px",
                  borderRadius: 12,
                  background: "#ECE4D3",
                  border: "none",
                  color: "#4A453D",
                  fontWeight: 600,
                  fontSize: 13,
                }}
              >
                {t("Κλείσιμο", "Close")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default B2JsonImportModal;

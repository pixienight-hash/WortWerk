import React, { useState } from "react";
import { FileJson, PenLine } from "lucide-react";
import { useAppLang } from "@/core/i18n";
import {
  SENTENCE_CEFR_LEVELS,
  type SentenceCefr,
  type SentenceEntry,
} from "@/core/storage/phrase-store";
import {
  EXPRESSION_TYPE_LABELS,
  EXPRESSION_TYPES,
  type ExpressionType,
} from "../model/types";
import { parseExpressionJsonInput } from "../services/expressions-service";

interface ExpressionAddViewProps {
  editingEntry?: SentenceEntry | null | undefined;
  onImportItems: (rawItems: Record<string, unknown>[]) => { added: number; skipped: number };
  onSaveEdited?: ((updated: SentenceEntry) => void) | undefined;
  onCancelEdit?: (() => void) | undefined;
  onGoToList: () => void;
}

export function ExpressionAddView({
  editingEntry = null,
  onImportItems,
  onSaveEdited,
  onCancelEdit,
  onGoToList,
}: ExpressionAddViewProps) {
  const { lang, isEn, t } = useAppLang();
  const [mode, setMode] = useState<"form" | "json">(editingEntry ? "form" : "form");
  const [jsonText, setJsonText] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [sentence, setSentence] = useState(editingEntry?.sentence ?? "");
  const [type, setType] = useState<ExpressionType>(
    editingEntry && (EXPRESSION_TYPES as readonly string[]).includes(editingEntry.type)
      ? (editingEntry.type as ExpressionType)
      : "everyday_expression",
  );
  const [cefr, setCefr] = useState<SentenceCefr>(editingEntry?.cefr ?? "B1");
  const [meaningEl, setMeaningEl] = useState(editingEntry?.meaning.el ?? "");
  const [meaningEn, setMeaningEn] = useState(editingEntry?.meaning.en ?? "");
  const [context, setContext] = useState(editingEntry?.context ?? "");
  const [usage, setUsage] = useState(editingEntry?.usage ?? "");
  const [memoryHook, setMemoryHook] = useState(editingEntry?.memoryHook ?? "");
  const [alternatives, setAlternatives] = useState((editingEntry?.alternatives ?? []).join(", "));

  function parseCsv(val: string): string[] {
    return val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function handleImportJson() {
    setMessage(null);
    const parsed = parseExpressionJsonInput(jsonText, lang);
    if (!parsed.ok) {
      setMessage({ ok: false, text: parsed.error });
      return;
    }
    const res = onImportItems(parsed.items);
    setJsonText("");
    setMessage({
      ok: res.added > 0,
      text: t(
        `✓ ${res.added} νέες εκφράσεις προστέθηκαν${res.skipped ? ` · ${res.skipped} διπλότυπες παραλείφθηκαν` : ""}.`,
        `✓ ${res.added} new expressions added${res.skipped ? ` · ${res.skipped} duplicates skipped` : ""}.`,
      ),
    });
  }

  function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const trimmed = sentence.trim();
    if (!trimmed) {
      setMessage({
        ok: false,
        text: t("Συμπλήρωσε τη γερμανική έκφραση.", "Enter the German expression."),
      });
      return;
    }
    if (!meaningEl.trim() && !meaningEn.trim()) {
      setMessage({
        ok: false,
        text: t("Συμπλήρωσε τουλάχιστον μία σημασία.", "Enter at least one meaning."),
      });
      return;
    }

    if (editingEntry && onSaveEdited) {
      onSaveEdited({
        ...editingEntry,
        sentence: trimmed,
        type,
        cefr,
        meaning: { el: meaningEl.trim(), en: meaningEn.trim() },
        context: context.trim(),
        usage: usage.trim(),
        memoryHook: memoryHook.trim(),
        alternatives: parseCsv(alternatives),
      });
      return;
    }

    const res = onImportItems([
      {
        sentence: trimmed,
        type,
        cefr,
        meaning: { el: meaningEl.trim(), en: meaningEn.trim() },
        context: context.trim(),
        usage: usage.trim(),
        memoryHook: memoryHook.trim(),
        alternatives: parseCsv(alternatives),
      },
    ]);
    if (res.added > 0) {
      setSentence("");
      setMeaningEl("");
      setMeaningEn("");
      setContext("");
      setUsage("");
      setMemoryHook("");
      setAlternatives("");
      setMessage({
        ok: true,
        text: t("✓ Η έκφραση αποθηκεύτηκε.", "✓ Expression saved."),
      });
    } else {
      setMessage({
        ok: false,
        text: t("Αυτή η έκφραση υπάρχει ήδη στη συλλογή.", "This expression already exists."),
      });
    }
  }

  return (
    <div className="px-5 pt-4 pb-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="ww-display text-[26px] font-semibold leading-tight text-[#211F1C]">
            {editingEntry
              ? t("Επεξεργασία έκφρασης", "Edit expression")
              : t("Νέα έκφραση / ιδιωματισμός", "New expression / idiom")}
          </h1>
          <p className="mt-0.5 text-[13px] text-[#8B8680]">
            {t(
              "Αποθηκεύεται με ασφάλεια χωρίς να επηρεάζει προτάσεις ή λεξιλόγιο.",
              "Saved safely without affecting sentences or vocabulary.",
            )}
          </p>
        </div>
        {editingEntry && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-full border border-[#E8E0CE] bg-white px-4 py-2 text-xs font-semibold text-[#4A453D]"
          >
            {t("Ακύρωση", "Cancel")}
          </button>
        )}
      </div>

      {!editingEntry && (
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setMode("form");
              setMessage(null);
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition ${
              mode === "form"
                ? "border-[#CB9146] bg-[#CB9146]/15 text-[#8A5B1A]"
                : "border-[#E8E0CE] bg-white text-[#8B8680]"
            }`}
          >
            <PenLine size={15} /> {t("Φόρμα", "Manual form")}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("json");
              setMessage(null);
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition ${
              mode === "json"
                ? "border-[#8B7BC7] bg-[#8B7BC7]/15 text-[#5D4C9E]"
                : "border-[#E8E0CE] bg-white text-[#8B8680]"
            }`}
          >
            <FileJson size={15} /> {t("Εισαγωγή JSON", "Import JSON")}
          </button>
        </div>
      )}

      {message && (
        <div
          role="status"
          className={`ww-pop mt-4 flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            message.ok
              ? "border-[#3F8C5F]/40 bg-[#3F8C5F]/10 text-[#1F5637]"
              : "border-[#C1543C]/40 bg-[#C1543C]/10 text-[#8A2F1C]"
          }`}
        >
          <span>{message.text}</span>
          {message.ok && (
            <button type="button" onClick={onGoToList} className="shrink-0 underline">
              {t("Προβολή όλων", "View all")}
            </button>
          )}
        </div>
      )}

      {!editingEntry && mode === "json" ? (
        <div className="ww-tag-card mt-4 p-5">
          <textarea
            aria-label={t("JSON εκφράσεων", "Expressions JSON")}
            rows={8}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            placeholder={
              '[\n  {\n    "sentence": "Auf keinen Fall!",\n    "type": "everyday_expression",\n    "cefr": "B1",\n    "meaning": { "el": "Σε καμία περίπτωση!", "en": "No way!" }\n  }\n]'
            }
            className="ww-mono w-full rounded-2xl border border-[#E8E0CE] bg-[#FAF8F4] p-3.5 text-xs text-[#211F1C] outline-none focus:border-[#8B7BC7]"
          />
          <button
            type="button"
            onClick={handleImportJson}
            disabled={!jsonText.trim()}
            className="mt-3 w-full rounded-full bg-[#211F1C] py-3.5 text-sm font-semibold text-[#F5F0E6] disabled:bg-[#D9D2C0] disabled:text-[#8B8680]"
          >
            {t("Εισαγωγή εκφράσεων", "Import expressions")}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmitForm} className="ww-tag-card mt-4 space-y-3.5 p-5">
          <div>
            <label className="text-xs font-semibold text-[#4A453D]">
              {t("Γερμανική έκφραση / ιδιωματισμός *", "German expression / idiom *")}
            </label>
            <input
              type="text"
              required
              value={sentence}
              onChange={(e) => setSentence(e.target.value)}
              placeholder="z.B. Das liegt auf der Hand."
              className="mt-1 w-full rounded-xl border border-[#E8E0CE] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#211F1C] outline-none focus:border-[#CB9146]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[#4A453D]">
                {t("Κατηγορία", "Category")}
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as ExpressionType)}
                className="mt-1 w-full rounded-xl border border-[#E8E0CE] bg-[#FAF8F4] px-3 py-2.5 text-xs text-[#211F1C]"
              >
                {EXPRESSION_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {EXPRESSION_TYPE_LABELS[tp].de} (
                    {isEn ? EXPRESSION_TYPE_LABELS[tp].en : EXPRESSION_TYPE_LABELS[tp].el})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[#4A453D]">CEFR</label>
              <select
                value={cefr}
                onChange={(e) => setCefr(e.target.value as SentenceCefr)}
                className="mt-1 w-full rounded-xl border border-[#E8E0CE] bg-[#FAF8F4] px-3 py-2.5 text-xs text-[#211F1C]"
              >
                {SENTENCE_CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[#4A453D]">
              {t("Ελληνική σημασία *", "Greek meaning")}
            </label>
            <input
              type="text"
              value={meaningEl}
              onChange={(e) => setMeaningEl(e.target.value)}
              placeholder="π.χ. Είναι προφανές."
              className="mt-1 w-full rounded-xl border border-[#E8E0CE] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#211F1C] outline-none focus:border-[#CB9146]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#4A453D]">
              {t("Αγγλική σημασία", "English meaning *")}
            </label>
            <input
              type="text"
              value={meaningEn}
              onChange={(e) => setMeaningEn(e.target.value)}
              placeholder="e.g. That is obvious."
              className="mt-1 w-full rounded-xl border border-[#E8E0CE] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#211F1C] outline-none focus:border-[#CB9146]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-[#4A453D]">
                {t("Περίσταση", "Context")}
              </label>
              <input
                type="text"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Alltag / Diskussion"
                className="mt-1 w-full rounded-xl border border-[#E8E0CE] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#211F1C]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#4A453D]">
                {t("Εναλλακτικές (με κόμμα)", "Alternatives (comma-separated)")}
              </label>
              <input
                type="text"
                value={alternatives}
                onChange={(e) => setAlternatives(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E8E0CE] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#211F1C]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[#4A453D]">
              {t("Χρήση / Σημείωση", "Usage note")}
            </label>
            <input
              type="text"
              value={usage}
              onChange={(e) => setUsage(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E8E0CE] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#211F1C]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#4A453D]">Memory Hook</label>
            <input
              type="text"
              value={memoryHook}
              onChange={(e) => setMemoryHook(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E8E0CE] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#211F1C]"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-full bg-[#211F1C] py-3.5 text-sm font-semibold text-[#F5F0E6]"
          >
            {editingEntry
              ? t("Αποθήκευση αλλαγών", "Save changes")
              : t("Αποθήκευση έκφρασης", "Save expression")}
          </button>
        </form>
      )}
    </div>
  );
}

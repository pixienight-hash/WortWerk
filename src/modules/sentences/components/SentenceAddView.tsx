import React, { useState } from "react";
import { AlertTriangle, Check, FileJson, PenLine, Upload } from "lucide-react";
import {
  SENTENCE_ONLY_TYPES,
  SENTENCE_CEFR_LEVELS,
  SENTENCE_TYPE_LABELS,
  parseSentenceJsonInput,
  reviewSentenceImport,
  sentenceIdentityKey,
  type SentenceEntry,
  type SentenceType,
  type SentenceCefr,
  type SentenceImportReviewRow,
} from "../services/sentence-engine";
import { useAppLang, phraseTypeLabel, sentencePrimaryMeaning } from "@/core/i18n";
import { composePhraseWithPacks } from "@/core/language-engine";

const SAMPLE_JSON = JSON.stringify(
  [
    {
      sentence: "Könnten Sie das bitte noch einmal erklären?",
      type: "polite_request",
      cefr: "B1",
      meaning: {
        el: "Θα μπορούσατε να το εξηγήσετε άλλη μία φορά, παρακαλώ;",
        en: "Could you please explain that one more time?",
      },
      usage: "Όταν ζητάς ευγενικά διευκρίνιση σε μάθημα ή συνάντηση.",
      context: "Im Unterricht / Meeting",
      grammar: "Konjunktiv II (könnten) + bitte + Infinitiv am Ende",
      structure: "Könnten Sie + [Objekt] + bitte + [Infinitiv]?",
      examples: [
        {
          de: "Entschuldigung, könnten Sie das bitte noch einmal langsam erklären?",
          el: "Συγγνώμη, θα μπορούσατε να το εξηγήσετε άλλη μία φορά αργά;",
          en: "Excuse me, could you please explain that slowly one more time?",
        },
      ],
      alternatives: ["Würden Sie das bitte noch einmal erklären?"],
      synonyms: ["nochmals erläutern"],
      memoryHook: "Konjunktiv II (könnten) makes any request instantly polite.",
      tags: ["Höflichkeit", "Gespräch"],
    },
  ],
  null,
  2,
);

interface Props {
  existing: SentenceEntry[];
  editingEntry?: SentenceEntry | null;
  onImportRows: (rows: SentenceImportReviewRow[]) => {
    added: number;
    replaced: number;
    skipped: number;
  };
  onSaveEdited?: (updated: SentenceEntry) => void;
  onCancelEdit?: () => void;
  onGoToList: () => void;
}

export default function SentenceAddView({
  existing,
  editingEntry = null,
  onImportRows,
  onSaveEdited,
  onCancelEdit,
  onGoToList,
}: Props) {
  const { lang, t } = useAppLang();
  const nonGreek = lang !== "el";
  const [mode, setMode] = useState<"json" | "form">(editingEntry ? "form" : "json");
  const [jsonText, setJsonText] = useState("");
  const [reviewRows, setReviewRows] = useState<SentenceImportReviewRow[] | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const composedEditing = editingEntry ? composePhraseWithPacks(editingEntry) : null;

  // Manual form state (also used for editing an existing sentence)
  const [sentence, setSentence] = useState(composedEditing?.sentence ?? "");
  const [type, setType] = useState<SentenceType>(composedEditing?.type ?? "sentence");
  const [cefr, setCefr] = useState<SentenceCefr>(composedEditing?.cefr ?? "B1");
  const [meaningEl, setMeaningEl] = useState(composedEditing?.meaning.el ?? "");
  const [meaningEn, setMeaningEn] = useState(composedEditing?.meaning.en ?? "");
  const [context, setContext] = useState(composedEditing?.context ?? "");
  const [usage, setUsage] = useState(composedEditing?.usage ?? "");
  const [grammar, setGrammar] = useState(composedEditing?.grammar ?? "");
  const [structure, setStructure] = useState(composedEditing?.structure ?? "");
  const [alternatives, setAlternatives] = useState((composedEditing?.alternatives ?? []).join(", "));
  const [synonyms, setSynonyms] = useState((composedEditing?.synonyms ?? []).join(", "));
  const [memoryHook, setMemoryHook] = useState(composedEditing?.memoryHook ?? "");
  const [tags, setTags] = useState((composedEditing?.tags ?? []).join(", "));
  const [examplesText, setExamplesText] = useState(
    (composedEditing?.examples ?? [])
      .map((ex) => {
        const tr = lang === "en" ? ex.en || ex.el : ex[lang] || ex.el || ex.en;
        return tr ? `${ex.de} | ${tr}` : ex.de;
      })
      .join("\n"),
  );
  const [formDuplicateWarning, setFormDuplicateWarning] = useState<SentenceEntry | null>(null);

  function parseCsv(val: string): string[] {
    return val
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  }

  function parseExamplesLines(val: string): SentenceEntry["examples"] {
    return val
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => {
        const [de, trans] = line.split("|").map((p) => p.trim());
        const prev = composedEditing?.examples?.[idx];
        const base: SentenceEntry["examples"][number] = {
          ...(prev || {}),
          de: de || "",
        };
        if (trans) {
          if (lang === "en") base.en = trans;
          else if (lang === "el") base.el = trans;
          else base[lang] = trans;
        }
        return base;
      })
      .filter((x) => x.de.length > 0);
  }

  function handleValidateJson() {
    setMessage(null);
    const parsed = parseSentenceJsonInput(jsonText, lang);
    if (!parsed.ok) {
      setReviewRows(null);
      setMessage({ ok: false, text: parsed.error });
      return;
    }
    const reviewed = reviewSentenceImport(existing, parsed.items);
    setReviewRows(reviewed);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setJsonText(content);
      setReviewRows(null);
      setMessage(null);
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function handleConfirmJsonImport() {
    if (!reviewRows) return;
    const res = onImportRows(reviewRows);
    const parts: string[] = [];
    if (res.added) parts.push(t(`${res.added} νέες προστέθηκαν`, `${res.added} new added`));
    if (res.replaced) parts.push(t(`${res.replaced} ενημερώθηκαν`, `${res.replaced} updated`));
    if (res.skipped)
      parts.push(t(`${res.skipped} διπλότυπες παραλείφθηκαν`, `${res.skipped} duplicates skipped`));
    setReviewRows(null);
    setJsonText("");
    setMessage({
      ok: res.added + res.replaced > 0,
      text: parts.length
        ? `✓ ${parts.join(" · ")}`
        : t("Δεν επιλέχθηκε καμία καταχώριση.", "No entries were selected."),
    });
  }

  function buildFormRaw(): Record<string, unknown> {
    return {
      sentence: sentence.trim(),
      type,
      cefr,
      meaning: { el: meaningEl.trim(), en: meaningEn.trim() },
      context: context.trim(),
      usage: usage.trim(),
      grammar: grammar.trim(),
      structure: structure.trim(),
      examples: parseExamplesLines(examplesText),
      alternatives: parseCsv(alternatives),
      synonyms: parseCsv(synonyms),
      memoryHook: memoryHook.trim(),
      tags: parseCsv(tags),
    };
  }

  function handleSubmitForm(e: React.FormEvent, allowDuplicate = false) {
    e.preventDefault();
    setMessage(null);
    const trimmed = sentence.trim();
    if (!trimmed) {
      setMessage({
        ok: false,
        text: t("Συμπλήρωσε τη γερμανική πρόταση.", "Enter the German sentence."),
      });
      return;
    }
    if (!meaningEl.trim() && !meaningEn.trim()) {
      setMessage({
        ok: false,
        text: t(
          "Συμπλήρωσε τουλάχιστον ελληνική ή αγγλική σημασία.",
          "Enter at least a Greek or English meaning.",
        ),
      });
      return;
    }

    if (editingEntry && onSaveEdited) {
      const updated: SentenceEntry = {
        ...editingEntry,
        ...(composedEditing?.usageEn ? { usageEn: composedEditing.usageEn } : {}),
        ...(composedEditing?.memoryHookEn ? { memoryHookEn: composedEditing.memoryHookEn } : {}),
        ...(composedEditing?.translations ? { translations: composedEditing.translations } : {}),
        sentence: trimmed,
        type,
        cefr,
        meaning: {
          ...(composedEditing?.meaning || {}),
          el: meaningEl.trim(),
          en: meaningEn.trim(),
        },
        context: context.trim(),
        usage: usage.trim(),
        grammar: grammar.trim(),
        structure: structure.trim(),
        examples: parseExamplesLines(examplesText),
        alternatives: parseCsv(alternatives),
        synonyms: parseCsv(synonyms),
        memoryHook: memoryHook.trim(),
        tags: parseCsv(tags),
      };
      onSaveEdited(updated);
      return;
    }

    // Duplicate check before adding
    const key = sentenceIdentityKey(trimmed);
    const dup = existing.find((item) => sentenceIdentityKey(item.sentence) === key) ?? null;
    if (dup && !allowDuplicate) {
      setFormDuplicateWarning(dup);
      return;
    }

    const reviewed = reviewSentenceImport(existing, [buildFormRaw()]).map((r) => ({
      ...r,
      action: "add" as const,
    }));
    const res = onImportRows(reviewed);
    setFormDuplicateWarning(null);
    setSentence("");
    setMeaningEl("");
    setMeaningEn("");
    setContext("");
    setUsage("");
    setGrammar("");
    setStructure("");
    setAlternatives("");
    setSynonyms("");
    setMemoryHook("");
    setTags("");
    setExamplesText("");
    setMessage({
      ok: res.added > 0,
      text: t(
        `✓ Η πρόταση αποθηκεύτηκε (${res.added} νέα).`,
        `✓ Sentence saved (${res.added} new).`,
      ),
    });
  }

  const dupCount = reviewRows ? reviewRows.filter((r) => r.isDuplicate).length : 0;
  const newCount = reviewRows ? reviewRows.filter((r) => !r.isDuplicate).length : 0;

  return (
    <div className="px-5 pt-4 pb-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="ww-display text-[26px] font-semibold leading-tight text-[#211B18]">
            {editingEntry ? t("Επεξεργασία πρότασης", "Edit sentence") : "Neue hinzufügen"}
          </h1>
          <p className="mt-0.5 text-[13px] text-[#5C5149]">
            {editingEntry
              ? t(
                  `Επεξεργασία ${editingEntry.id} · η πρόοδος εκμάθησης διατηρείται`,
                  `Editing ${editingEntry.id} · learning progress is preserved`,
                )
              : t(
                  "Εισαγωγή προτάσεων μέσω JSON ή φόρμας",
                  "Import sentences via JSON or form",
                )}
          </p>
        </div>
        {editingEntry && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="ww-btn-secondary px-4 py-2 text-xs font-semibold"
          >
            {t("Ακύρωση", "Cancel")}
          </button>
        )}
      </div>

      {!editingEntry && (
        <div className="mt-4 flex gap-1.5 rounded-2xl border border-[#DDD3C1] bg-[#EAE2D3] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("json");
              setMessage(null);
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition ${
              mode === "json"
                ? "bg-[#FCF9F2] text-[#6E242B] shadow-xs"
                : "text-[#5C5149] hover:text-[#211B18]"
            }`}
          >
            <FileJson size={15} /> {t("Εισαγωγή JSON", "Import JSON")}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("form");
              setMessage(null);
            }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold transition ${
              mode === "form"
                ? "bg-[#FCF9F2] text-[#6E242B] shadow-xs"
                : "text-[#5C5149] hover:text-[#211B18]"
            }`}
          >
            <PenLine size={15} /> {t("Φόρμα καταχώρισης", "Manual form")}
          </button>
        </div>
      )}

      {message && (
        <div
          role="status"
          className={`ww-pop mt-4 flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            message.ok
              ? "border-[#2F5E45]/40 bg-[#2F5E45]/10 text-[#1E402D]"
              : "border-[#A63428]/40 bg-[#A63428]/10 text-[#7A2319]"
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

      {/* JSON IMPORT MODE */}
      {!editingEntry && mode === "json" && (
        <div className="ww-tag-card mt-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs leading-relaxed text-[#5C5149]">
              {nonGreek ? (
                <>
                  Paste a <strong>single entry</strong> or a <strong>JSON array</strong> of
                  sentences. JSON validity and duplicates are checked automatically.
                </>
              ) : (
                <>
                  Επικόλλησε <strong>μία καταχώριση</strong> ή <strong>JSON array</strong> με
                  πολλές προτάσεις. Ελέγχεται αυτόματα η εγκυρότητα και τυχόν διπλότυπα.
                </>
              )}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setJsonText(SAMPLE_JSON);
                  setReviewRows(null);
                  setMessage(null);
                }}
                className="ww-btn-secondary px-3 py-1.5 text-[11px] font-semibold"
              >
                {t("Φόρτωση παραδείγματος", "Load sample")}
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#DDD3C1] bg-[#FCF9F2] px-3 py-1.5 text-[11px] font-semibold text-[#5C5149] transition hover:border-[#C2B39B]">
                <Upload size={12} /> {t("Αρχείο .json", ".json file")}
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <textarea
            aria-label={t("JSON προτάσεων", "Sentences JSON")}
            rows={10}
            value={jsonText}
            onChange={(e) => {
              setJsonText(e.target.value);
              setReviewRows(null);
            }}
            placeholder={
              '[\n  {\n    "sentence": "Könnten Sie mir bitte das Salz reichen?",\n    "type": "polite_request",\n    "cefr": "A2",\n    "meaning": { "el": "Θα μπορούσατε να μου δώσετε το αλάτι;", "en": "Could you please pass me the salt?" }\n  }\n]'
            }
            className="ww-mono mt-3 w-full rounded-2xl border border-[#DDD3C1] bg-[#F5F1E8] p-3.5 text-xs text-[#211B18] outline-none focus:border-[#6E242B]"
          />

          {!reviewRows && (
            <button
              type="button"
              onClick={handleValidateJson}
              disabled={!jsonText.trim()}
              className="ww-btn-primary mt-3 w-full py-3.5 text-sm font-semibold"
            >
              {t("Έλεγχος JSON & Διπλοτύπων", "Validate JSON & Check Duplicates")}
            </button>
          )}

          {/* Review & Duplicate Warning Panel */}
          {reviewRows && (
            <div className="ww-pop mt-4 rounded-2xl border border-[#DDD3C1] bg-[#F5F1E8] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#211B18]">
                <span>
                  {t(
                    `Έλεγχος εισαγωγής: ${reviewRows.length} εγγραφές (${newCount} νέες · ${dupCount} διπλότυπες)`,
                    `Import review: ${reviewRows.length} entries (${newCount} new · ${dupCount} duplicates)`,
                  )}
                </span>
              </div>

              {dupCount > 0 && (
                <div
                  role="alert"
                  className="mt-2.5 flex items-start gap-2 rounded-xl border border-[#9A6B2F]/45 bg-[#F6E9CE]/75 p-3 text-xs text-[#704C1B]"
                >
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                  <span>
                    {nonGreek ? (
                      <>
                        Found <strong>{dupCount}</strong> duplicate sentence(s) (case- and
                        whitespace-insensitive). Skipped by default — you can change the action per
                        row.
                      </>
                    ) : (
                      <>
                        Εντοπίστηκαν <strong>{dupCount}</strong> διπλότυπες προτάσεις (ανεξάρτητα
                        από πεζά/κεφαλαία και κενά). Από προεπιλογή παραλείπονται — μπορείς να
                        αλλάξεις την ενέργεια ανά εγγραφή.
                      </>
                    )}
                  </span>
                </div>
              )}

              <div className="mt-3 max-h-72 divide-y divide-[#EAE2D3] overflow-y-auto">
                {reviewRows.map((row, idx) => (
                  <div key={idx} className="space-y-1.5 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#211B18]">
                          {row.entry.sentence}
                        </div>
                        <div className="text-xs text-[#5C5149]">
                          {sentencePrimaryMeaning(row.entry, lang)} · {row.entry.cefr} ·{" "}
                          {SENTENCE_TYPE_LABELS[row.entry.type].de}
                        </div>
                      </div>
                      <span
                        className={`ww-mono shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          row.isDuplicate
                            ? "bg-[#9A6B2F]/18 text-[#704C1B]"
                            : "bg-[#2F5E45]/15 text-[#1E402D]"
                        }`}
                      >
                        {row.isDuplicate ? t("Διπλότυπο", "Duplicate") : t("Νέα", "New")}
                      </span>
                    </div>

                    {row.duplicateMatch && (
                      <div className="text-[11px] text-[#704C1B]">
                        {t("Ταιριάζει με ", "Matches ")}
                        {row.duplicateSource === "existing"
                          ? t("υπάρχουσα", "existing entry")
                          : t("προηγούμενη στη λίστα", "earlier entry in batch")}
                        : «{row.duplicateMatch.sentence}» ({row.duplicateMatch.id})
                      </div>
                    )}

                    <select
                      aria-label={t(
                        `Ενέργεια για ${row.entry.sentence}`,
                        `Action for ${row.entry.sentence}`,
                      )}
                      value={row.action}
                      onChange={(e) => {
                        const action = e.target.value as SentenceImportReviewRow["action"];
                        setReviewRows((prev) =>
                          prev ? prev.map((r, j) => (j === idx ? { ...r, action } : r)) : null,
                        );
                      }}
                      className="w-full rounded-xl border border-[#DDD3C1] bg-[#FCF9F2] px-3 py-2 text-xs text-[#211B18]"
                    >
                      <option value="skip">{t("Παράλειψη", "Skip")}</option>
                      {row.isDuplicate && row.duplicateSource === "existing" && (
                        <option value="replace">
                          {t(
                            "Ενημέρωση υπάρχουσας (διατήρηση προόδου)",
                            "Update existing (keep progress)",
                          )}
                        </option>
                      )}
                      <option value="add">
                        {row.isDuplicate
                          ? t("Προσθήκη ως ξεχωριστή εγγραφή", "Add as separate entry")
                          : t("Προσθήκη", "Add")}
                      </option>
                    </select>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex gap-2.5">
                <button
                  type="button"
                  onClick={handleConfirmJsonImport}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2F5E45] py-3 text-xs font-semibold text-[#FAF5EB] transition hover:bg-[#264D38]"
                >
                  <Check size={15} /> {t("Επιβεβαίωση εισαγωγής", "Confirm import")}
                </button>
                <button
                  type="button"
                  onClick={() => setReviewRows(null)}
                  className="ww-btn-secondary px-4 py-3 text-xs font-semibold"
                >
                  {t("Ακύρωση", "Cancel")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MANUAL FORM / EDIT MODE */}
      {(editingEntry || mode === "form") && (
        <form
          onSubmit={(e) => handleSubmitForm(e, false)}
          className="ww-tag-card mt-4 space-y-3.5 p-5"
        >
          <div>
            <label className="text-xs font-semibold text-[#5C5149]">
              {t("Γερμανική πρόταση *", "German sentence *")}
            </label>
            <input
              type="text"
              required
              value={sentence}
              onChange={(e) => {
                setSentence(e.target.value);
                setFormDuplicateWarning(null);
              }}
              placeholder={t(
                "π.χ. Könnten Sie mir bitte das Salz reichen?",
                "e.g. Könnten Sie mir bitte das Salz reichen?",
              )}
              className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-sm text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-[#5C5149]">{t("Τύπος", "Type")}</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as SentenceType)}
                className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3 py-2.5 text-xs text-[#211B18]"
              >
                {(editingEntry &&
                !(SENTENCE_ONLY_TYPES as readonly string[]).includes(editingEntry.type)
                  ? [...SENTENCE_ONLY_TYPES, editingEntry.type]
                  : SENTENCE_ONLY_TYPES
                ).map((tp) => (
                  <option key={tp} value={tp}>
                    {SENTENCE_TYPE_LABELS[tp].de} (
                    {phraseTypeLabel(
                      tp,
                      lang,
                      t(SENTENCE_TYPE_LABELS[tp].el, SENTENCE_TYPE_LABELS[tp].en),
                    )}
                    )
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[#5C5149]">
                {t("Επίπεδο CEFR", "CEFR Level")}
              </label>
              <select
                value={cefr}
                onChange={(e) => setCefr(e.target.value as SentenceCefr)}
                className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3 py-2.5 text-xs text-[#211B18]"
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
            <label className="text-xs font-semibold text-[#5C5149]">
              {t("Ελληνική σημασία *", "Greek meaning")}
            </label>
            <input
              type="text"
              value={meaningEl}
              onChange={(e) => setMeaningEl(e.target.value)}
              placeholder={t(
                "π.χ. Θα μπορούσατε να μου δώσετε το αλάτι, παρακαλώ;",
                "e.g. Θα μπορούσατε να μου δώσετε το αλάτι, παρακαλώ;",
              )}
              className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-sm text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#5C5149]">
              {t("Αγγλική σημασία", "English meaning *")}
            </label>
            <input
              type="text"
              value={meaningEn}
              onChange={(e) => setMeaningEn(e.target.value)}
              placeholder="e.g. Could you please pass me the salt?"
              className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-sm text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-[#5C5149]">
                {t("Περίσταση (Context)", "Context")}
              </label>
              <input
                type="text"
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder={t("π.χ. Am Esstisch / Im Büro", "e.g. Am Esstisch / Im Büro")}
                className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-sm text-[#211B18] outline-none focus:border-[#6E242B]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#5C5149]">
                {t("Γραμματική", "Grammar")}
              </label>
              <input
                type="text"
                value={grammar}
                onChange={(e) => setGrammar(e.target.value)}
                placeholder={t(
                  "π.χ. Konjunktiv II – höfliche Bitte",
                  "e.g. Konjunktiv II – höfliche Bitte",
                )}
                className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-sm text-[#211B18] outline-none focus:border-[#6E242B]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[#5C5149]">
              {t("Χρήση (Usage)", "Usage")}
            </label>
            <input
              type="text"
              value={usage}
              onChange={(e) => setUsage(e.target.value)}
              placeholder={t(
                "Πότε και πώς χρησιμοποιείται αυτή η έκφραση;",
                "When and how is this expression used?",
              )}
              className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-sm text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#5C5149]">
              {t("Δομή (Structure)", "Structure")}
            </label>
            <input
              type="text"
              value={structure}
              onChange={(e) => setStructure(e.target.value)}
              placeholder={t(
                "π.χ. Könnten Sie mir bitte + [Akkusativ] + reichen?",
                "e.g. Könnten Sie mir bitte + [Akkusativ] + reichen?",
              )}
              className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-sm text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[#5C5149]">
              {t(
                "Παραδείγματα (ένα ανά γραμμή: Γερμανικά | Ελληνικά)",
                "Examples (one per line: German | Translation)",
              )}
            </label>
            <textarea
              rows={2}
              value={examplesText}
              onChange={(e) => setExamplesText(e.target.value)}
              placeholder="Entschuldigung, könnten Sie mir bitte das Salz reichen? | Excuse me, could you..."
              className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] p-3 text-xs text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-[#5C5149]">
                {t("Εναλλακτικές (με κόμμα)", "Alternatives (comma-separated)")}
              </label>
              <input
                type="text"
                value={alternatives}
                onChange={(e) => setAlternatives(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-xs text-[#211B18]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#5C5149]">
                {t("Συνώνυμα (με κόμμα)", "Synonyms (comma-separated)")}
              </label>
              <input
                type="text"
                value={synonyms}
                onChange={(e) => setSynonyms(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-xs text-[#211B18]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-[#5C5149]">Memory Hook</label>
              <input
                type="text"
                value={memoryHook}
                onChange={(e) => setMemoryHook(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-xs text-[#211B18]"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#5C5149]">
                {t("Tags (με κόμμα)", "Tags (comma-separated)")}
              </label>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="Alltag, Höflichkeit, B2"
                className="mt-1 w-full rounded-xl border border-[#DDD3C1] bg-[#F5F1E8] px-3.5 py-2.5 text-xs text-[#211B18]"
              />
            </div>
          </div>

          {formDuplicateWarning && (
            <div
              role="alert"
              className="rounded-2xl border border-[#9A6B2F]/45 bg-[#F6E9CE]/75 p-3.5 text-xs text-[#704C1B]"
            >
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>
                  {t(
                    `Αυτή η πρόταση υπάρχει ήδη ως «${formDuplicateWarning.sentence}» (${formDuplicateWarning.id}).`,
                    `This sentence already exists as "${formDuplicateWarning.sentence}" (${formDuplicateWarning.id}).`,
                  )}
                </span>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={(e) => handleSubmitForm(e, true)}
                  className="rounded-xl bg-[#9A6B2F] px-4 py-2 text-xs font-semibold text-[#FAF5EB] transition hover:bg-[#825924]"
                >
                  {t("Προσθήκη ούτως ή άλλως", "Add anyway")}
                </button>
                <button
                  type="button"
                  onClick={() => setFormDuplicateWarning(null)}
                  className="ww-btn-secondary px-4 py-2 text-xs font-semibold"
                >
                  {t("Ακύρωση", "Cancel")}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="ww-btn-primary w-full py-3.5 text-sm font-semibold"
          >
            {editingEntry
              ? t("Αποθήκευση αλλαγών", "Save changes")
              : t("Αποθήκευση πρότασης", "Save sentence")}
          </button>
        </form>
      )}
    </div>
  );
}

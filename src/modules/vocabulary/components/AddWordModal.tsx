import React, { useRef, useState, type ChangeEvent } from "react";
import { ChevronRight, Upload, X } from "lucide-react";
import {
  GREEK_RE,
  MAX_JSON_BYTES,
  leadingArticleDe,
  localDay,
  now,
  stripArticle,
  useAppContext,
  useAppLang,
  wordKey,
  type PracticeScope,
  type Word,
} from "@/core";
import {
  B2CategoryAssignStep,
  useB2Categories,
  type B2CategoryAssignMode,
} from "@/modules/b2-practice";
import { sanitizeArticleWord } from "@/modules/vocabulary/services/normalize";
import {
  isBackupImportPayload,
  parseImport,
  parseTextEntries,
  reviewEntries,
  splitMeanings,
  stampImportedWordsDate,
} from "@/modules/vocabulary/services/import-parser";
import ImportReview from "@/modules/vocabulary/components/ImportReview";

function matchesB2Level(word: Word): boolean {
  return /^b2(\b|[.\s/+-]|$)/i.test(String(word?.cefr || "").trim());
}

interface ParsedPreviewRow {
  e: Word;
  include: boolean;
  word: string;
  greekText: string;
  type: string;
  status: "new" | "upgrade" | "dup";
}

export function AddWordModal({
  onClose,
  initialMode = "text",
  onStartToday,
}: {
  onClose: () => void;
  initialMode?: "text" | "form" | "json" | undefined;
  onStartToday?: ((scope: PracticeScope) => void) | undefined;
}) {
  const ctx = useAppContext();
  const { lang, t } = useAppLang();
  const b2Cats = useB2Categories();
  const jsonFileRef = useRef<HTMLInputElement | null>(null);
  const today = localDay(now());
  const [mode, setMode] = useState<"text" | "form" | "json">(initialMode);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [importedAction, setImportedAction] = useState<{
    total: number;
    b2Count: number;
    scope: PracticeScope;
  } | null>(null);
  const [review, setReview] = useState<Word[] | null>(null);
  const [importPayload, setImportPayload] = useState<Word | null>(null);
  const [catAssignMode, setCatAssignMode] = useState<B2CategoryAssignMode>("none");
  const [catSelectedId, setCatSelectedId] = useState("");
  const [catNewName, setCatNewName] = useState("");
  const [catNewDesc, setCatNewDesc] = useState("");
  const [catError, setCatError] = useState<string | null>(null);
  const [form, setForm] = useState({
    word: "",
    type: "Nomen",
    article: "der",
    plural: "",
    cefr: "B1",
    greek: "",
    english: "",
    exampleDe: "",
    exampleEl: "",
    sentence: "",
    answer: "",
    tags: "",
    etymology: "",
    memoryHook: "",
    funFact: "",
    synonyms: "",
    antonyms: "",
  });
  const [jsonText, setJsonText] = useState("");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<ParsedPreviewRow[] | null>(null);
  const [level, setLevel] = useState("B1");
  const [queueLite, setQueueLite] = useState(false);

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));
  const csv = (s: string) =>
    String(s || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);

  function finishWith(
    res: { added?: number; upgraded?: number; updated?: number; skipped?: number },
    confirmedRows: Word[] = [],
  ) {
    const parts: string[] = [];
    if (res.added) parts.push(t(`${res.added} νέες`, `${res.added} new`));
    if (res.upgraded || res.updated) {
      parts.push(
        t(
          `${res.upgraded || res.updated} αναβαθμίστηκαν`,
          `${res.upgraded || res.updated} upgraded`,
        ),
      );
    }
    if (res.skipped) {
      parts.push(
        t(`${res.skipped} υπήρχαν ήδη (παραλείφθηκαν)`, `${res.skipped} already existed (skipped)`),
      );
    }
    const ok = (res.added || 0) + (res.upgraded || res.updated || 0) > 0;
    const activeImported = (confirmedRows || []).filter(
      (r) => r.action !== "skip" && !r.entry?.queued,
    );
    const b2ImportedCount = activeImported.filter((r) => matchesB2Level(r.entry)).length;
    setMsg({
      ok,
      text: (ok ? "✓ " : "") + (parts.join(" · ") || t("Τίποτα για προσθήκη", "Nothing to add")),
    });
    if (ok && activeImported.length > 0 && onStartToday) {
      setImportedAction({
        total: activeImported.length,
        b2Count: b2ImportedCount,
        scope: b2ImportedCount > 0 ? "b2" : "all",
      });
    } else if (ok) {
      setTimeout(onClose, 1300);
    }
  }

  function submitForm() {
    const raw = form.word.trim().replace(/\s+/g, " ");
    if (!raw) return;
    const typedLead = raw.match(/^(?:(?:der|die|das)\s+)+/i);
    const cleanedCore = stripArticle(raw);
    const art =
      form.type === "Nomen"
        ? typedLead
          ? typedLead[0].trim().split(/\s+/).pop()!.toLowerCase()
          : form.article
        : "";
    const draft = sanitizeArticleWord({
      word: art && cleanedCore ? `${art} ${cleanedCore}` : raw,
      type: form.type,
      article: art,
      plural: form.plural.trim(),
    });
    const word = draft.word;
    const entry = {
      word,
      type: form.type,
      cefr: form.cefr,
      article: draft.article,
      plural: draft.plural,
      meaning: { greek: csv(form.greek), english: csv(form.english) },
      usage: "",
      examples: form.exampleDe
        ? [
            {
              de: form.exampleDe,
              el: lang === "el" ? form.exampleEl : "",
              ...(lang === "en" && form.exampleEl ? { en: form.exampleEl } : {}),
              ...(lang !== "el" && lang !== "en" && form.exampleEl ? { [lang]: form.exampleEl } : {}),
            },
          ]
        : [],
      memoryHook: form.memoryHook,
      etymology: form.etymology,
      funFact: form.funFact,
      synonyms: csv(form.synonyms),
      antonyms: csv(form.antonyms),
      exercise: {
        sentence: form.sentence,
        answer: form.sentence ? form.answer || stripArticle(word) : "",
      },
      tags: csv(form.tags),
      stem: "",
      prefixFamily: [],
      family: null,
      dateAdded: today,
      lite: false,
      queued: false,
      learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
    };
    setImportPayload(null);
    setImportedAction(null);
    setReview(reviewEntries(ctx.vocab, [entry]));
  }

  function submitJson(overrideText?: string) {
    const rawText = overrideText ?? jsonText;
    try {
      const parsed = parseImport(rawText);
      const payload = JSON.parse(rawText.replace(/^\uFEFF/, ""));
      const isBackup = isBackupImportPayload(payload);
      setImportPayload(isBackup ? payload : null);
      const entries = isBackup ? parsed.vocab : stampImportedWordsDate(parsed.vocab, today);
      setImportedAction(null);
      setCatError(null);
      setReview(reviewEntries(ctx.vocab, entries));
      setMsg(null);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
    }
  }

  function handleJsonFile(e: ChangeEvent<HTMLInputElement>) {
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
    const reader = new FileReader();
    reader.onerror = () =>
      setMsg({ ok: false, text: t("Δεν διαβάστηκε το αρχείο.", "Could not read the file.") });
    reader.onload = () => {
      const content = String(reader.result || "");
      setJsonText(content);
      submitJson(content);
    };
    reader.readAsText(file, "UTF-8");
    e.target.value = "";
  }

  function analyze() {
    const r = parseTextEntries(text);
    if (!r.entries.length) {
      setRows(null);
      setMsg({
        ok: false,
        text: t(
          "Δεν αναγνωρίστηκε καμία λέξη. Δοκίμασε π.χ. «der Tisch ; το τραπέζι» (μία ανά γραμμή) ή επικόλλησε ολόκληρη την ανάλυση με αριθμημένες λέξεις.",
          "No words recognized. Try e.g. “der Tisch ; the table” (one per line) or paste a numbered vocabulary list.",
        ),
      });
      return;
    }
    const rs: ParsedPreviewRow[] = r.entries.map((e) => {
      const ex = (ctx.vocab || []).find((w) => wordKey(w.word) === wordKey(e.word));
      let status: "new" | "upgrade" | "dup" = "new";
      if (ex) status = ex.lite && !e.lite ? "upgrade" : "dup";
      const gl = e.meaning.greek && e.meaning.greek.length ? e.meaning.greek : e.meaning.english;
      return {
        e,
        include: status !== "dup",
        word: e.word,
        greekText: (gl || []).join(", "),
        type: e.type,
        status,
      };
    });
    setRows(rs);
    setMsg(null);
    setQueueLite(r.format === "list" && rs.length > 15);
    setLevel(r.format === "blocks" ? "B1" : "");
  }

  function updateRow(i: number, patch: Partial<ParsedPreviewRow>) {
    setRows((prev) => (prev ? prev.map((r, k) => (k === i ? { ...r, ...patch } : r)) : null));
  }

  function confirmRows() {
    if (!rows) return;
    const chosen = rows.filter((r) => r.include && r.word.trim() && r.greekText.trim());
    if (!chosen.length) {
      setMsg({
        ok: false,
        text: t("Δεν έχεις επιλέξει λέξεις με μετάφραση.", "No words with a translation selected."),
      });
      return;
    }
    const entries = chosen.map((r) => {
      const base = r.e;
      const word = r.word.trim();
      const isGreek = GREEK_RE.test(r.greekText);
      const meaningList = splitMeanings(r.greekText);
      const queued = !!base.lite && queueLite;
      return {
        ...base,
        word,
        type: r.type,
        article: r.type === "Nomen" ? leadingArticleDe(word) : "",
        cefr: base.cefr || level,
        meaning: {
          greek: isGreek ? meaningList : [],
          english: isGreek ? base.meaning.english || [] : meaningList,
        },
        queued,
        dateAdded: queued ? "" : today,
      };
    });
    setImportPayload(null);
    setReview(reviewEntries(ctx.vocab, entries));
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "11px 12px",
    borderRadius: 10,
    border: "1px solid #DDD3C1",
    background: "#F3ECE0",
    color: "#211B18",
    fontSize: 13.5,
    outline: "none",
    marginTop: 4,
  };
  const labelStyle: React.CSSProperties = {
    fontSize: 11.5,
    color: "#84776D",
    marginTop: 12,
    display: "block",
  };
  const tabBtn = (id: "text" | "form" | "json", label: string, color: string) => (
    <button
      type="button"
      key={id}
      onClick={() => {
        setMode(id);
        setMsg(null);
      }}
      style={{
        flex: 1,
        padding: "8px 0",
        borderRadius: 9,
        fontSize: 12.5,
        fontWeight: mode === id ? 700 : 600,
        border: "none",
        background: mode === id ? "#FCF9F2" : "transparent",
        color: mode === id ? color : "#5C5149",
        boxShadow: mode === id ? "0 1px 3px rgba(33,27,24,0.08)" : "none",
      }}
    >
      {label}
    </button>
  );
  const shown = rows ? rows.slice(0, 40) : [];
  const includedCount = rows
    ? rows.filter((r) => r.include && r.word.trim() && r.greekText.trim()).length
    : 0;
  const hasLite = rows ? rows.some((r) => r.e.lite) : false;
  const statusTag = (s: ParsedPreviewRow["status"]) =>
    s === "new"
      ? { t: t("νέα", "new"), c: "#2F5E45" }
      : s === "upgrade"
        ? { t: t("αναβάθμιση", "upgrade"), c: "#2A4B6C" }
        : { t: t("υπάρχει ήδη", "exists"), c: "#84776D" };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(20, 15, 13, 0.62)",
        zIndex: 60,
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
          background: "#FCF9F2",
          color: "#211B18",
          borderTop: "2px solid rgba(110, 36, 43, 0.78)",
          borderRadius: "20px 20px 0 0",
          padding: "20px 22px 34px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="ww-display" style={{ fontSize: 20, fontWeight: 600, color: "#211B18" }}>
            {t("Νέες λέξεις", "Add Words")}
          </div>
          <button
            type="button"
            aria-label={t("Κλείσιμο", "Close")}
            onClick={onClose}
            className="ww-icon-btn h-[34px] w-[34px] shrink-0"
          >
            <X size={16} strokeWidth={2} />
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: 4,
            marginTop: 14,
            padding: 4,
            borderRadius: 12,
            background: "#EAE2D3",
            border: "1px solid #DDD3C1",
          }}
        >
          {tabBtn("text", t("Κείμενο / λίστα", "Text / List"), "#6E242B")}
          {tabBtn("form", t("Φόρμα", "Form"), "#784A10")}
          {tabBtn("json", "JSON", "#6E242B")}
        </div>

        {msg && (
          <div
            className="ww-pop"
            style={{
              marginTop: 12,
              fontSize: 13,
              color: msg.ok ? "#2F5E45" : "#A63428",
              lineHeight: 1.5,
            }}
          >
            {msg.text}
          </div>
        )}

        {importedAction && (
          <div
            className="ww-pop"
            style={{
              marginTop: 12,
              padding: "14px 14px",
              borderRadius: 14,
              background: "rgba(47, 94, 69, 0.10)",
              border: "1px solid rgba(47, 94, 69, 0.28)",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12.5, color: "#2F5E45", lineHeight: 1.45 }}>
              {importedAction.b2Count > 0
                ? t(
                    `Και οι ${importedAction.b2Count} B2 λέξεις προστέθηκαν στον σημερινό στόχο του Heute lernen.`,
                    `All ${importedAction.b2Count} B2 words were added to today's Heute lernen goal.`,
                  )
                : t(
                    `Και οι ${importedAction.total} νέες λέξεις προστέθηκαν στον σημερινό στόχο του Heute lernen.`,
                    `All ${importedAction.total} new words were added to today's Heute lernen goal.`,
                  )}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartToday?.(importedAction.scope);
                }}
                style={{
                  flex: 1,
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#2F5E45",
                  border: "none",
                  color: "#FAF5EB",
                  fontWeight: 700,
                  fontSize: 13.5,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                {importedAction.b2Count > 0
                  ? t("Ξεκίνα τις σημερινές B2 λέξεις", "Start today's B2 words")
                  : t("Ξεκίνα Heute lernen", "Start Heute lernen")}{" "}
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "#EAE2D3",
                  border: "none",
                  color: "#3D3530",
                  fontWeight: 600,
                  fontSize: 13,
                }}
              >
                {t("Κλείσιμο", "Close")}
              </button>
            </div>
          </div>
        )}

        {review && (
          <>
            {!importPayload && mode === "json" && (
              <B2CategoryAssignStep
                categories={b2Cats.categories}
                mode={catAssignMode}
                onModeChange={(next) => {
                  setCatAssignMode(next);
                  setCatError(null);
                }}
                selectedCategoryId={catSelectedId}
                onSelectedCategoryIdChange={(id) => {
                  setCatSelectedId(id);
                  setCatError(null);
                }}
                newName={catNewName}
                onNewNameChange={(val) => {
                  setCatNewName(val);
                  setCatError(null);
                }}
                newDescription={catNewDesc}
                onNewDescriptionChange={setCatNewDesc}
                wordCount={review.length}
                error={catError}
              />
            )}
            <ImportReview
              rows={review}
              onChange={setReview}
              onCancel={() => {
                setReview(null);
                setCatError(null);
              }}
              onConfirm={() => {
                try {
                  let targetCatId: string | null = null;
                  if (!importPayload && mode === "json") {
                    if (catAssignMode === "existing") {
                      if (!catSelectedId) {
                        setCatError(
                          t("Επίλεξε μία κατηγορία ή «Καμία».", "Select a category or 'None'."),
                        );
                        return;
                      }
                      targetCatId = catSelectedId;
                    } else if (catAssignMode === "new") {
                      if (!catNewName.trim()) {
                        setCatError(
                          t("Δώσε όνομα για τη νέα κατηγορία.", "Enter a name for the new category."),
                        );
                        return;
                      }
                      const created = b2Cats.createCategory({
                        name: catNewName.trim(),
                        ...(catNewDesc.trim() ? { description: catNewDesc.trim() } : {}),
                      });
                      targetCatId = created.id;
                    }
                  }
                  const confirmedRows = review;
                  const res = importPayload
                    ? ctx.restoreBackup(importPayload, confirmedRows)
                    : ctx.importWords(
                        confirmedRows.map((r) => r.entry),
                        confirmedRows,
                      );
                  if (targetCatId && res.resolvedWordIds?.length) {
                    b2Cats.assignWordsToCategory(targetCatId, res.resolvedWordIds);
                    b2Cats.setSelectedCategoryId(targetCatId);
                  }
                  setReview(null);
                  setCatError(null);
                  finishWith(res, confirmedRows);
                } catch (err) {
                  setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
                }
              }}
            />
          </>
        )}

        {mode === "text" && (
          <>
            <div style={{ fontSize: 12, color: "#8B8680", marginTop: 12, lineHeight: 1.5 }}>
              {t(
                "Επικόλλησε είτε μια λίστα (μία λέξη ανά γραμμή, π.χ. der Tisch ; το τραπέζι) είτε ολόκληρη την ανάλυση με αριθμημένες λέξεις. Η εφαρμογή φτιάχνει τις καταχωρήσεις και ελέγχει τα διπλότυπα μόνη της.",
                "Paste either a list (one word per line, e.g. der Tisch ; the table) or a numbered word breakdown. The app creates entries and checks duplicates automatically.",
              )}
            </div>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setRows(null);
              }}
              placeholder={t(
                "der Tisch ; το τραπέζι\nsich freuen = χαίρομαι",
                "der Tisch ; the table\nsich freuen = to be glad",
              )}
              style={{
                ...inputStyle,
                minHeight: 170,
                marginTop: 10,
                fontSize: 12.5,
                resize: "vertical",
              }}
            />
            {!rows && (
              <button
                type="button"
                onClick={analyze}
                disabled={!text.trim()}
                style={{
                  marginTop: 14,
                  width: "100%",
                  padding: "14px 0",
                  borderRadius: 12,
                  background: text.trim() ? "#6E242B" : "#DDD3C1",
                  border: "none",
                  color: text.trim() ? "#FAF5EB" : "#84776D",
                  fontWeight: 700,
                  fontSize: 14,
                }}
              >
                {t("Ανάλυση κειμένου", "Analyze text")}
              </button>
            )}
            {rows && (
              <>
                <div style={{ fontSize: 12.5, color: "#4A453D", marginTop: 14 }}>
                  {t("Βρέθηκαν", "Found")} <strong>{rows.length}</strong>{" "}
                  {t("λέξεις · νέες", "words · new")}{" "}
                  <strong>{rows.filter((r) => r.status === "new").length}</strong> ·{" "}
                  {t("υπάρχουν ήδη", "already exist")}{" "}
                  <strong>{rows.filter((r) => r.status === "dup").length}</strong>
                  {rows.length > shown.length && (
                    <span style={{ color: "#8B8680" }}>
                      {" "}
                      {t(
                        `(δείχνω τις πρώτες ${shown.length}· οι υπόλοιπες μπαίνουν κι αυτές)`,
                        `(showing first ${shown.length}; the rest are included too)`,
                      )}
                    </span>
                  )}
                </div>
                <div style={{ marginTop: 8 }}>
                  {shown.map((r, i) => {
                    const tag = statusTag(r.status);
                    return (
                      <div
                        key={i}
                        style={{
                          padding: "10px 0",
                          borderBottom: "1px solid #EAE2D3",
                          opacity: r.include ? 1 : 0.55,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <input
                            type="checkbox"
                            checked={r.include}
                            onChange={(e) => updateRow(i, { include: e.target.checked })}
                          />
                          <input
                            value={r.word}
                            onChange={(e) => updateRow(i, { word: e.target.value })}
                            style={{ ...inputStyle, marginTop: 0, flex: 1, fontWeight: 600 }}
                          />
                          <span
                            style={{
                              fontSize: 10.5,
                              color: tag.c,
                              whiteSpace: "nowrap",
                              fontWeight: 600,
                            }}
                          >
                            {tag.t}
                          </span>
                        </div>
                        <div
                          style={{ display: "flex", gap: 8, marginTop: 6, paddingLeft: 26 }}
                        >
                          <input
                            value={r.greekText}
                            onChange={(e) => updateRow(i, { greekText: e.target.value })}
                            placeholder={t("μετάφραση", "translation")}
                            style={{
                              ...inputStyle,
                              marginTop: 0,
                              flex: 1,
                              borderColor: r.greekText.trim() ? "#DDD3C1" : "#A63428",
                            }}
                          />
                          <select
                            value={r.type}
                            onChange={(e) => updateRow(i, { type: e.target.value })}
                            style={{ ...inputStyle, marginTop: 0, width: 96 }}
                          >
                            <option>Nomen</option>
                            <option>Verb</option>
                            <option>Adjektiv</option>
                            <option>Sonstiges</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <label style={labelStyle}>
                  {t("Επίπεδο για όσες δεν έχουν δικό τους", "Default CEFR level if unspecified")}
                </label>
                <select value={level} onChange={(e) => setLevel(e.target.value)} style={inputStyle}>
                  <option value="">{t("— (χωρίς επίπεδο)", "— (no level)")}</option>
                  <option>A1</option>
                  <option>A2</option>
                  <option>B1</option>
                  <option>B2</option>
                  <option>C1</option>
                  <option>C2</option>
                </select>
                {hasLite && (
                  <label
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "flex-start",
                      marginTop: 14,
                      fontSize: 12.5,
                      color: "#4A453D",
                      lineHeight: 1.5,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={queueLite}
                      onChange={(e) => setQueueLite(e.target.checked)}
                      style={{ marginTop: 3 }}
                    />
                    <span>
                      {t(
                        "Βάλε τις βασικές λέξεις σε ουρά — 10 νέες τη μέρα, ώστε να μη γεμίσει η Ημερήσια Εξάσκηση.",
                        "Queue basic words — 10 new per day, so Daily Practice stays manageable.",
                      )}
                    </span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={confirmRows}
                  disabled={!includedCount}
                  style={{
                    marginTop: 16,
                    width: "100%",
                    padding: "14px 0",
                    borderRadius: 12,
                    background: includedCount ? "#6E242B" : "#DDD3C1",
                    border: "none",
                    color: includedCount ? "#FAF5EB" : "#84776D",
                    fontWeight: 700,
                    fontSize: 14,
                  }}
                >
                  {t(`Προσθήκη ${includedCount} λέξεων`, `Add ${includedCount} words`)}
                </button>
                <button
                  type="button"
                  onClick={() => setRows(null)}
                  style={{
                    marginTop: 8,
                    width: "100%",
                    background: "none",
                    border: "none",
                    color: "#8B8680",
                    fontSize: 12.5,
                    padding: 6,
                  }}
                >
                  {t("← Πίσω στο κείμενο", "← Back to text")}
                </button>
              </>
            )}
          </>
        )}

        {mode === "json" && (
          <>
            <div style={{ fontSize: 12, color: "#8B8680", marginTop: 12, lineHeight: 1.5 }}>
              {t(
                "Επικόλλησε ή ανέβασε αρχείο JSON (μία λέξη ή λίστα λέξεων). Οι αγγλικές μεταφράσεις (meaning.english, examples[].en, usageEn κ.ά.) εμφανίζονται μόνο στην αγγλική έκδοση (EN).",
                "Paste or upload a JSON file (a single word object or an array of words). English translations (meaning.english, examples[].en, usageEn, etc.) are shown only in English mode (EN).",
              )}
            </div>
            <input
              ref={jsonFileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleJsonFile}
              style={{ display: "none" }}
            />
            <button
              type="button"
              onClick={() => jsonFileRef.current?.click()}
              style={{
                marginTop: 10,
                width: "100%",
                padding: "10px 12px",
                borderRadius: 10,
                border: "1px dashed #2A4B6C",
                background: "rgba(42, 75, 108, 0.08)",
                color: "#2A4B6C",
                fontWeight: 600,
                fontSize: 12.5,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <Upload size={14} />
              {t("Επιλογή αρχείου JSON (.json)", "Choose JSON file (.json)")}
            </button>
            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder='[{"word": "der Tisch", "meaning": {"greek": ["το τραπέζι"], "english": ["the table"]}}]'
              className="ww-mono"
              style={{
                ...inputStyle,
                minHeight: 200,
                marginTop: 10,
                fontSize: 12,
                resize: "vertical",
              }}
            />
            <button
              type="button"
              onClick={() => submitJson()}
              disabled={!jsonText.trim()}
              className="ww-btn-primary mt-3.5 w-full py-3.5 text-[14px] font-bold"
            >
              {t("Προσθήκη", "Import")}
            </button>
          </>
        )}

        {mode === "form" && (
          <>
            <label style={labelStyle}>{t("Wort *", "Word *")}</label>
            <input
              style={inputStyle}
              value={form.word}
              onChange={set("word")}
              placeholder={t("z. B. Tisch", "e.g. Tisch")}
            />
            <div style={{ display: "flex", gap: 10 }}>
              <div style={{ flex: 1 }}>
                <label style={labelStyle}>{t("Wortart", "Part of speech")}</label>
                <select style={inputStyle} value={form.type} onChange={set("type")}>
                  <option>Nomen</option>
                  <option>Verb</option>
                  <option>Adjektiv</option>
                  <option>Sonstiges</option>
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={labelStyle}>{t("Niveau", "CEFR Level")}</label>
                <select style={inputStyle} value={form.cefr} onChange={set("cefr")}>
                  <option>A1</option>
                  <option>A2</option>
                  <option>B1</option>
                  <option>B2</option>
                  <option>C1</option>
                  <option>C2</option>
                </select>
              </div>
            </div>
            {form.type === "Nomen" && (
              <div style={{ display: "flex", gap: 10 }}>
                <div style={{ flex: 1 }}>
                  <label style={labelStyle}>{t("Artikel", "Article")}</label>
                  <select style={inputStyle} value={form.article} onChange={set("article")}>
                    <option>der</option>
                    <option>die</option>
                    <option>das</option>
                  </select>
                </div>
                <div style={{ flex: 2 }}>
                  <label style={labelStyle}>Plural</label>
                  <input
                    style={inputStyle}
                    value={form.plural}
                    onChange={set("plural")}
                    placeholder="die Tische"
                  />
                </div>
              </div>
            )}
            <label style={labelStyle}>
              {t("Ελληνικά (χωρισμένα με κόμμα)", "Greek (comma-separated)")}
            </label>
            <input
              style={inputStyle}
              value={form.greek}
              onChange={set("greek")}
              placeholder="το τραπέζι"
            />
            <label style={labelStyle}>
              {t("English (optional)", "English (comma-separated)")}
            </label>
            <input
              style={inputStyle}
              value={form.english}
              onChange={set("english")}
              placeholder="the table"
            />
            <label style={labelStyle}>
              {t("Beispielsatz (Deutsch)", "Example sentence (German)")}
            </label>
            <input style={inputStyle} value={form.exampleDe} onChange={set("exampleDe")} />
            <label style={labelStyle}>
              {t("Μετάφραση παραδείγματος", "Example translation")}
            </label>
            <input style={inputStyle} value={form.exampleEl} onChange={set("exampleEl")} />
            <label style={labelStyle}>
              {t(
                "Lückensatz (με ______ στη θέση της λέξης)",
                "Fill-in-the-blank sentence (use ______ for the word)",
              )}
            </label>
            <input
              style={inputStyle}
              value={form.sentence}
              onChange={set("sentence")}
              placeholder="Der ______ ist groß."
            />
            <label style={labelStyle}>
              {t(
                "Απάντηση Lückensatz (αν διαφέρει από τη λέξη)",
                "Fill-blank answer (if different from word)",
              )}
            </label>
            <input style={inputStyle} value={form.answer} onChange={set("answer")} />
            <label style={labelStyle}>
              {t("Synonyme (Komma-getrennt)", "Synonyms (comma-separated)")}
            </label>
            <input style={inputStyle} value={form.synonyms} onChange={set("synonyms")} />
            <label style={labelStyle}>
              {t("Antonyme (Komma-getrennt)", "Antonyms (comma-separated)")}
            </label>
            <input style={inputStyle} value={form.antonyms} onChange={set("antonyms")} />
            <label style={labelStyle}>{t("Eselsbrücke (optional)", "Memory hook (optional)")}</label>
            <input style={inputStyle} value={form.memoryHook} onChange={set("memoryHook")} />
            <label style={labelStyle}>
              {t("Herkunft / Ετυμολογία (optional)", "Origin / Etymology (optional)")}
            </label>
            <textarea
              style={{ ...inputStyle, minHeight: 60 }}
              value={form.etymology}
              onChange={set("etymology")}
            />
            <label style={labelStyle}>
              {t("Wissenswertes (optional)", "Good to know (optional)")}
            </label>
            <textarea
              style={{ ...inputStyle, minHeight: 60 }}
              value={form.funFact}
              onChange={set("funFact")}
            />
            <label style={labelStyle}>{t("Tags (Komma-getrennt)", "Tags (comma-separated)")}</label>
            <input style={inputStyle} value={form.tags} onChange={set("tags")} />
            <button
              type="button"
              onClick={submitForm}
              disabled={!form.word.trim()}
              style={{
                marginTop: 20,
                width: "100%",
                padding: "14px 0",
                borderRadius: 12,
                background: form.word.trim() ? "#6E242B" : "#DDD3C1",
                border: "none",
                color: form.word.trim() ? "#FAF5EB" : "#84776D",
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              {t("Wort hinzufügen", "Add word")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Download, Globe, RotateCcw, Upload } from "lucide-react";
import VOCAB_CORE from "@/data/core/vocab-core.json";
import SENTENCES_CORE from "@/data/core/sentences-core.json";
import PREFIXES_CORE from "@/data/core/prefixes-core.json";
import { Button } from "@/components/ui/button";
import { useAppLang } from "@/core/i18n";
import {
  auditLanguagePackCompleteness,
  composeWordWithPacks,
  ensureLanguagePackLoaded,
  exportLanguagePack,
  importLanguagePack,
  preloadAllBuiltinPacks,
} from "@/core/language-engine";
import { useAppContext } from "@/core/navigation";
import { MAX_JSON_BYTES, type Word } from "@/core/types";
import { dateStr, now } from "@/core/utils";
import { ImportReview, parseImport, reviewEntries } from "@/modules/vocabulary";
import { vocabularyBackup } from "../services/backup";

const PREFIX_KEYS = (
  Array.isArray(PREFIXES_CORE) ? PREFIXES_CORE : Object.keys(PREFIXES_CORE as Record<string, unknown>)
) as string[];

export interface BackupRestoreSectionProps {
  vocab: Word[];
  allVocab?: Word[] | undefined;
}

export function BackupRestoreSection({ vocab, allVocab }: BackupRestoreSectionProps) {
  const { lang, availableLanguages, packRevision, t } = useAppLang();
  const ctx = useAppContext();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const packFileRef = useRef<HTMLInputElement | null>(null);
  const [restoreMsg, setRestoreMsg] = useState("");
  const [restoreReview, setRestoreReview] = useState<any[] | null>(null);
  const [restorePayload, setRestorePayload] = useState<any>(null);
  const [packMsg, setPackMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void preloadAllBuiltinPacks();
  }, []);

  const packReports = useMemo(() => {
    void packRevision;
    return availableLanguages.map((desc) => ({
      descriptor: desc,
      report: auditLanguagePackCompleteness(
        desc.code,
        VOCAB_CORE as any[],
        SENTENCES_CORE as any[],
        PREFIX_KEYS,
      ),
    }));
  }, [availableLanguages, packRevision]);

  async function exportBackup(vocabularyOnly = false) {
    await preloadAllBuiltinPacks();
    const sourceWords = (allVocab || vocab).map((w) => composeWordWithPacks(w));
    const payload =
      vocabularyOnly || !ctx.getBackup ? vocabularyBackup(sourceWords) : ctx.getBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wortwerk-${vocabularyOnly ? "vocabulary" : "backup"}-${dateStr(now())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleExportLanguagePack(code: string) {
    await ensureLanguagePackLoaded(code);
    const pack = exportLanguagePack(code);
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wortwerk-pack-${code}-${dateStr(now())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function onImportPackFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > MAX_JSON_BYTES) {
      setPackMsg({
        ok: false,
        text: t("Το αρχείο υπερβαίνει το όριο 10 MiB.", "File exceeds the 10 MiB limit."),
      });
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onerror = () =>
      setPackMsg({
        ok: false,
        text: t("Δεν διαβάστηκε το αρχείο Language Pack.", "Could not read Language Pack file."),
      });
    reader.onload = () => {
      try {
        const res = importLanguagePack(String(reader.result));
        if (!res.ok) {
          setPackMsg({
            ok: false,
            text: res.validation.errors.join(" "),
          });
          return;
        }
        const st = res.validation.stats;
        const unknownNote =
          st.unknownVocabIds.length || st.unknownPhraseIds.length
            ? ` (${t("άγνωστα IDs", "unknown IDs")}: ${st.unknownVocabIds.length + st.unknownPhraseIds.length})`
            : "";
        setPackMsg({
          ok: true,
          text: t(
            `✓ Εισήχθη Language Pack «${res.pack?.nativeName}» (${st.lang}): ${st.matchedVocabIds} λέξεις, ${st.matchedPhraseIds} φράσεις${unknownNote}.`,
            `✓ Imported Language Pack "${res.pack?.nativeName}" (${st.lang}): ${st.matchedVocabIds} words, ${st.matchedPhraseIds} phrases${unknownNote}.`,
          ),
        });
      } catch (err: any) {
        setPackMsg({
          ok: false,
          text: err?.message || t("Μη έγκυρο Language Pack.", "Invalid Language Pack."),
        });
      }
    };
    reader.readAsText(f, "UTF-8");
    e.target.value = "";
  }

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > MAX_JSON_BYTES) {
      setRestoreMsg(t("Το αρχείο υπερβαίνει το όριο 10 MiB.", "File exceeds the 10 MiB limit."));
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setRestoreMsg(t("Δεν διαβάστηκε το αρχείο.", "Could not read the file."));
    reader.onload = () => {
      try {
        const text = String(reader.result);
        const payload = JSON.parse(text.replace(/^\uFEFF/, ""));
        const parsed = parseImport(text);
        setRestorePayload(payload);
        setRestoreReview(reviewEntries(ctx.vocab, parsed.vocab));
        setRestoreMsg("");
      } catch (err: any) {
        setRestoreMsg(
          err?.message || t("Το αρχείο δεν είναι έγκυρο αντίγραφο ασφαλείας.", "The file is not a valid backup."),
        );
      }
    };
    reader.readAsText(f, "UTF-8");
    e.target.value = "";
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void exportBackup(false)}
        style={{
          marginTop: 24,
          width: "100%",
          padding: "14px 0",
          borderRadius: 12,
          background: "#FCF9F2",
          border: "1px solid #DDD3C1",
          color: "#211B18",
          fontWeight: 600,
          fontSize: 13.5,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        }}
      >
        <RotateCcw size={15} color="#6E242B" />{" "}
        {t(
          `Εξαγωγή αντιγράφου ασφαλείας (${(allVocab || vocab).length} λέξεις)`,
          `Export full backup (${(allVocab || vocab).length} words)`,
        )}
      </button>
      <button
        type="button"
        onClick={() => fileRef.current && fileRef.current.click()}
        style={{
          marginTop: 10,
          width: "100%",
          padding: "14px 0",
          borderRadius: 12,
          background: "#FCF9F2",
          border: "1px solid #DDD3C1",
          color: "#211B18",
          fontWeight: 600,
          fontSize: 13.5,
        }}
      >
        {t("Επαναφορά / συγχώνευση από αντίγραφο", "Restore / merge from backup")}
      </button>
      <Button
        variant="outline"
        className="mt-3 w-full border-[#DDD3C1] bg-[#FCF9F2] text-[#211B18] hover:bg-[#F3ECE0]"
        onClick={() => void exportBackup(true)}
      >
        {t("Εξαγωγή μόνο λεξιλογίου", "Export vocabulary only")}
      </Button>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
        <a href="/audit/quality_report.md" download>
          {t("Αναφορά ελέγχου", "Audit report")}
        </a>
        <a href="/audit/import_manifest.json" download>
          {t("Πηγές", "Sources")}
        </a>
        <a href="/audit/wortwerk_master.json" download>
          {t("Ενοποιημένο λεξιλόγιο", "Unified vocabulary")}
        </a>
      </div>

      {/* Language Packs Export / Import & Completeness */}
      <div className="ww-tag-card mt-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#211B18]">
            <Globe size={15} color="#6E242B" />
            <span>{t("Πακέτα Γλωσσών (Language Packs)", "Language Packs")}</span>
          </div>
          <button
            type="button"
            onClick={() => packFileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-1 text-[11.5px] font-semibold text-[#211B18] hover:bg-[#F3ECE0]"
          >
            <Upload size={12} color="#6E242B" />
            {t("Εισαγωγή (.json)", "Import (.json)")}
          </button>
        </div>

        <div className="mt-3 space-y-2">
          {packReports.map(({ descriptor, report }) => (
            <div
              key={descriptor.code}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD3C1] bg-[#FAF6ED] px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-semibold text-[#211B18]">
                  {descriptor.nativeName}{" "}
                  <span className="ww-mono text-[10.5px] text-[#84776D]">
                    ({descriptor.code})
                    {descriptor.code === lang ? ` · ${t("ενεργή", "active")}` : ""}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#5C5149]">
                  {t(
                    `Λέξεις ${report.vocabTranslated}/${report.totalVocab} (${report.vocabPct}%) · Φράσεις ${report.phrasesTranslated}/${report.totalPhrases} (${report.phrasesPct}%) · Προθέματα ${report.prefixesTranslated}/${report.totalPrefixes}`,
                    `Words ${report.vocabTranslated}/${report.totalVocab} (${report.vocabPct}%) · Phrases ${report.phrasesTranslated}/${report.totalPhrases} (${report.phrasesPct}%) · Prefixes ${report.prefixesTranslated}/${report.totalPrefixes}`,
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleExportLanguagePack(descriptor.code)}
                aria-label={t(
                  `Εξαγωγή Language Pack ${descriptor.nativeName}`,
                  `Export Language Pack ${descriptor.nativeName}`,
                )}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-1 text-[11px] font-semibold text-[#6E242B] hover:bg-[#F3ECE0]"
              >
                <Download size={12} />
                {t("Εξαγωγή", "Export")}
              </button>
            </div>
          ))}
        </div>

        {packMsg && (
          <div
            className="ww-pop mt-2.5 text-[12px] leading-snug"
            style={{ color: packMsg.ok ? "#2F5E45" : "#A63428" }}
          >
            {packMsg.text}
          </div>
        )}
      </div>

      <input
        ref={packFileRef}
        type="file"
        accept="application/json,.json"
        onChange={onImportPackFile}
        style={{ display: "none" }}
      />
      <input ref={fileRef} type="file" accept="application/json,.json" onChange={onFile} style={{ display: "none" }} />
      {restoreReview && (
        <ImportReview
          rows={restoreReview}
          onChange={setRestoreReview}
          onCancel={() => setRestoreReview(null)}
          onConfirm={() => {
            try {
              const r = ctx.restoreBackup(restorePayload, restoreReview);
              setRestoreMsg(
                t(
                  `✓ ${r.added} νέες · ${r.updated} συγχωνεύσεις · ${r.skipped || 0} παραλείψεις`,
                  `✓ ${r.added} new · ${r.updated} merged · ${r.skipped || 0} skipped`,
                ),
              );
              setRestoreReview(null);
            } catch (err: any) {
              setRestoreMsg(err?.message || "");
            }
          }}
        />
      )}
      {restoreMsg && (
        <div
          className="ww-pop"
          style={{
            marginTop: 10,
            fontSize: 12.5,
            color: restoreMsg.indexOf("✓") === 0 ? "#2F5E45" : "#A63428",
            lineHeight: 1.5,
          }}
        >
          {restoreMsg}
        </div>
      )}
      <div style={{ fontSize: 11.5, color: "#84776D", marginTop: 8, lineHeight: 1.5 }}>
        {t(
          "Η επαναφορά δεν σβήνει τίποτα: προσθέτει ό,τι λείπει και κρατά την καλύτερη πρόοδο κάθε λέξης.",
          "Restore never deletes anything: it adds missing entries and keeps the best progress for each word.",
        )}
      </div>
    </>
  );
}

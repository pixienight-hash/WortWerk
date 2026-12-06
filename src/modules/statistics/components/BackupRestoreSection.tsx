import { useRef, useState, type ChangeEvent } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppLang } from "@/core/i18n";
import { useAppContext } from "@/core/navigation";
import { MAX_JSON_BYTES, type Word } from "@/core/types";
import { dateStr, now } from "@/core/utils";
import { ImportReview, parseImport, reviewEntries } from "@/modules/vocabulary";
import { vocabularyBackup } from "../services/backup";

export interface BackupRestoreSectionProps {
  vocab: Word[];
  allVocab?: Word[] | undefined;
}

export function BackupRestoreSection({ vocab, allVocab }: BackupRestoreSectionProps) {
  const { t } = useAppLang();
  const ctx = useAppContext();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [restoreMsg, setRestoreMsg] = useState("");
  const [restoreReview, setRestoreReview] = useState<any[] | null>(null);
  const [restorePayload, setRestorePayload] = useState<any>(null);

  function exportBackup(vocabularyOnly = false) {
    const payload =
      vocabularyOnly || !ctx.getBackup ? vocabularyBackup(allVocab || vocab) : ctx.getBackup();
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
        onClick={() => exportBackup(false)}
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
        onClick={() => exportBackup(true)}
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

import { createPortal } from "react-dom";
import { CheckCircle2, Shuffle, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  FavStar,
  Pill,
  auditWordEnglishLocalization,
  exampleTranslation,
  localDay,
  localizeInlineNote,
  useAppContext,
  useAppLang,
  useWordInspector,
  wordEtymology,
  wordFunFact,
  wordMemoryHook,
  wordPrimaryMeanings,
  wordSecondaryMeanings,
  wordTypeLabel,
  wordUsage,
  type Word,
} from "@/core";
import { isAcquired, wordAcquisitionStatus, wordHistorySummary } from "@/modules/mastery-engine";
import { getCategoriesForWord, useB2Categories } from "@/modules/b2-practice";
import { familyMembers, resolveWordFamily } from "@/modules/word-families";

export function WordDetailSheet({
  word,
  onClose,
  onDelete,
  vocab,
  onOpenFamily,
}: {
  word: Word;
  onClose: () => void;
  onDelete?: (word: Word) => void;
  vocab?: Word[];
  onOpenWord?: (word: Word) => void;
  onOpenFamily?: (familyOwner: Word) => void;
}) {
  const ctx = useAppContext();
  const inspector = useWordInspector();
  const b2Cats = useB2Categories();
  const { lang, t } = useAppLang();
  const allV = vocab || ctx.vocab || [];
  const live = allV.find((x) => String(x.id) === String(word.id)) || word;
  const wordB2CategoryIds = new Set(getCategoriesForWord(b2Cats.store, live.id).map((c) => c.id));
  const familyOwner = resolveWordFamily(live, allV);
  const familyCount = familyOwner ? familyMembers(familyOwner).length : 0;
  const hasFamily = familyCount > 1;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const examples = (word.examples || []).filter((x: any) => x && x.de).slice(0, 2);
  const sectionLabel: React.CSSProperties = {
    fontSize: 10.5,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  };
  const primaryMeanings = wordPrimaryMeanings(word, lang).join(" · ");
  const secondaryMeanings = wordSecondaryMeanings(word, lang).join(", ");
  const usageText = wordUsage(word, lang);
  const hookText = wordMemoryHook(word, lang);
  const etymText = wordEtymology(word, lang);
  const factText = wordFunFact(word, lang);
  const enAudit = lang === "en" ? auditWordEnglishLocalization(word) : null;
  const acqState = wordAcquisitionStatus(live);
  const acquired = isAcquired(live);
  const history = wordHistorySummary(live);
  const lastReviewedLabel = history.lastReviewed ? localDay(history.lastReviewed) : "—";

  const handleOpenFamily = () => {
    if (!familyOwner) return;
    if (onOpenFamily) {
      onOpenFamily(familyOwner);
    } else {
      inspector.openWordFamily(familyOwner);
    }
  };

  const sheet = (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(10,12,16,0.6)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        zIndex: 100,
        textAlign: "left",
        fontFamily: "'Inter', -apple-system, sans-serif",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ww-tag-card ww-pop"
        style={{
          width: "100%",
          maxHeight: "78vh",
          overflowY: "auto",
          borderRadius: "20px 20px 0 0",
          padding: "22px 22px 30px",
          background: "#FFFFFF",
          color: "#211F1C",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Pill color="#8A5B1A" bg="rgba(203,145,70,0.18)">
                {word.cefr ? word.cefr + " · " : ""}
                {wordTypeLabel(word.type, lang)}
              </Pill>
              {acqState === "retained" && (
                <Pill color="#2B6E47" bg="rgba(43,110,71,0.14)">
                  {t("Mastered · Διατηρημένη", "Mastered · Retained")}
                </Pill>
              )}
              {acqState === "mastered" && (
                <Pill color="#2B6E47" bg="rgba(43,110,71,0.14)">
                  {t("Mastered", "Mastered")}
                </Pill>
              )}
              {acqState === "acquired" && (
                <Pill color="#246E62" bg="rgba(36,110,98,0.14)">
                  {t("Acquired (εκτός Mastered)", "Acquired (not Mastered)")}
                </Pill>
              )}
              {acqState === "previously_known" && (
                <Pill color="#5A4999" bg="rgba(90,73,153,0.14)">
                  {t("Known · Γνωρίζω ήδη", "Known · Already know")}
                </Pill>
              )}
              {live.queued && <Pill>{t("σε αναμονή", "queued")}</Pill>}
            </div>
            <div
              className="ww-display"
              style={{ fontSize: 26, fontWeight: 600, marginTop: 8, color: "#211F1C" }}
            >
              {word.word}
            </div>
            {word.plural && (
              <div style={{ fontSize: 12.5, color: "#57524A" }}>Plural: {word.plural}</div>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            <FavStar
              word={word}
              size={16}
              style={{
                background: "rgba(203,145,70,0.10)",
                border: "1px solid #E8D6B0",
                borderRadius: "50%",
                width: 30,
                height: 30,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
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
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div style={{ marginTop: 16, fontSize: 16, fontWeight: 600, color: "#211F1C" }}>
          {primaryMeanings}
        </div>
        {secondaryMeanings && (
          <div style={{ fontSize: 13, color: "#57524A" }}>{secondaryMeanings}</div>
        )}

        {live.lite && (
          <div
            style={{
              marginTop: 14,
              fontSize: 12.5,
              color: "#57524A",
              background: "#F5F0E6",
              padding: 12,
              borderRadius: 10,
              lineHeight: 1.5,
            }}
          >
            {t(
              "Βασική καταχώριση (μόνο μετάφραση). Στείλε μου τη λέξη για πλήρη ανάλυση — ετυμολογία, παραδείγματα, συνώνυμα.",
              "Basic entry (translation only). Enrich this word to add etymology, examples, and synonyms.",
            )}
          </div>
        )}

        {usageText && (
          <div
            style={{
              marginTop: 14,
              fontSize: 12.5,
              color: "#3D3933",
              lineHeight: 1.5,
              background: "#F5F0E6",
              padding: 12,
              borderRadius: 10,
            }}
          >
            {usageText}
          </div>
        )}

        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        {examples.map((ex: any, i: number) => (
          <div
            key={i}
            style={{ marginTop: 14, fontSize: 13.5, lineHeight: 1.6, color: "#211F1C" }}
          >
            „{ex.de}“
            <div style={{ color: "#57524A", fontSize: 12.5 }}>
              {exampleTranslation(ex, lang)}
            </div>
          </div>
        ))}

        {((word.synonyms || []).length > 0 || (word.antonyms || []).length > 0) && (
          <div style={{ marginTop: 14, display: "flex", gap: 20, flexWrap: "wrap" }}>
            {(word.synonyms || []).length > 0 && (
              <div>
                <div style={{ ...sectionLabel, color: "#5E584F" }}>
                  ≈ {t("Synonyme", "Synonyms")}
                </div>
                <div style={{ fontSize: 13, color: "#211F1C" }}>
                  {word.synonyms.map((s: string) => localizeInlineNote(s, lang)).join(", ")}
                </div>
              </div>
            )}
            {(word.antonyms || []).length > 0 && (
              <div>
                <div style={{ ...sectionLabel, color: "#5E584F" }}>
                  ↔ {t("Antonyme", "Antonyms")}
                </div>
                <div style={{ fontSize: 13, color: "#211F1C" }}>
                  {word.antonyms.map((a: string) => localizeInlineNote(a, lang)).join(", ")}
                </div>
              </div>
            )}
          </div>
        )}

        {hookText && (
          <div style={{ marginTop: 14, fontSize: 13, color: "#7A5114", fontStyle: "italic" }}>
            💡 {hookText}
          </div>
        )}

        {etymText && (
          <div
            style={{
              marginTop: 14,
              fontSize: 12.5,
              color: "#3D3933",
              lineHeight: 1.5,
              background: "#F5F0E6",
              padding: 12,
              borderRadius: 10,
            }}
          >
            <div style={{ ...sectionLabel, color: "#5E584F" }}>
              📜 {t("Herkunft & Geschichte", "Origin & Etymology")}
            </div>
            {etymText}
          </div>
        )}

        {factText && (
          <div
            style={{
              marginTop: 14,
              fontSize: 12.5,
              color: "#211F1C",
              lineHeight: 1.5,
              background: "rgba(203,145,70,0.12)",
              border: "1px solid #DFC592",
              padding: 12,
              borderRadius: 10,
            }}
          >
            <div style={{ ...sectionLabel, color: "#8A5B1A" }}>
              🌟 {t("Wissenswertes", "Good to know")}
            </div>
            {factText}
          </div>
        )}

        {enAudit?.hasMissingTranslations && (
          <div
            data-testid="detail-missing-en-notice"
            style={{
              marginTop: 14,
              fontSize: 12,
              color: "#57524A",
              background: "#FAF7F0",
              border: "1px solid #E5DBC8",
              padding: "10px 12px",
              borderRadius: 10,
              fontStyle: "italic",
            }}
          >
            English translation unavailable for some fields ({enAudit.missingFields.length}).
          </div>
        )}

        {hasFamily && (
          <Button variant="outline" className="mt-4 w-full gap-2" onClick={handleOpenFamily}>
            <Shuffle size={14} /> {t("Οικογένεια λέξεων", "Word family")} ({familyCount})
          </Button>
        )}

        <div
          aria-label={t("Ιστορικό και αξιολόγηση λέξης", "Word history and evaluation")}
          style={{
            marginTop: 14,
            fontSize: 12,
            color: "#4A453D",
            background: "#FAF7F0",
            border: "1px solid #ECE4D3",
            padding: "10px 12px",
            borderRadius: 10,
            lineHeight: 1.55,
          }}
        >
          <div>
            <strong>{t("Επαναλήψεις:", "Attempts:")}</strong> {history.totalAttempts} ·{" "}
            <strong>{t("Σωστές:", "Correct:")}</strong> {history.correctAnswers}
            {history.scoredAttempts > 0 ? `/${history.scoredAttempts}` : ""} ·{" "}
            <strong>{t("Τελευταία:", "Last:")}</strong> {lastReviewedLabel}
          </div>
          <div style={{ color: "#5E584F", marginTop: 2 }}>
            {t(
              `Συναντήσεις: ${history.distinctEncounters} · Ενεργά συμφραζόμενα: ${history.activeContexts}/4 · Επιτυχημένες χρήσεις: ${history.successfulUses}/4`,
              `Encounters: ${history.distinctEncounters} · Active contexts: ${history.activeContexts}/4 · Successful uses: ${history.successfulUses}/4`,
            )}
          </div>
        </div>

        {ctx.toggleAcquired && acqState !== "mastered" && acqState !== "retained" && (
          <button
            type="button"
            onClick={() => ctx.toggleAcquired?.(String(live.id))}
            style={{
              marginTop: 12,
              width: "100%",
              padding: "10px 12px",
              borderRadius: 12,
              background: acquired ? "rgba(36,110,98,0.14)" : "#F5F0E6",
              border: `1px solid ${acquired ? "#4FA091" : "#E5DBC8"}`,
              color: acquired ? "#246E62" : "#4A453D",
              fontWeight: 600,
              fontSize: 12.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              cursor: "pointer",
            }}
          >
            <CheckCircle2 size={14} />
            {acquired
              ? t("Καταχωρημένη ως Acquired (αφαίρεση)", "Marked as Acquired (remove)")
              : t(
                  "Γνωρίζω ήδη αυτή τη λέξη → Acquired",
                  "I already know this word → Acquired",
                )}
          </button>
        )}

        {b2Cats.categories.length > 0 && (
          <div
            aria-label={t("Κατηγορίες B2 λέξης", "Word B2 categories")}
            style={{
              marginTop: 14,
              padding: "10px 12px",
              borderRadius: 10,
              background: "#F5FAF8",
              border: "1px solid #DCEAE6",
            }}
          >
            <div style={{ ...sectionLabel, color: "#246E62", marginBottom: 6 }}>
              {t("Κατηγορίες B2 (πολλαπλή επιλογή)", "B2 Categories (multi-select)")}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {b2Cats.categories.map((cat) => {
                const inCat = wordB2CategoryIds.has(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={inCat}
                    onClick={() => {
                      if (inCat) {
                        b2Cats.removeWordFromCategory(cat.id, live.id);
                      } else {
                        b2Cats.assignWordsToCategory(cat.id, [live.id]);
                      }
                    }}
                    style={{
                      padding: "5px 10px",
                      borderRadius: 8,
                      fontSize: 11.5,
                      fontWeight: 600,
                      border: `1px solid ${inCat ? "#246E62" : "#D9D0BE"}`,
                      background: inCat ? "#246E62" : "#FFFFFF",
                      color: inCat ? "#FFFFFF" : "#4A453D",
                      cursor: "pointer",
                    }}
                  >
                    {inCat ? "✓ " : "+ "}
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 16 }}>
          {(word.tags || []).map((tag: string, i: number) => (
            <Pill key={i}>{tag}</Pill>
          ))}
        </div>

        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(word)}
            style={{
              marginTop: 20,
              width: "100%",
              padding: "12px 0",
              borderRadius: 12,
              background: "rgba(184,59,46,0.10)",
              border: "1px solid #E5B4AC",
              color: "#B83B2E",
              fontWeight: 600,
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            <Trash2 size={14} /> {t("Wort löschen", "Delete word")}
          </button>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(sheet, document.body) : sheet;
}

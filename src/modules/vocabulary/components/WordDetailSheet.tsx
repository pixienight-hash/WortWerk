import { createPortal } from "react-dom";
import { CheckCircle2, Shuffle, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  EtymologyText,
  FavStar,
  GermanWordSplit,
  MeaningHierarchy,
  Pill,
  auditWordEnglishLocalization,
  localDay,
  useAppContext,
  useAppLang,
  useWordInspector,
  wordEtymology,
  wordExampleTranslation,
  wordFunFact,
  wordMemoryHook,
  wordPrimaryMeanings,
  wordSecondaryMeanings,
  wordSynonymOrAntonymText,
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
  const primaryMeaningsList = wordPrimaryMeanings(word, lang);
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
        background: "rgba(20, 15, 13, 0.62)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        zIndex: 100,
        textAlign: "left",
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
          borderTop: "2px solid rgba(110, 36, 43, 0.78)",
          padding: "22px 22px 30px",
          background: "#FCF9F2",
          color: "#211B18",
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
              <Pill color="#9A6B2F" bg="rgba(154, 107, 47, 0.14)">
                {word.cefr ? word.cefr + " · " : ""}
                {wordTypeLabel(word.type, lang)}
              </Pill>
              {acqState === "retained" && (
                <Pill color="#2F5E45" bg="rgba(47, 94, 69, 0.14)">
                  {t("Master · Διατηρημένη", "Master · Retained")}
                </Pill>
              )}
              {acqState === "mastered" && (
                <Pill color="#2F5E45" bg="rgba(47, 94, 69, 0.14)">
                  Master
                </Pill>
              )}
              {(acqState === "acquired" || acqState === "previously_known") && (
                <Pill color="#6E242B" bg="rgba(110, 36, 43, 0.12)">
                  {t("Master · Γνωστή", "Master · Known")}
                </Pill>
              )}
              {acqState === "recognized" && (
                <Pill color="#784A10" bg="rgba(184, 147, 82, 0.18)">
                  {t("Αναγνωρίσιμη", "Recognizable")}
                </Pill>
              )}
              {live.queued && <Pill>{t("σε αναμονή", "queued")}</Pill>}
            </div>
            <div
              className="ww-display"
              style={{ fontSize: 26, fontWeight: 600, marginTop: 8, color: "#211B18" }}
            >
              <GermanWordSplit word={word.word} stem={word.stem} />
            </div>
            {word.plural && (
              <div style={{ fontSize: 12.5, color: "#5C5149" }}>Plural: {word.plural}</div>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            <FavStar
              word={word}
              size={16}
              style={{
                background: "rgba(154, 107, 47, 0.12)",
                border: "1px solid #DFC592",
                borderRadius: "50%",
                width: 34,
                height: 34,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            />
            <button
              type="button"
              aria-label={t("Κλείσιμο", "Close")}
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="ww-icon-btn h-[34px] w-[34px]"
            >
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        </div>

        <div style={{ marginTop: 16, fontSize: 17, fontWeight: 700, color: "#211B18", lineHeight: 1.4 }}>
          <MeaningHierarchy
            meanings={primaryMeaningsList}
            primaryStyle={{ fontWeight: 700, fontSize: 17, color: "#211B18" }}
            secondaryStyle={{ fontSize: 13.5, fontWeight: 400, color: "#5C5149" }}
          />
        </div>
        {secondaryMeanings && (
          <div style={{ fontSize: 13, color: "#5C5149" }}>{secondaryMeanings}</div>
        )}

        {live.lite && (
          <div
            style={{
              marginTop: 14,
              fontSize: 12.5,
              color: "#5C5149",
              background: "#F3ECE0",
              border: "1px solid #E3DAC8",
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
              color: "#3D3530",
              lineHeight: 1.5,
              background: "#F3ECE0",
              border: "1px solid #E3DAC8",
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
            style={{
              marginTop: 14,
              fontSize: 13.5,
              lineHeight: 1.6,
              color: "#211B18",
              textAlign: "center",
            }}
          >
            „{ex.de}“
            <div style={{ color: "#5C5149", fontSize: 12.5 }}>
              {wordExampleTranslation(word, i, ex, lang)}
            </div>
          </div>
        ))}

        {((word.synonyms || []).length > 0 || (word.antonyms || []).length > 0) && (
          <div style={{ marginTop: 14, display: "flex", gap: 20, flexWrap: "wrap" }}>
            {(word.synonyms || []).length > 0 && (
              <div>
                <div style={{ ...sectionLabel, color: "#84776D" }}>
                  ≈ {t("Synonyme", "Synonyms")}
                </div>
                <div style={{ fontSize: 13, color: "#211B18" }}>
                  {word.synonyms
                    .map((s: string, idx: number) =>
                      wordSynonymOrAntonymText(word, s, idx, "synonyms", lang),
                    )
                    .join(", ")}
                </div>
              </div>
            )}
            {(word.antonyms || []).length > 0 && (
              <div>
                <div style={{ ...sectionLabel, color: "#84776D" }}>
                  ↔ {t("Antonyme", "Antonyms")}
                </div>
                <div style={{ fontSize: 13, color: "#211B18" }}>
                  {word.antonyms
                    .map((a: string, idx: number) =>
                      wordSynonymOrAntonymText(word, a, idx, "antonyms", lang),
                    )
                    .join(", ")}
                </div>
              </div>
            )}
          </div>
        )}

        {hookText && (
          <div style={{ marginTop: 14, fontSize: 13, color: "#784A10", fontStyle: "italic" }}>
            {hookText}
          </div>
        )}

        {etymText && (
          <div
            style={{
              marginTop: 14,
              fontSize: 12.5,
              color: "#3D3530",
              lineHeight: 1.5,
              background: "#F3ECE0",
              border: "1px solid #E3DAC8",
              padding: 12,
              borderRadius: 10,
            }}
          >
            <div style={{ ...sectionLabel, color: "#7A5D3A" }}>
              {t("Herkunft & Geschichte", "Origin & Etymology")}
            </div>
            <EtymologyText text={etymText} tone="light" />
          </div>
        )}

        {factText && (
          <div
            style={{
              marginTop: 14,
              fontSize: 12.5,
              color: "#211B18",
              lineHeight: 1.5,
              background: "rgba(154, 107, 47, 0.10)",
              border: "1px solid #DFC592",
              padding: 12,
              borderRadius: 10,
            }}
          >
            <div style={{ ...sectionLabel, color: "#784A10" }}>
              {t("Wissenswertes", "Good to know")}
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
              color: "#5C5149",
              background: "#F7F2E7",
              border: "1px solid #E3DAC8",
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
            color: "#3D3530",
            background: "#F7F2E7",
            border: "1px solid #E3DAC8",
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
          <div style={{ color: "#5C5149", marginTop: 2 }}>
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
              background: acquired ? "rgba(47, 94, 69, 0.12)" : "#F3ECE0",
              border: `1px solid ${acquired ? "#2F5E45" : "#DDD3C1"}`,
              color: acquired ? "#2F5E45" : "#211B18",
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
              background: "#F3ECE0",
              border: "1px solid #DDD3C1",
            }}
          >
            <div style={{ ...sectionLabel, color: "#6E242B", marginBottom: 6 }}>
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
                      border: `1px solid ${inCat ? "#6E242B" : "#DDD3C1"}`,
                      background: inCat ? "#6E242B" : "#FCF9F2",
                      color: inCat ? "#FAF5EB" : "#3D3530",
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
              background: "rgba(166, 52, 40, 0.10)",
              border: "1px solid #DFABA4",
              color: "#A63428",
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

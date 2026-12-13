import { createPortal } from "react-dom";
import { CheckCircle2, ChevronRight, Trash2, X } from "lucide-react";
import {
  EtymologyText,
  FavStar,
  GermanWordSplit,
  MeaningHierarchy,
  Pill,
  auditWordEnglishLocalization,
  getUiString,
  localDay,
  normalizedWord,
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
import {
  familyIndexedGroups,
  familyMembers,
  resolveDisplayWordFamily,
  resolveFamilyMemberMeanings,
  type FamilyIndexedItem,
} from "@/modules/word-families";

export function WordDetailSheet({
  word,
  onClose,
  onDelete,
  vocab,
  onOpenWord,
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
  const { lang, t } = useAppLang();
  const allV = vocab || ctx.vocab || [];
  const live = allV.find((x) => String(x.id) === String(word.id)) || word;
  const familyOwner = resolveDisplayWordFamily(live, allV);
  const indexedFamily = familyOwner ? familyIndexedGroups(familyOwner) : null;
  const familyCount = familyOwner ? familyMembers(familyOwner).length : 0;
  const hasFamily = Boolean(familyOwner && familyCount > 0);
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

  const handleOpenLinkedWord = (target: Word) => {
    if (onOpenWord) {
      onOpenWord(target);
    } else {
      inspector.openWordDetail(target);
    }
  };

  const renderFamilyGroup = (
    entries: FamilyIndexedItem[],
    labelEl: string,
    labelEn: string,
    accentColor: string,
    showHeading = true,
  ) => {
    if (!familyOwner || entries.length === 0) return null;
    const currentKey = normalizedWord(live.word);
    return (
      <div style={{ marginTop: showHeading ? 10 : 6 }}>
        {showHeading && (
          <div
            className="ww-mono"
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: 0.6,
              color: accentColor,
              marginBottom: 6,
            }}
          >
            {t(labelEl, labelEn)}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {entries.map(({ item, group, index }, idx) => {
            const { linkedWord, meanings } = resolveFamilyMemberMeanings(
              familyOwner,
              item,
              lang,
              allV,
              group,
              index,
            );
            const canNavigate = Boolean(
              linkedWord && normalizedWord(linkedWord.word) !== currentKey,
            );
            const RowTag = canNavigate ? "button" : "div";
            return (
              <RowTag
                key={`${group}-${index}-${idx}`}
                type={canNavigate ? "button" : undefined}
                aria-label={canNavigate ? item.word : undefined}
                onClick={canNavigate && linkedWord ? () => handleOpenLinkedWord(linkedWord) : undefined}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                  width: "100%",
                  textAlign: "left",
                  background: "#FCF9F2",
                  border: "1px solid #E3DAC8",
                  borderRadius: 8,
                  padding: "8px 10px",
                  cursor: canNavigate ? "pointer" : "default",
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span className="ww-display" style={{ fontSize: 14.5, fontWeight: 600, color: "#211B18" }}>
                      <GermanWordSplit
                        word={item.word}
                        prefix={item.prefix}
                        stem={familyOwner.stem}
                      />
                    </span>
                    {item.prefix && item.prefix !== "-" && (
                      <Pill color="#6E242B" bg="rgba(110, 36, 43, 0.10)">
                        {item.prefix}
                      </Pill>
                    )}
                    {item.separable && (
                      <Pill color="#2A4B6C" bg="rgba(42, 75, 108, 0.11)">
                        {getUiString(
                          "families.separable",
                          lang,
                          undefined,
                          lang === "el" ? "trennbar" : "separable",
                        )}
                      </Pill>
                    )}
                  </div>
                  {meanings.length > 0 && (
                    <div style={{ fontSize: 12.5, color: "#5C5149", marginTop: 2, lineHeight: 1.4 }}>
                      <MeaningHierarchy
                        meanings={meanings}
                        primaryStyle={{ fontWeight: 600, fontSize: 12.5, color: "#3D3530" }}
                        secondaryStyle={{ fontSize: 12, fontWeight: 400, color: "#5C5149" }}
                        maxSecondary={2}
                      />
                    </div>
                  )}
                </div>
                {canNavigate && (
                  <ChevronRight size={15} color="#84776D" style={{ flexShrink: 0 }} aria-hidden="true" />
                )}
              </RowTag>
            );
          })}
        </div>
      </div>
    );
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

        {hasFamily && familyOwner && indexedFamily && (
          <div
            data-testid="word-detail-family"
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
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
              <div style={{ ...sectionLabel, color: "#6E242B", marginBottom: 2 }}>
                {t("Οικογένεια λέξεων", "Word family")} ({familyCount})
              </div>
              {familyOwner.stem && (
                <div style={{ fontSize: 11.5, color: "#7A5D3A", fontWeight: 600 }}>
                  {t("Stamm:", "Stem:")} {familyOwner.stem}
                </div>
              )}
            </div>
            {renderFamilyGroup(indexedFamily.verbs, "Ρήματα", "Verbs", "#6E242B", true)}
            {renderFamilyGroup(indexedFamily.nouns, "Ουσιαστικά", "Nouns", "#9A6B2F", true)}
            {renderFamilyGroup(indexedFamily.adjectives, "Επίθετα", "Adjectives", "#2F5E45", true)}
            {renderFamilyGroup(indexedFamily.prefixFamily, "Οικογένεια λέξεων", "Word family", "#6E242B", false)}
          </div>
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
            aria-pressed={acquired}
            onClick={() => ctx.toggleAcquired?.(String(live.id))}
            className={
              acquired
                ? "mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl border border-[#2F5E45]/55 bg-gradient-to-b from-[#EDF5F0] to-[#DFEDE4] px-4 py-3 text-[13px] font-semibold text-[#1E4B37] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_6px_rgba(47,94,69,0.12)] transition-all duration-150 hover:border-[#2F5E45] hover:shadow-[0_3px_10px_rgba(47,94,69,0.18)] active:scale-[0.99]"
                : "mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl border border-[#C8A464]/75 bg-gradient-to-b from-[#FAF0D8] to-[#EFE0BC] px-4 py-3 text-[13px] font-semibold text-[#5E380B] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_6px_rgba(120,74,16,0.12)] transition-all duration-150 hover:border-[#9A6B2F] hover:from-[#FCF5E3] hover:to-[#F3E5C5] hover:shadow-[0_3px_10px_rgba(120,74,16,0.18)] active:scale-[0.99]"
            }
          >
            <CheckCircle2
              size={16}
              strokeWidth={2.2}
              className={acquired ? "text-[#2F5E45]" : "text-[#784A10]"}
              aria-hidden="true"
            />
            <span>
              {acquired
                ? t("Γνωστή λέξη · Αφαίρεση", "Known word · Remove")
                : t("Γνωρίζω τη λέξη", "I know this word")}
            </span>
          </button>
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

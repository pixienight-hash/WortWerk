import { useAppLang, wordPrimaryMeanings } from "@/core/i18n";
import { Pill } from "@/core/ui";
import type { Word } from "@/core/types";
import type { VocabSessionResult } from "../model/types";
import { nearReasonText } from "../services/grading";

export interface RoundResultProps {
  result: VocabSessionResult;
  onDone: () => void;
  onRetryMissed?: (missedWords: Word[]) => void;
}

export function RoundResult({ result, onDone, onRetryMissed }: RoundResultProps) {
  const { lang, t } = useAppLang();
  const pct = result.total ? Math.round((result.correct / result.total) * 100) : 0;
  const msg = !result.total
    ? t("Κάρτες εξασκήθηκαν — χωρίς βαθμολογία", "Flashcards reviewed — ungraded")
    : pct >= 90
      ? t("Ausgezeichnet! 🎉", "Excellent! 🎉")
      : pct >= 70
        ? t("Stark gemacht! 💪", "Great job! 💪")
        : pct >= 40
          ? t("Gut dabei — weiter so!", "Good progress — keep going!")
          : t("Übung macht die Meisterin!", "Practice makes perfect!");
  const outcomes = result.outcomes || [];
  const exactCount = outcomes.filter((o) => o.status === "exact").length;
  const nearCount = outcomes.filter((o) => o.status === "near" || o.status === "hinted").length;
  const wrongItems = outcomes.filter((o) => o.status === "wrong" || o.status === "article");
  const reviewItems = outcomes.filter((o) => o.status !== "exact");
  const retryWords = Array.from(new Map(wrongItems.map((o) => [o.word.id, o.word])).values());

  return (
    <div
      className="ww-pop"
      style={{
        padding: "32px 20px 30px",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 14,
      }}
    >
      <div
        style={{
          width: 88,
          height: 88,
          borderRadius: "50%",
          border: `4px solid ${!result.total ? "#4FA091" : pct >= 80 ? "#6FA96B" : pct >= 50 ? "#CB9146" : "#E0584A"}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <span className="ww-display" style={{ fontSize: 26, fontWeight: 700 }}>
          {result.total ? `${pct}%` : result.exposures || 0}
        </span>
      </div>
      <div className="ww-display" style={{ fontSize: 20, fontWeight: 600 }}>
        {msg}
      </div>
      <div style={{ fontSize: 13, color: "#8B8680" }}>
        {result.total > 0
          ? t(`${result.correct} von ${result.total} richtig`, `${result.correct} of ${result.total} correct`)
          : t(`${result.exposures || 0} κάρτες ανασκόπησης`, `${result.exposures || 0} flashcards reviewed`)}
        {result.total > 0 && result.exposures > 0
          ? t(` · +${result.exposures} κάρτες`, ` · +${result.exposures} cards`)
          : ""}
      </div>
      {outcomes.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <Pill color="#3F8C5F" bg="rgba(111,169,107,0.14)">
            ✓ {exactCount} {t("ακριβή", "exact")}
          </Pill>
          {nearCount > 0 && (
            <Pill color="#B07A2A" bg="rgba(203,145,70,0.14)">
              ~ {nearCount} {t("σχεδόν", "almost")}
            </Pill>
          )}
          {wrongItems.length > 0 && (
            <Pill color="#E0584A" bg="rgba(224,88,74,0.14)">
              ✕ {wrongItems.length} {t("λάθη", "wrong")}
            </Pill>
          )}
        </div>
      )}
      {reviewItems.length > 0 && (
        <div className="ww-tag-card" style={{ width: "100%", maxWidth: 340, padding: "14px 16px", textAlign: "left" }}>
          <div style={{ fontSize: 11.5, color: "#A79F8E", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
            {t("Για προσοχή / επανάληψη", "Needs attention / review")}
          </div>
          {reviewItems.map((o, i) => {
            const label =
              o.status === "article"
                ? t("λάθος άρθρο", "wrong article")
                : o.status === "near"
                  ? nearReasonText(o.reason, null, lang) || t("ορθογραφία", "spelling")
                  : o.status === "hinted"
                    ? t("με υπόδειξη", "with hint")
                    : t("λάθος", "wrong");
            const color = o.status === "wrong" || o.status === "article" ? "#E0584A" : "#B07A2A";
            return (
              <div
                key={`${o.word.id}-${i}`}
                style={{
                  fontSize: 13.5,
                  padding: "6px 0",
                  borderBottom: i < reviewItems.length - 1 ? "1px solid #ECE4D3" : "none",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <strong>{o.word.word}</strong>
                  <span style={{ fontSize: 11, color, fontWeight: 600 }}>{label}</span>
                </div>
                <div style={{ fontSize: 12, color: "#8B8680" }}>{wordPrimaryMeanings(o.word, lang).join(", ")}</div>
              </div>
            );
          })}
        </div>
      )}
      {retryWords.length > 0 && onRetryMissed && (
        <button
          type="button"
          onClick={() => onRetryMissed(retryWords)}
          style={{
            width: "100%",
            maxWidth: 340,
            padding: "13px 20px",
            borderRadius: 999,
            background: "rgba(224,88,74,0.12)",
            border: "1px solid #F0C9C2",
            color: "#E0584A",
            fontWeight: 700,
            fontSize: 13.5,
          }}
        >
          {t(`Επανάληψη λαθών (${retryWords.length})`, `Retry mistakes (${retryWords.length})`)}
        </button>
      )}
      <button
        type="button"
        onClick={onDone}
        style={{
          marginTop: 2,
          padding: "13px 34px",
          borderRadius: 999,
          background: "#CB9146",
          border: "none",
          color: "#211F1C",
          fontWeight: 700,
          fontSize: 14,
        }}
      >
        {t("Weiter", "Continue")}
      </button>
    </div>
  );
}

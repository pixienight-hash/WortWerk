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
  const flashGood = result.exposuresGood ?? 0;
  const pct = result.total
    ? Math.round((result.correct / result.total) * 100)
    : result.exposures > 0
      ? Math.round((flashGood / result.exposures) * 100)
      : 0;
  const earnedXp = (result.correct + flashGood) * 10;
  const msg = !result.total
    ? t("Κάρτες εξασκήθηκαν!", "Flashcards completed!")
    : pct >= 90
      ? t("Ausgezeichnet!", "Excellent!")
      : pct >= 70
        ? t("Stark gemacht!", "Great job!")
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
          border: `4px solid ${!result.total ? "#6E242B" : pct >= 80 ? "#2F5E45" : pct >= 50 ? "#9A6B2F" : "#A63428"}`,
          background: "#FCF9F2",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <span className="ww-display" style={{ fontSize: 26, fontWeight: 700, color: "#211B18" }}>
          {result.total ? `${pct}%` : result.exposures || 0}
        </span>
      </div>
      <div className="ww-display" style={{ fontSize: 20, fontWeight: 600, color: "#211B18" }}>
        {msg}
      </div>
      <div style={{ fontSize: 13, color: "#5C5149" }}>
        {result.total > 0
          ? t(`${result.correct} von ${result.total} richtig`, `${result.correct} of ${result.total} correct`)
          : t(`${flashGood} / ${result.exposures || 0} Gut/Super`, `${flashGood} / ${result.exposures || 0} Gut/Super`)}
        {result.total > 0 && result.exposures > 0
          ? t(` · +${result.exposures} κάρτες`, ` · +${result.exposures} cards`)
          : ""}
        {earnedXp > 0 ? ` · +${earnedXp} XP` : ""}
      </div>
      {outcomes.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <Pill color="#2F5E45" bg="rgba(47,94,69,0.12)">
            ✓ {exactCount} {t("ακριβή", "exact")}
          </Pill>
          {nearCount > 0 && (
            <Pill color="#9A6B2F" bg="rgba(154,107,47,0.14)">
              ~ {nearCount} {t("σχεδόν", "almost")}
            </Pill>
          )}
          {wrongItems.length > 0 && (
            <Pill color="#A63428" bg="rgba(166,52,40,0.12)">
              ✕ {wrongItems.length} {t("λάθη", "wrong")}
            </Pill>
          )}
        </div>
      )}
      {reviewItems.length > 0 && (
        <div className="ww-tag-card" style={{ width: "100%", maxWidth: 340, padding: "14px 16px", textAlign: "left" }}>
          <div style={{ fontSize: 11.5, color: "#84776D", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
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
            const color = o.status === "wrong" || o.status === "article" ? "#A63428" : "#9A6B2F";
            return (
              <div
                key={`${o.word.id}-${i}`}
                style={{
                  fontSize: 13.5,
                  padding: "6px 0",
                  borderBottom: i < reviewItems.length - 1 ? "1px solid #EAE2D3" : "none",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <strong style={{ color: "#211B18" }}>{o.word.word}</strong>
                  <span style={{ fontSize: 11, color, fontWeight: 600 }}>{label}</span>
                </div>
                <div style={{ fontSize: 12, color: "#5C5149" }}>{wordPrimaryMeanings(o.word, lang).join(", ")}</div>
              </div>
            );
          })}
        </div>
      )}
      {retryWords.length > 0 && onRetryMissed && (
        <button
          type="button"
          onClick={() => onRetryMissed(retryWords)}
          className="w-full max-w-[340px] rounded-xl border border-[#A63428]/35 bg-[#A63428]/10 px-5 py-3 text-[13.5px] font-bold text-[#A63428] transition-colors hover:bg-[#A63428]/15"
        >
          {t(`Επανάληψη λαθών (${retryWords.length})`, `Retry mistakes (${retryWords.length})`)}
        </button>
      )}
      <button
        type="button"
        onClick={onDone}
        className="ww-btn-primary mt-0.5 w-full max-w-[340px] px-8 py-3.5 text-[14px] font-bold"
      >
        {t("Weiter", "Continue")}
      </button>
    </div>
  );
}

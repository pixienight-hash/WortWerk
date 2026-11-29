import { useRef, useState } from "react";
import { typeLabel, useAppLang } from "@/core/i18n";
import { Pill } from "@/core/ui";
import { now } from "@/core/utils";
import type { OnAnswerFn, PracticeQuestionItem } from "../../model/types";
import { InfoButton } from "./InfoButton";
import { WordCardBack } from "./WordCardBack";

type FlashcardRating = "Nochmal" | "Gut" | "Super";

export interface FlashcardQProps {
  item: PracticeQuestionItem;
  onAnswer?: OnAnswerFn;
  onRecord?: OnAnswerFn;
  onNext?: () => void;
}

export function FlashcardQ({ item, onAnswer, onRecord, onNext }: FlashcardQProps) {
  const { lang, t } = useAppLang();
  const [flipped, setFlipped] = useState(false);
  const questionStart = useRef(now());
  const recordedRef = useRef(false);
  const advancedRef = useRef(false);
  const w = item.word;

  function buildPayload(choice: FlashcardRating) {
    const ok = choice !== "Nochmal";
    const boost = choice === "Super" ? 2 : 1;
    return {
      ok,
      boost,
      info: {
        mode: "flashcard" as const,
        selfRating: choice,
        prompt: w.word,
        answer: choice,
        responseTime: now() - questionStart.current,
      },
    };
  }

  function selectRating(choice: FlashcardRating) {
    if (recordedRef.current || advancedRef.current) return;
    recordedRef.current = true;
    advancedRef.current = true;
    const p = buildPayload(choice);
    if (onRecord) onRecord(p.ok, p.boost, p.info);
    else onAnswer?.(p.ok, p.boost, p.info);
    onNext?.();
  }

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      <div
        onClick={() => setFlipped((f) => !f)}
        className="ww-tag-card ww-pop"
        style={{
          width: "100%",
          maxWidth: 340,
          minHeight: 260,
          padding: "28px 22px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          textAlign: "center",
          cursor: "pointer",
          background: flipped ? "#211F1C" : "#FFFFFF",
          color: flipped ? "#F5F0E6" : "#211F1C",
        }}
      >
        <div className="ww-tag-hole" style={{ background: flipped ? "#211F1C" : "#F5F0E6" }} />
        <InfoButton
          word={w}
          onHelp={() => {
            if (!flipped) item.helpUsed = true;
          }}
        />
        {!flipped ? (
          <div key="front" className="ww-flip" style={{ width: "100%" }}>
            <Pill color="#8A5B1A" bg="rgba(203,145,70,0.18)">
              {w.cefr ? `${w.cefr} · ` : ""}
              {typeLabel(w.type, lang)}
            </Pill>
            <div className="ww-display" style={{ fontSize: 32, fontWeight: 600, marginTop: 14, color: "#211F1C" }}>
              {w.word}
            </div>
            <div style={{ fontSize: 12.5, color: "#5E584F", marginTop: 10 }}>
              {t("Πάτησε για αναστροφή κάρτας", "Tap to flip card")}
            </div>
          </div>
        ) : (
          <WordCardBack
            word={w}
            flipHint={t("Πάτησε την κάρτα για αναστροφή", "Tap card to flip")}
          />
        )}
      </div>

      {flipped && (
        <div className="ww-pop" style={{ display: "flex", gap: 8, width: "100%", maxWidth: 340 }}>
          <button
            type="button"
            onClick={() => selectRating("Nochmal")}
            style={{
              flex: 1,
              padding: "10px 4px",
              borderRadius: 12,
              border: "1px solid #E5B4AC",
              background: "rgba(184,59,46,0.10)",
              color: "#B83B2E",
              fontWeight: 600,
              fontSize: 13,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
              cursor: "pointer",
            }}
          >
            <span>Nochmal</span>
            <span style={{ fontSize: 11, fontWeight: 500 }}>{t("Ξανά σύντομα", "Again soon")}</span>
          </button>
          <button
            type="button"
            onClick={() => selectRating("Gut")}
            style={{
              flex: 1,
              padding: "10px 4px",
              borderRadius: 12,
              border: "1px solid #B5D4B8",
              background: "rgba(43,110,71,0.11)",
              color: "#2B6E47",
              fontWeight: 600,
              fontSize: 13,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
              cursor: "pointer",
            }}
          >
            <span>Gut</span>
            <span style={{ fontSize: 11, fontWeight: 500 }}>{t("Καλά", "Good")}</span>
          </button>
          <button
            type="button"
            onClick={() => selectRating("Super")}
            style={{
              flex: 1,
              padding: "10px 4px",
              borderRadius: 12,
              border: "1px solid #DFC592",
              background: "rgba(203,145,70,0.16)",
              color: "#8A5B1A",
              fontWeight: 600,
              fontSize: 13,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
              cursor: "pointer",
            }}
          >
            <span>Super</span>
            <span style={{ fontSize: 11, fontWeight: 500 }}>{t("Άνετα", "Easy")}</span>
          </button>
        </div>
      )}
    </div>
  );
}

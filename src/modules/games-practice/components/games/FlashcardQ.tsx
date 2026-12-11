import { useRef, useState } from "react";
import { typeLabel, useAppLang } from "@/core/i18n";
import { GermanWordSplit, Pill } from "@/core/ui";
import { now } from "@/core/utils";
import type { OnAnswerFn, PracticeQuestionItem } from "../../model/types";
import {
  FLASHCARD_RATING_CODES,
  type FlashcardRatingCode,
} from "@/modules/mastery-engine";
import { InfoButton } from "./InfoButton";
import { WordCardBack } from "./WordCardBack";

type FlashcardRating = FlashcardRatingCode;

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
    const ok = choice !== FLASHCARD_RATING_CODES.DONT_KNOW;
    const boost =
      choice === FLASHCARD_RATING_CODES.PERFECT
        ? 2
        : choice === FLASHCARD_RATING_CODES.WELL || choice === FLASHCARD_RATING_CODES.MODERATE
          ? 1
          : 0;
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
        className={`ww-tag-card ww-pop ${flipped ? "ww-vellum-back" : ""}`}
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
        }}
      >
        <div className="ww-tag-hole" />
        <InfoButton
          word={w}
          onHelp={() => {
            if (!flipped) item.helpUsed = true;
          }}
        />
        {!flipped ? (
          <div key="front" className="ww-flip" style={{ width: "100%" }}>
            <Pill color="#784A10" bg="#F6E9CE">
              {w.cefr ? `${w.cefr} · ` : ""}
              {typeLabel(w.type, lang)}
            </Pill>
            <div className="ww-display" style={{ fontSize: 32, fontWeight: 600, marginTop: 14, color: "#211B18" }}>
              <GermanWordSplit word={w.word} stem={w.stem} />
            </div>
            <div style={{ fontSize: 12.5, color: "#5C5149", marginTop: 10 }}>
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
        <div
          className="ww-pop grid w-full max-w-[340px] grid-cols-2 gap-2"
          role="group"
          aria-label={t("Αξιολόγηση κάρτας", "Rate this card")}
        >
          <button
            type="button"
            onClick={() => selectRating(FLASHCARD_RATING_CODES.DONT_KNOW)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-[#A63428]/35 bg-[#A63428]/10 px-2.5 py-2.5 text-center text-[12.5px] font-semibold text-[#A63428] transition-colors hover:bg-[#A63428]/15"
          >
            <span>{t("Δεν τη γνωρίζω", "I don’t know it")}</span>
          </button>
          <button
            type="button"
            onClick={() => selectRating(FLASHCARD_RATING_CODES.MODERATE)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-[#9A6B2F]/40 bg-[#9A6B2F]/12 px-2.5 py-2.5 text-center text-[12.5px] font-semibold text-[#784A10] transition-colors hover:bg-[#9A6B2F]/20"
          >
            <span>{t("Τη γνωρίζω μέτρια", "I know it moderately")}</span>
          </button>
          <button
            type="button"
            onClick={() => selectRating(FLASHCARD_RATING_CODES.WELL)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-[#2F5E45]/35 bg-[#2F5E45]/10 px-2.5 py-2.5 text-center text-[12.5px] font-semibold text-[#2F5E45] transition-colors hover:bg-[#2F5E45]/15"
          >
            <span>{t("Τη γνωρίζω καλά", "I know it well")}</span>
          </button>
          <button
            type="button"
            onClick={() => selectRating(FLASHCARD_RATING_CODES.PERFECT)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-[#1E4B37]/45 bg-[#2F5E45]/18 px-2.5 py-2.5 text-center text-[12.5px] font-semibold text-[#1E4B37] transition-colors hover:bg-[#2F5E45]/25"
          >
            <span>{t("Τη γνωρίζω τέλεια", "I know it perfectly")}</span>
          </button>
        </div>
      )}
    </div>
  );
}

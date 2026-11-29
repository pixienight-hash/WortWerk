import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  exampleTranslation,
  typeLabel,
  useAppLang,
  wordMemoryHook,
  wordPrimaryMeanings,
} from "@/core/i18n";
import { Pill } from "@/core/ui";
import { now, trueShuffle } from "@/core/utils";
import type { Word } from "@/core/types";
import type { OnAnswerFn, PracticeQuestionItem } from "../../model/types";
import { InfoButton } from "./InfoButton";
import { WordCardBack } from "./WordCardBack";

export interface McQProps {
  item: PracticeQuestionItem;
  allWords: Word[];
  onAnswer?: OnAnswerFn;
  onRecord?: OnAnswerFn;
  onNext?: () => void;
}

export function McQ({ item, allWords, onAnswer, onRecord, onNext }: McQProps) {
  const { lang, t } = useAppLang();
  const w = item.word;
  const [picked, setPicked] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const questionStart = useRef(now());
  const recordedRef = useRef(false);
  const advancedRef = useRef(false);
  const continueRef = useRef<HTMLButtonElement | null>(null);
  const correctList = wordPrimaryMeanings(w, lang);
  const correctAnswer = correctList[0] || "—";

  const options = useMemo(() => {
    const correct = wordPrimaryMeanings(w, lang)[0] || "—";
    const distractorPool = trueShuffle(
      allWords.filter((x) => {
        const m = wordPrimaryMeanings(x, lang)[0];
        return x.word !== w.word && !!m && m !== correct;
      }),
    )
      .slice(0, 3)
      .map((x) => wordPrimaryMeanings(x, lang)[0] || "—");
    return trueShuffle([correct, ...distractorPool]);
  }, [w, allWords, lang]);

  useEffect(() => {
    if (picked) continueRef.current?.focus();
  }, [picked]);

  function buildPayload(opt: string) {
    const ok = opt === correctAnswer;
    return {
      ok,
      boost: 1,
      info: {
        mode: "mc" as const,
        exact: ok && !item.helpUsed,
        status: ok ? "exact" : "wrong",
        prompt: w.word,
        answer: opt,
        hintUsed: !!item.helpUsed,
        responseTime: now() - questionStart.current,
      },
    };
  }

  function pick(opt: string) {
    if (picked) return;
    setPicked(opt);
    if (onRecord && !recordedRef.current) {
      recordedRef.current = true;
      const p = buildPayload(opt);
      onRecord(p.ok, p.boost, p.info);
    }
  }

  function handleNext() {
    if (!picked || advancedRef.current) return;
    advancedRef.current = true;
    if (recordedRef.current && onNext) {
      onNext();
      return;
    }
    if (!recordedRef.current) {
      recordedRef.current = true;
      const p = buildPayload(picked);
      if (onAnswer) onAnswer(p.ok, p.boost, p.info);
      else onRecord?.(p.ok, p.boost, p.info);
    }
    onNext?.();
  }

  const isCorrect = picked === correctAnswer;
  const allMeanings = correctList.join(" · ");
  const firstExample = w.examples?.[0];
  const hook = wordMemoryHook(w, lang);

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      <div
        onClick={() => {
          if (picked) setFlipped((f) => !f);
        }}
        className="ww-tag-card ww-pop"
        style={{
          width: "100%",
          maxWidth: 340,
          padding: "24px 20px",
          boxSizing: "border-box",
          textAlign: "center",
          cursor: picked ? "pointer" : "default",
          background: flipped ? "#211F1C" : "#FFFFFF",
          color: flipped ? "#F5F0E6" : "#211F1C",
        }}
      >
        <div className="ww-tag-hole" style={{ background: flipped ? "#211F1C" : "#F5F0E6" }} />
        <InfoButton
          word={w}
          onHelp={() => {
            if (!picked) item.helpUsed = true;
          }}
        />
        {!flipped ? (
          <div key="front" className="ww-flip">
            <Pill color="#246E62" bg="rgba(36,110,98,0.13)">
              {w.cefr ? `${w.cefr} · ` : ""}
              {typeLabel(w.type, lang)}
            </Pill>
            <div className="ww-display" style={{ fontSize: 28, fontWeight: 600, marginTop: 12, color: "#211F1C" }}>
              {w.word}
            </div>
            <div style={{ fontSize: 12.5, color: "#5E584F", marginTop: 6 }}>
              {picked
                ? t("Πάτησε την κάρτα για αναστροφή και πληροφορίες", "Tap card to flip for word info")
                : t("Was bedeutet das?", "What does this mean?")}
            </div>
          </div>
        ) : (
          <WordCardBack
            word={w}
            flipHint={t("Πάτησε για επιστροφή στην ερώτηση", "Tap to return to question")}
          />
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, width: "100%", maxWidth: 340 }}>
        {options.map((opt, i) => {
          let bg = "#FFFFFF";
          let border = "#E8E0CE";
          let color = "#211F1C";
          if (picked) {
            if (opt === correctAnswer) {
              bg = "rgba(43,110,71,0.15)";
              border = "#2B6E47";
              color = "#1D5234";
            } else if (opt === picked) {
              bg = "rgba(184,59,46,0.14)";
              border = "#B83B2E";
              color = "#8E261B";
            }
          }
          return (
            <button
              key={i}
              type="button"
              onClick={() => pick(opt)}
              disabled={!!picked}
              style={{
                padding: "14px 10px",
                borderRadius: 12,
                background: bg,
                border: `1px solid ${border}`,
                color,
                fontSize: 13.5,
                fontWeight: 500,
                minHeight: 56,
                cursor: picked ? "default" : "pointer",
              }}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {picked && (
        <div
          className="ww-pop"
          style={{
            width: "100%",
            maxWidth: 340,
            padding: "12px 14px",
            borderRadius: 12,
            background: isCorrect ? "rgba(43,110,71,0.10)" : "rgba(184,59,46,0.09)",
            border: `1px solid ${isCorrect ? "#B5D4B8" : "#E5B4AC"}`,
            borderLeft: `3.5px solid ${isCorrect ? "#2B6E47" : "#B83B2E"}`,
            fontSize: 13,
            lineHeight: 1.5,
            color: "#211F1C",
          }}
        >
          <div style={{ fontWeight: 700, color: isCorrect ? "#2B6E47" : "#B83B2E" }}>
            {isCorrect
              ? t("✓ Σωστά!", "✓ Correct!")
              : t(`Λάθος — σωστό: ${correctAnswer}`, `Incorrect — correct: ${correctAnswer}`)}
          </div>
          {allMeanings && (correctList.length > 1 || !isCorrect) && (
            <div style={{ color: "#3D3933", marginTop: 3 }}>{allMeanings}</div>
          )}
          {firstExample?.de && (
            <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 5 }}>
              „{firstExample.de}“{" "}
              {exampleTranslation(firstExample, lang) ? `— ${exampleTranslation(firstExample, lang)}` : ""}
            </div>
          )}
          {!isCorrect && hook && (
            <div style={{ fontSize: 12.5, color: "#8A5B1A", marginTop: 5 }}>💡 {hook}</div>
          )}
        </div>
      )}
      {picked && (
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          style={{
            width: "100%",
            maxWidth: 340,
            padding: "10px 14px",
            borderRadius: 12,
            background: "#F5F0E6",
            border: "1px solid #DFD5C0",
            color: "#211F1C",
            fontWeight: 600,
            fontSize: 13,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <RotateCcw size={14} />
          {flipped
            ? t("Επιστροφή στην ερώτηση", "Back to question")
            : t("Αναστροφή κάρτας · Πληροφορίες λέξης", "Flip card · Word info")}
        </button>
      )}
      {picked && (
        <button
          ref={continueRef}
          type="button"
          onClick={handleNext}
          style={{
            width: "100%",
            maxWidth: 340,
            padding: "14px 0",
            borderRadius: 12,
            background: "#211F1C",
            border: "none",
            color: "#F5F0E6",
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          {t("Επόμενο", "Next")}
        </button>
      )}
    </div>
  );
}

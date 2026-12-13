import { useEffect, useMemo, useRef, useState } from "react";
import {
  typeLabel,
  useAppLang,
  wordExampleTranslation,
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

  const questionKey = `${String(w.id ?? w.word)}::${lang}`;
  const hasPool = allWords.length > 0;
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
    // Lock shuffled choice order for the active question so updating vocab/progress on pick never reorders buttons.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionKey, hasPool]);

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
        className={`ww-tag-card ww-pop ${flipped ? "ww-vellum-back" : ""}`}
        style={{
          width: "100%",
          maxWidth: 340,
          padding: "24px 20px",
          boxSizing: "border-box",
          textAlign: "center",
          cursor: picked ? "pointer" : "default",
        }}
      >
        <div className="ww-tag-hole" />
        <InfoButton
          word={w}
          onHelp={() => {
            if (!picked) item.helpUsed = true;
          }}
        />
        {!flipped ? (
          <div key="front" className="ww-flip">
            <Pill color="#2A4B6C" bg="rgba(42,75,108,0.12)">
              {w.cefr ? `${w.cefr} · ` : ""}
              {typeLabel(w.type, lang)}
            </Pill>
            <div className="ww-display" style={{ fontSize: 28, fontWeight: 600, marginTop: 12, color: "#211B18" }}>
              {w.word}
            </div>
            <div style={{ fontSize: 12.5, color: "#5C5149", marginTop: 6 }}>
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
          let bg = "#FCF9F2";
          let border = "#DDD3C1";
          let color = "#211B18";
          if (picked) {
            if (opt === correctAnswer) {
              bg = "rgba(47,94,69,0.13)";
              border = "#2F5E45";
              color = "#224633";
            } else if (opt === picked) {
              bg = "rgba(166,52,40,0.12)";
              border = "#A63428";
              color = "#7E241B";
            }
          }
          return (
            <button
              key={i}
              type="button"
              onClick={() => pick(opt)}
              disabled={!!picked}
              className="transition-colors hover:border-[#C4B49A]"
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
            background: isCorrect ? "rgba(47,94,69,0.09)" : "rgba(166,52,40,0.09)",
            border: `1px solid ${isCorrect ? "rgba(47,94,69,0.32)" : "rgba(166,52,40,0.32)"}`,
            fontSize: 13,
            lineHeight: 1.5,
            color: "#211B18",
          }}
        >
          <div style={{ fontWeight: 700, color: isCorrect ? "#2F5E45" : "#A63428" }}>
            {isCorrect
              ? t("✓ Σωστά!", "✓ Correct!")
              : t(`Λάθος — σωστό: ${correctAnswer}`, `Incorrect — correct: ${correctAnswer}`)}
          </div>
          {allMeanings && (correctList.length > 1 || !isCorrect) && (
            <div style={{ color: "#3D3530", marginTop: 3 }}>{allMeanings}</div>
          )}
          {firstExample?.de && (
            <div style={{ fontSize: 12.5, color: "#5C5149", marginTop: 5 }}>
              „{firstExample.de}“{" "}
              {wordExampleTranslation(w, 0, firstExample, lang)
                ? `— ${wordExampleTranslation(w, 0, firstExample, lang)}`
                : ""}
            </div>
          )}
          {!isCorrect && hook && (
            <div style={{ fontSize: 12.5, color: "#784A10", marginTop: 5 }}>{hook}</div>
          )}
        </div>
      )}
      {picked && (
        <button
          ref={continueRef}
          type="button"
          onClick={handleNext}
          className="ww-btn-primary w-full max-w-[340px] py-3.5 text-[14px] font-bold"
        >
          {t("Επόμενο", "Next")}
        </button>
      )}
    </div>
  );
}

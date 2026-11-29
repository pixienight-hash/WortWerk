import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { typeLabel, useAppLang, wordPrimaryMeanings } from "@/core/i18n";
import { Pill } from "@/core/ui";
import { now } from "@/core/utils";
import type { Word } from "@/core/types";
import type { OnAnswerFn, PracticeQuestionItem } from "../../model/types";
import { extractLeadingGermanArticle } from "../../services/article-evaluation";
import { diagnoseTyped, makeHint, typedBorder } from "../../services/grading";
import { selectRecallPrompt } from "../../services/question-builder";
import { HintBar } from "./HintBar";
import { InfoButton } from "./InfoButton";
import { TypedFeedback, type TypedFeedbackDetail } from "./TypedFeedback";
import { WordCardBack } from "./WordCardBack";

export interface RecallQProps {
  item: PracticeQuestionItem;
  onAnswer?: OnAnswerFn;
  onRecord?: OnAnswerFn;
  onNext?: () => void;
  allWords: Word[];
  testMode?: boolean;
}

export function RecallQ({ item, onAnswer, onRecord, onNext, allWords, testMode = false }: RecallQProps) {
  const { lang, t } = useAppLang();
  const w = item.word;
  const [value, setValue] = useState("");
  const questionStart = useRef(now());
  const recordedRef = useRef(false);
  const advancedRef = useRef(false);
  const [result, setResult] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [synonymFirst, setSynonymFirst] = useState(false);
  const [detail, setDetail] = useState<TypedFeedbackDetail | null>(null);
  const [flipped, setFlipped] = useState(false);
  const continueRef = useRef<HTMLButtonElement | null>(null);
  const recallCue = useMemo(() => selectRecallPrompt(w, lang), [w, lang]);
  const promptText = recallCue.prompt || wordPrimaryMeanings(w, lang).join(" · ") || w.word;

  useEffect(() => {
    if (result) continueRef.current?.focus();
  }, [result]);

  function buildPayload(resStatus: string, diagDetail: TypedFeedbackDetail | null) {
    if (resStatus === "synonym") {
      return {
        ok: false,
        boost: 0,
        info: {
          typed: true,
          exact: false,
          status: "synonym",
          reason: "synonym",
          neutral: true,
          mode: "recall" as const,
          prompt: promptText,
          answer: value,
          responseTime: now() - questionStart.current,
        },
      };
    }
    const ok = resStatus === "exact" || resStatus === "near" || resStatus === "hinted";
    const exactOk = resStatus === "exact" && !hint && !item.helpUsed;
    const normWordArt = /^(der|die|das)$/i.test(String(w.article || "").trim())
      ? String(w.article).trim().toLowerCase()
      : "";
    return {
      ok,
      boost: exactOk ? 1 : 0,
      info: {
        typed: true,
        exact: exactOk,
        status: resStatus || "wrong",
        reason: diagDetail?.reason,
        mode: item.type === "context" ? "context" : item.type,
        prompt: item.type === "recall" ? promptText : w.exercise?.sentence || promptText,
        answer: value,
        hintUsed: hint || !!item.helpUsed,
        articleCorrect: !normWordArt || extractLeadingGermanArticle(value) === normWordArt,
        responseTime: now() - questionStart.current,
        newContext: !!item.newContext,
      },
    };
  }

  function commitImmediate(resStatus: string, diagDetail: TypedFeedbackDetail | null) {
    if (onRecord && !recordedRef.current) {
      recordedRef.current = true;
      const p = buildPayload(resStatus, diagDetail);
      onRecord(p.ok, p.boost, p.info);
    }
  }

  function submit() {
    if (result || !value.trim()) return;
    const diag = diagnoseTyped(value, w, { allWords });
    if (diag.status === "synonym") {
      if (testMode || synonymFirst) {
        const nextDetail: TypedFeedbackDetail = { ...diag, userAnswer: value.trim() };
        setResult("synonym");
        setDetail(nextDetail);
        commitImmediate("synonym", nextDetail);
        return;
      }
      setSynonymFirst(true);
      setValue("");
      return;
    }
    const usedHint = hint;
    const nextDetail: TypedFeedbackDetail = { ...diag, hinted: usedHint, userAnswer: value.trim() };
    const nextRes =
      diag.status === "article"
        ? "article"
        : diag.status === "exact"
          ? usedHint
            ? "hinted"
            : "exact"
          : diag.status === "near"
            ? "near"
            : "wrong";
    setDetail(nextDetail);
    setResult(nextRes);
    commitImmediate(nextRes, nextDetail);
  }

  function finish() {
    if (!result || advancedRef.current) return;
    advancedRef.current = true;
    if (recordedRef.current && onNext) {
      onNext();
      return;
    }
    if (!recordedRef.current) {
      recordedRef.current = true;
      const p = buildPayload(result, detail);
      if (onAnswer) onAnswer(p.ok, p.boost, p.info);
      else onRecord?.(p.ok, p.boost, p.info);
    }
    onNext?.();
  }

  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
      <div
        onClick={() => {
          if (result) setFlipped((f) => !f);
        }}
        className="ww-tag-card ww-pop"
        style={{
          width: "100%",
          maxWidth: 340,
          padding: "24px 20px",
          boxSizing: "border-box",
          textAlign: "center",
          cursor: result ? "pointer" : "default",
          background: flipped ? "#211F1C" : "#FFFFFF",
          color: flipped ? "#F5F0E6" : "#211F1C",
        }}
      >
        <InfoButton
          word={w}
          onHelp={() => {
            if (!result) item.helpUsed = true;
          }}
        />
        {!flipped ? (
          <div key="front" className="ww-flip">
            <Pill color="#5A4999" bg="rgba(90,73,153,0.13)">
              {testMode ? t("Τεστ", "Test") : t("Ενεργητική ανάκληση", "Active recall")} · {w.cefr ? `${w.cefr} · ` : ""}
              {typeLabel(w.type, lang)}
              {recallCue.cueLabel ? ` · ${recallCue.cueLabel}` : ""}
            </Pill>
            <div className="ww-display" style={{ fontSize: 22, fontWeight: 600, marginTop: 14, color: "#211F1C" }}>
              {promptText}
            </div>
            <div style={{ fontSize: 12.5, color: "#5E584F", marginTop: 8 }}>
              {result
                ? t("Πάτησε την κάρτα για αναστροφή και πληροφορίες", "Tap card to flip for word info")
                : t(
                    "Γράψε τη γερμανική λέξη (με άρθρο, αν είναι ουσιαστικό)",
                    "Type the German word (with article if it's a noun)",
                  )}
            </div>
          </div>
        ) : (
          <WordCardBack
            word={w}
            flipHint={t("Πάτησε για επιστροφή στην ερώτηση", "Tap to return to question")}
          />
        )}
      </div>
      {synonymFirst && !result && (
        <div className="ww-pop" style={{ fontSize: 13.5, color: "#8A5B1A", textAlign: "center", maxWidth: 340, lineHeight: 1.5 }}>
          {t(
            "✓ Δεκτό συνώνυμο! Ψάχνουμε όμως άλλη λέξη — δοκίμασε ξανά (χωρίς ποινή).",
            "✓ Valid synonym! We're looking for a different word — try again (no penalty).",
          )}
        </div>
      )}
      {!result && !testMode && <HintBar show={hint} text={makeHint(w.word, lang)} onShow={() => setHint(true)} />}
      <div style={{ display: "flex", gap: 8, width: "100%", maxWidth: 340 }}>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          disabled={!!result}
          placeholder={t("z. B. der Tisch", "e.g. der Tisch")}
          autoCapitalize="off"
          autoCorrect="off"
          style={{
            flex: 1,
            padding: "16px 16px",
            borderRadius: 12,
            fontWeight: 600,
            border: `1.5px solid ${typedBorder(result)}`,
            background: "#FFFFFF",
            color: "#211F1C",
            fontSize: 17,
            outline: "none",
          }}
        />
        {!result && (
          <button
            type="button"
            onClick={submit}
            style={{
              padding: "0 18px",
              borderRadius: 12,
              background: "#5A4999",
              border: "none",
              color: "#FFFFFF",
              fontWeight: 600,
            }}
          >
            OK
          </button>
        )}
      </div>
      {result && <TypedFeedback result={result} answer={w.word} detail={detail} word={w} />}
      {result && (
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
      {result && (
        <button
          ref={continueRef}
          type="button"
          onClick={finish}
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

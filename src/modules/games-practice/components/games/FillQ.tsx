import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useAppLang, wordPrimaryMeanings } from "@/core/i18n";
import { Pill } from "@/core/ui";
import { now } from "@/core/utils";
import type { OnAnswerFn, PracticeQuestionItem } from "../../model/types";
import { analyzeArticleContext, extractLeadingGermanArticle } from "../../services/article-evaluation";
import { diagnoseTyped, makeHint, typedBorder } from "../../services/grading";
import { HintBar } from "./HintBar";
import { InfoButton } from "./InfoButton";
import { TypedFeedback, type TypedFeedbackDetail } from "./TypedFeedback";
import { WordCardBack } from "./WordCardBack";

export interface FillQProps {
  item: PracticeQuestionItem;
  onAnswer?: OnAnswerFn;
  onRecord?: OnAnswerFn;
  onNext?: () => void;
  testMode?: boolean;
}

export function FillQ({ item, onAnswer, onRecord, onNext, testMode = false }: FillQProps) {
  const { lang, t } = useAppLang();
  const w = item.word;
  const [value, setValue] = useState("");
  const questionStart = useRef(now());
  const recordedRef = useRef(false);
  const advancedRef = useRef(false);
  const [result, setResult] = useState<string | null>(null);
  const [detail, setDetail] = useState<TypedFeedbackDetail | null>(null);
  const [hint, setHint] = useState(false);
  const [articleValue, setArticleValue] = useState("");
  const [flipped, setFlipped] = useState(false);
  const continueRef = useRef<HTMLButtonElement | null>(null);
  const sentence = (w.exercise && w.exercise.sentence) || "";
  const target = (w.exercise && w.exercise.answer) || "";
  const parts = sentence.split(/_{3,}/);
  const meaningHint = wordPrimaryMeanings(w, lang).join(", ");

  const articleCtx = useMemo(
    () =>
      analyzeArticleContext({
        sentence,
        target,
        word: w,
        requireContextArticle: item.type === "context",
        explicitArticlePractice: item.explicitArticlePractice,
        expectedCase: item.expectedCase,
      }),
    [sentence, target, w, item.type, item.explicitArticlePractice, item.expectedCase],
  );

  useEffect(() => {
    if (result) continueRef.current?.focus();
  }, [result]);

  function buildPayload(resStatus: string, diagDetail: TypedFeedbackDetail | null) {
    let articleOk = true;
    if (diagDetail?.status === "article" || diagDetail?.reason === "article_wrong" || diagDetail?.reason === "article_missing") {
      articleOk = false;
    } else if (articleCtx.shouldEvaluateArticle && articleCtx.expectedArticle) {
      if (articleCtx.role === "article_only_blank") {
        articleOk = resStatus === "exact";
      } else if (articleCtx.role === "article_and_noun_blank") {
        articleOk = extractLeadingGermanArticle(value) === articleCtx.expectedArticle;
      } else {
        const chosenContextArt =
          String(articleValue || "").trim().toLowerCase() || extractLeadingGermanArticle(value);
        articleOk = chosenContextArt === articleCtx.expectedArticle;
      }
    }
    const ok = resStatus === "exact" || resStatus === "near" || resStatus === "hinted";
    return {
      ok,
      boost: resStatus === "exact" ? 1 : 0,
      info: {
        typed: true,
        exact: resStatus === "exact" && !item.helpUsed,
        status: resStatus || "wrong",
        reason: diagDetail?.reason,
        mode: item.type === "context" ? "context" : item.type,
        prompt:
          item.type === "recall"
            ? wordPrimaryMeanings(w, lang).join(" · ") || w.word
            : sentence || item.context || w.word,
        answer: value,
        hintUsed: hint || !!item.helpUsed,
        articleCorrect: articleOk,
        responseTime: now() - questionStart.current,
        newContext: !!item.newContext,
      },
    };
  }

  function submit() {
    if (result || !value.trim()) return;
    const diag = diagnoseTyped(value, w, {
      target,
      sentence,
      contextArticle: articleValue,
      requireContextArticle: item.type === "context",
      explicitArticlePractice: item.explicitArticlePractice,
      expectedCase: item.expectedCase,
    });
    const nextDetail: TypedFeedbackDetail = { ...diag, hinted: hint, userAnswer: value.trim() };
    const nextRes =
      diag.status === "article"
        ? "article"
        : diag.status === "exact"
          ? hint
            ? "hinted"
            : "exact"
          : diag.status === "near"
            ? "near"
            : "wrong";
    setDetail(nextDetail);
    setResult(nextRes);
    if (onRecord && !recordedRef.current) {
      recordedRef.current = true;
      const p = buildPayload(nextRes, nextDetail);
      onRecord(p.ok, p.boost, p.info);
    }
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
            <Pill color="#A83E28" bg="rgba(193,84,60,0.15)">
              {w.cefr ? `${w.cefr} · ` : ""}
              {item.type === "context" ? t("Νέο συμφραζόμενο", "New context") : "Lückentext"}
            </Pill>
            <div style={{ fontSize: 17, marginTop: 14, lineHeight: 1.6, color: "#211F1C" }}>
              {parts[0]}
              {result ? (
                <strong
                  style={{
                    color: typedBorder(result),
                    borderBottom: `2px solid ${typedBorder(result)}`,
                    padding: "0 3px",
                  }}
                >
                  {target}
                </strong>
              ) : (
                <span style={{ borderBottom: "2px solid #5E584F", padding: "0 4px", color: "#5E584F", fontWeight: 600 }}>
                  ____
                </span>
              )}
              {parts.slice(1).join("____")}
            </div>
            <div style={{ fontSize: 13, color: "#4A453D", marginTop: 8 }}>({meaningHint})</div>
            {result && (
              <div style={{ fontSize: 12, color: "#5E584F", marginTop: 8 }}>
                {t("Πάτησε την κάρτα για αναστροφή και πληροφορίες", "Tap card to flip for word info")}
              </div>
            )}
          </div>
        ) : (
          <WordCardBack
            word={w}
            flipHint={t("Πάτησε για επιστροφή στην ερώτηση", "Tap to return to question")}
          />
        )}
      </div>
      {articleCtx.showArticleSelector && (
        <select
          aria-label={t("Άρθρο", "Article")}
          value={articleValue}
          onChange={(e) => setArticleValue(e.target.value)}
          disabled={!!result}
          className="border border-input bg-background text-foreground rounded-md p-2"
        >
          <option value="">{t("Άρθρο", "Article")}</option>
          <option>der</option>
          <option>die</option>
          <option>das</option>
        </select>
      )}
      {!result && !testMode && <HintBar show={hint} text={makeHint(target, lang)} onShow={() => setHint(true)} />}
      <div style={{ display: "flex", gap: 8, width: "100%", maxWidth: 340 }}>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          disabled={!!result}
          placeholder={t("Antwort eingeben...", "Type your answer...")}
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
              background: "#CB9146",
              border: "none",
              color: "#211F1C",
              fontWeight: 600,
            }}
          >
            OK
          </button>
        )}
      </div>
      {result && <TypedFeedback result={result} answer={target} detail={detail} word={w} />}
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

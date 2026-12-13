import { useEffect, useMemo, useRef, useState } from "react";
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
        requireContextArticle: false,
        explicitArticlePractice: item.explicitArticlePractice,
        expectedCase: item.expectedCase,
      }),
    [sentence, target, w, item.explicitArticlePractice, item.expectedCase],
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
        articleOk =
          diagDetail?.status === "exact" ||
          extractLeadingGermanArticle(value) === articleCtx.expectedArticle;
      } else {
        const chosenContextArt =
          String(articleValue || "").trim().toLowerCase() || extractLeadingGermanArticle(value);
        articleOk =
          diagDetail?.status === "exact" || chosenContextArt === articleCtx.expectedArticle;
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
      requireContextArticle: false,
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
        className={`ww-tag-card ww-pop ${flipped ? "ww-vellum-back" : ""}`}
        style={{
          width: "100%",
          maxWidth: 340,
          padding: "24px 20px",
          boxSizing: "border-box",
          textAlign: "center",
          cursor: result ? "pointer" : "default",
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
            <Pill color="#6E242B" bg="rgba(110,36,43,0.10)">
              {w.cefr ? `${w.cefr} · ` : ""}
              {item.type === "context" ? t("Νέο συμφραζόμενο", "New context") : "Lückentext"}
            </Pill>
            <div style={{ fontSize: 17, marginTop: 14, lineHeight: 1.6, color: "#211B18" }}>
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
                <span style={{ borderBottom: "2px solid #5C5149", padding: "0 4px", color: "#5C5149", fontWeight: 600 }}>
                  ____
                </span>
              )}
              {parts.slice(1).join("____")}
            </div>
            <div style={{ fontSize: 13, color: "#3D3530", marginTop: 8 }}>({meaningHint})</div>
            {result && (
              <div style={{ fontSize: 12, color: "#5C5149", marginTop: 8 }}>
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
          className="rounded-xl border border-[#DDD3C1] bg-[#FCF9F2] p-2.5 text-[#211B18]"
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
            background: "#FCF9F2",
            color: "#211B18",
            fontSize: 17,
            outline: "none",
          }}
        />
        {!result && (
          <button
            type="button"
            onClick={submit}
            className="ww-btn-primary px-5 text-[14px] font-semibold"
          >
            OK
          </button>
        )}
      </div>
      {result && <TypedFeedback result={result} answer={target} detail={detail} word={w} />}
      {result && (
        <button
          ref={continueRef}
          type="button"
          onClick={finish}
          className="ww-btn-primary w-full max-w-[340px] py-3.5 text-[14px] font-bold"
        >
          {t("Επόμενο", "Next")}
        </button>
      )}
    </div>
  );
}

import type { ReactNode } from "react";
import { useAppLang, wordMemoryHook, wordPrimaryMeanings } from "@/core/i18n";
import type { TypedDiagnosis, Word } from "@/core/types";
import { nearReasonText } from "../../services/grading";

export interface TypedFeedbackDetail extends Partial<TypedDiagnosis> {
  hinted?: boolean;
  userAnswer?: string;
}

export interface TypedFeedbackProps {
  result: string;
  answer: string;
  note?: string;
  detail?: TypedFeedbackDetail | null;
  word?: Word;
}

export function TypedFeedback({ result, answer, note, detail, word }: TypedFeedbackProps) {
  const { lang, t } = useAppLang();
  const green = "#2B6E47";
  const amber = "#8A5B1A";
  const red = "#B83B2E";
  const reason = detail?.reason;
  const userAnswer = detail?.userAnswer;
  const hinted = !!detail?.hinted;
  const reasonLine =
    nearReasonText(reason, detail, lang) ||
    (note === "article" ? t("Θυμήσου και το άρθρο.", "Remember the article.") : "");

  const box = (color: string, bg: string, border: string, title: string, extra: ReactNode) => (
    <div
      className="ww-pop"
      style={{
        width: "100%",
        maxWidth: 340,
        padding: "12px 14px",
        borderRadius: 12,
        background: bg,
        border: `1px solid ${border}`,
        borderLeft: `3.5px solid ${color}`,
        fontSize: 13.5,
        color: "#211F1C",
        textAlign: "left",
        lineHeight: 1.5,
      }}
    >
      <div style={{ fontWeight: 700, color }}>{title}</div>
      {extra}
    </div>
  );

  if (result === "exact") {
    return box(
      green,
      "rgba(43,110,71,0.10)",
      "#B5D4B8",
      t("✓ Σωστά!", "✓ Correct!"),
      <>
        {detail?.isReflexiveMissing && (
          <div style={{ fontSize: 12, color: "#3D3933", marginTop: 3 }}>
            {t("Σημείωση: αυτοπαθές ρήμα", "Note: reflexive verb")} (<strong>{word?.word}</strong>).
          </div>
        )}
        {word?.examples?.[0]?.de && word.word !== answer && (
          <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 4 }}>„{word.examples[0].de}“</div>
        )}
      </>,
    );
  }

  const primaryMeanings = word ? wordPrimaryMeanings(word, lang) : [];
  const hook = word ? wordMemoryHook(word, lang) : "";
  const reinforcement = word && (
    <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid rgba(0,0,0,0.08)", fontSize: 12.5, color: "#3D3933" }}>
      {primaryMeanings.length > 0 && <div>{primaryMeanings.join(" · ")}</div>}
      {hook && <div style={{ color: "#7A5114", marginTop: 2 }}>💡 {hook}</div>}
    </div>
  );

  if (result === "near") {
    return box(
      amber,
      "rgba(203,145,70,0.13)",
      "#DFC592",
      t(`Σχεδόν σωστά!${hinted ? " (με υπόδειξη)" : ""}`, `Almost right!${hinted ? " (with hint)" : ""}`),
      <>
        {reasonLine && <div style={{ fontSize: 12.5, color: "#7A5114", marginTop: 2 }}>{reasonLine}</div>}
        {userAnswer && (
          <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 4 }}>
            {t(`Έγραψες: «${userAnswer}»`, `You wrote: “${userAnswer}”`)}
          </div>
        )}
        <div style={{ fontSize: 13.5, marginTop: 2 }}>
          {t("Σωστή γραφή:", "Correct spelling:")} <strong style={{ fontSize: 16 }}>{answer}</strong>
        </div>
        {reinforcement}
      </>,
    );
  }
  if (result === "hinted") {
    return box(
      amber,
      "rgba(203,145,70,0.13)",
      "#DFC592",
      t("Σωστά, αλλά με υπόδειξη — δεν ανεβάζει τη γνώση", "Correct with hint — does not count toward mastery"),
      <>
        <div style={{ fontSize: 13.5, marginTop: 3 }}>
          {t("Απάντηση:", "Answer:")} <strong style={{ fontSize: 16 }}>{answer}</strong>
        </div>
        {reinforcement}
      </>,
    );
  }
  if (result === "article") {
    return box(
      red,
      "rgba(184,59,46,0.09)",
      "#E5B4AC",
      t("Σωστή λέξη, λάθος άρθρο", "Right word, wrong article"),
      <>
        {reasonLine && <div style={{ fontSize: 12.5, color: "#9B2F23", marginTop: 2 }}>{reasonLine}</div>}
        <div style={{ fontSize: 13.5, marginTop: 4 }}>
          {t("Σωστό:", "Correct:")} <strong style={{ fontSize: 16 }}>{answer}</strong>
        </div>
        {reinforcement}
      </>,
    );
  }
  if (result === "synonym") {
    return box(
      amber,
      "rgba(203,145,70,0.13)",
      "#DFC592",
      t("Συνώνυμο — μετράει μόνο η λέξη-στόχος", "Synonym — only the target word counts"),
      <>
        {userAnswer && (
          <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 3 }}>
            {t(`Έγραψες: «${userAnswer}»`, `You wrote: “${userAnswer}”`)}
          </div>
        )}
        <div style={{ fontSize: 13.5, marginTop: 2 }}>
          {t("Στόχος:", "Target:")} <strong style={{ fontSize: 16 }}>{answer}</strong>
        </div>
        {reinforcement}
      </>,
    );
  }
  return box(
    red,
    "rgba(184,59,46,0.09)",
    "#E5B4AC",
    t("Λάθος απάντηση", "Incorrect answer"),
    <>
      {reasonLine && <div style={{ fontSize: 12.5, color: "#9B2F23", marginTop: 2 }}>{reasonLine}</div>}
      {userAnswer && (
        <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 3 }}>
          {t(`Έγραψες: «${userAnswer}»`, `You wrote: “${userAnswer}”`)}
        </div>
      )}
      <div style={{ fontSize: 13.5, marginTop: 2 }}>
        {t("Σωστό:", "Correct:")} <strong style={{ fontSize: 16 }}>{answer}</strong>
      </div>
      {reinforcement}
    </>,
  );
}

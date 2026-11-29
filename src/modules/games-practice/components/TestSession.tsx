import { useMemo, useRef, useState } from "react";
import { useAppLang, wordPrimaryMeanings } from "@/core/i18n";
import { useAppContext } from "@/core/navigation";
import { Pill } from "@/core/ui";
import { now } from "@/core/utils";
import type { PracticeGame, PracticeScope, Word } from "@/core/types";
import { applyAnswer, mastery } from "@/modules/mastery-engine";
import type { AnswerInfo, TestMissedItem, TestSessionResult } from "../model/types";
import { buildMasteryTestQuestions } from "../services/question-builder";
import { FillQ } from "./games/FillQ";
import { FlashcardQ } from "./games/FlashcardQ";
import { McQ } from "./games/McQ";
import { RecallQ } from "./games/RecallQ";

const TEST_GAME_LABELS: Record<PracticeGame, { el: string; en: string }> = {
  flashcard: { el: "Κάρτα", en: "Flashcard" },
  mc: { el: "Πολλαπλή επιλογή", en: "Multiple Choice" },
  fill: { el: "Κενό", en: "Fill Blank" },
  context: { el: "Συμφραζόμενο", en: "Context" },
  recall: { el: "Γράψιμο", en: "Typed Recall" },
};

export interface TestSessionProps {
  words: Word[];
  onFinish: (res: TestSessionResult) => void;
  onUpdateWords: (updates: Record<string, Word>) => void;
  onExit: () => void;
  scope?: PracticeScope;
  scopeLabel?: string | null;
  distractorPool?: Word[];
}

export function TestSession({
  words,
  onFinish,
  onUpdateWords,
  onExit,
  scope = "all",
  scopeLabel = null,
  distractorPool,
}: TestSessionProps) {
  const ctx = useAppContext();
  const { lang, t } = useAppLang();
  const questions = useMemo(() => buildMasteryTestQuestions(words, { shuffleOrder: true }), [words]);
  const [idx, setIdx] = useState(0);
  const [tally, setTally] = useState({ exact: 0, near: 0, synonym: 0, wrong: 0, exposures: 0 });
  const [missed, setMissed] = useState<TestMissedItem[]>([]);
  const [synonymWords, setSynonymWords] = useState<Word[]>([]);
  const [newlyMastered, setNewlyMastered] = useState<Word[]>([]);
  const [updates, setUpdates] = useState<Record<string, Word>>({});
  const [summary, setSummary] = useState<TestSessionResult | null>(null);
  const tallyRef = useRef(tally);
  const missedRef = useRef<TestMissedItem[]>([]);
  const synonymRef = useRef<Word[]>([]);
  const newlyMasteredRef = useRef<Word[]>([]);
  const updatesRef = useRef<Record<string, Word>>({});
  const recordedIdxRef = useRef<number | null>(null);
  const startRef = useRef(now());
  const sessionId = useRef(crypto.randomUUID());

  const gameLabel = (g: PracticeGame) => {
    const entry = TEST_GAME_LABELS[g];
    return entry ? (lang === "en" ? entry.en : entry.el) : g;
  };

  function recordAnswer(correct: boolean, boost: number, info?: AnswerInfo) {
    const item = questions[idx];
    if (!item) return;
    if (recordedIdxRef.current === idx) return;
    recordedIdxRef.current = idx;
    const inf = info || {};
    const w = item.word;
    const wordId = String(w.id);
    const baseWord =
      updatesRef.current[wordId] ||
      updates[wordId] ||
      (ctx.vocab || []).find((x) => String(x.id) === wordId) ||
      w;
    const isFlashcard = item.type === "flashcard";
    const st = inf.status || (correct ? "exact" : "wrong");
    const nt = { ...tallyRef.current };
    let nm = missedRef.current;
    let ns = synonymRef.current;

    if (isFlashcard) {
      nt.exposures += 1;
      if (!correct) {
        nm = [...nm, { word: baseWord, status: "flashcard", answer: inf.selfRating || "Nochmal", game: item.type }];
      }
    } else if (st === "exact") {
      nt.exact += 1;
    } else if (st === "near") {
      nt.near += 1;
    } else if (st === "synonym") {
      nt.synonym += 1;
      ns = [...ns, baseWord];
    } else {
      nt.wrong += 1;
      nm = [...nm, { word: baseWord, status: st, answer: inf.answer, game: item.type }];
    }

    const prevMastery = mastery(baseWord);
    const resolvedPrompt = inf.prompt || item.context || baseWord.word;
    const resolvedContext = item.context || resolvedPrompt;
    const updatedWord = applyAnswer(baseWord, correct, boost, {
      ...inf,
      id: `${sessionId.current}:q:${idx}`,
      mode: item.type,
      prompt: resolvedPrompt,
      context: resolvedContext,
      contextId: `${item.type}:${resolvedContext}`,
      sessionId: sessionId.current,
    });
    const nextMastery = mastery(updatedWord);
    const reachedMasteryNow =
      (!prevMastery.mastered && nextMastery.mastered) ||
      (prevMastery.level !== "Retained" && nextMastery.level === "Retained");
    if (
      reachedMasteryNow &&
      !newlyMasteredRef.current.some((m) => String(m.id) === String(updatedWord.id))
    ) {
      const nextMasteredList = [...newlyMasteredRef.current, updatedWord];
      newlyMasteredRef.current = nextMasteredList;
      setNewlyMastered(nextMasteredList);
    }
    const nu: Record<string, Word> = { ...updatesRef.current, [String(baseWord.id)]: updatedWord };
    tallyRef.current = nt;
    missedRef.current = nm;
    synonymRef.current = ns;
    updatesRef.current = nu;
    setTally(nt);
    setMissed(nm);
    setSynonymWords(ns);
    setUpdates(nu);
    onUpdateWords({ [String(baseWord.id)]: updatedWord });
  }

  function advanceQuestion() {
    if (idx + 1 < questions.length) {
      setIdx(idx + 1);
    } else {
      const nt = tallyRef.current;
      const scored = nt.exact + nt.near + nt.wrong;
      setSummary({
        total: scored || questions.length,
        scored,
        questionsTotal: questions.length,
        exposures: nt.exposures,
        exact: nt.exact,
        near: nt.near,
        synonym: nt.synonym,
        wrong: nt.wrong,
        missed: missedRef.current,
        synonymWords: synonymRef.current,
        scope,
        elapsedMs: now() - startRef.current,
      });
    }
  }

  if (summary) {
    const pct = summary.scored > 0 ? Math.round(((summary.exact + summary.near) / summary.scored) * 100) : 100;
    return (
      <div
        className="ww-pop"
        style={{ padding: "28px 20px 30px", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}
      >
        <div
          style={{
            width: 96,
            height: 96,
            borderRadius: "50%",
            border: `4px solid ${pct >= 80 ? "#6FA96B" : pct >= 50 ? "#CB9146" : "#E0584A"}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span className="ww-display" style={{ fontSize: 28, fontWeight: 700 }}>
            {pct}%
          </span>
        </div>
        <div className="ww-display" style={{ fontSize: 20, fontWeight: 600 }}>
          {scopeLabel
            ? t(`Αποτέλεσμα τεστ · ${scopeLabel}`, `Test Result · ${scopeLabel}`)
            : scope === "b2"
              ? t("Αποτέλεσμα τεστ B2", "B2 Test Result")
              : t("Αποτέλεσμα τεστ", "Test Result")}
        </div>
        {newlyMastered.length > 0 && (
          <div
            className="ww-tag-card"
            style={{
              width: "100%",
              maxWidth: 340,
              padding: "10px 14px",
              borderLeft: "3px solid #3F8C5F",
              background: "#F3FAF6",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: "#2B6E47" }}>
              {t(
                `${newlyMastered.length} ${newlyMastered.length === 1 ? "νέα κατάκτηση" : "νέες κατακτήσεις"} (Mastered)!`,
                `${newlyMastered.length} ${newlyMastered.length === 1 ? "word" : "words"} newly Mastered!`,
              )}
            </div>
            <div style={{ fontSize: 12, color: "#356649", marginTop: 2 }}>
              {newlyMastered.map((w) => w.word).join(", ")}
            </div>
          </div>
        )}
        <div style={{ fontSize: 13.5, color: "#4A453D", textAlign: "center", lineHeight: 1.7 }}>
          {t("Ακριβή:", "Exact:")} <strong>{summary.exact}</strong> · {t("Σχεδόν σωστά:", "Almost right:")}{" "}
          <strong>{summary.near}</strong> · {t("Λάθος:", "Wrong:")} <strong>{summary.wrong}</strong>
          {summary.scored > 0 ? (
            <> ({t(`από ${summary.scored} βαθμολογημένες`, `of ${summary.scored} graded`)})</>
          ) : null}
          <br />
          {summary.exposures > 0 && (
            <>
              {t("Κάρτες ανασκόπησης:", "Review flashcards:")} <strong>{summary.exposures}</strong>
            </>
          )}
          {summary.exposures > 0 && summary.synonym > 0 && " · "}
          {summary.synonym > 0 && (
            <>
              {t("Συνώνυμα:", "Synonyms:")} <strong>{summary.synonym}</strong>
            </>
          )}
        </div>
        {summary.missed.length > 0 && (
          <div className="ww-tag-card" style={{ width: "100%", maxWidth: 340, padding: "14px 16px" }}>
            <div style={{ fontSize: 11.5, color: "#A79F8E", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
              {t("Για επανάληψη", "To review")}
            </div>
            {summary.missed.map((m, i) => (
              <div
                key={`${m.word.id || m.word.word}-${i}`}
                style={{ fontSize: 14, padding: "5px 0", borderBottom: "1px solid rgba(0,0,0,0.05)" }}
              >
                <div>
                  <strong>{m.word.word}</strong>{" "}
                  <span style={{ color: "#8B8680" }}>— {wordPrimaryMeanings(m.word, lang)[0]}</span>
                </div>
                <div style={{ fontSize: 11.5, color: "#E0584A", marginTop: 2 }}>
                  {m.status === "article"
                    ? t("Λάθος άρθρο", "Wrong article")
                    : m.status === "flashcard"
                      ? t("Κάρτα · Ξανά σύντομα", "Flashcard · Again soon")
                      : t("Λάθος", "Wrong")}
                  {m.game ? ` (${gameLabel(m.game)})` : ""}
                  {m.status !== "flashcard" && m.answer
                    ? t(` — έγραψες: «${m.answer}»`, ` — you wrote: “${m.answer}”`)
                    : ""}
                </div>
              </div>
            ))}
          </div>
        )}
        {summary.synonymWords.length > 0 && (
          <div style={{ fontSize: 12.5, color: "#8B8680", textAlign: "center", maxWidth: 340, lineHeight: 1.5 }}>
            {t(
              `Έδωσες συνώνυμο για: ${summary.synonymWords.map((m) => m.word).join(", ")} — δεν μετρήθηκαν ως σωστά, ούτε ως λάθη.`,
              `You gave a synonym for: ${summary.synonymWords.map((m) => m.word).join(", ")} — counted as neither right nor wrong.`,
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => onFinish(summary)}
          style={{
            marginTop: 6,
            padding: "13px 30px",
            borderRadius: 999,
            background: "#CB9146",
            border: "none",
            color: "#211F1C",
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          {t("Τέλος", "Done")}
        </button>
      </div>
    );
  }

  if (!questions.length) {
    return (
      <div style={{ textAlign: "center", padding: 40, color: "#8B8680" }}>
        {t("Δεν υπάρχουν διαθέσιμες λέξεις για το τεστ.", "No available words for this test.")}
      </div>
    );
  }

  const item = questions[idx];
  if (!item) return null;
  const mcPool = distractorPool && distractorPool.length >= 4 ? distractorPool : ctx.vocab;

  return (
    <div style={{ padding: "6px 18px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
      <div style={{ width: "100%", maxWidth: 340 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 11,
            color: "#A79F8E",
            marginBottom: 6,
            gap: 6,
          }}
        >
          <button
            type="button"
            onClick={onExit}
            style={{ background: "none", border: "none", color: "#8B8680", fontSize: 12.5, padding: 0 }}
          >
            {t("← Έξοδος", "← Exit")}
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {(scopeLabel || scope === "b2") && (
              <Pill color="#4FA091" bg="rgba(79,160,145,0.14)">
                {scopeLabel || t("Μόνο B2", "B2 Only")}
              </Pill>
            )}
            <span className="ww-mono">
              {gameLabel(item.type)} · {idx + 1} / {questions.length}
            </span>
          </div>
        </div>
        <div style={{ height: 5, background: "#ECE4D3", borderRadius: 999, overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              width: `${(idx / questions.length) * 100}%`,
              background: "#8B7BC7",
              transition: "width 0.3s",
            }}
          />
        </div>
      </div>
      {item.type === "flashcard" && (
        <FlashcardQ key={idx} item={item} onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
      {item.type === "mc" && (
        <McQ key={idx} item={item} allWords={mcPool} onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
      {(item.type === "fill" || item.type === "context") && (
        <FillQ key={idx} item={item} testMode onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
      {item.type === "recall" && (
        <RecallQ
          key={idx}
          item={item}
          allWords={ctx.vocab}
          testMode
          onRecord={recordAnswer}
          onNext={advanceQuestion}
        />
      )}
    </div>
  );
}

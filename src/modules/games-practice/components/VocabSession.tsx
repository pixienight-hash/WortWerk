import { useMemo, useRef, useState } from "react";
import { useAppLang } from "@/core/i18n";
import { useAppContext } from "@/core/navigation";
import { Pill } from "@/core/ui";
import { now } from "@/core/utils";
import type { PracticeGame, Word } from "@/core/types";
import { applyAnswer } from "@/modules/mastery-engine";
import type { AnswerInfo, SessionOutcome, VocabSessionResult } from "../model/types";
import { buildQuestions } from "../services/question-builder";
import { pickRoundWords } from "../services/study-planner";
import { FillQ } from "./games/FillQ";
import { FlashcardQ } from "./games/FlashcardQ";
import { McQ } from "./games/McQ";
import { RecallQ } from "./games/RecallQ";

export interface VocabSessionProps {
  vocab: Word[];
  mode: PracticeGame | "mix" | "daily" | "schreiben";
  onFinish: (res: VocabSessionResult) => void;
  onUpdateWords: (updates: Record<string, Word>) => void;
  customWords?: Word[] | null;
  size?: number;
  distractorPool?: Word[];
  scopeLabel?: string | null;
  onExit?: () => void;
}

export function VocabSession({
  vocab,
  mode,
  onFinish,
  onUpdateWords,
  customWords,
  size = 10,
  distractorPool,
  scopeLabel,
  onExit,
}: VocabSessionProps) {
  const ctx = useAppContext();
  const { t } = useAppLang();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const words = useMemo(() => customWords || pickRoundWords(vocab, size, mode), []);
  const questions = useMemo(() => buildQuestions(words, mode), [words, mode]);
  const [idx, setIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [scored, setScored] = useState(0);
  const [outcomes, setOutcomes] = useState<SessionOutcome[]>([]);
  const [updates, setUpdates] = useState<Record<string, Word>>({});
  const updatesRef = useRef<Record<string, Word>>({});
  const scoredRef = useRef(0);
  const correctRef = useRef(0);
  const exposuresGoodRef = useRef(0);
  const [exposuresGoodCount, setExposuresGoodCount] = useState(0);
  const outcomesRef = useRef<SessionOutcome[]>([]);
  const recordedIdxRef = useRef<number | null>(null);
  const startTimeRef = useRef(now());
  const sessionId = useRef(crypto.randomUUID());

  if (questions.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: 40, color: "#5C5149" }}>
        <div>{t("Δεν βρέθηκαν διαθέσιμες λέξεις για αυτή την εξάσκηση.", "No available words found for this practice.")}</div>
        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="ww-btn-secondary mt-3.5 px-5 py-2.5 text-[13px] font-semibold"
          >
            {t("Επιστροφή", "Back")}
          </button>
        )}
      </div>
    );
  }

  const item = questions[idx];
  if (!item) return null;
  const mcWords = distractorPool && distractorPool.length >= 4 ? distractorPool : vocab;

  function recordAnswer(correct: boolean, boost: number, info?: AnswerInfo) {
    if (!item) return;
    if (recordedIdxRef.current === idx) return;
    recordedIdxRef.current = idx;
    const inf = info || {};
    const neutral = !!inf.neutral || item.type === "flashcard";
    const wordId = String(item.word.id);
    const baseWord =
      updatesRef.current[wordId] ||
      updates[wordId] ||
      vocab.find((w) => String(w.id) === wordId) ||
      item.word;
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
    const newUpdates: Record<string, Word> = { ...updatesRef.current, [wordId]: updatedWord };
    const newScored = scoredRef.current + (neutral ? 0 : 1);
    const newCorrect = correctRef.current + (correct && !neutral ? 1 : 0);
    const newExposuresGood = exposuresGoodRef.current + (item.type === "flashcard" && correct ? 1 : 0);
    const status = inf.status || (correct ? "exact" : "wrong");
    const nextOutcomes: SessionOutcome[] = neutral
      ? outcomesRef.current
      : [
          ...outcomesRef.current,
          {
            word: updatedWord,
            status,
            exact: !!inf.exact,
            ok: correct,
            reason: inf.reason,
            userAnswer: inf.answer,
          },
        ];
    updatesRef.current = newUpdates;
    scoredRef.current = newScored;
    correctRef.current = newCorrect;
    exposuresGoodRef.current = newExposuresGood;
    outcomesRef.current = nextOutcomes;
    setUpdates(newUpdates);
    setScored(newScored);
    setCorrectCount(newCorrect);
    setExposuresGoodCount(newExposuresGood);
    setOutcomes(nextOutcomes);
    onUpdateWords({ [wordId]: updatedWord });
  }

  function advanceQuestion() {
    if (idx + 1 < questions.length) {
      setIdx(idx + 1);
    } else {
      onFinish({
        total: scoredRef.current,
        exposures: questions.filter((q) => q.type === "flashcard").length,
        exposuresGood: exposuresGoodRef.current,
        correct: correctRef.current,
        elapsedMs: now() - startTimeRef.current,
        outcomes: outcomesRef.current,
      });
    }
  }


  return (
    <div style={{ padding: "6px 18px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
      <div style={{ width: "100%", maxWidth: 340 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 11,
            color: "#84776D",
            marginBottom: 6,
            gap: 8,
          }}
        >
          {onExit ? (
            <button
              type="button"
              onClick={onExit}
              style={{ background: "none", border: "none", color: "#5C5149", fontSize: 12.5, padding: 0, fontWeight: 600 }}
            >
              {t("← Έξοδος", "← Exit")}
            </button>
          ) : (
            <span className="ww-mono">
              {idx + 1} / {questions.length}
            </span>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {scopeLabel && (
              <Pill color="#6E242B" bg="rgba(110,36,43,0.10)">
                {scopeLabel}
              </Pill>
            )}
            <span className="ww-mono" style={{ color: "#5C5149", fontWeight: 600 }}>
              {idx + 1} / {questions.length} · {correctCount + exposuresGoodCount} {t("σωστά", "correct")}
            </span>
          </div>
        </div>
        <div style={{ height: 5, background: "#EAE2D3", borderRadius: 999, overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              width: `${(idx / questions.length) * 100}%`,
              background: "#6E242B",
              transition: "width 0.3s",
            }}
          />
        </div>
      </div>
      {item.type === "flashcard" && (
        <FlashcardQ key={idx} item={item} onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
      {item.type === "mc" && (
        <McQ key={idx} item={item} allWords={mcWords} onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
      {(item.type === "fill" || item.type === "context") && (
        <FillQ key={idx} item={item} onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
      {item.type === "recall" && (
        <RecallQ
          key={idx}
          item={item}
          allWords={ctx.vocab || vocab}
          onRecord={recordAnswer}
          onNext={advanceQuestion}
        />
      )}
    </div>
  );
}

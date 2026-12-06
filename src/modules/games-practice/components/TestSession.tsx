import { useRef, useState } from "react";
import { useAppLang, wordPrimaryMeanings } from "@/core/i18n";
import { useAppContext } from "@/core/navigation";
import { Pill } from "@/core/ui";
import { now } from "@/core/utils";
import type { PracticeGame, PracticeQuestion, PracticeScope, Word } from "@/core/types";
import { applyAnswer, mastery } from "@/modules/mastery-engine";
import type { AnswerInfo, TestMissedItem, TestSessionResult } from "../model/types";
import {
  buildPracticeQuestion,
  eligibleGamesForWord,
  MASTERY_TEST_GAMES,
  nextTestStepForWord,
  preferredActiveGameForWord,
} from "../services/question-builder";
import { FillQ } from "./games/FillQ";
import { FlashcardQ } from "./games/FlashcardQ";
import { McQ } from "./games/McQ";
import { RecallQ } from "./games/RecallQ";

const TEST_GAME_LABELS: Record<PracticeGame, { el: string; en: string }> = {
  flashcard: { el: "Karteikarten", en: "Flashcards" },
  mc: { el: "Multiple Choice", en: "Multiple Choice" },
  fill: { el: "Schreiben", en: "Schreiben" },
  context: { el: "Schreiben", en: "Schreiben" },
  recall: { el: "Schreiben", en: "Schreiben" },
};

const WRITING_ROTATION: readonly PracticeGame[] = ["fill", "context", "recall"];

function buildWritingQuestionForWord(word: Word, rotationIndex: number): PracticeQuestion {
  const m = mastery(word);
  if (m.typed || m.mastered || m.triad.weakened) {
    return buildPracticeQuestion(word, preferredActiveGameForWord(word, MASTERY_TEST_GAMES));
  }
  const eligible = eligibleGamesForWord(word, MASTERY_TEST_GAMES);
  const desired = WRITING_ROTATION[rotationIndex % WRITING_ROTATION.length]!;
  const picked = eligible.includes(desired) ? desired : preferredActiveGameForWord(word, MASTERY_TEST_GAMES);
  return buildPracticeQuestion(word, picked);
}

function buildInitialProgressiveQueue(words: Word[]): PracticeQuestion[] {
  return (words || []).map((w, idx) => {
    const step = nextTestStepForWord(w);
    if (step === "flashcard") return buildPracticeQuestion(w, "flashcard");
    if (step === "mc") return buildPracticeQuestion(w, "mc");
    return buildWritingQuestionForWord(w, idx);
  });
}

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
  const [queue] = useState<PracticeQuestion[]>(() => buildInitialProgressiveQueue(words));
  const [idx, setIdx] = useState(0);
  const [tally, setTally] = useState({
    exact: 0,
    near: 0,
    synonym: 0,
    wrong: 0,
    exposures: 0,
    exposuresGood: 0,
  });
  const [missed, setMissed] = useState<TestMissedItem[]>([]);
  const [synonymWords, setSynonymWords] = useState<Word[]>([]);
  const [newlyMastered, setNewlyMastered] = useState<Word[]>([]);
  const [weakenedWords, setWeakenedWords] = useState<Word[]>([]);
  const [updates, setUpdates] = useState<Record<string, Word>>({});
  const [summary, setSummary] = useState<TestSessionResult | null>(null);

  const queueRef = useRef<PracticeQuestion[]>(queue);
  const tallyRef = useRef(tally);
  const missedRef = useRef<TestMissedItem[]>([]);
  const synonymRef = useRef<Word[]>([]);
  const newlyMasteredRef = useRef<Word[]>([]);
  const weakenedRef = useRef<Word[]>([]);
  const updatesRef = useRef<Record<string, Word>>({});
  const recordedIdxRef = useRef<number | null>(null);
  const startRef = useRef(now());
  const sessionId = useRef(crypto.randomUUID());

  const gameLabel = (g: PracticeGame) => {
    const entry = TEST_GAME_LABELS[g];
    return entry ? (lang === "en" ? entry.en : entry.el) : g;
  };

  function recordAnswer(correct: boolean, boost: number, info?: AnswerInfo) {
    const item = queueRef.current[idx];
    if (!item) return;
    if (recordedIdxRef.current === idx) return;
    recordedIdxRef.current = idx;
    const inf = info || {};
    const w = item.word;
    const wordId = String(w.id);
    const baseWord =
      updatesRef.current[wordId] ||
      updates[wordId] ||
      w ||
      (ctx.vocab || []).find((x) => String(x.id) === wordId);
    const isFlashcard = item.type === "flashcard";
    const st = inf.status || (correct ? "exact" : "wrong");
    const nt = { ...tallyRef.current };
    let nm = missedRef.current;
    let ns = synonymRef.current;

    if (isFlashcard) {
      nt.exposures += 1;
      if (correct) {
        nt.exposuresGood += 1;
      } else {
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

    // Track words that newly earned Mastery or Retained in this test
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

    // Track Mastered words that weakened after a failed Schreiben check
    if (
      prevMastery.mastered &&
      !nextMastery.mastered &&
      !weakenedRef.current.some((x) => String(x.id) === String(updatedWord.id))
    ) {
      const nextWeak = [...weakenedRef.current, updatedWord];
      weakenedRef.current = nextWeak;
      setWeakenedWords(nextWeak);
    }

    // Strictly ONE appearance per word per Test: each word advances one Triad step per test.
    const nu: Record<string, Word> = { ...updatesRef.current, [wordId]: updatedWord };
    tallyRef.current = nt;
    missedRef.current = nm;
    synonymRef.current = ns;
    updatesRef.current = nu;
    setTally(nt);
    setMissed(nm);
    setSynonymWords(ns);
    setUpdates(nu);
    onUpdateWords({ [wordId]: updatedWord });
  }

  function advanceQuestion() {
    if (idx + 1 < queueRef.current.length) {
      setIdx(idx + 1);
    } else {
      const nt = tallyRef.current;
      const scored = nt.exact + nt.near + nt.wrong;
      setSummary({
        total: scored || queueRef.current.length,
        scored,
        questionsTotal: queueRef.current.length,
        exposures: nt.exposures,
        exposuresGood: nt.exposuresGood,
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
            border: `4px solid ${pct >= 80 ? "#2F5E45" : pct >= 50 ? "#9A6B2F" : "#A63428"}`,
            background: "#FCF9F2",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span className="ww-display" style={{ fontSize: 28, fontWeight: 700, color: "#211B18" }}>
            {pct}%
          </span>
        </div>
        <div className="ww-display" style={{ fontSize: 20, fontWeight: 600, textAlign: "center", color: "#211B18" }}>
          {scopeLabel
            ? t(`Αποτέλεσμα τεστ · ${scopeLabel}`, `Test Result · ${scopeLabel}`)
            : scope === "b2"
              ? t("Αποτέλεσμα τεστ B2", "B2 Test Result")
              : scope === "b1"
                ? t("Αποτέλεσμα τεστ B1", "B1 Test Result")
                : t("Αποτέλεσμα τεστ", "Test Result")}
        </div>
        {newlyMastered.length > 0 && (
          <div
            className="ww-tag-card"
            style={{
              width: "100%",
              maxWidth: 340,
              padding: "11px 14px",
              border: "1px solid rgba(47,94,69,0.28)",
              background: "rgba(47,94,69,0.08)",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: "#2F5E45" }}>
              {t(
                `${newlyMastered.length} ${newlyMastered.length === 1 ? "νέα κατάκτηση" : "νέες κατακτήσεις"} (Mastered)!`,
                `${newlyMastered.length} ${newlyMastered.length === 1 ? "word" : "words"} newly Mastered!`,
              )}
            </div>
            <div style={{ fontSize: 12, color: "#264B37", marginTop: 2 }}>
              {newlyMastered.map((w) => w.word).join(", ")}
            </div>
          </div>
        )}
        {weakenedWords.length > 0 && (
          <div
            className="ww-tag-card"
            style={{
              width: "100%",
              maxWidth: 340,
              padding: "11px 14px",
              border: "1px solid rgba(166,52,40,0.28)",
              background: "rgba(166,52,40,0.08)",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#A63428" }}>
              {t(
                `${weakenedWords.length} ${weakenedWords.length === 1 ? "λέξη έχασε" : "λέξεις έχασαν"} το Mastered και θα ξαναεμφανιστούν`,
                `${weakenedWords.length} ${weakenedWords.length === 1 ? "word lost" : "words lost"} Mastered and will return to tests`,
              )}
            </div>
            <div style={{ fontSize: 12, color: "#7B261E", marginTop: 2 }}>
              {weakenedWords.map((w) => w.word).join(", ")}
            </div>
          </div>
        )}
        <div style={{ fontSize: 13.5, color: "#3D3530", textAlign: "center", lineHeight: 1.7 }}>
          {t("Ακριβή:", "Exact:")} <strong>{summary.exact}</strong> · {t("Σχεδόν σωστά:", "Almost right:")}{" "}
          <strong>{summary.near}</strong> · {t("Λάθος:", "Wrong:")} <strong>{summary.wrong}</strong>
          {summary.scored > 0 ? (
            <> ({t(`από ${summary.scored} βαθμολογημένες`, `of ${summary.scored} graded`)})</>
          ) : null}
          <br />
          {summary.exposures > 0 && (
            <>
              {t("Κάρτες:", "Flashcards:")} <strong>{summary.exposures}</strong>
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
            <div style={{ fontSize: 11.5, color: "#84776D", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>
              {t("Για επανάληψη", "To review")}
            </div>
            {summary.missed.map((m, i) => (
              <div
                key={`${m.word.id || m.word.word}-${i}`}
                style={{ fontSize: 14, padding: "6px 0", borderBottom: i < summary.missed.length - 1 ? "1px solid #EAE2D3" : "none" }}
              >
                <div>
                  <strong style={{ color: "#211B18" }}>{m.word.word}</strong>{" "}
                  <span style={{ color: "#5C5149" }}>— {wordPrimaryMeanings(m.word, lang)[0]}</span>
                </div>
                <div style={{ fontSize: 11.5, color: "#A63428", marginTop: 2 }}>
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
          <div style={{ fontSize: 12.5, color: "#5C5149", textAlign: "center", maxWidth: 340, lineHeight: 1.5 }}>
            {t(
              `Έδωσες συνώνυμο για: ${summary.synonymWords.map((m) => m.word).join(", ")} — δεν μετρήθηκαν ως σωστά, ούτε ως λάθη.`,
              `You gave a synonym for: ${summary.synonymWords.map((m) => m.word).join(", ")} — counted as neither right nor wrong.`,
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => onFinish(summary)}
          className="ww-btn-primary mt-1.5 w-full max-w-[340px] px-8 py-3.5 text-[14px] font-bold"
        >
          {t("Τέλος", "Done")}
        </button>
      </div>
    );
  }

  if (!queue.length) {
    return (
      <div style={{ textAlign: "center", padding: 40, color: "#5C5149" }}>
        {t("Δεν υπάρχουν διαθέσιμες λέξεις για το τεστ.", "No available words for this test.")}
      </div>
    );
  }

  const item = queue[idx];
  if (!item) return null;
  const mcPool = distractorPool && distractorPool.length >= 4 ? distractorPool : ctx.vocab;
  const latestItemWord = updates[String(item.word.id)] || item.word;
  const itemMastery = mastery(latestItemWord);
  const showTriadDots = !itemMastery.mastered && !itemMastery.triad.weakened;

  return (
    <div style={{ padding: "6px 18px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
      <div style={{ width: "100%", maxWidth: 340 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 11,
            color: "#84776D",
            marginBottom: 6,
            gap: 6,
          }}
        >
          <button
            type="button"
            onClick={onExit}
            style={{ background: "none", border: "none", color: "#5C5149", fontSize: 12.5, padding: 0, fontWeight: 600 }}
          >
            {t("← Έξοδος", "← Exit")}
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
            {(scopeLabel || scope === "b2" || scope === "b1") && (
              <Pill color="#6E242B" bg="rgba(110,36,43,0.10)">
                {scopeLabel || (scope === "b1" ? "B1" : "B2")}
              </Pill>
            )}
            <span className="ww-mono" style={{ color: "#5C5149", fontWeight: 600 }}>
              {gameLabel(item.type)} · {idx + 1}/{queue.length}
            </span>
          </div>
        </div>
        <div style={{ height: 5, background: "#EAE2D3", borderRadius: 999, overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              width: `${(idx / queue.length) * 100}%`,
              background: "#6E242B",
              transition: "width 0.3s",
            }}
          />
        </div>
        {showTriadDots && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              marginTop: 8,
              fontSize: 11,
              color: "#5C5149",
            }}
          >
            {[
              { done: itemMastery.triad.flashcard, active: item.type === "flashcard", label: t("Κάρτα", "Card") },
              { done: itemMastery.triad.mc, active: item.type === "mc", label: "MC" },
              {
                done: itemMastery.triad.typed,
                active: item.type === "fill" || item.type === "context" || item.type === "recall",
                label: "Schreiben",
              },
            ].map((step) => (
              <span
                key={step.label}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                  fontWeight: step.active ? 700 : 500,
                  color: step.done ? "#2F5E45" : step.active ? "#6E242B" : "#84776D",
                  borderBottom: step.active ? "1.5px solid #6E242B" : "1.5px solid transparent",
                  paddingBottom: 1,
                }}
              >
                {step.done && <span aria-hidden="true">✓</span>}
                {step.label}
              </span>
            ))}
          </div>
        )}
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

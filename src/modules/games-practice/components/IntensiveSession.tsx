import { useEffect, useRef, useState } from "react";
import { useAppLang } from "@/core/i18n";
import { useAppContext } from "@/core/navigation";
import { Pill } from "@/core/ui";
import { now } from "@/core/utils";
import type { Word } from "@/core/types";
import {
  applyAnswer,
  hasPriorDayActiveSuccess,
  isMasteredToday,
  todayBatchProgress,
  todayWordProgress,
} from "@/modules/mastery-engine";
import type { AnswerInfo, IntensiveSessionResult, PracticeQuestionItem } from "../model/types";
import {
  createAdaptiveSchedulerState,
  pickNextAdaptiveWord,
  recordAdaptiveAnswer,
} from "../services/adaptive-session-scheduler";
import { buildPracticeQuestion, pickIntensiveType } from "../services/question-builder";
import { HEUTE_LERNEN_BONUS_STEP } from "../services/study-planner";
import { FillQ } from "./games/FillQ";
import { FlashcardQ } from "./games/FlashcardQ";
import { McQ } from "./games/McQ";
import { RecallQ } from "./games/RecallQ";

export interface IntensiveWaveInfo {
  current: number;
  total: number;
  nextWaveCount: number;
  dailyNewCompleted?: number;
  dailyNewCap?: number;
  dailyCapReached?: boolean;
  onNextWave: (res: IntensiveSessionResult, finalWords: Word[]) => void;
}

export interface IntensiveSessionProps {
  initialWords: Word[];
  onUpdateWords: (updated: Word[]) => void;
  onFinish: (res: IntensiveSessionResult) => void;
  onExit: () => void;
  distractorPool?: Word[];
  scopeLabel?: string | null;
  canAddBonus?: boolean;
  onAddBonus?: (res: IntensiveSessionResult) => void;
  waveInfo?: IntensiveWaveInfo | null;
}

export function IntensiveSession({
  initialWords,
  onUpdateWords,
  onFinish,
  onExit,
  distractorPool,
  scopeLabel = null,
  canAddBonus = false,
  onAddBonus,
  waveInfo = null,
}: IntensiveSessionProps) {
  const ctx = useAppContext();
  const { t } = useAppLang();
  const [liveWords, setLiveWords] = useState<Word[]>(() => initialWords.map((w) => ({ ...w })));
  const [currentItem, setCurrentItem] = useState<PracticeQuestionItem | null>(null);
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(false);
  const startTimeRef = useRef(now());
  const sessionId = useRef(crypto.randomUUID());
  const schedulerRef = useRef(createAdaptiveSchedulerState());
  const recordedRoundRef = useRef<number | null>(null);
  const liveRef = useRef(liveWords);
  liveRef.current = liveWords;

  const [hadPhase1] = useState(() => {
    const ts = now();
    return initialWords.some(
      (w) =>
        !isMasteredToday(w, ts) &&
        todayWordProgress(w, ts) === 0 &&
        !hasPriorDayActiveSuccess(w, ts) &&
        pickIntensiveType(w, ts) === "flashcard",
    );
  });

  const deferredSet = new Set(schedulerRef.current.deferredIds || []);
  const remaining = liveWords.filter((w) => !isMasteredToday(w) && !deferredSet.has(String(w.id)));
  const deferredCount = liveWords.filter((w) => !isMasteredToday(w) && deferredSet.has(String(w.id))).length;
  const batch = todayBatchProgress(liveWords);
  const masteredCount = batch.completed;

  const currentTs = now();
  const phase1RemainingCount = remaining.filter((w) => {
    const id = String(w.id);
    if (schedulerRef.current.slots[id]) return false;
    if (todayWordProgress(w, currentTs) > 0 || hasPriorDayActiveSuccess(w, currentTs)) return false;
    return pickIntensiveType(w, currentTs) === "flashcard";
  }).length;
  const inPhase1 = hadPhase1 && (phase1RemainingCount > 0 || currentItem?.type === "flashcard");

  useEffect(() => {
    if (currentItem) return;
    if (remaining.length === 0) {
      setDone(true);
      return;
    }
    const ts = now();
    const next = pickNextAdaptiveWord(remaining, schedulerRef.current, ts, { phase1First: true });
    if (!next) return;
    setCurrentItem(buildPracticeQuestion(next, pickIntensiveType(next, ts)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentItem, liveWords]);

  if (done) {
    const elapsedMs = now() - startTimeRef.current;
    const dailyCapReached = Boolean(waveInfo?.dailyCapReached);
    const dailyNewCompleted = waveInfo?.dailyNewCompleted;
    const dailyNewCap = waveInfo?.dailyNewCap ?? 30;
    return (
      <div
        className="ww-pop"
        style={{
          padding: "40px 24px",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 16,
        }}
      >
        <div
          style={{
            width: 88,
            height: 88,
            borderRadius: "50%",
            border: "4px solid #2F5E45",
            background: "#FCF9F2",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span className="ww-display" style={{ fontSize: 30, fontWeight: 700, color: "#2F5E45" }}>
            ✓
          </span>
        </div>
        <div className="ww-display" style={{ fontSize: 22, fontWeight: 600, color: "#211B18" }}>
          {dailyCapReached
            ? t(
                `Ολοκληρώσατε το όριο των ${dailyNewCap} νέων λέξεων!`,
                `You reached the ${dailyNewCap}-word daily goal!`,
              )
            : waveInfo
              ? t(
                  `Κύμα ${waveInfo.current}/${waveInfo.total} ολοκληρώθηκε!`,
                  `Wave ${waveInfo.current}/${waveInfo.total} complete!`,
                )
              : t("Η σημερινή εξάσκηση ολοκληρώθηκε!", "Today's practice is complete!")}
        </div>
        <div style={{ fontSize: 13.5, color: "#5C5149", lineHeight: 1.55, maxWidth: 340 }}>
          {dailyCapReached
            ? t(
                `Έφτασες τις ${dailyNewCompleted ?? dailyNewCap}/${dailyNewCap} νέες λέξεις — το βέλτιστο ημερήσιο όριο για τη μνήμη. Άφησε τον εγκέφαλο να τις εδραιώσει με επαναλήψεις αύριο.`,
                `You learned ${dailyNewCompleted ?? dailyNewCap}/${dailyNewCap} new words — the optimal daily memory ceiling. Let your brain consolidate them with tomorrow's reviews.`,
              )
            : deferredCount > 0
              ? t(
                  `${masteredCount} λέξεις ολοκληρώθηκαν για σήμερα · ${deferredCount} δύσκολες λέξεις αποθηκεύτηκαν για αύριο ώστε να προχωράς ομαλά.`,
                  `${masteredCount} words completed today · ${deferredCount} tricky words were saved for tomorrow to keep your pace smooth.`,
                )
              : t(
                  `${liveWords.length} λέξεις ολοκληρώθηκαν για σήμερα · η μακροπρόθεσμη κατάκτηση κρίνεται στις επαναλήψεις.`,
                  `${liveWords.length} words completed for today · long-term mastery is verified across spaced reviews.`,
                )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", maxWidth: 260, marginTop: 6 }}>
          {waveInfo && !dailyCapReached && waveInfo.nextWaveCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const finalWords = liveRef.current;
                onUpdateWords(finalWords);
                waveInfo.onNextWave(
                  {
                    elapsedMs,
                    masteredCount,
                    total: finalWords.length,
                  },
                  finalWords,
                );
              }}
              style={{
                width: "100%",
                padding: "13px 24px",
                borderRadius: 999,
                background: "#2F5E45",
                border: "none",
                color: "#FAF5EB",
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              {t(
                `Επόμενο κύμα (+${waveInfo.nextWaveCount} λέξεις)`,
                `Next wave (+${waveInfo.nextWaveCount} words)`,
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const finalWords = liveRef.current;
              onUpdateWords(finalWords);
              onFinish({ elapsedMs, masteredCount, total: finalWords.length });
            }}
            style={{
              width: "100%",
              padding: "13px 24px",
              borderRadius: 999,
              background: "#6E242B",
              border: "none",
              color: "#FAF5EB",
              fontWeight: 700,
              fontSize: 14,
            }}
          >
            {t("Τέλεια!", "Awesome!")}
          </button>
          {!waveInfo && canAddBonus && onAddBonus && (
            <button
              type="button"
              onClick={() => {
                const finalWords = liveRef.current;
                onUpdateWords(finalWords);
                onAddBonus({ elapsedMs, masteredCount, total: finalWords.length });
              }}
              style={{
                width: "100%",
                padding: "12px 24px",
                borderRadius: 999,
                background: "#2F5E45",
                border: "none",
                color: "#FAF5EB",
                fontWeight: 700,
                fontSize: 13.5,
              }}
            >
              {t(`Συνέχισε με +${HEUTE_LERNEN_BONUS_STEP} λέξεις`, `Continue with +${HEUTE_LERNEN_BONUS_STEP} words`)}
            </button>
          )}
        </div>
      </div>
    );
  }
  if (!currentItem) return null;

  const baseCurrentWord =
    liveWords.find((w) => String(w.id) === String(currentItem.word.id)) || currentItem.word;

  function recordAnswer(correct: boolean, boost: number, info?: AnswerInfo) {
    if (!currentItem) return;
    if (recordedRoundRef.current === round) return;
    recordedRoundRef.current = round;
    const inf = info || {};
    const targetId = String(currentItem.word.id);
    const latestBase = liveRef.current.find((w) => String(w.id) === targetId) || baseCurrentWord;
    const resolvedPrompt = inf.prompt || currentItem.context || latestBase.word;
    const resolvedContext = currentItem.context || resolvedPrompt;
    const updated = applyAnswer(latestBase, correct, boost, {
      ...inf,
      id: `${sessionId.current}:r:${round}`,
      mode: currentItem.type,
      prompt: resolvedPrompt,
      context: resolvedContext,
      contextId: `${currentItem.type}:${resolvedContext}`,
      sessionId: sessionId.current,
    });
    schedulerRef.current = recordAdaptiveAnswer(schedulerRef.current, updated, {
      mode: currentItem.type,
      correct,
      selfRating: inf.selfRating ?? null,
      status: inf.status,
      hintUsed: inf.hintUsed,
      nowTs: now(),
    });
    const nextLive = liveRef.current.map((w) => (String(w.id) === String(updated.id) ? updated : w));
    liveRef.current = nextLive;
    setLiveWords(nextLive);
    onUpdateWords([updated]);
  }

  function advanceQuestion() {
    setRound((r) => r + 1);
    setCurrentItem(null);
  }

  const mcWords = distractorPool && distractorPool.length >= 4 ? distractorPool : liveWords;

  return (
    <div style={{ padding: "6px 18px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
      <div style={{ width: "100%", maxWidth: 340, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <button
          type="button"
          onClick={onExit}
          style={{ background: "none", border: "none", color: "#5C5149", fontSize: 12.5, padding: 0, fontWeight: 600 }}
        >
          {t("← Έξοδος", "← Exit")}
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {waveInfo && (
            <Pill color="#2F5E45" bg="rgba(47,94,69,0.12)">
              {t(`Κύμα ${waveInfo.current}/${waveInfo.total}`, `Wave ${waveInfo.current}/${waveInfo.total}`)}
            </Pill>
          )}
          {scopeLabel && (
            <Pill color="#6E242B" bg="rgba(110,36,43,0.10)">
              {scopeLabel}
            </Pill>
          )}
          <span
            className="ww-mono"
            style={{
              fontSize: 11.5,
              color: batch.pct >= 90 ? "#2F5E45" : "#5C5149",
              fontWeight: batch.pct >= 90 ? 700 : 500,
            }}
          >
            {masteredCount}/{liveWords.length} · {batch.pct}%
          </span>
        </div>
      </div>
      <div style={{ width: "100%", maxWidth: 340 }}>
        <div style={{ height: 5, background: "#EAE2D3", borderRadius: 999, overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${batch.pct}%`, background: "#2F5E45", transition: "width 0.3s" }} />
        </div>
        {hadPhase1 && (
          <div
            className="ww-mono"
            style={{
              marginTop: 6,
              fontSize: 11,
              fontWeight: 600,
              color: inPhase1 ? "#784A10" : "#2F5E45",
              textAlign: "center",
            }}
          >
            {inPhase1
              ? t("Φάση 1/2 · Αναστροφή & αξιολόγηση", "Phase 1/2 · Flip & self-rate")
              : t("Φάση 2/2 · Ενεργή εξάσκηση", "Phase 2/2 · Active practice")}
          </div>
        )}
      </div>
      {currentItem.type === "flashcard" && (
        <FlashcardQ key={round} item={currentItem} onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
      {currentItem.type === "mc" && (
        <McQ key={round} item={currentItem} allWords={mcWords} onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
      {(currentItem.type === "fill" || currentItem.type === "context") && (
        <FillQ key={round} item={currentItem} onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
      {currentItem.type === "recall" && (
        <RecallQ key={round} item={currentItem} allWords={ctx.vocab} onRecord={recordAnswer} onNext={advanceQuestion} />
      )}
    </div>
  );
}


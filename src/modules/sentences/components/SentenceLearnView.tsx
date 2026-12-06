import React, { useState, useMemo } from "react";
import {
  ChevronRight,
  ChevronLeft,
  Flame,
  Layers,
  Sparkles,
  Volume2,
  RotateCcw,
  X,
} from "lucide-react";
import {
  SENTENCE_TYPE_LABELS,
  SENTENCE_STATUS_LABELS,
  buildSentenceSession,
  computeSentenceMastery,
  computeSentenceStats,
  isSentenceDue,
  sortSentencesByPriority,
  type SentenceEntry,
  type SentenceMeta,
  type SentencePracticeQuestion,
  type SentenceAnswerVerdict,
  type SentenceExerciseMode,
} from "../services/sentence-engine";
import {
  useAppLang,
  sentencePrimaryMeaning,
  sentenceSecondaryMeaning,
  sentenceUsage,
  sentenceMemoryHook,
} from "@/core/i18n";
import { speakGerman } from "@/core/storage/phrase-store";
import SentencePracticeRunner from "./SentencePracticeRunner";

interface Props {
  sentences: SentenceEntry[];
  meta: SentenceMeta;
  onRecordAnswer: (
    entryId: string,
    payload: {
      mode: SentenceExerciseMode;
      verdict: SentenceAnswerVerdict;
      hintUsed: boolean;
      promptKey: string;
    },
  ) => SentenceEntry | null;
  onOpenExercises: () => void;
}

export default function SentenceLearnView({
  sentences,
  meta,
  onRecordAnswer,
  onOpenExercises,
}: Props) {
  const { lang, t } = useAppLang();
  const [activeSession, setActiveSession] = useState<{
    title: string;
    questions: SentencePracticeQuestion[];
    mode: "guided" | "mastery_focus";
  } | null>(null);
  const [flashcards, setFlashcards] = useState<SentenceEntry[] | null>(null);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const stats = useMemo(() => computeSentenceStats(sentences, meta), [sentences, meta]);
  const dueSentences = useMemo(
    () => sortSentencesByPriority(sentences.filter((s) => isSentenceDue(s))),
    [sentences],
  );
  const consolidatingOrReady = useMemo(
    () =>
      sentences.filter((s) => {
        const st = computeSentenceMastery(s).status;
        return st === "learning" || st === "consolidating";
      }),
    [sentences],
  );

  function startGuided() {
    const source = dueSentences.length > 0 ? dueSentences : sentences;
    const questions = buildSentenceSession(source, "guided", sentences, {
      limit: 10,
      promptLanguage: lang,
    });
    setActiveSession({
      title: t("Ημερήσια Εκμάθηση (Sätze)", "Daily Learning (Sätze)"),
      questions,
      mode: "guided",
    });
  }

  function startMasteryFocus() {
    const source = consolidatingOrReady.length > 0 ? consolidatingOrReady : sentences;
    const questions = buildSentenceSession(source, "schreiben", sentences, {
      limit: 8,
      promptLanguage: lang,
    });
    setActiveSession({
      title: t("Ενεργή Ανάκληση (Schreiben)", "Active Recall (Schreiben)"),
      questions,
      mode: "mastery_focus",
    });
  }

  function startFlashcards() {
    const deck = sortSentencesByPriority(sentences).slice(0, 15);
    setFlashcards(deck);
    setCardIdx(0);
    setFlipped(false);
  }

  // Active Practice Runner
  if (activeSession) {
    return (
      <SentencePracticeRunner
        questions={activeSession.questions}
        title={activeSession.title}
        onRecordAnswer={onRecordAnswer}
        onFinish={() => setActiveSession(null)}
        onRestart={() => {
          if (activeSession.mode === "guided") startGuided();
          else startMasteryFocus();
        }}
      />
    );
  }

  // Interactive Flashcards Deck (light exposure only, never inflates Mastered)
  if (flashcards && flashcards.length > 0) {
    const card = flashcards[cardIdx]!;
    const typeMeta = SENTENCE_TYPE_LABELS[card.type];
    const statusMeta = SENTENCE_STATUS_LABELS[computeSentenceMastery(card).status];
    const primaryMeaning = sentencePrimaryMeaning(card, lang);
    const secondaryMeaning = sentenceSecondaryMeaning(card, lang);

    function advanceCard(delta: number) {
      if (delta > 0) {
        onRecordAnswer(card.id, {
          mode: "flashcard",
          verdict: "exact",
          hintUsed: false,
          promptKey: `${card.id}::flashcard`,
        });
      }
      const next = cardIdx + delta;
      if (next >= flashcards!.length) {
        setFlashcards(null);
      } else if (next >= 0) {
        setCardIdx(next);
        setFlipped(false);
      }
    }

    return (
      <div className="px-5 py-4 pb-8">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setFlashcards(null)}
            aria-label={t("Κλείσιμο Flashcards", "Close Flashcards")}
            className="ww-icon-btn h-9 w-9"
          >
            <X size={16} />
          </button>
          <div className="text-center">
            <div className="text-xs font-semibold text-[#211B18]">
              {t("Flashcards (Μελέτη)", "Flashcards (Study)")}
            </div>
            <div className="ww-mono text-[11px] text-[#5C5149]">
              {cardIdx + 1} / {flashcards.length}
            </div>
          </div>
          <button
            type="button"
            onClick={() => speakGerman(card.sentence)}
            aria-label={t("Ακρόαση κάρτας", "Listen to card")}
            className="ww-icon-btn h-9 w-9 text-[#211B18]"
          >
            <Volume2 size={16} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="ww-pop ww-tag-card mt-5 flex min-h-[300px] w-full flex-col justify-between p-6 text-left"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="ww-mono rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
              style={{ color: typeMeta.color, background: typeMeta.bg }}
            >
              {typeMeta.de}
            </span>
            <span className="ww-mono rounded-full bg-[#EAE2D3] px-2 py-0.5 text-[10px] font-semibold text-[#5C5149]">
              {card.cefr}
            </span>
            <span
              className="ww-mono rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{ color: statusMeta.color, background: statusMeta.bg }}
            >
              {statusMeta.label}
            </span>
          </div>

          <div className="my-6">
            <div className="ww-display text-2xl font-bold leading-snug text-[#211B18]">
              {card.sentence}
            </div>
            {card.context && <div className="mt-2 text-xs text-[#5C5149]">{card.context}</div>}

            {flipped ? (
              <div className="ww-pop mt-5 space-y-2.5 border-t border-[#EAE2D3] pt-4">
                <div className="text-base font-semibold text-[#2F5E45]">{primaryMeaning}</div>
                {secondaryMeaning && (
                  <div className="text-xs text-[#5C5149]">{secondaryMeaning}</div>
                )}
                {sentenceUsage(card, lang) && (
                  <div className="text-xs text-[#5C5149]">{sentenceUsage(card, lang)}</div>
                )}
                {card.grammar && (
                  <div className="rounded-xl bg-[#F3ECE0] px-3 py-2 text-xs text-[#3D3530]">
                    <strong>{t("Γραμματική:", "Grammar:")}</strong> {card.grammar}
                  </div>
                )}
                {sentenceMemoryHook(card, lang) && (
                  <div className="text-xs text-[#704C1B]">{sentenceMemoryHook(card, lang)}</div>
                )}
              </div>
            ) : (
              <div className="mt-8 text-xs text-[#84776D]">
                {t(
                  "Πάτησε την κάρτα για να δεις σημασία, χρήση & γραμματική…",
                  "Tap the card to reveal meaning, usage & grammar…",
                )}
              </div>
            )}
          </div>

          <div className="text-[11px] text-[#84776D]">
            {t(
              "Οι Flashcards χρησιμεύουν για εξοικείωση · η κατάκτηση γίνεται μέσω ενεργών ασκήσεων.",
              "Flashcards are for exposure · mastery is earned through active recall exercises.",
            )}
          </div>
        </button>

        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            disabled={cardIdx === 0}
            onClick={() => advanceCard(-1)}
            className="ww-btn-secondary flex items-center justify-center gap-1 px-4 py-3 text-xs font-semibold disabled:opacity-40"
          >
            <ChevronLeft size={15} /> {t("Προηγούμενη", "Previous")}
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="ww-btn-secondary flex flex-1 items-center justify-center gap-1.5 py-3 text-xs font-semibold"
          >
            <RotateCcw size={14} /> {flipped ? t("Απόκρυψη", "Hide") : t("Αποκάλυψη", "Reveal")}
          </button>
          <button
            type="button"
            onClick={() => advanceCard(1)}
            className="ww-btn-primary flex items-center justify-center gap-1 px-5 py-3 text-xs font-semibold"
          >
            {cardIdx + 1 >= flashcards.length ? t("Τέλος", "Done") : t("Επόμενη", "Next")}{" "}
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-5 pt-4 pb-8">
      <div>
        <div className="flex items-center gap-1.5 text-[#84776D]">
          <span className="ww-mono text-[11px] uppercase tracking-wider">Sätze</span>
        </div>
        <h1 className="ww-display mt-0.5 text-[28px] font-bold leading-tight text-[#211B18]">
          Lernen
        </h1>
      </div>

      {/* Top metric row */}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <div className="ww-tag-card p-4">
          <div className="ww-display text-2xl font-bold text-[#211B18]">
            {stats.byStatus.mastered + stats.byStatus.retained}
            <span className="text-sm font-normal text-[#5C5149]"> / {stats.total}</span>
          </div>
          <div className="mt-0.5 text-xs text-[#5C5149]">Mastered &amp; Retained</div>
        </div>
        <div className="ww-tag-card p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#DFD4C0] bg-[#F4ECE0] text-[#9A6B2F]">
              <Flame size={17} strokeWidth={1.85} />
            </span>
            <span className="ww-display text-2xl font-bold text-[#211B18]">{stats.streak}</span>
          </div>
          <div className="mt-1 text-xs text-[#5C5149]">
            {t("Ημέρες σειράς (Sätze)", "Day streak (Sätze)")}
          </div>
        </div>
      </div>

      {/* Hero Guided Session Card */}
      <div className="ww-hero-card mt-4 p-6 text-[#FAF5EB]">
        <div className="ww-mono text-[11px] uppercase tracking-wider text-[#D8B780]">
          {t("Πρόγραμμα επανάληψης προτάσεων", "Sentence review schedule")}
        </div>
        <div className="ww-display mt-1.5 text-3xl font-bold text-[#FAF5EB]">
          {dueSentences.length > 0
            ? t(`${dueSentences.length} προς επανάληψη`, `${dueSentences.length} due for review`)
            : t(`${sentences.length} προτάσεις`, `${sentences.length} sentences`)}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#E7DDD0]">
          {t(
            "Επιλέγει αυτόματα τις πιο επείγουσες προτάσεις και την άσκηση που χρειάζεται η καθεμία για να φτάσει σε Mastered & Retained.",
            "Automatically picks the most urgent sentences and the exercise each needs to reach Mastered & Retained.",
          )}
        </p>

        <button
          type="button"
          onClick={startGuided}
          disabled={sentences.length === 0}
          className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D8B780]/55 bg-[#FAF5EB] py-3.5 text-sm font-bold text-[#211B18] shadow-[0_4px_14px_rgba(33,27,24,0.16)] transition hover:bg-[#FFFDF7] disabled:opacity-50"
        >
          {t("Έναρξη εκμάθησης", "Start learning")} <ChevronRight size={16} className="text-[#6E242B]" />
        </button>

        <button
          type="button"
          onClick={startFlashcards}
          disabled={sentences.length === 0}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D8B780]/40 bg-[#FAF5EB]/12 py-3 text-xs font-semibold text-[#FAF5EB] transition hover:bg-[#FAF5EB]/18 disabled:opacity-50"
        >
          <Layers size={14} className="text-[#D8B780]" />{" "}
          {t("Flashcards (Μελέτη καρτών)", "Flashcards (Study deck)")}
        </button>
      </div>

      {/* Quick Mastery Focus & Exercises Shortcut */}
      <div className="mt-4 space-y-2.5">
        <button
          type="button"
          onClick={startMasteryFocus}
          disabled={sentences.length === 0}
          className="ww-tag-card flex w-full items-center justify-between gap-3 p-4 text-left transition hover:border-[#C2B39B]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DFD4C0] bg-[#F4ECE0] text-[#6E242B]">
              <Sparkles size={18} strokeWidth={1.85} />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#211B18]">
                {t("Πλήρης Ανάκληση (Schreiben)", "Full Recall (Schreiben)")}
              </div>
              <div className="text-xs text-[#5C5149]">
                {consolidatingOrReady.length > 0
                  ? t(
                      `${consolidatingOrReady.length} προτάσεις σε εξέλιξη προς Mastered`,
                      `${consolidatingOrReady.length} sentences progressing toward Mastered`,
                    )
                  : t(
                      "Γράψε ολόκληρες προτάσεις από μνήμης",
                      "Type complete sentences from memory",
                    )}
              </div>
            </div>
          </div>
          <ChevronRight size={17} className="text-[#84776D]" />
        </button>

        <button
          type="button"
          onClick={onOpenExercises}
          className="ww-tag-card flex w-full items-center justify-between gap-3 p-4 text-left transition hover:border-[#C2B39B]"
        >
          <div>
            <div className="text-sm font-semibold text-[#211B18]">
              {t("Επιλογή συγκεκριμένης άσκησης (Übungen)", "Choose a specific exercise (Übungen)")}
            </div>
            <div className="text-xs text-[#84776D]">
              Bedeutung · Erinnern · Lückentext · Situation · Schreiben
            </div>
          </div>
          <ChevronRight size={17} className="text-[#84776D]" />
        </button>
      </div>

      {/* Today summary */}
      <div className="ww-tag-card mt-4 p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#211B18]">
            {t("Σήμερα (Sätze)", "Today (Sätze)")}
          </span>
          <span className="ww-mono text-[#84776D]">
            {stats.todayAttempts} {t("προσπάθειες", "attempts")} · {stats.todayUnique}{" "}
            {t("προτάσεις", "sentences")}
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EAE2D3]">
          <div
            className="h-full rounded-full bg-[#2F5E45] transition-all"
            style={{ width: `${Math.min(100, Math.round((stats.todayUnique / 10) * 100))}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-[#84776D]">
          <span>{t("Ημερήσιος στόχος: 10 προτάσεις", "Daily goal: 10 sentences")}</span>
          <span>
            {t("Ακρίβεια σήμερα:", "Today's accuracy:")}{" "}
            {stats.todayAccuracy !== null ? `${stats.todayAccuracy}%` : "—"}
          </span>
        </div>
      </div>
    </div>
  );
}

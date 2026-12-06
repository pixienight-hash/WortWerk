import React, { useState, useMemo } from "react";
import {
  BookOpenCheck,
  Brain,
  PenLine,
  MessageSquareText,
  Keyboard,
  Shuffle,
  ChevronRight,
} from "lucide-react";
import {
  SENTENCE_ONLY_TYPES,
  SENTENCE_CEFR_LEVELS,
  SENTENCE_TYPE_LABELS,
  buildSentenceSession,
  type SentenceEntry,
  type SentenceType,
  type SentenceCefr,
  type SentencePracticeQuestion,
  type SentenceAnswerVerdict,
  type SentenceExerciseMode,
} from "../services/sentence-engine";
import { useAppLang } from "@/core/i18n";
import SentencePracticeRunner from "./SentencePracticeRunner";

type ExerciseChoice = Exclude<SentenceExerciseMode, "flashcard"> | "mix";

const EXERCISE_CARDS: Array<{
  id: ExerciseChoice;
  titleEl: string;
  titleEn: string;
  tag: string;
  descEl: string;
  descEn: string;
  weightEl: string;
  weightEn: string;
  color: string;
  bg: string;
  border: string;
  icon: typeof BookOpenCheck;
}> = [
  {
    id: "bedeutung",
    titleEl: "Bedeutung",
    titleEn: "Bedeutung",
    tag: "A",
    descEl:
      "Εμφανίζεται η γερμανική πρόταση και επιλέγεις τη σωστή ελληνική ή αγγλική σημασία.",
    descEn: "See the German sentence and choose the right English or Greek meaning.",
    weightEl: "Αναγνώριση",
    weightEn: "Recognition",
    color: "#2F5E45",
    bg: "#E8EFEA",
    border: "#C6D5CA",
    icon: BookOpenCheck,
  },
  {
    id: "erinnern",
    titleEl: "Erinnern",
    titleEn: "Erinnern",
    tag: "B",
    descEl: "Εμφανίζεται η ελληνική σημασία και ανακαλείς τη γερμανική πρόταση.",
    descEn: "See the English meaning and recall the German sentence.",
    weightEl: "Ενεργή ανάκληση",
    weightEn: "Active recall",
    color: "#784A10",
    bg: "#F3E8D2",
    border: "#DFCCA8",
    icon: Brain,
  },
  {
    id: "lueckentext",
    titleEl: "Lückentext",
    titleEn: "Lückentext",
    tag: "C",
    descEl: "Η πρόταση εμφανίζεται με ένα ή περισσότερα κενά που πρέπει να συμπληρωθούν.",
    descEn: "The sentence appears with one or more blanks to fill in.",
    weightEl: "Ενεργή ανάκληση",
    weightEn: "Active recall",
    color: "#2A4B6C",
    bg: "#E9EEF4",
    border: "#C7D2DE",
    icon: PenLine,
  },
  {
    id: "situation",
    titleEl: "Situation",
    titleEn: "Situation",
    tag: "D",
    descEl:
      "Εμφανίζεται μια καθημερινή ή επαγγελματική περίσταση και επιλέγεις την κατάλληλη πρόταση.",
    descEn: "See an everyday or workplace situation and pick the fitting sentence.",
    weightEl: "Εφαρμογή σε πλαίσιο",
    weightEn: "Contextual choice",
    color: "#3B5F7A",
    bg: "#EAEFF3",
    border: "#CBD6DF",
    icon: MessageSquareText,
  },
  {
    id: "schreiben",
    titleEl: "Schreiben",
    titleEn: "Schreiben",
    tag: "E",
    descEl:
      "Πληκτρολογείς ολόκληρη την πρόταση από μνήμης με αυστηρή αξιολόγηση δομής & ορθογραφίας.",
    descEn: "Type the entire sentence from memory with strict structure & spelling evaluation.",
    weightEl: "Απαραίτητο για Mastered",
    weightEn: "Required for Mastered",
    color: "#6E242B",
    bg: "#F4E7E4",
    border: "#DEC3BF",
    icon: Keyboard,
  },
  {
    id: "mix",
    titleEl: "Mix (Όλες οι ασκήσεις)",
    titleEn: "Mix (All exercises)",
    tag: "★",
    descEl: "Συνδυασμός όλων των ασκήσεων σε έναν ολοκληρωμένο γύρο εξάσκησης.",
    descEn: "Combination of all 5 exercises in one complete practice round.",
    weightEl: "Ολοκληρωμένη εξάσκηση",
    weightEn: "Complete practice",
    color: "#211B18",
    bg: "#EFE8DA",
    border: "#D8CEBC",
    icon: Shuffle,
  },
];

interface Props {
  sentences: SentenceEntry[];
  onRecordAnswer: (
    entryId: string,
    payload: {
      mode: SentenceExerciseMode;
      verdict: SentenceAnswerVerdict;
      hintUsed: boolean;
      promptKey: string;
    },
  ) => SentenceEntry | null;
}

export default function SentenceExercisesView({ sentences, onRecordAnswer }: Props) {
  const { lang, isEn, t } = useAppLang();
  const [cefrFilter, setCefrFilter] = useState<SentenceCefr | "all">("all");
  const [typeFilter, setTypeFilter] = useState<SentenceType | "all">("all");
  const [sessionSize, setSessionSize] = useState<number>(8);
  const [active, setActive] = useState<{
    mode: ExerciseChoice;
    title: string;
    questions: SentencePracticeQuestion[];
  } | null>(null);

  const filteredPool = useMemo(() => {
    return sentences.filter((s) => {
      if (cefrFilter !== "all" && s.cefr !== cefrFilter) return false;
      if (typeFilter !== "all" && s.type !== typeFilter) return false;
      return true;
    });
  }, [sentences, cefrFilter, typeFilter]);

  const availableCefrs = SENTENCE_CEFR_LEVELS.filter((lvl) =>
    sentences.some((s) => s.cefr === lvl),
  );

  function startExercise(mode: ExerciseChoice, title: string) {
    if (filteredPool.length === 0) return;
    const questions = buildSentenceSession(filteredPool, mode, sentences, {
      limit: Math.min(sessionSize, filteredPool.length),
      promptLanguage: lang,
    });
    setActive({ mode, title, questions });
  }

  if (active) {
    return (
      <SentencePracticeRunner
        questions={active.questions}
        title={active.title}
        onRecordAnswer={onRecordAnswer}
        onFinish={() => setActive(null)}
        onRestart={() => startExercise(active.mode, active.title)}
      />
    );
  }

  const chipClass = (isActive: boolean) =>
    `whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
      isActive
        ? "border-[#6E242B] bg-[#6E242B] text-[#FAF5EB] shadow-xs"
        : "border-[#DDD3C1] bg-[#FCF9F2] text-[#5C5149] hover:border-[#C2B39B]"
    }`;

  return (
    <div className="px-5 pt-4 pb-8">
      <div>
        <h1 className="ww-display text-[26px] font-semibold leading-tight text-[#211B18]">
          Übungen
        </h1>
        <p className="mt-0.5 text-[13px] text-[#5C5149]">
          {t(
            `5 εξειδικευμένες ασκήσεις για προτάσεις · ${filteredPool.length} διαθέσιμες`,
            `5 dedicated exercises for sentences · ${filteredPool.length} available`,
          )}
        </p>
      </div>

      {/* Filters */}
      <div className="mt-4 space-y-2">
        <div className="ww-scrollbar-none flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setCefrFilter("all")}
            className={chipClass(cefrFilter === "all")}
          >
            {t("Όλα τα CEFR", "All CEFR")}
          </button>
          {availableCefrs.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setCefrFilter(lvl)}
              className={chipClass(cefrFilter === lvl)}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="ww-scrollbar-none flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTypeFilter("all")}
            className={chipClass(typeFilter === "all")}
          >
            {t("Όλοι οι τύποι", "All types")}
          </button>
          {SENTENCE_ONLY_TYPES.map((tp) => (
            <button
              key={tp}
              type="button"
              onClick={() => setTypeFilter(tp)}
              className={chipClass(typeFilter === tp)}
            >
              {SENTENCE_TYPE_LABELS[tp].de}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1 text-xs text-[#84776D]">
          <span>{t("Πλήθος ερωτήσεων ανά γύρο:", "Questions per round:")}</span>
          <div className="flex gap-1.5">
            {[5, 8, 12, 20].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSessionSize(n)}
                className={`ww-mono rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
                  sessionSize === n
                    ? "bg-[#6E242B] text-[#FAF5EB] shadow-xs"
                    : "border border-[#DDD3C1] bg-[#FCF9F2] text-[#5C5149] hover:border-[#C2B39B]"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Exercise Cards */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {EXERCISE_CARDS.map((card) => {
          const Icon = card.icon;
          const disabled = filteredPool.length === 0;
          const title = isEn ? card.titleEn : card.titleEl;
          const desc = isEn ? card.descEn : card.descEl;
          const weight = isEn ? card.weightEn : card.weightEl;
          return (
            <button
              key={card.id}
              type="button"
              disabled={disabled}
              onClick={() => startExercise(card.id, title)}
              className="ww-tag-card flex flex-col justify-between p-4 text-left transition hover:border-[#C2B39B] disabled:opacity-45"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-xl border"
                      style={{ color: card.color, background: card.bg, borderColor: card.border }}
                    >
                      <Icon size={18} strokeWidth={1.85} />
                    </span>
                    <div>
                      <div className="ww-display text-[17px] font-semibold text-[#211B18]">
                        {title}
                      </div>
                      <span
                        className="ww-mono text-[10px] font-semibold uppercase"
                        style={{ color: card.color }}
                      >
                        {weight}
                      </span>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-[#84776D]" />
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-[#5C5149]">{desc}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

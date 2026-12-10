import React, { useState, useRef, useEffect } from "react";
import {
  Volume2,
  Check,
  X,
  AlertTriangle,
  ChevronRight,
  RotateCcw,
  Lightbulb,
  Trophy,
  Sparkles,
} from "lucide-react";
import {
  SENTENCE_TYPE_LABELS,
  SENTENCE_STATUS_LABELS,
  evaluateSentenceAnswer,
  computeSentenceMastery,
  type SentenceEntry,
  type SentencePracticeQuestion,
  type SentenceAnswerVerdict,
  type SentenceEvalResult,
  type SentenceExerciseMode,
} from "../services/sentence-engine";
import {
  useAppLang,
  phraseTypeLabel,
  sentencePrimaryMeaning,
  sentenceSecondaryMeaning,
  sentenceUsage,
  sentenceMemoryHook,
} from "@/core/i18n";
import { speakGerman } from "@/core/storage/phrase-store";

export { speakGerman };

const UMLAUTS = ["ä", "ö", "ü", "ß", "Ä", "Ö", "Ü"] as const;

const MODE_META: Record<
  Exclude<SentenceExerciseMode, "flashcard">,
  { title: string; subtitleEl: string; subtitleEn: string; color: string; bg: string; isActive: boolean }
> = {
  bedeutung: {
    title: "Bedeutung",
    subtitleEl: "Επίλεξε τη σωστή σημασία",
    subtitleEn: "Choose the right meaning",
    color: "#2F5E45",
    bg: "rgba(47,94,69,0.13)",
    isActive: false,
  },
  erinnern: {
    title: "Erinnern",
    subtitleEl: "Ανακάλεσε τη γερμανική έκφραση",
    subtitleEn: "Recall the German expression",
    color: "#9A6B2F",
    bg: "rgba(154,107,47,0.15)",
    isActive: true,
  },
  lueckentext: {
    title: "Lückentext",
    subtitleEl: "Συμπλήρωσε τα κενά",
    subtitleEn: "Fill in the blanks",
    color: "#2A4B6C",
    bg: "rgba(42,75,108,0.13)",
    isActive: true,
  },
  situation: {
    title: "Situation",
    subtitleEl: "Επίλεξε την κατάλληλη έκφραση",
    subtitleEn: "Choose the right expression for the situation",
    color: "#3B5F7A",
    bg: "rgba(59,95,122,0.13)",
    isActive: false,
  },
  schreiben: {
    title: "Schreiben",
    subtitleEl: "Γράψε ολόκληρη την πρόταση από μνήμης",
    subtitleEn: "Type the full sentence from memory",
    color: "#6E242B",
    bg: "rgba(110,36,43,0.12)",
    isActive: true,
  },
};

interface SessionOutcome {
  entryId: string;
  sentence: string;
  mode: Exclude<SentenceExerciseMode, "flashcard">;
  verdict: SentenceAnswerVerdict;
  hintUsed: boolean;
}

interface Props {
  questions: SentencePracticeQuestion[];
  title: string;
  onRecordAnswer: (
    entryId: string,
    payload: {
      mode: SentenceExerciseMode;
      verdict: SentenceAnswerVerdict;
      hintUsed: boolean;
      promptKey: string;
    },
  ) => SentenceEntry | null;
  onFinish: () => void;
  onRestart?: () => void;
}

export default function SentencePracticeRunner({
  questions,
  title,
  onRecordAnswer,
  onFinish,
  onRestart,
}: Props) {
  const { lang, isEn, t } = useAppLang();
  const [index, setIndex] = useState(0);
  const [selectedOptId, setSelectedOptId] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [clozeInputs, setClozeInputs] = useState<string[]>([]);
  const [activeBlankIdx, setActiveBlankIdx] = useState(0);
  const [hintUsed, setHintUsed] = useState(false);
  const [checked, setChecked] = useState<{
    verdict: SentenceAnswerVerdict;
    feedback: string;
    evalResult?: SentenceEvalResult;
    blankResults?: SentenceEvalResult[];
    updatedEntry?: SentenceEntry | null;
  } | null>(null);
  const [outcomes, setOutcomes] = useState<SessionOutcome[]>([]);
  const [done, setDone] = useState(false);
  const [flipped, setFlipped] = useState(false);

  const textInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const recordedKeyRef = useRef<string | null>(null);
  const current = questions[index];

  useEffect(() => {
    setSelectedOptId(null);
    setTyped("");
    setClozeInputs(current?.blanks ? current.blanks.map(() => "") : []);
    setActiveBlankIdx(0);
    setHintUsed(false);
    setChecked(null);
    setFlipped(false);
    recordedKeyRef.current = null;
  }, [index, current?.key, current?.blanks]);

  if (questions.length === 0) {
    return (
      <div className="px-5 py-10 text-center">
        <div className="ww-tag-card p-6">
          <div className="ww-display text-lg font-semibold text-[#211B18]">
            {t("Δεν υπάρχουν διαθέσιμες ερωτήσεις", "No questions available")}
          </div>
          <p className="mt-2 text-sm text-[#5C5149]">
            {t(
              "Δοκίμασε άλλο φίλτρο ή πρόσθεσε περισσότερες προτάσεις στη συλλογή σου.",
              "Try another filter or add more sentences to your collection.",
            )}
          </p>
          <button
            type="button"
            onClick={onFinish}
            className="ww-btn-primary mt-5 px-6 py-3 text-sm font-semibold"
          >
            {t("Επιστροφή", "Back")}
          </button>
        </div>
      </div>
    );
  }

  if (done) {
    const exactCount = outcomes.filter((o) => o.verdict === "exact").length;
    const typoCount = outcomes.filter((o) => o.verdict === "typo").length;
    const wrongCount = outcomes.filter((o) => o.verdict === "wrong").length;
    const correctCount = exactCount + typoCount;
    const pct = outcomes.length > 0 ? Math.round((correctCount / outcomes.length) * 100) : 0;

    return (
      <div className="px-5 py-6">
        <div className="ww-pop ww-tag-card p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#C6D5CA] bg-[#E8EFEA] text-[#2F5E45]">
            <Trophy size={26} strokeWidth={1.85} />
          </div>
          <h2 className="ww-display mt-3 text-2xl font-bold text-[#211B18]">
            {t("Ολοκλήρωση συνεδρίας", "Session complete")}
          </h2>
          <p className="mt-1 text-sm text-[#5C5149]">{title}</p>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-[#2F5E45]/10 p-3">
              <div className="ww-display text-2xl font-bold text-[#2F5E45]">{exactCount}</div>
              <div className="text-[11px] font-medium text-[#2F5E45]">
                {t("Ακριβείς", "Exact")}
              </div>
            </div>
            <div className="rounded-2xl bg-[#9A6B2F]/14 p-3">
              <div className="ww-display text-2xl font-bold text-[#9A6B2F]">{typoCount}</div>
              <div className="text-[11px] font-medium text-[#704C1B]">
                {t("Μικρό λάθος", "Minor typo")}
              </div>
            </div>
            <div className="rounded-2xl bg-[#A63428]/10 p-3">
              <div className="ww-display text-2xl font-bold text-[#A63428]">{wrongCount}</div>
              <div className="text-[11px] font-medium text-[#A63428]">
                {t("Λανθασμένες", "Incorrect")}
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-[#F3ECE0] px-4 py-3 text-sm text-[#5C5149]">
            {t("Ποσοστό επιτυχίας:", "Success rate:")}{" "}
            <strong className="ww-mono text-[#211B18]">{pct}%</strong> ({correctCount}/
            {outcomes.length})
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            {onRestart && (
              <button
                type="button"
                onClick={onRestart}
                className="ww-btn-secondary flex flex-1 items-center justify-center gap-2 py-3 text-sm font-semibold"
              >
                <RotateCcw size={15} /> {t("Νέος γύρος", "New round")}
              </button>
            )}
            <button
              type="button"
              onClick={onFinish}
              className="ww-btn-primary flex-1 py-3 text-sm font-semibold"
            >
              {t("Τέλος", "Done")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!current) return null;

  const meta = MODE_META[current.mode];
  const typeMeta = SENTENCE_TYPE_LABELS[current.entry.type];
  const progressPct = Math.round(((index + (checked ? 1 : 0)) / questions.length) * 100);
  const primaryMeaning = sentencePrimaryMeaning(current.entry, lang);
  const secondaryMeaning = sentenceSecondaryMeaning(current.entry, lang);
  const qLang = current.promptLanguage ?? "el";

  function insertUmlaut(ch: string) {
    if (checked) return;
    if (current?.mode === "lueckentext") {
      setClozeInputs((prev) => prev.map((val, idx) => (idx === activeBlankIdx ? val + ch : val)));
    } else {
      setTyped((prev) => prev + ch);
      textInputRef.current?.focus();
    }
  }

  function handleOptionSelect(optId: string, isCorrect: boolean) {
    if (checked || !current || recordedKeyRef.current === current.key) return;
    recordedKeyRef.current = current.key;
    setSelectedOptId(optId);
    const verdict: SentenceAnswerVerdict = isCorrect ? "exact" : "wrong";
    const updated = onRecordAnswer(current.entry.id, {
      mode: current.mode,
      verdict,
      hintUsed: false,
      promptKey: current.key,
    });
    setOutcomes((prev) => [
      ...prev,
      {
        entryId: current.entry.id,
        sentence: current.entry.sentence,
        mode: current.mode,
        verdict,
        hintUsed: false,
      },
    ]);
    setChecked({
      verdict,
      feedback: isCorrect
        ? t("Σωστή επιλογή!", "Correct choice!")
        : t("Λάθος επιλογή — δες τη σωστή απάντηση.", "Wrong choice — see the correct answer."),
      updatedEntry: updated,
    });
  }

  function handleCheckTyped(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (checked || !current || recordedKeyRef.current === current.key) return;
    recordedKeyRef.current = current.key;

    if (current.mode === "lueckentext" && current.blanks) {
      const results = current.blanks.map((blank, idx) =>
        evaluateSentenceAnswer(clozeInputs[idx] ?? "", blank.answer, [], lang),
      );
      const hasWrong = results.some((r) => r.verdict === "wrong");
      const hasTypo = results.some((r) => r.verdict === "typo");
      const verdict: SentenceAnswerVerdict = hasWrong ? "wrong" : hasTypo ? "typo" : "exact";
      const feedback =
        verdict === "exact"
          ? t("Ακριβώς σωστό!", "Exactly right!")
          : verdict === "typo"
            ? t(
                "Σχεδόν σωστό — μικρό ορθογραφικό λάθος σε κάποιο κενό.",
                "Almost right — minor spelling typo in a blank.",
              )
            : t(
                "Λανθασμένη συμπλήρωση — δες τα σωστά κενά παρακάτω.",
                "Incorrect fill-in — see the correct blanks below.",
              );

      const updated = onRecordAnswer(current.entry.id, {
        mode: "lueckentext",
        verdict,
        hintUsed,
        promptKey: current.key,
      });
      setOutcomes((prev) => [
        ...prev,
        {
          entryId: current.entry.id,
          sentence: current.entry.sentence,
          mode: "lueckentext",
          verdict,
          hintUsed,
        },
      ]);
      setChecked({ verdict, feedback, blankResults: results, updatedEntry: updated });
      return;
    }

    const evalResult = evaluateSentenceAnswer(
      typed,
      current.entry.sentence,
      current.entry.alternatives,
      lang,
    );
    const updated = onRecordAnswer(current.entry.id, {
      mode: current.mode,
      verdict: evalResult.verdict,
      hintUsed,
      promptKey: current.key,
    });
    setOutcomes((prev) => [
      ...prev,
      {
        entryId: current.entry.id,
        sentence: current.entry.sentence,
        mode: current.mode,
        verdict: evalResult.verdict,
        hintUsed,
      },
    ]);
    setChecked({
      verdict: evalResult.verdict,
      feedback: evalResult.feedback,
      evalResult,
      updatedEntry: updated,
    });
  }

  function handleNext() {
    if (index + 1 >= questions.length) {
      setDone(true);
    } else {
      setIndex((i) => i + 1);
    }
  }

  const firstLettersHint = current.entry.sentence
    .split(/\s+/)
    .map((w) => (w.length <= 2 ? w : `${w.slice(0, 2)}${"·".repeat(Math.min(5, w.length - 2))}`))
    .join(" ");

  const updatedStatus = checked?.updatedEntry
    ? SENTENCE_STATUS_LABELS[computeSentenceMastery(checked.updatedEntry).status]
    : null;

  return (
    <div className="px-5 py-4 pb-8">
      {/* Header & progress */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onFinish}
          aria-label={t("Κλείσιμο άσκησης", "Close exercise")}
          className="ww-icon-btn h-9 w-9"
        >
          <X size={16} />
        </button>
        <div className="flex-1">
          <div className="mb-1 flex items-center justify-between text-xs text-[#84776D]">
            <span className="font-semibold text-[#211B18]">{title}</span>
            <span className="ww-mono">
              {index + 1} / {questions.length}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAE2D3]">
            <div
              className="h-full rounded-full bg-[#6E242B] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Question Card */}
      <div className="ww-pop ww-tag-card mt-4 p-5">
        <div
          onClick={(e) => {
            if (!checked) return;
            const targetEl = e.target as HTMLElement;
            if (targetEl.closest("button, input, textarea, select, a")) return;
            setFlipped((f) => !f);
          }}
          className={checked ? "cursor-pointer" : undefined}
        >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="ww-mono rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
              style={{ color: meta.color, background: meta.bg }}
            >
              {meta.title}
            </span>
            <span
              className="ww-mono rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{ color: typeMeta.color, background: typeMeta.bg }}
            >
              {typeMeta.de}
            </span>
            <span className="ww-mono rounded-full bg-[#EAE2D3] px-2 py-0.5 text-[10px] font-semibold text-[#5C5149]">
              {current.entry.cefr}
            </span>
          </div>
        </div>

        <p className="mt-2 text-xs text-[#5C5149]">
          {isEn ? meta.subtitleEn : meta.subtitleEl}
        </p>

        {checked && flipped ? (
          <div className="ww-flip ww-vellum-back mt-4 rounded-2xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="ww-display text-xl font-bold leading-snug text-[#211B18]">
                {current.entry.sentence}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakGerman(current.entry.sentence);
                }}
                aria-label={t("Ακρόαση πρότασης", "Listen to sentence")}
                className="ww-icon-btn h-8 w-8 shrink-0 text-[#6E242B]"
              >
                <Volume2 size={15} />
              </button>
            </div>
            <div className="mt-3 text-base font-semibold text-[#6E242B]">{primaryMeaning}</div>
            {secondaryMeaning && (
              <div className="mt-1 text-xs text-[#5C5149]">{secondaryMeaning}</div>
            )}
            {current.entry.context && (
              <div className="mt-3 border-t border-[#DDD3C1] pt-2.5 text-xs text-[#5C5149]">
                <strong className="text-[#211B18]">{t("Περίσταση:", "Context:")}</strong>{" "}
                {current.entry.context}
              </div>
            )}
            {sentenceUsage(current.entry, lang) && (
              <div className="mt-2 text-xs leading-relaxed text-[#3D3530]">
                <strong className="text-[#211B18]">{t("Χρήση:", "Usage:")}</strong>{" "}
                {sentenceUsage(current.entry, lang)}
              </div>
            )}
            {current.entry.grammar && (
              <div className="mt-2 text-xs leading-relaxed text-[#3D3530]">
                <strong className="text-[#211B18]">{t("Γραμματική:", "Grammar:")}</strong>{" "}
                {current.entry.grammar}
              </div>
            )}
            {current.entry.structure && (
              <div className="mt-2 text-xs leading-relaxed text-[#3D3530]">
                <strong className="text-[#211B18]">{t("Δομή:", "Structure:")}</strong>{" "}
                {current.entry.structure}
              </div>
            )}
            {current.entry.alternatives && current.entry.alternatives.length > 0 && (
              <div className="mt-2 text-xs leading-relaxed text-[#5C5149]">
                <strong className="text-[#211B18]">{t("Εναλλακτικές:", "Alternatives:")}</strong>{" "}
                {current.entry.alternatives.join(" · ")}
              </div>
            )}
            {sentenceMemoryHook(current.entry, lang) && (
              <div className="mt-2.5 rounded-xl bg-[#EFE6D5] px-3 py-2 text-xs italic text-[#784A10]">
                {sentenceMemoryHook(current.entry, lang)}
              </div>
            )}
            <div className="mt-3 border-t border-[#DDD3C1]/70 pt-2 text-center text-xs text-[#5C5149]">
              {t("Πάτησε για επιστροφή στην ερώτηση", "Tap to return to question")}
            </div>
          </div>
        ) : (
          <>

        {/* A. BEDEUTUNG */}
        {current.mode === "bedeutung" && (
          <div className="mt-4">
            <div className="flex items-start justify-between gap-3 rounded-2xl bg-[#F3ECE0] p-4">
              <div className="ww-display text-xl font-semibold leading-snug text-[#211B18]">
                {current.entry.sentence}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakGerman(current.entry.sentence);
                }}
                aria-label={t("Ακρόαση πρότασης", "Listen to sentence")}
                className="ww-icon-btn h-9 w-9 shrink-0"
              >
                <Volume2 size={16} />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              {(current.options || []).map((opt) => {
                const displayText =
                  lang === qLang
                    ? opt.label
                    : opt.isCorrect
                      ? primaryMeaning || opt.label
                      : opt.sublabel || opt.label;
                const isSelected = selectedOptId === opt.id;
                let border = "border-[#DDD3C1] bg-[#FCF9F2] text-[#211B18]";
                if (checked) {
                  if (opt.isCorrect) border = "border-[#2F5E45] bg-[#2F5E45]/10 text-[#1E402D]";
                  else if (isSelected) border = "border-[#A63428] bg-[#A63428]/10 text-[#7A2319]";
                  else border = "border-[#DDD3C1] bg-[#F5F1E8] text-[#5C5149]";
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(checked)}
                    onClick={() => handleOptionSelect(opt.id, opt.isCorrect)}
                    className={`w-full rounded-2xl border p-3.5 text-left text-sm font-medium transition ${border}`}
                  >
                    {displayText}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* D. SITUATION */}
        {current.mode === "situation" && current.situationPrompt && (
          <div className="mt-4">
            <div className="rounded-2xl border border-[#2A4B6C]/25 bg-[#2A4B6C]/7 p-4">
              <div className="ww-mono text-[10px] font-semibold uppercase tracking-wider text-[#2A4B6C]">
                {t("Περίσταση", "Situation")} · {current.situationPrompt.context}
              </div>
              <div className="mt-1.5 text-sm font-medium leading-relaxed text-[#211B18]">
                {sentenceUsage(current.entry, lang) ||
                  (isEn
                    ? `Choose the right German expression for: "${primaryMeaning}".`
                    : current.situationPrompt.usage)}
              </div>
              <div className="mt-2 text-xs text-[#5C5149]">
                {isEn
                  ? `You want to express: “${primaryMeaning}”`
                  : `Θέλεις να εκφράσεις: «${primaryMeaning}»`}
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              {(current.options || []).map((opt) => {
                const isSelected = selectedOptId === opt.id;
                let border = "border-[#DDD3C1] bg-[#FCF9F2] text-[#211B18]";
                if (checked) {
                  if (opt.isCorrect) border = "border-[#2F5E45] bg-[#2F5E45]/10 text-[#1E402D]";
                  else if (isSelected) border = "border-[#A63428] bg-[#A63428]/10 text-[#7A2319]";
                  else border = "border-[#DDD3C1] bg-[#F5F1E8] text-[#5C5149]";
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(checked)}
                    onClick={() => handleOptionSelect(opt.id, opt.isCorrect)}
                    className={`w-full rounded-2xl border p-3.5 text-left text-sm font-medium transition ${border}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* C. LÜCKENTEXT */}
        {current.mode === "lueckentext" && current.clozeTokens && current.blanks && (
          <form onSubmit={handleCheckTyped} className="mt-4">
            <div className="rounded-2xl bg-[#F3ECE0] p-4">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2.5 text-base font-medium leading-relaxed text-[#211B18]">
                {current.clozeTokens.map((tok, i) => {
                  if (tok.blankIndex === null) {
                    return <span key={i}>{tok.text}</span>;
                  }
                  const blank = current.blanks![tok.blankIndex]!;
                  const res = checked?.blankResults?.[tok.blankIndex];
                  const inputColor = !res
                    ? "border-[#2A4B6C] bg-[#FCF9F2] text-[#211B18]"
                    : res.verdict === "exact"
                      ? "border-[#2F5E45] bg-[#2F5E45]/10 text-[#1E402D]"
                      : res.verdict === "typo"
                        ? "border-[#9A6B2F] bg-[#9A6B2F]/15 text-[#704C1B]"
                        : "border-[#A63428] bg-[#A63428]/10 text-[#7A2319]";

                  return (
                    <span key={i} className="inline-flex items-center">
                      {blank.prefix && <span>{blank.prefix}</span>}
                      <input
                        type="text"
                        aria-label={t(`Κενό ${tok.blankIndex + 1}`, `Blank ${tok.blankIndex + 1}`)}
                        disabled={Boolean(checked)}
                        value={clozeInputs[tok.blankIndex] ?? ""}
                        onFocus={() => setActiveBlankIdx(tok.blankIndex!)}
                        onChange={(e) => {
                          const v = e.target.value;
                          setClozeInputs((prev) =>
                            prev.map((x, idx) => (idx === tok.blankIndex ? v : x)),
                          );
                        }}
                        placeholder={hintUsed ? `${blank.answer.slice(0, 2)}…` : "______"}
                        className={`w-32 rounded-lg border-2 px-2.5 py-1 text-sm font-semibold outline-none ${inputColor}`}
                      />
                      {blank.suffix && <span>{blank.suffix}</span>}
                    </span>
                  );
                })}
              </div>
              <div className="mt-3 text-xs text-[#5C5149]">
                {t("Σημασία:", "Meaning:")} {primaryMeaning}
              </div>
            </div>

            {!checked && (
              <>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {UMLAUTS.map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => insertUmlaut(u)}
                        className="rounded-lg border border-[#DDD3C1] bg-[#F3ECE0] px-2.5 py-1 text-xs font-semibold text-[#211B18]"
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setHintUsed(true)}
                    disabled={hintUsed}
                    className="inline-flex items-center gap-1 rounded-xl border border-dashed border-[#D8B780] bg-[#FAF4E8] px-2.5 py-1 text-xs font-medium text-[#704C1B] transition hover:bg-[#F3E9D4] disabled:opacity-60"
                  >
                    <Lightbulb size={13} />{" "}
                    {hintUsed ? t("Υπόδειξη ενεργή", "Hint active") : t("Υπόδειξη", "Hint")}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={clozeInputs.every((v) => !v.trim())}
                  className="ww-btn-primary mt-4 w-full py-3.5 text-sm font-semibold"
                >
                  {t("Έλεγχος απάντησης", "Check answer")}
                </button>
              </>
            )}
          </form>
        )}

        {/* B. ERINNERN & E. SCHREIBEN */}
        {(current.mode === "erinnern" || current.mode === "schreiben") && (
          <form onSubmit={handleCheckTyped} className="mt-4">
            <div className="rounded-2xl bg-[#F3ECE0] p-4">
              <div className="ww-mono text-[10px] uppercase tracking-wider text-[#84776D]">
                {current.entry.context ||
                  phraseTypeLabel(current.entry.type, lang, isEn ? typeMeta.en : typeMeta.el)}
              </div>
              <div className="ww-display mt-1 text-lg font-semibold leading-snug text-[#211B18]">
                {primaryMeaning}
              </div>
              {secondaryMeaning && (
                <div className="mt-1 text-xs text-[#5C5149]">{secondaryMeaning}</div>
              )}
              {current.mode === "erinnern" && sentenceUsage(current.entry, lang) && (
                <div className="mt-2 border-t border-[#DDD3C1] pt-2 text-xs text-[#5C5149]">
                  {sentenceUsage(current.entry, lang)}
                </div>
              )}
            </div>

            {hintUsed && !checked && (
              <div className="mt-2.5 rounded-xl border border-[#D8B780]/55 bg-[#F6E9CE]/70 px-3.5 py-2 text-xs text-[#704C1B]">
                <span className="font-semibold">{t("Υπόδειξη:", "Hint:")}</span>{" "}
                <span className="ww-mono">{firstLettersHint}</span>
                {current.entry.structure && (
                  <div className="mt-1 text-[11px] text-[#5C5149]">
                    {t("Δομή:", "Structure:")} {current.entry.structure}
                  </div>
                )}
              </div>
            )}

            <textarea
              ref={(el) => {
                textInputRef.current = el;
              }}
              rows={2}
              aria-label={t("Γερμανική πρόταση", "German sentence")}
              disabled={Boolean(checked)}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (typed.trim() && !checked) handleCheckTyped();
                }
              }}
              placeholder={
                current.mode === "schreiben"
                  ? t(
                      "Πληκτρολόγησε ολόκληρη τη γερμανική πρόταση από μνήμης…",
                      "Type the full German sentence from memory…",
                    )
                  : t("Πληκτρολόγησε τη γερμανική έκφραση…", "Type the German expression…")
              }
              className="mt-3 w-full resize-none rounded-2xl border border-[#DDD3C1] bg-[#F5F1E8] p-3.5 text-sm font-medium text-[#211B18] outline-none focus:border-[#6E242B] disabled:opacity-80"
            />

            {!checked && (
              <>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {UMLAUTS.map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => insertUmlaut(u)}
                        className="rounded-lg border border-[#DDD3C1] bg-[#F3ECE0] px-2.5 py-1 text-xs font-semibold text-[#211B18]"
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setHintUsed(true)}
                    disabled={hintUsed}
                    className="inline-flex items-center gap-1 rounded-xl border border-dashed border-[#D8B780] bg-[#FAF4E8] px-2.5 py-1 text-xs font-medium text-[#704C1B] transition hover:bg-[#F3E9D4] disabled:opacity-60"
                  >
                    <Lightbulb size={13} />{" "}
                    {hintUsed
                      ? t(
                          "Υπόδειξη ενεργή (δεν μετρά για Mastered)",
                          "Hint active (doesn't count toward Mastered)",
                        )
                      : t("Υπόδειξη", "Hint")}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={!typed.trim()}
                  className="ww-btn-primary mt-4 w-full py-3.5 text-sm font-semibold"
                >
                  {t("Έλεγχος απάντησης", "Check answer")}
                </button>
              </>
            )}
          </form>
        )}
            {checked && (
              <div className="mt-3 text-center text-xs text-[#5C5149]">
                {t("Πάτησε την κάρτα για αναστροφή και πληροφορίες", "Tap card to flip for info")}
              </div>
            )}
          </>
        )}
        </div>

        {/* FEEDBACK PANEL */}
        {checked && (
          <div
            className={`ww-pop mt-4 rounded-2xl border p-4 ${
              checked.verdict === "exact"
                ? "border-[#2F5E45]/40 bg-[#2F5E45]/10"
                : checked.verdict === "typo"
                  ? "border-[#9A6B2F]/45 bg-[#F6E9CE]/75"
                  : "border-[#A63428]/40 bg-[#A63428]/10"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {checked.verdict === "exact" && <Check size={18} className="text-[#2F5E45]" />}
                {checked.verdict === "typo" && (
                  <AlertTriangle size={18} className="text-[#9A6B2F]" />
                )}
                {checked.verdict === "wrong" && <X size={18} className="text-[#A63428]" />}
                <span
                  className={`text-sm font-bold ${
                    checked.verdict === "exact"
                      ? "text-[#1E402D]"
                      : checked.verdict === "typo"
                        ? "text-[#704C1B]"
                        : "text-[#7A2319]"
                  }`}
                >
                  {checked.feedback}
                </span>
              </div>
              {updatedStatus && (
                <span
                  className="ww-mono shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{ color: updatedStatus.color, background: updatedStatus.bg }}
                >
                  {updatedStatus.label}
                </span>
              )}
            </div>

            {/* Word-by-word diff for typed exercises */}
            {checked.evalResult &&
              checked.verdict !== "exact" &&
              checked.evalResult.wordDiff.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {checked.evalResult.wordDiff.map((tok, idx) => (
                    <span
                      key={idx}
                      className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                        tok.status === "match"
                          ? "bg-[#2F5E45]/15 text-[#1E402D]"
                          : tok.status === "typo"
                            ? "bg-[#9A6B2F]/22 text-[#704C1B]"
                            : "bg-[#A63428]/15 text-[#7A2319]"
                      }`}
                    >
                      {tok.status === "missing"
                        ? `[${t("λείπει", "missing")}: ${tok.expected}]`
                        : tok.status === "extra"
                          ? `[${t("επιπλέον", "extra")}: ${tok.actual}]`
                          : tok.status === "match"
                            ? tok.expected
                            : `${tok.actual} → ${tok.expected}`}
                    </span>
                  ))}
                </div>
              )}

            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#DDD3C1] bg-[#FCF9F2] px-3 py-2.5">
              <div>
                <div className="text-sm font-semibold text-[#211B18]">{current.entry.sentence}</div>
                <div className="text-xs text-[#5C5149]">
                  {primaryMeaning}
                  {secondaryMeaning ? ` · ${secondaryMeaning}` : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakGerman(current.entry.sentence)}
                aria-label={t("Ακρόαση σωστής πρότασης", "Listen to correct sentence")}
                className="ww-icon-btn h-8 w-8 shrink-0 text-[#211B18]"
              >
                <Volume2 size={15} />
              </button>
            </div>

            {current.entry.grammar && (
              <div className="mt-2 flex items-start gap-1.5 text-xs text-[#5C5149]">
                <Sparkles size={13} className="mt-0.5 shrink-0 text-[#9A6B2F]" />
                <span>{current.entry.grammar}</span>
              </div>
            )}

            {checked.verdict === "typo" && meta.isActive && (
              <div className="mt-1.5 text-[11px] text-[#704C1B]">
                {t(
                  "Σημείωση: Τα μικρά ορθογραφικά λάθη μετρούν στην εξάσκηση, αλλά για Mastered απαιτείται ακριβής γραφή.",
                  "Note: Minor typos count for practice, but exact spelling is required for Mastered.",
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="ww-btn-primary mt-3 flex w-full items-center justify-center gap-1.5 py-3 text-sm font-semibold"
            >
              {t("Επόμενο", "Next")}
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

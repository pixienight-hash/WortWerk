import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  Layers,
  MessageSquareText,
  RotateCcw,
  Trophy,
  Volume2,
  X,
} from "lucide-react";
import {
  sentenceMemoryHook,
  sentencePrimaryMeaning,
  sentenceSecondaryMeaning,
  sentenceUsage,
  useAppLang,
} from "@/core/i18n";
import {
  SENTENCE_STATUS_LABELS,
  speakGerman,
  type SentenceAnswerVerdict,
  type SentenceEntry,
  type SentenceExerciseMode,
} from "@/core/storage/phrase-store";
import {
  EXPRESSION_TYPE_LABELS,
  type ExpressionPracticeMode,
  type ExpressionPracticeQuestion,
  type ExpressionType,
} from "../model/types";
import {
  buildExpressionSession,
  computeExpressionMasteryStatus,
  evaluateExpressionAnswer,
  isExpressionDue,
  sortExpressionsByPriority,
} from "../services/expressions-service";

const UMLAUTS = ["ä", "ö", "ü", "ß", "Ä", "Ö", "Ü"] as const;

interface ExpressionPracticeViewProps {
  expressions: SentenceEntry[];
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

export function ExpressionPracticeView({
  expressions,
  onRecordAnswer,
}: ExpressionPracticeViewProps) {
  const { lang, t } = useAppLang();
  const [flashcards, setFlashcards] = useState<SentenceEntry[] | null>(null);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [session, setSession] = useState<{
    title: string;
    mode: ExpressionPracticeMode | "guided";
    questions: ExpressionPracticeQuestion[];
  } | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [typed, setTyped] = useState("");
  const [selectedOptId, setSelectedOptId] = useState<string | null>(null);
  const [checked, setChecked] = useState<{
    verdict: SentenceAnswerVerdict;
    feedback: string;
  } | null>(null);
  const [results, setResults] = useState<SentenceAnswerVerdict[]>([]);
  const [done, setDone] = useState(false);
  const [sessionFlipped, setSessionFlipped] = useState(false);
  const recordedKeyRef = useRef<string | null>(null);

  const dueExpressions = useMemo(
    () => sortExpressionsByPriority(expressions.filter((e) => isExpressionDue(e))),
    [expressions],
  );

  function startMode(mode: ExpressionPracticeMode | "guided", title: string) {
    const pool = mode === "guided" && dueExpressions.length > 0 ? dueExpressions : expressions;
    const questions = buildExpressionSession(pool, mode, lang, 10);
    setSession({ title, mode, questions });
    setQIdx(0);
    setTyped("");
    setSelectedOptId(null);
    setChecked(null);
    setResults([]);
    setDone(false);
    setSessionFlipped(false);
    recordedKeyRef.current = null;
  }

  function startFlashcards() {
    setFlashcards(sortExpressionsByPriority(expressions).slice(0, 15));
    setCardIdx(0);
    setFlipped(false);
  }

  if (flashcards && flashcards.length > 0) {
    const card = flashcards[cardIdx]!;
    const typeMeta =
      EXPRESSION_TYPE_LABELS[card.type as ExpressionType] ??
      EXPRESSION_TYPE_LABELS.everyday_expression;
    const statusMeta = SENTENCE_STATUS_LABELS[computeExpressionMasteryStatus(card).status];
    const primaryM = sentencePrimaryMeaning(card, lang);
    const secondaryM = sentenceSecondaryMeaning(card, lang);

    const advance = (delta: number) => {
      if (delta > 0) {
        onRecordAnswer(card.id, {
          mode: "flashcard",
          verdict: "exact",
          hintUsed: false,
          promptKey: `${card.id}::expr::flashcard`,
        });
      }
      const next = cardIdx + delta;
      if (next >= flashcards.length) {
        setFlashcards(null);
      } else if (next >= 0) {
        setCardIdx(next);
        setFlipped(false);
      }
    };

    return (
      <div className="px-5 py-4 pb-8">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setFlashcards(null)}
            aria-label={t("Κλείσιμο", "Close")}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ECE4D3] text-[#4A453D]"
          >
            <X size={16} />
          </button>
          <div className="text-center">
            <div className="text-xs font-semibold text-[#211F1C]">
              {t("Flashcards Εκφράσεων", "Expression Flashcards")}
            </div>
            <div className="ww-mono text-[11px] text-[#57524A]">
              {cardIdx + 1} / {flashcards.length}
            </div>
          </div>
          <button
            type="button"
            onClick={() => speakGerman(card.sentence)}
            aria-label={t("Ακρόαση", "Listen")}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#211F1C] shadow-xs"
          >
            <Volume2 size={16} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="ww-pop ww-tag-card mt-5 flex min-h-[280px] w-full flex-col justify-between p-6 text-left"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="ww-mono rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
              style={{ color: typeMeta.color, background: typeMeta.bg }}
            >
              {typeMeta.de}
            </span>
            <span className="ww-mono rounded-full bg-[#ECE4D3] px-2 py-0.5 text-[10px] font-semibold text-[#3D3933]">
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
            <div className="ww-display text-2xl font-bold leading-snug text-[#211F1C]">
              {card.sentence}
            </div>
            {card.context && <div className="mt-2 text-xs text-[#57524A]">{card.context}</div>}
            {flipped ? (
              <div className="ww-pop mt-5 space-y-2 border-t border-[#ECE4D3] pt-4">
                <div className="text-base font-semibold text-[#2B6E47]">{primaryM}</div>
                {secondaryM && <div className="text-xs text-[#57524A]">{secondaryM}</div>}
                {sentenceUsage(card, lang) && (
                  <div className="text-xs text-[#4A453D]">{sentenceUsage(card, lang)}</div>
                )}
                {sentenceMemoryHook(card, lang) && (
                  <div className="text-xs text-[#7A5114]">💡 {sentenceMemoryHook(card, lang)}</div>
                )}
              </div>
            ) : (
              <div className="mt-6 text-xs text-[#5E584F]">
                {t("Πάτησε για να αποκαλύψεις τη σημασία…", "Tap to reveal meaning…")}
              </div>
            )}
          </div>
          <div />
        </button>

        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            disabled={cardIdx === 0}
            onClick={() => advance(-1)}
            className="flex items-center gap-1 rounded-full border border-[#E8E0CE] bg-white px-4 py-3 text-xs font-semibold text-[#211F1C] disabled:opacity-40"
          >
            <ChevronLeft size={15} /> {t("Προηγ.", "Prev")}
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E8E0CE] bg-[#F5F0E6] py-3 text-xs font-semibold text-[#211F1C]"
          >
            <RotateCcw size={14} /> {flipped ? t("Απόκρυψη", "Hide") : t("Αποκάλυψη", "Reveal")}
          </button>
          <button
            type="button"
            onClick={() => advance(1)}
            className="flex items-center gap-1 rounded-full bg-[#211F1C] px-5 py-3 text-xs font-semibold text-[#F5F0E6]"
          >
            {cardIdx + 1 >= flashcards.length ? t("Τέλος", "Done") : t("Επόμενη", "Next")}{" "}
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    );
  }

  if (session) {
    if (done || session.questions.length === 0) {
      const exactCount = results.filter((r) => r === "exact").length;
      const typoCount = results.filter((r) => r === "typo").length;
      const wrongCount = results.filter((r) => r === "wrong").length;
      const pct = results.length ? Math.round(((exactCount + typoCount) / results.length) * 100) : 0;

      return (
        <div className="px-5 py-6">
          <div className="ww-pop ww-tag-card p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#3F8C5F]/15 text-[#3F8C5F]">
              <Trophy size={26} />
            </div>
            <h2 className="ww-display mt-3 text-2xl font-bold text-[#211F1C]">
              {t("Ολοκλήρωση εξάσκησης", "Practice complete")}
            </h2>
            <p className="mt-1 text-sm text-[#8B8680]">{session.title}</p>
            <div className="mt-5 grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-[#3F8C5F]/10 p-3">
                <div className="ww-display text-2xl font-bold text-[#3F8C5F]">{exactCount}</div>
                <div className="text-[11px] font-medium text-[#3F8C5F]">
                  {t("Ακριβείς", "Exact")}
                </div>
              </div>
              <div className="rounded-2xl bg-[#CB9146]/12 p-3">
                <div className="ww-display text-2xl font-bold text-[#9A6824]">{typoCount}</div>
                <div className="text-[11px] font-medium text-[#9A6824]">
                  {t("Μικρό λάθος", "Typo")}
                </div>
              </div>
              <div className="rounded-2xl bg-[#C1543C]/10 p-3">
                <div className="ww-display text-2xl font-bold text-[#C1543C]">{wrongCount}</div>
                <div className="text-[11px] font-medium text-[#C1543C]">
                  {t("Λάθη", "Wrong")}
                </div>
              </div>
            </div>
            <div className="mt-4 rounded-2xl bg-[#F5F0E6] px-4 py-3 text-sm text-[#4A453D]">
              {t("Επιτυχία:", "Accuracy:")}{" "}
              <strong className="ww-mono text-[#211F1C]">{pct}%</strong>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => startMode(session.mode, session.title)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E8E0CE] bg-[#F5F0E6] py-3 text-sm font-semibold text-[#211F1C]"
              >
                <RotateCcw size={15} /> {t("Νέος γύρος", "New round")}
              </button>
              <button
                type="button"
                onClick={() => setSession(null)}
                className="flex-1 rounded-full bg-[#211F1C] py-3 text-sm font-semibold text-[#F5F0E6]"
              >
                {t("Τέλος", "Done")}
              </button>
            </div>
          </div>
        </div>
      );
    }

    const current = session.questions[qIdx]!;
    const primaryM = sentencePrimaryMeaning(current.entry, lang);
    const typeMeta =
      EXPRESSION_TYPE_LABELS[current.entry.type as ExpressionType] ??
      EXPRESSION_TYPE_LABELS.everyday_expression;

    const secondaryM = sentenceSecondaryMeaning(current.entry, lang);

    const handleChoice = (optId: string, isCorrect: boolean) => {
      if (checked || recordedKeyRef.current === current.key) return;
      recordedKeyRef.current = current.key;
      setSelectedOptId(optId);
      const verdict: SentenceAnswerVerdict = isCorrect ? "exact" : "wrong";
      onRecordAnswer(current.entry.id, {
        mode: current.mode,
        verdict,
        hintUsed: false,
        promptKey: current.key,
      });
      setResults((r) => [...r, verdict]);
      setChecked({
        verdict,
        feedback: isCorrect
          ? t("Σωστή επιλογή!", "Correct choice!")
          : t("Λάθος επιλογή — δες τη σωστή απάντηση.", "Wrong choice — see the correct answer."),
      });
    };

    const handleTyped = (e: React.FormEvent) => {
      e.preventDefault();
      if (checked || !typed.trim() || recordedKeyRef.current === current.key) return;
      recordedKeyRef.current = current.key;
      const evalRes = evaluateExpressionAnswer(
        typed,
        current.entry.sentence,
        current.entry.alternatives,
        lang,
      );
      onRecordAnswer(current.entry.id, {
        mode: current.mode,
        verdict: evalRes.verdict,
        hintUsed: false,
        promptKey: current.key,
      });
      setResults((r) => [...r, evalRes.verdict]);
      setChecked({ verdict: evalRes.verdict, feedback: evalRes.feedback });
    };

    const handleNext = () => {
      if (qIdx + 1 >= session.questions.length) {
        setDone(true);
      } else {
        setQIdx((i) => i + 1);
        setTyped("");
        setSelectedOptId(null);
        setChecked(null);
        setSessionFlipped(false);
        recordedKeyRef.current = null;
      }
    };

    return (
      <div className="px-5 py-4 pb-8">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSession(null)}
            aria-label={t("Κλείσιμο", "Close")}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ECE4D3] text-[#4A453D]"
          >
            <X size={16} />
          </button>
          <div className="flex-1">
            <div className="mb-1 flex items-center justify-between text-xs text-[#8B8680]">
              <span className="font-semibold text-[#211F1C]">{session.title}</span>
              <span className="ww-mono">
                {qIdx + 1} / {session.questions.length}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECE4D3]">
              <div
                className="h-full rounded-full bg-[#211F1C] transition-all"
                style={{
                  width: `${Math.round(((qIdx + (checked ? 1 : 0)) / session.questions.length) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="ww-pop ww-tag-card mt-4 p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="ww-mono rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{ color: typeMeta.color, background: typeMeta.bg }}
            >
              {typeMeta.de}
            </span>
            <span className="ww-mono rounded-full bg-[#ECE4D3] px-2 py-0.5 text-[10px] font-semibold text-[#4A453D]">
              {current.entry.cefr}
            </span>
          </div>

          {checked && sessionFlipped ? (
            <div className="ww-flip mt-4 rounded-2xl bg-[#211F1C] p-5 text-[#F5F0E6]">
              <div className="flex items-start justify-between gap-2">
                <div className="ww-display text-xl font-bold leading-snug text-white">
                  {current.entry.sentence}
                </div>
                <button
                  type="button"
                  onClick={() => speakGerman(current.entry.sentence)}
                  aria-label={t("Ακρόαση", "Listen")}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
                >
                  <Volume2 size={15} />
                </button>
              </div>
              <div className="mt-3 text-base font-semibold text-[#F7DF9E]">{primaryM}</div>
              {secondaryM && <div className="mt-1 text-xs text-[#E4DFD2]">{secondaryM}</div>}
              {current.entry.context && (
                <div className="mt-3 border-t border-white/15 pt-2.5 text-xs text-[#DFD7C4]">
                  <strong className="text-white">{t("Περίσταση:", "Context:")}</strong>{" "}
                  {current.entry.context}
                </div>
              )}
              {sentenceUsage(current.entry, lang) && (
                <div className="mt-2 text-xs leading-relaxed text-[#EAE4D8]">
                  <strong className="text-white">{t("Χρήση:", "Usage:")}</strong>{" "}
                  {sentenceUsage(current.entry, lang)}
                </div>
              )}
              {current.entry.grammar && (
                <div className="mt-2 text-xs leading-relaxed text-[#EAE4D8]">
                  <strong className="text-white">{t("Γραμματική:", "Grammar:")}</strong>{" "}
                  {current.entry.grammar}
                </div>
              )}
              {current.entry.alternatives && current.entry.alternatives.length > 0 && (
                <div className="mt-2 text-xs leading-relaxed text-[#DFD7C4]">
                  <strong className="text-white">{t("Εναλλακτικές:", "Alternatives:")}</strong>{" "}
                  {current.entry.alternatives.join(" · ")}
                </div>
              )}
              {sentenceMemoryHook(current.entry, lang) && (
                <div className="mt-2 text-xs italic text-[#F7DF9E]">
                  💡 {sentenceMemoryHook(current.entry, lang)}
                </div>
              )}
            </div>
          ) : (current.mode === "bedeutung" || current.mode === "situation") && current.options ? (
            <div className="mt-4">
              <div className="rounded-2xl bg-[#F5F0E6] p-4">
                {current.mode === "bedeutung" ? (
                  <div className="flex items-start justify-between gap-2">
                    <div className="ww-display text-xl font-semibold text-[#211F1C]">
                      {current.entry.sentence}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakGerman(current.entry.sentence)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#4A453D]"
                    >
                      <Volume2 size={15} />
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="text-xs font-semibold text-[#245A73]">
                      {current.entry.context || typeMeta.de}
                    </div>
                    <div className="mt-1 text-sm font-medium text-[#211F1C]">
                      {sentenceUsage(current.entry, lang) || primaryM}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {current.options.map((opt) => {
                  const isSel = selectedOptId === opt.id;
                  let cls = "border-[#E8E0CE] bg-white text-[#211F1C]";
                  if (checked) {
                    if (opt.isCorrect) cls = "border-[#2B6E47] bg-[#2B6E47]/10 text-[#1B4D30]";
                    else if (isSel) cls = "border-[#B83B2E] bg-[#B83B2E]/10 text-[#7D231A]";
                    else cls = "border-[#ECE4D3] bg-[#FAF8F4] text-[#57524A]";
                  }
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={Boolean(checked)}
                      onClick={() => handleChoice(opt.id, opt.isCorrect)}
                      className={`w-full rounded-2xl border p-3.5 text-left text-sm font-medium transition ${cls}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={handleTyped} className="mt-4">
              <div className="rounded-2xl bg-[#F5F0E6] p-4">
                <div className="ww-mono text-[10px] uppercase text-[#57524A]">
                  {current.entry.context || typeMeta.de}
                </div>
                <div className="ww-display mt-1 text-lg font-semibold text-[#211F1C]">
                  {primaryM}
                </div>
                {sentenceUsage(current.entry, lang) && (
                  <div className="mt-1.5 text-xs text-[#4A453D]">
                    {sentenceUsage(current.entry, lang)}
                  </div>
                )}
              </div>

              <textarea
                rows={2}
                disabled={Boolean(checked)}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={t("Πληκτρολόγησε τη γερμανική έκφραση…", "Type the German expression…")}
                className="mt-3 w-full resize-none rounded-2xl border border-[#E8E0CE] bg-[#FAF8F4] p-3.5 text-sm font-medium text-[#211F1C] outline-none focus:border-[#211F1C]"
              />

              {!checked && (
                <>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {UMLAUTS.map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setTyped((p) => p + u)}
                        className="rounded-lg border border-[#E8E0CE] bg-[#F5F0E6] px-2.5 py-1 text-xs font-semibold text-[#211F1C]"
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    disabled={!typed.trim()}
                    className="mt-4 w-full rounded-full bg-[#211F1C] py-3.5 text-sm font-semibold text-[#F5F0E6] disabled:bg-[#D9D2C0]"
                  >
                    {t("Έλεγχος απάντησης", "Check answer")}
                  </button>
                </>
              )}
            </form>
          )}

          {checked && (
            <div
              className={`ww-pop mt-4 rounded-2xl border p-4 ${
                checked.verdict === "exact"
                  ? "border-[#3F8C5F]/40 bg-[#3F8C5F]/10"
                  : checked.verdict === "typo"
                    ? "border-[#CB9146]/50 bg-[#CB9146]/12"
                    : "border-[#C1543C]/40 bg-[#C1543C]/10"
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold">
                {checked.verdict === "exact" && <Check size={16} className="text-[#3F8C5F]" />}
                {checked.verdict === "typo" && (
                  <AlertTriangle size={16} className="text-[#9A6824]" />
                )}
                {checked.verdict === "wrong" && <X size={16} className="text-[#C1543C]" />}
                <span>{checked.feedback}</span>
              </div>
              <div className="mt-2.5 rounded-xl bg-white/80 px-3 py-2 text-sm text-[#211F1C]">
                <div className="font-semibold">{current.entry.sentence}</div>
                <div className="text-xs text-[#57524A]">{primaryM}</div>
              </div>
              <button
                type="button"
                onClick={() => setSessionFlipped((f) => !f)}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full border border-[#DFD5C0] bg-[#F5F0E6] py-2.5 text-xs font-semibold text-[#211F1C]"
              >
                <RotateCcw size={14} />
                {sessionFlipped
                  ? t("Επιστροφή στην ερώτηση", "Back to question")
                  : t("Αναστροφή κάρτας · Πληροφορίες", "Flip card · Info")}
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#211F1C] py-3 text-sm font-semibold text-[#F5F0E6]"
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

  return (
    <div className="px-5 pt-4 pb-8">
      <h1 className="ww-display text-[26px] font-semibold leading-tight text-[#211F1C]">
        {t("Εξάσκηση Εκφράσεων", "Expressions Practice")}
      </h1>
      <p className="mt-0.5 text-[13px] text-[#57524A]">
        {t(
          `${dueExpressions.length} προς επανάληψη · ${expressions.length} σύνολο`,
          `${dueExpressions.length} due for review · ${expressions.length} total`,
        )}
      </p>

      <div className="ww-hero-card mt-4 p-6 text-[#F5F0E6]">
        <div className="text-xs text-[#F5F0E6]/80">
          {t("Εστιασμένη εξάσκηση ιδιωματισμών & εκφράσεων", "Focused idioms & expressions drill")}
        </div>
        <div className="ww-display mt-1 text-2xl font-bold">
          {t("Μικτός γύρος εκφράσεων", "Mixed expressions round")}
        </div>
        <button
          type="button"
          disabled={expressions.length === 0}
          onClick={() => startMode("guided", t("Μικτός γύρος εκφράσεων", "Mixed expressions"))}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#F5F0E6] py-3.5 text-sm font-bold text-[#211F1C] disabled:opacity-50"
        >
          {t("Έναρξη", "Start")} <ChevronRight size={16} />
        </button>
        <button
          type="button"
          disabled={expressions.length === 0}
          onClick={startFlashcards}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full border border-[#F5F0E6]/25 bg-[#F5F0E6]/10 py-3 text-xs font-semibold text-[#F5F0E6] disabled:opacity-50"
        >
          <Layers size={14} /> Flashcards
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(
          [
            {
              mode: "bedeutung" as const,
              title: "Bedeutung",
              desc: t("Επίλεξε τη σωστή σημασία της έκφρασης.", "Choose the right meaning."),
              icon: BookOpenCheck,
              color: "#246E62",
              bg: "rgba(36,110,98,0.13)",
            },
            {
              mode: "situation" as const,
              title: "Situation",
              desc: t("Βρες την έκφραση για τη δοσμένη περίσταση.", "Pick the expression for the context."),
              icon: MessageSquareText,
              color: "#2A627D",
              bg: "rgba(42,98,125,0.13)",
            },
            {
              mode: "erinnern" as const,
              title: "Erinnern",
              desc: t("Ανακάλεσε τη γερμανική έκφραση από τη σημασία.", "Recall the German expression."),
              icon: Brain,
              color: "#8A5B1A",
              bg: "rgba(203,145,70,0.18)",
            },
            {
              mode: "schreiben" as const,
              title: "Schreiben",
              desc: t("Γράψε την έκφραση με ακρίβεια από μνήμης.", "Type the expression from memory."),
              icon: Keyboard,
              color: "#9B411E",
              bg: "rgba(155,65,30,0.13)",
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.mode}
              type="button"
              disabled={expressions.length === 0}
              onClick={() => startMode(item.mode, item.title)}
              className="ww-tag-card flex items-start justify-between gap-2 p-4 text-left disabled:opacity-50"
            >
              <div className="flex items-start gap-2.5">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                  style={{ color: item.color, background: item.bg }}
                >
                  <Icon size={18} />
                </span>
                <div>
                  <div className="ww-display text-[17px] font-semibold text-[#211F1C]">
                    {item.title}
                  </div>
                  <p className="mt-1 text-xs text-[#4A453D]">{item.desc}</p>
                </div>
              </div>
              <ChevronRight size={16} className="mt-1 text-[#5E584F]" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

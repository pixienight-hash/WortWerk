import { useMemo, useRef, useState } from "react";
import { Award, Check, CheckCheck, ChevronUp, Circle, Eye, EyeOff, Info, Search } from "lucide-react";
import {
  BrassFleuronArrow,
  GermanWordSplit,
  MeaningHierarchy,
  matchesWordSearch,
  now,
  useAppLang,
  useWordInspector,
  wordPrimaryMeanings,
  wordTypeLabel,
  type PracticeGame,
  type TypedDiagnosis,
  type Word,
} from "@/core";
import { diagnoseTyped } from "@/modules/games-practice/services/grading";
import { buildModuleLearningPlan } from "@/modules/games-practice/services/study-planner";
import {
  getWordFamiliarity,
  wordAcquisitionStatus,
  type WordFamiliarityLevel,
} from "@/modules/mastery-engine";

export type ModuleExerciseMode = PracticeGame | "mix" | "schreiben";

export interface QuickEvalOutcome {
  level: WordFamiliarityLevel;
  status: TypedDiagnosis["status"];
  answer: string;
}

export interface HomeScopeWordListProps {
  title: string;
  words: Word[];
  levelVocab?: Word[] | undefined;
  isModuleScoped?: boolean;
  bannerTitle?: string | undefined;
  learnLabel?: string | undefined;
  reviewLabel?: string | undefined;
  onChangeFamiliarity: (wordId: string, level: WordFamiliarityLevel) => void;
  onQuickEvaluateWord?: ((word: Word, typed: string) => QuickEvalOutcome) | undefined;
  onStartModuleMastery?: ((words: Word[], label: string) => void) | undefined;
  onStartModulePractice?:
    | ((words: Word[], label: string, mode: ModuleExerciseMode) => void)
    | undefined;
  onStartModuleTest?: ((words: Word[], label: string, count: number) => void) | undefined;
  onCollapse?: (() => void) | undefined;
}

type FamiliarityFilter = "all" | WordFamiliarityLevel;

const INITIAL_VISIBLE_LIMIT = 30;

function splitArticleWord(raw: string): { article: string | null; rest: string } {
  const m = /^(der|die|das)\s+(.+)$/i.exec(String(raw || "").trim());
  if (!m) return { article: null, rest: String(raw || "") };
  return { article: m[1]!.toLowerCase(), rest: m[2]! };
}

function articleColorClass(article: string): string {
  if (article === "der") return "text-[#2A4B6C]";
  if (article === "die") return "text-[#7A2730]";
  if (article === "das") return "text-[#2F5E45]";
  return "text-[#5C5149]";
}

export function evaluateQuickGermanGuess(word: Word, typed: string): QuickEvalOutcome {
  const trimmed = String(typed || "").trim();
  const diag = diagnoseTyped(trimmed, word);
  if (diag.status === "exact") {
    return { level: "perfect", status: diag.status, answer: trimmed };
  }
  if (diag.status === "near" || diag.status === "article" || diag.status === "synonym") {
    return { level: "recognized", status: diag.status, answer: trimmed };
  }
  return { level: "unknown", status: diag.status, answer: trimmed };
}

export function HomeScopeWordList({
  title,
  words,
  levelVocab,
  isModuleScoped = false,
  bannerTitle,
  learnLabel,
  reviewLabel,
  onChangeFamiliarity,
  onQuickEvaluateWord,
  onStartModuleMastery,
  onStartModulePractice,
  onStartModuleTest,
  onCollapse,
}: HomeScopeWordListProps) {
  const { lang, t } = useAppLang();
  const inspector = useWordInspector();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FamiliarityFilter>("all");
  const [showAll, setShowAll] = useState(false);
  const [hideGerman, setHideGerman] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [evalResults, setEvalResults] = useState<Record<string, QuickEvalOutcome>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const counts = useMemo(() => {
    let unknown = 0;
    let recognized = 0;
    let perfect = 0;
    for (const w of words) {
      const fam = getWordFamiliarity(w);
      if (fam === "perfect") perfect++;
      else if (fam === "recognized") recognized++;
      else unknown++;
    }
    return { all: words.length, unknown, recognized, perfect };
  }, [words]);

  const remainingToMaster = useMemo(
    () => words.filter((w) => getWordFamiliarity(w) !== "perfect"),
    [words],
  );

  const modulePlan = useMemo(
    () => buildModuleLearningPlan(words, levelVocab && levelVocab.length > 0 ? levelVocab : words, now()),
    [words, levelVocab],
  );

  const filtered = useMemo(() => {
    const q = query.trim();
    return words.filter((w) => {
      const fam = getWordFamiliarity(w);
      if (filter !== "all" && fam !== filter) return false;
      if (!q) return true;
      const candidates = [
        ...(hideGerman ? [] : [w.word, w.plural]),
        ...wordPrimaryMeanings(w, lang),
        ...wordPrimaryMeanings(w, "el"),
        ...wordPrimaryMeanings(w, "en"),
        ...(w.meaning?.greek || []),
        ...(w.meaning?.english || []),
      ];
      return matchesWordSearch(candidates, q);
    });
  }, [words, filter, query, lang, hideGerman]);

  const visibleWords =
    showAll || filtered.length <= INITIAL_VISIBLE_LIMIT
      ? filtered
      : filtered.slice(0, INITIAL_VISIBLE_LIMIT);
  const hiddenCount = Math.max(0, filtered.length - visibleWords.length);

  function submitQuickEval(word: Word, rowIndex: number) {
    const id = String(word.id);
    const typed = (drafts[id] || "").trim();
    if (!typed) return;
    const outcome = onQuickEvaluateWord
      ? onQuickEvaluateWord(word, typed)
      : (() => {
          const local = evaluateQuickGermanGuess(word, typed);
          onChangeFamiliarity(id, local.level);
          return local;
        })();
    setEvalResults((prev) => ({ ...prev, [id]: outcome }));

    // Focus the next visible unchecked input so fast-assessment flows effortlessly
    const nextRow = visibleWords[rowIndex + 1];
    if (nextRow) {
      const nextId = String(nextRow.id);
      setTimeout(() => {
        inputRefs.current[nextId]?.focus();
      }, 20);
    }
  }

  const masterPct = words.length > 0 ? Math.round((counts.perfect / words.length) * 100) : 0;
  const allModuleMastered = words.length > 0 && remainingToMaster.length === 0;
  const showReviewModuleCta =
    allModuleMastered || (modulePlan.dailyLimitReached && modulePlan.dueOrWeakCount === 0);

  return (
    <section
      aria-label={t(`Λέξεις ενότητας · ${title}`, `Scope vocabulary · ${title}`)}
      className="ww-tag-card overflow-hidden border-[#DDD3C1]"
    >
      {/* Library Lexicon Header */}
      <div className="border-b border-[#E3DAC8] border-t-2 border-t-[#6E242B]/80 bg-[#F3ECE0] px-4 py-4 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="ww-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7A5D3A]">
            {t("ΕΥΡΕΤΗΡΙΟ ΕΝΟΤΗΤΑΣ", "SELECTED LEXICON")}
          </div>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-transparent px-2.5 text-[11px] font-medium text-[#5C5149] transition-colors hover:border-[#CBB690] hover:bg-[#FCF8EE] hover:text-[#211B18]"
            >
              <span>{t("Σύμπτυξη", "Collapse")}</span>
              <ChevronUp size={13} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="ww-display text-[21px] font-semibold leading-tight text-[#211B18]">
            {title}
          </h2>
          <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums text-[#5C5149]">
            <span>
              <strong className="font-semibold text-[#211B18]">{counts.unknown}</strong>{" "}
              {t("άγνωστες", "unknown")}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-[#784A10]">{counts.recognized}</strong>{" "}
              {t("αναγνωρίσιμες", "recognizable")}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-[#6E242B]">{counts.perfect}</strong>{" "}
              Master
            </span>
          </div>
        </div>

        {/* Dedicated Single Module Mastery Game (when a specific module is selected) OR full scope bar */}
        {isModuleScoped && (onStartModuleMastery || onStartModuleTest) && words.length > 0 ? (
          <div
            aria-label={t(`Εκμάθηση ενότητας · ${title}`, `Module mastery · ${title}`)}
            className="mt-3 overflow-hidden rounded-[14px] border border-[#C9A86A]/70 bg-gradient-to-br from-[#5B1C23] via-[#4C171E] to-[#3B1116] p-3.5 text-[#FAF5EB] shadow-[inset_0_1px_0_rgba(248,228,188,0.20),0_8px_20px_rgba(75,29,35,0.22)] sm:p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[#E8CB97]">
                  <Award size={14} aria-hidden="true" />
                  <span className="ww-mono text-[10px] font-semibold uppercase tracking-[0.14em]">
                    {bannerTitle || t("ΕΚΜΑΘΗΣΗ MODULE · ΚΥΜΑΤΑ 10 ΛΕΞΕΩΝ", "MODULE LEARNING · 10-WORD WAVES")}
                  </span>
                </div>
                <p className="mt-1 text-[12.5px] leading-snug text-[#F1E7D8]">
                  {allModuleMastered
                    ? t(
                        `Όλες οι ${words.length} λέξεις αυτού του module είναι ήδη Master.`,
                        `All ${words.length} words in this module are already Mastered.`,
                      )
                    : modulePlan.dailyLimitReached && modulePlan.dueOrWeakCount === 0
                      ? t(
                          `Έφτασες τις 30 νέες λέξεις σήμερα · ${modulePlan.remainingToLearnCount} απομένουν (~${modulePlan.estimatedDays} ημ.). Κάνε επανάληψη ή συνέχισε αύριο.`,
                          `You reached 30 new words today · ${modulePlan.remainingToLearnCount} left (~${modulePlan.estimatedDays}d). Review or continue tomorrow.`,
                        )
                      : t(
                          `${modulePlan.remainingToLearnCount} λέξεις απομένουν (~${Math.max(1, modulePlan.estimatedDays)} ημ. με 20–30/ημέρα) · Σήμερα ${modulePlan.newCompletedToday}/30 (Φάση 1 Αναστροφή → Φάση 2 Εξάσκηση).`,
                          `${modulePlan.remainingToLearnCount} words left (~${Math.max(1, modulePlan.estimatedDays)}d at 20–30/day) · Today ${modulePlan.newCompletedToday}/30 (Phase 1 Flip → Phase 2 Practice).`,
                        )}
                </p>
                <div className="mt-2 flex items-center gap-2.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#FAF5EB]/18">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D8B780] to-[#F3DCAD] transition-[width] duration-300"
                      style={{ width: `${Math.max(masterPct, 3)}%` }}
                    />
                  </div>
                  <span className="ww-mono shrink-0 text-[11px] font-semibold tabular-nums text-[#E8CB97]">
                    {counts.perfect}/{words.length} ({masterPct}%)
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (onStartModuleMastery) {
                    onStartModuleMastery(words, title);
                  } else if (onStartModuleTest) {
                    const targetPool = remainingToMaster.length > 0 ? remainingToMaster : words;
                    onStartModuleTest(targetPool, title, Math.min(20, targetPool.length));
                  }
                }}
                className="ww-btn-ivory group inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2.5 whitespace-nowrap px-4 py-2 text-[13px] font-semibold"
              >
                <span>
                  {showReviewModuleCta
                    ? reviewLabel || t("Επανάληψη Module", "Review Module")
                    : learnLabel || t("Εκμάθηση Module", "Learn Module")}
                </span>
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E8CB97]/50 bg-[#6E242B] text-[#F7E7C4] transition-transform duration-150 group-hover:translate-x-0.5"
                >
                  <BrassFleuronArrow size={12} />
                </span>
              </button>
            </div>
          </div>
        ) : (
          (onStartModulePractice || onStartModuleTest) &&
          words.length > 0 && (
            <div
              role="group"
              aria-label={t(`Ασκήσεις μόνο για ${title}`, `Practice only ${title}`)}
              className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#D4C3A6] bg-[#FCF8EE] px-3 py-2"
            >
              <span className="ww-mono mr-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7A5D3A]">
                {t("Παίξε μόνο αυτή την ενότητα:", "Play this module only:")}
              </span>
              {onStartModuleTest && (
                <button
                  type="button"
                  onClick={() => onStartModuleTest(words, title, Math.min(20, words.length))}
                  className="rounded-lg border border-[#6E242B]/35 bg-[#6E242B] px-2.5 py-1 text-[11.5px] font-semibold text-[#FAF5EB] transition-colors hover:bg-[#571A21]"
                >
                  {t("Τεστ ενότητας", "Module Test")}
                </button>
              )}
              {onStartModulePractice &&
                (
                  [
                    { mode: "flashcard" as const, label: t("Κάρτες", "Cards") },
                    { mode: "mc" as const, label: "MC" },
                    { mode: "schreiben" as const, label: "Schreiben" },
                    { mode: "mix" as const, label: "Mix" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => onStartModulePractice(words, title, item.mode)}
                    className="rounded-lg border border-[#CBB690] bg-[#F6EDE0] px-2.5 py-1 text-[11.5px] font-semibold text-[#211B18] transition-colors hover:border-[#6E242B] hover:bg-[#EFE2CA] hover:text-[#6E242B]"
                  >
                    {item.label}
                  </button>
                ))}
            </div>
          )
        )}

        {/* Search, Hide-German Toggle & Filter Track */}
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#84776D]"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowAll(false);
                }}
                aria-label={t("Αναζήτηση στη λίστα λέξεων", "Search word list")}
                placeholder={t("Αναζήτηση (Deutsch / Ελληνικά)…", "Search (German / English)…")}
                className="h-10 w-full rounded-xl border border-[#DDD3C1] bg-[#FCF9F2] pl-9 pr-3 text-[13px] text-[#211B18] outline-none transition-colors focus:border-[#6E242B]"
              />
            </div>

            <button
              type="button"
              aria-pressed={hideGerman}
              onClick={() => setHideGerman((prev) => !prev)}
              className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                hideGerman
                  ? "border-[#6E242B] bg-[#6E242B] text-[#FAF5EB] shadow-sm"
                  : "border-[#CBB690] bg-[#FCF9F2] text-[#211B18] hover:border-[#6E242B] hover:text-[#6E242B]"
              }`}
            >
              {hideGerman ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
              <span>
                {hideGerman
                  ? t("Εμφάνιση γερμανικών λέξεων", "Show German words")
                  : t("Απόκρυψη γερμανικής λέξης", "Hide German words")}
              </span>
            </button>
          </div>

          <div
            role="group"
            aria-label={t("Φίλτρο εξοικείωσης", "Filter familiarity")}
            className="ww-tray grid grid-cols-2 gap-1 p-1 sm:grid-cols-4"
          >
            {(
              [
                { id: "all" as const, label: `${t("Όλες", "All")} (${counts.all})` },
                { id: "unknown" as const, label: `${t("Άγνωστες", "Unknown")} (${counts.unknown})` },
                {
                  id: "recognized" as const,
                  label: `${t("Αναγνωρίσιμες", "Recognizable")} (${counts.recognized})`,
                },
                { id: "perfect" as const, label: `Master (${counts.perfect})` },
              ] as const
            ).map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setFilter(opt.id);
                    setShowAll(false);
                  }}
                  className={`min-h-[34px] whitespace-nowrap rounded-lg px-2 text-[11.5px] font-semibold tabular-nums transition-all duration-150 ${
                    active
                      ? "ww-tray-tab-active"
                      : "border border-transparent text-[#5C5149] hover:text-[#211B18]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dictionary Ledger Rows */}
      {filtered.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-[#84776D]">
          {t("Δεν βρέθηκαν λέξεις σε αυτό το φίλτρο.", "No words found for this filter.")}
        </div>
      ) : (
        <ul className="divide-y divide-[#ECE4D5]">
          {visibleWords.map((w, rowIndex) => {
            const id = String(w.id);
            const fam = getWordFamiliarity(w);
            const acq = wordAcquisitionStatus(w);
            const statusMeta =
              acq === "retained" || acq === "mastered"
                ? { text: "Master", cls: "font-semibold text-[#2F5E45]" }
                : acq === "previously_known" || acq === "acquired"
                  ? { text: "Master", cls: "font-semibold text-[#6E242B]" }
                  : acq === "recognized"
                    ? { text: t("Αναγνωρίσιμη", "Recognizable"), cls: "font-semibold text-[#784A10]" }
                    : acq === "learning"
                      ? { text: t("Σε εξέλιξη", "In progress"), cls: "font-semibold text-[#2A4B6C]" }
                      : null;
            const meaningList = wordPrimaryMeanings(w, lang);
            const { article, rest } = splitArticleWord(w.word);
            const metaParts = [
              w.cefr ? { text: w.cefr, cls: "" } : null,
              w.type ? { text: wordTypeLabel(w.type, lang), cls: "" } : null,
              statusMeta,
            ].filter((p): p is { text: string; cls: string } => Boolean(p));

            const evalOutcome = evalResults[id];
            const showWordText = !hideGerman || Boolean(evalOutcome);

            return (
              <li
                key={id}
                className="flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-[#F7F2E7]"
              >
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      {showWordText ? (
                        <>
                          <button
                            type="button"
                            onClick={() => inspector.openWordDetail(w)}
                            className="text-left text-[15.5px] font-semibold tracking-[-0.01em] text-[#211B18] transition-colors hover:text-[#6E242B]"
                          >
                            {article ? (
                              <>
                                <span className={`mr-1 font-medium ${articleColorClass(article)}`}>
                                  {article}{" "}
                                </span>
                                <GermanWordSplit word={rest} stem={w.stem} />
                              </>
                            ) : (
                              <GermanWordSplit word={w.word} stem={w.stem} />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => inspector.openWordDetail(w)}
                            aria-label={t(`Πληροφορίες για ${w.word}`, `Details for ${w.word}`)}
                            title={t("Παραδείγματα & ετυμολογία", "Examples & etymology")}
                            className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#DFC592] bg-[#FAF4E8] text-[#784A10] transition-colors hover:border-[#9A6B2F] hover:bg-[#F3E5C5]"
                          >
                            <Info size={11} strokeWidth={2.1} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <span
                          aria-label={t("Κρυμμένη γερμανική λέξη", "Hidden German word")}
                          className="ww-mono inline-flex items-center rounded-md border border-dashed border-[#CBB690] bg-[#FAF4E8] px-2 py-0.5 text-[12px] font-semibold tracking-widest text-[#84776D]"
                        >
                          ••••••
                        </span>
                      )}

                      {metaParts.length > 0 && (
                        <span className="ww-mono text-[10.5px] text-[#84776D]">
                          {metaParts.map((part, i) => (
                            <span key={part.text}>
                              {i > 0 && <span className="mx-1" aria-hidden="true">·</span>}
                              <span className={part.cls || undefined}>
                                {part.text}
                              </span>
                            </span>
                          ))}
                        </span>
                      )}
                    </div>
                    {meaningList.length > 0 && (
                      <div className="mt-1 leading-snug text-[#211B18]">
                        <MeaningHierarchy
                          meanings={meaningList}
                          primaryStyle={{ fontWeight: 600, fontSize: 13, color: "#211B18" }}
                          secondaryStyle={{ fontSize: 12, fontWeight: 400, color: "#5C5149" }}
                          maxSecondary={3}
                        />
                      </div>
                    )}
                  </div>

                  {/* Tactile Embossed 3-Level Checking Scale */}
                  <div
                    role="group"
                    aria-label={t(
                      hideGerman ? `Επίπεδο γνώσης για λέξη ${rowIndex + 1}` : `Επίπεδο γνώσης για ${w.word}`,
                      hideGerman ? `Familiarity for word ${rowIndex + 1}` : `Familiarity for ${w.word}`,
                    )}
                    className="ww-tray grid grid-cols-3 gap-1 p-1 sm:inline-flex sm:w-auto sm:shrink-0"
                  >
                    <button
                      type="button"
                      aria-pressed={fam === "unknown"}
                      onClick={() => onChangeFamiliarity(id, "unknown")}
                      className={`inline-flex min-h-[34px] items-center justify-center gap-1 whitespace-nowrap rounded-[9px] px-2.5 text-[11px] font-semibold transition-all duration-150 ${
                        fam === "unknown"
                          ? "ww-tray-tab-active"
                          : "border border-transparent text-[#6B5F57] hover:text-[#211B18]"
                      }`}
                    >
                      <Circle size={10} strokeWidth={2.1} aria-hidden="true" />
                      <span>{t("Άγνωστη", "Unknown")}</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={fam === "recognized"}
                      onClick={() => onChangeFamiliarity(id, "recognized")}
                      className={`inline-flex min-h-[34px] items-center justify-center gap-1 whitespace-nowrap rounded-[9px] px-2.5 text-[11px] font-semibold transition-all duration-150 ${
                        fam === "recognized"
                          ? "border border-[#B89352]/65 bg-gradient-to-b from-[#FAF0D6] to-[#EEDBB0] text-[#6B410D] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_1px_3px_rgba(120,74,16,0.16)]"
                          : "border border-transparent text-[#6B5F57] hover:text-[#211B18]"
                      }`}
                    >
                      <Eye size={11} strokeWidth={2.1} aria-hidden="true" />
                      <span>{t("Αναγνωρίσιμη", "Recognizable")}</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={fam === "perfect"}
                      onClick={() => {
                        if (fam !== "perfect") onChangeFamiliarity(id, "perfect");
                      }}
                      className={`inline-flex min-h-[34px] items-center justify-center gap-1 whitespace-nowrap rounded-[9px] px-2.5 text-[11px] font-semibold transition-all duration-150 ${
                        fam === "perfect"
                          ? "border border-[#D8B780]/60 bg-gradient-to-b from-[#792A32] to-[#5B1C23] text-[#FAF5EB] shadow-[inset_0_1px_0_rgba(248,228,188,0.22),0_2px_5px_rgba(91,28,35,0.25)]"
                          : "border border-transparent text-[#6B5F57] hover:text-[#211B18]"
                      }`}
                    >
                      <CheckCheck size={11} strokeWidth={2.2} aria-hidden="true" />
                      <span>Master</span>
                    </button>
                  </div>
                </div>

                {/* Inline Rapid German Typing Evaluation Box (when German word is hidden) */}
                {hideGerman && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-[#ECE4D5]/70 pt-2">
                    <input
                      ref={(el) => {
                        inputRefs.current[id] = el;
                      }}
                      type="text"
                      value={drafts[id] ?? ""}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          submitQuickEval(w, rowIndex);
                        }
                      }}
                      data-word-id={id}
                      aria-label={t(
                        `Γρήγορη γραφή στα γερμανικά για ${meaningList[0] || id}`,
                        `Quick German input for ${meaningList[0] || id}`,
                      )}
                      placeholder={t("Γράψε στα γερμανικά…", "Type in German…")}
                      autoCapitalize="none"
                      autoComplete="off"
                      spellCheck={false}
                      className="h-9 min-w-[180px] flex-1 rounded-lg border border-[#CBB690] bg-[#FCF9F2] px-3 text-[13px] text-[#211B18] outline-none transition-colors focus:border-[#6E242B]"
                    />
                    <button
                      type="button"
                      onClick={() => submitQuickEval(w, rowIndex)}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[#6E242B] bg-[#6E242B] px-3 text-xs font-semibold text-[#FAF5EB] transition-colors hover:bg-[#571A21]"
                    >
                      <Check size={13} aria-hidden="true" />
                      <span>{t("Έλεγχος", "Check")}</span>
                    </button>
                    {evalOutcome && (
                      <span
                        className={`ww-mono inline-flex items-center rounded-md px-2 py-1 text-[11px] font-semibold ${
                          evalOutcome.level === "perfect"
                            ? "bg-[#2F5E45]/12 text-[#2F5E45]"
                            : evalOutcome.level === "recognized"
                              ? "bg-[#9A6B2F]/15 text-[#784A10]"
                              : "bg-[#A63428]/12 text-[#A63428]"
                        }`}
                      >
                        {evalOutcome.level === "perfect"
                          ? t("✓ Αυτόματα: Master", "✓ Auto: Master")
                          : evalOutcome.level === "recognized"
                            ? t("~ Αυτόματα: Αναγνωρίσιμη", "~ Auto: Recognizable")
                            : t("✕ Αυτόματα: Άγνωστη", "✕ Auto: Unknown")}
                      </span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hiddenCount > 0 && (
        <div className="border-t border-[#ECE4D5] bg-[#F4EFE4] px-5 py-3 text-center">
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="ww-btn-secondary inline-flex min-h-[40px] items-center justify-center px-5 text-xs font-semibold"
          >
            {t(`Εμφάνιση όλων (+${hiddenCount} λέξεις)`, `Show all (+${hiddenCount} words)`)}
          </button>
        </div>
      )}
    </section>
  );
}

import { useMemo, useState } from "react";
import { CheckCheck, ChevronUp, Circle, Eye, Search } from "lucide-react";
import {
  GermanWordSplit,
  MeaningHierarchy,
  normalizedWord,
  useAppLang,
  wordPrimaryMeanings,
  wordTypeLabel,
  type Word,
} from "@/core";
import {
  getWordFamiliarity,
  wordAcquisitionStatus,
  type WordFamiliarityLevel,
} from "@/modules/mastery-engine";

export interface HomeScopeWordListProps {
  title: string;
  words: Word[];
  onChangeFamiliarity: (wordId: string, level: WordFamiliarityLevel) => void;
  onCollapse?: () => void;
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

export function HomeScopeWordList({
  title,
  words,
  onChangeFamiliarity,
  onCollapse,
}: HomeScopeWordListProps) {
  const { lang, t } = useAppLang();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FamiliarityFilter>("all");
  const [showAll, setShowAll] = useState(false);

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

  const filtered = useMemo(() => {
    const q = normalizedWord(query);
    return words.filter((w) => {
      const fam = getWordFamiliarity(w);
      if (filter !== "all" && fam !== filter) return false;
      if (!q) return true;
      const hitWord = normalizedWord(w.word).includes(q);
      const meanings = new Set([
        ...wordPrimaryMeanings(w, lang),
        ...wordPrimaryMeanings(w, "el"),
        ...wordPrimaryMeanings(w, "en"),
        ...(w.meaning?.greek || []),
        ...(w.meaning?.english || []),
      ]);
      const hitMeaning = Array.from(meanings).some((m) => normalizedWord(m).includes(q));
      return hitWord || hitMeaning;
    });
  }, [words, filter, query, lang]);

  const visibleWords =
    showAll || filtered.length <= INITIAL_VISIBLE_LIMIT
      ? filtered
      : filtered.slice(0, INITIAL_VISIBLE_LIMIT);
  const hiddenCount = Math.max(0, filtered.length - visibleWords.length);

  return (
    <section
      aria-label={t(`Λέξεις ενότητας · ${title}`, `Scope vocabulary · ${title}`)}
      className="ww-tag-card mt-3.5 overflow-hidden border-[#DDD3C1]"
    >
      {/* Library Lexicon Header */}
      <div className="border-b border-[#E3DAC8] border-t-2 border-t-[#6E242B]/80 bg-[#F3ECE0] px-5 py-4">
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

        {/* Search & Filter Track */}
        <div className="mt-3.5 space-y-2.5">
          <div className="relative">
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
          {visibleWords.map((w) => {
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

            return (
              <li
                key={id}
                className="flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-[#F7F2E7] sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#211B18]">
                      {article ? (
                        <>
                          <span className={`mr-1 font-medium ${articleColorClass(article)}`}>
                            {article}
                          </span>
                          <GermanWordSplit word={rest} stem={w.stem} />
                        </>
                      ) : (
                        <GermanWordSplit word={w.word} stem={w.stem} />
                      )}
                    </span>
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
                  aria-label={t(`Επίπεδο γνώσης για ${w.word}`, `Familiarity for ${w.word}`)}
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

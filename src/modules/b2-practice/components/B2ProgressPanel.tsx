import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronDown, ChevronRight, ChevronUp, Search, Sparkles, Target, TrendingUp } from "lucide-react";
import { useAppLang, wordPrimaryMeanings, type AppLang } from "@/core/i18n";
import { matchesWordSearch } from "@/core/utils";
import type { Word } from "@/core/types";
import { FolderOpen } from "lucide-react";
import { MasteryEvidence } from "@/modules/mastery-engine";
import { MasteryDiagnosticsPanel } from "@/modules/statistics/components/MasteryDiagnosticsPanel";
import { useB2Categories } from "../context/B2CategoriesContext";
import { b2ProgressSummary, filterVocabByPracticeScope, type B2StageKey } from "../services/b2-analytics";
import { filterVocabByB2Category } from "../services/b2-categories";

type HeroMetric = "readiness" | "mastered" | "assimilated";
type AnalyticsTab = "games" | "daily7d" | "pos" | "tests";
type StageFilter =
  | "all"
  | "due"
  | "tier_master"
  | "recognized"
  | "tier_unknown"
  | B2StageKey;
type WordSort = "closest" | "weakest" | "az";

export type B2TestLog = {
  date: string;
  total: number;
  exact: number;
  near: number;
  synonym?: number;
  wrong: number;
  scope?: string;
};

export type B2ProgressPanelProps = {
  vocab: Word[];
  testLogs: B2TestLog[];
  onStartB2Practice?: () => void;
};

const STAGE_META: {
  key: B2StageKey;
  labelEl: string;
  labelEn: string;
  shortEl: string;
  shortEn: string;
  color: string;
  bg: string;
}[] = [
  {
    key: "Retained",
    labelEl: "Διατήρηση",
    labelEn: "Retained",
    shortEl: "Διατήρ.",
    shortEn: "Retain.",
    color: "#2F5E45",
    bg: "rgba(47,94,69,0.14)",
  },
  {
    key: "Provisionally mastered",
    labelEl: "Κατάκτηση",
    labelEn: "Mastered",
    shortEl: "Κατάκτ.",
    shortEn: "Master.",
    color: "#587A4F",
    bg: "rgba(88,122,79,0.15)",
  },
  {
    key: "Consolidating",
    labelEl: "Αφομοίωση",
    labelEn: "Consolidating",
    shortEl: "Αφομ.",
    shortEn: "Consol.",
    color: "#9A6B2F",
    bg: "rgba(154,107,47,0.15)",
  },
  {
    key: "Learning",
    labelEl: "Εκμάθηση",
    labelEn: "Learning",
    shortEl: "Εκμάθ.",
    shortEn: "Learn.",
    color: "#2A4B6C",
    bg: "rgba(42,75,108,0.14)",
  },
  {
    key: "New",
    labelEl: "Νέες",
    labelEn: "New",
    shortEl: "Νέες",
    shortEn: "New",
    color: "#84776D",
    bg: "rgba(132,119,109,0.14)",
  },
];

const GAME_COLORS: Record<string, string> = {
  flashcard: "#2F5E45",
  mc: "#6E242B",
  fill: "#2A4B6C",
  context: "#587A4F",
  recall: "#9A6B2F",
};

const GAME_LABELS_EN: Record<string, string> = {
  flashcard: "Flashcards",
  mc: "Multiple Choice",
  fill: "Fill Blank",
  context: "Context",
  recall: "Recall",
};

const POS_LABELS: Record<string, { el: string; en: string }> = {
  Nomen: { el: "Ουσιαστικά", en: "Nouns" },
  Verb: { el: "Ρήματα", en: "Verbs" },
  Adjektiv: { el: "Επίθετα", en: "Adjectives" },
  Sonstiges: { el: "Λοιπά", en: "Other" },
};

function formatDayShort(dateStr: string, fallback: string, lang: AppLang): string {
  if (lang === "el") return fallback;
  const parts = dateStr.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (year === undefined || month === undefined || day === undefined || parts.some(Number.isNaN)) {
    return fallback;
  }
  const d = new Date(year, month - 1, day);
  try {
    return d.toLocaleDateString(lang === "en" ? "en-US" : lang, { weekday: "short" });
  } catch {
    return fallback;
  }
}

export function B2ProgressPanel({ vocab, testLogs, onStartB2Practice }: B2ProgressPanelProps) {
  const { lang, t } = useAppLang();
  const { store: catStore, categories, selectedCategoryId, setSelectedCategoryId } =
    useB2Categories();
  const [heroMetric, setHeroMetric] = useState<HeroMetric>("readiness");
  const [analyticsTab, setAnalyticsTab] = useState<AnalyticsTab>("games");
  const [gameMetricMode, setGameMetricMode] = useState<"accuracy" | "attempts">("accuracy");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
  const [posFilter, setPosFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<WordSort>("closest");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAllWords, setShowAllWords] = useState(false);

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId],
  );
  const allB2Count = useMemo(() => filterVocabByPracticeScope(vocab, "b2").length, [vocab]);
  const scopedWords = useMemo(
    () =>
      activeCategory
        ? filterVocabByB2Category(vocab, catStore, activeCategory.id)
        : filterVocabByPracticeScope(vocab, "b2"),
    [vocab, catStore, activeCategory],
  );

  const summary = useMemo(
    () => b2ProgressSummary(scopedWords, Date.now(), { skipCefrFilter: true }),
    [scopedWords],
  );

  const localizedByGame = useMemo(
    () =>
      summary.byGame.map((g) => ({
        ...g,
        displayLabel: t(g.label, GAME_LABELS_EN[g.mode] || g.label),
      })),
    [summary.byGame, t],
  );

  const localizedDaily7d = useMemo(
    () =>
      summary.daily7d.map((pt) => ({
        ...pt,
        displayDay: formatDayShort(pt.date, pt.day, lang),
      })),
    [summary.daily7d, lang],
  );

  const b2Tests = useMemo(
    () =>
      (testLogs || [])
        .filter((x) => x && x.scope === "b2" && x.total > 0)
        .map((x, idx) => ({
          ...x,
          idx: idx + 1,
          label: `${x.date.slice(8, 10)}/${x.date.slice(5, 7)}`,
          pct: Math.round(((x.exact + x.near) / x.total) * 100),
        })),
    [testLogs],
  );

  const heroStats = useMemo(() => {
    const total = summary.total;
    if (heroMetric === "mastered") {
      const pct = total > 0 ? Math.round((summary.tierMaster / total) * 100) : 0;
      return {
        pct,
        primary: `${summary.tierMaster} / ${total}`,
        subtitle: t(
          `${summary.mastered} από ασκήσεις · ${summary.previouslyKnown + summary.acquired} γνωστές από σένα`,
          `${summary.mastered} via practice · ${summary.previouslyKnown + summary.acquired} marked known`,
        ),
        color: "#7BAE8B",
      };
    }
    if (heroMetric === "assimilated") {
      const pct = total > 0 ? Math.round((summary.tierRecognizable / total) * 100) : 0;
      return {
        pct,
        primary: `${summary.tierRecognizable} / ${total}`,
        subtitle: t(
          `Παθητική αναγνώριση (50% στη συν. πρόοδο) · ${summary.started} σε μελέτη`,
          `Passive recognition (50% weight) · ${summary.started} in study`,
        ),
        color: "#D8B780",
      };
    }
    return {
      pct: summary.overallProgressPct,
      primary: t(
        `${summary.tierMaster} Master · ${summary.tierRecognizable} αναγνωρ. · ${summary.tierUnknown} άγνωστες`,
        `${summary.tierMaster} Master · ${summary.tierRecognizable} recog. · ${summary.tierUnknown} unknown`,
      ),
      subtitle: t(
        `Πραγματική πρόοδος B2 · ${summary.due} οφειλόμενες`,
        `Real B2 progress · ${summary.due} due`,
      ),
      color: "#D8B780",
    };
  }, [heroMetric, summary, t]);

  const activeDayPoint = useMemo(() => {
    const fallback =
      [...localizedDaily7d].reverse().find((d) => d.attempts > 0) ||
      localizedDaily7d[localizedDaily7d.length - 1];
    return localizedDaily7d.find((d) => d.date === selectedDay) || fallback;
  }, [localizedDaily7d, selectedDay]);

  const gameInsight = useMemo(() => {
    const scored = localizedByGame.filter((g) => !g.isExposure && g.attempts > 0);
    if (!scored.length) return null;
    const sorted = [...scored].sort((a, b) => b.accuracy - a.accuracy || b.attempts - a.attempts);
    const best = sorted[0];
    const weakest = sorted[sorted.length - 1];
    if (!best || !weakest) return null;
    return { best, weakest };
  }, [localizedByGame]);

  const filteredWords = useMemo(() => {
    const q = search.trim();
    const list = summary.words.filter((item) => {
      const isMasterItem =
        item.mastered ||
        item.acquisitionState === "previously_known" ||
        item.acquisitionState === "acquired";
      const isRecognizedItem = item.acquisitionState === "recognized";
      if (stageFilter === "due" && !item.due) return false;
      if (stageFilter === "tier_master" && !isMasterItem) return false;
      if (stageFilter === "recognized" && !isRecognizedItem) return false;
      if (stageFilter === "tier_unknown" && (isMasterItem || isRecognizedItem)) return false;
      if (
        stageFilter !== "all" &&
        stageFilter !== "due" &&
        stageFilter !== "tier_master" &&
        stageFilter !== "recognized" &&
        stageFilter !== "tier_unknown" &&
        (isRecognizedItem ||
          item.acquisitionState === "previously_known" ||
          item.acquisitionState === "acquired" ||
          item.level !== stageFilter)
      ) {
        return false;
      }
      if (posFilter !== "all" && item.type !== posFilter) return false;
      if (q) {
        const candidates = [
          item.label,
          item.word?.plural,
          item.greek,
          ...wordPrimaryMeanings(item.word, lang),
          ...wordPrimaryMeanings(item.word, "el"),
          ...wordPrimaryMeanings(item.word, "en"),
          ...(item.word?.meaning?.greek || []),
          ...(item.word?.meaning?.english || []),
        ];
        if (!matchesWordSearch(candidates, q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "az") return a.label.localeCompare(b.label, "de");
      if (sortBy === "weakest") {
        const aMaster =
          a.mastered ||
          a.acquisitionState === "previously_known" ||
          a.acquisitionState === "acquired"
            ? 1
            : 0;
        const bMaster =
          b.mastered ||
          b.acquisitionState === "previously_known" ||
          b.acquisitionState === "acquired"
            ? 1
            : 0;
        if (aMaster !== bMaster) return aMaster - bMaster;
        const aHas = a.attempts > 0 ? 0 : 1;
        const bHas = b.attempts > 0 ? 0 : 1;
        if (aHas !== bHas) return aHas - bHas;
        if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
        return b.attempts - a.attempts;
      }
      if (a.mastered !== b.mastered) return a.mastered ? 1 : -1;
      if (b.readinessPct !== a.readinessPct) return b.readinessPct - a.readinessPct;
      if (a.due !== b.due) return a.due ? -1 : 1;
      return a.label.localeCompare(b.label, "de");
    });
  }, [summary.words, stageFilter, posFilter, search, sortBy, lang]);

  const visibleWords = showAllWords ? filteredWords : filteredWords.slice(0, 10);

  const ringSize = 104;
  const strokeWidth = 9;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(100, Math.max(0, heroStats.pct)) / 100);

  const categorySelector =
    categories.length > 0 ? (
      <div className="ww-tag-card p-3.5">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6E242B]">
          <FolderOpen size={13} aria-hidden="true" />
          <span className="ww-mono">{t("Κατηγορία B2", "B2 Category")}</span>
        </div>
        <div
          role="group"
          aria-label={t("Επιλογή κατηγορίας προόδου B2", "Select B2 progress category")}
          className="flex flex-wrap gap-1.5"
        >
          <button
            type="button"
            aria-pressed={selectedCategoryId === null}
            onClick={() => {
              setSelectedCategoryId(null);
              setShowAllWords(false);
            }}
            className="rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors"
            style={{
              borderColor: selectedCategoryId === null ? "#6E242B" : "#DDD3C1",
              background: selectedCategoryId === null ? "#6E242B" : "#F3ECE0",
              color: selectedCategoryId === null ? "#FAF5EB" : "#3D3530",
            }}
          >
            {t("Όλες οι B2", "All B2")} ({allB2Count})
          </button>
          {categories.map((cat) => {
            const count = filterVocabByB2Category(vocab, catStore, cat.id).length;
            const active = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedCategoryId(cat.id);
                  setShowAllWords(false);
                }}
                className="rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors"
                style={{
                  borderColor: active ? "#6E242B" : "#DDD3C1",
                  background: active ? "#6E242B" : "#F3ECE0",
                  color: active ? "#FAF5EB" : "#211B18",
                }}
              >
                {cat.name} ({count})
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  if (summary.total === 0) {
    return (
      <div className="flex flex-col gap-3">
        {categorySelector}
        <div className="ww-tag-card ww-pop p-5 text-center">
          <div className="ww-display text-lg font-semibold text-[#211B18]">
            {activeCategory
              ? t(
                  `Η κατηγορία «${activeCategory.name}» δεν έχει λέξεις`,
                  `Category “${activeCategory.name}” has no words`,
                )
              : t("Δεν υπάρχουν ενεργές λέξεις B2", "No active B2 words")}
          </div>
          <p className="mt-1 text-xs text-[#5C5149]">
            {activeCategory
              ? t(
                  "Εισήγαγε JSON ή ανάθεσε λέξεις σε αυτή την κατηγορία για να παρακολουθείς την πρόοδό της ανεξάρτητα.",
                  "Import JSON or assign words to this category to track its independent progress.",
                )
              : t(
                  "Πρόσθεσε ή ενεργοποίησε λέξεις με επίπεδο B2 για να παρακολουθείς τη δυναμική τους πρόοδο.",
                  "Add or enable B2 words to track their live progress.",
                )}
          </p>
        </div>
      </div>
    );
  }

  const activePosEntry = POS_LABELS[posFilter];

  return (
    <div className="flex flex-col gap-4">
      {categorySelector}
      <div className="ww-hero-card ww-pop p-5 text-[#FAF5EB]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[#D8B780]">
            <Target size={15} strokeWidth={1.9} />
            <span className="ww-mono text-[11px] uppercase tracking-wider">
              {activeCategory
                ? `${t("Πρόοδος B2", "B2 Progress")} · ${activeCategory.name}`
                : t("Πρόοδος B2 · Live Evidence", "B2 Progress · Live Evidence")}
            </span>
          </div>
          <span className="ww-mono rounded-lg border border-[#D8B780]/28 bg-[#2E1115]/55 px-2.5 py-0.5 text-[11px] text-[#E8CB97]">
            {summary.total} {t("λέξεις", "words")}
          </span>
        </div>

        <div className="mt-4 flex items-center gap-4">
          <div className="relative shrink-0" style={{ width: ringSize, height: ringSize }}>
            <svg width={ringSize} height={ringSize} className="-rotate-90">
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="rgba(250,245,235,0.16)"
                strokeWidth={strokeWidth}
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke={heroStats.color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: "stroke-dashoffset 450ms ease, stroke 250ms ease" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className="ww-display ww-mono text-2xl font-bold leading-none text-[#FAF5EB]"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {heroStats.pct}%
              </span>
              <span className="mt-1 text-[10px] text-[#E8DFCF]">B2</span>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="ww-display text-xl font-bold leading-tight text-[#FAF5EB]">{heroStats.primary}</div>
            <div className="mt-1 text-xs leading-snug text-[#E8DFCF]">{heroStats.subtitle}</div>
            <div
              role="group"
              aria-label={t("Κριτήριο δείκτη B2", "B2 indicator metric")}
              className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-[#D8B780]/22 bg-[#2E1115]/55 p-1"
            >
              {(
                [
                  { id: "readiness", label: t("Πρόοδος", "Progress") },
                  { id: "mastered", label: "Master" },
                  { id: "assimilated", label: t("Αναγνωρ.", "Recog.") },
                ] as const
              ).map((opt) => {
                const active = heroMetric === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setHeroMetric(opt.id)}
                    className="rounded-lg px-1.5 py-1 text-[11px] font-semibold transition-colors"
                    style={{
                      background: active ? "#FAF5EB" : "transparent",
                      color: active ? "#211B18" : "#E8DFCF",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-2 border-t border-[#D8B780]/18 pt-3.5 text-center">
          <div>
            <div className="ww-mono text-sm font-bold text-[#A7D4BC]">
              {summary.scoredAttempts > 0 ? `${summary.evidenceAccuracy}%` : "—"}
            </div>
            <div className="text-[10px] text-[#E8DFCF]">{t("Συν. ακρίβεια", "Accuracy")}</div>
          </div>
          <div>
            <div className="ww-mono text-sm font-bold text-[#E8CB97]">
              {summary.activeRecallAttempts > 0 ? `${summary.activeRecallAccuracy}%` : "—"}
            </div>
            <div className="text-[10px] text-[#E8DFCF]">{t("Ενεργή ανάκλ.", "Active recall")}</div>
          </div>
          <div>
            <div className="ww-mono text-sm font-bold text-[#F0D5A0]">{summary.due}</div>
            <div className="text-[10px] text-[#E8DFCF]">{t("Οφείλονται", "Due")}</div>
          </div>
          <div>
            <div className="ww-mono text-sm font-bold text-[#FAF5EB]">{summary.typedVerified}</div>
            <div className="text-[10px] text-[#E8DFCF]">{t("Γραφή Recall", "Typed recall")}</div>
          </div>
        </div>

        {onStartB2Practice && (
          <button
            type="button"
            onClick={onStartB2Practice}
            className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#D8B780]/55 bg-[#FAF5EB] py-3 text-sm font-bold text-[#211B18] shadow-[0_6px_18px_rgba(33,18,20,0.22)] transition-all hover:bg-[#EFE5D3] active:scale-[0.99]"
          >
            <Sparkles size={15} className="text-[#6E242B]" />
            {t("Εξάσκηση & Τεστ μόνο B2", "B2-Only Practice & Test")}
            <ChevronRight size={15} className="text-[#6E242B]" />
          </button>
        )}
      </div>

      <div className="ww-tag-card p-4">
        <div className="ww-tag-hole" />
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-[#211B18]">
              {t("Αξιολόγηση B2", "B2 Evaluation")}
            </div>
            <div className="text-[11px] text-[#5C5149]">
              {t(
                "Πάτησε μια βαθμίδα για φιλτράρισμα των B2 λέξεων",
                "Tap a tier to filter B2 words",
              )}
            </div>
          </div>
          {stageFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStageFilter("all")}
              className="text-[11px] font-semibold text-[#6E242B] underline"
            >
              {t("Όλες", "All")}
            </button>
          )}
        </div>

        <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#EAE2D3]">
          {summary.tierMaster > 0 && summary.total > 0 && (
            <div
              title={`Master: ${summary.tierMaster}`}
              style={{
                width: `${(summary.tierMaster / summary.total) * 100}%`,
                background: "#2F5E45",
                transition: "width 350ms ease",
              }}
            />
          )}
          {summary.tierRecognizable > 0 && summary.total > 0 && (
            <div
              title={`${t("Αναγνωρίσιμες", "Recognizable")}: ${summary.tierRecognizable}`}
              style={{
                width: `${(summary.tierRecognizable / summary.total) * 100}%`,
                background: "#B89352",
                transition: "width 350ms ease",
              }}
            />
          )}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              {
                id: "tier_unknown" as const,
                label: t("Άγνωστες", "Unknown"),
                count: summary.tierUnknown,
                color: "#5C5149",
                activeBg: "rgba(92,81,73,0.12)",
              },
              {
                id: "recognized" as const,
                label: t("Αναγνωρίσιμες", "Recognizable"),
                count: summary.tierRecognizable,
                color: "#784A10",
                activeBg: "rgba(184,147,82,0.22)",
              },
              {
                id: "tier_master" as const,
                label: "Master",
                count: summary.tierMaster,
                color: "#2F5E45",
                activeBg: "rgba(47,94,69,0.14)",
              },
            ] as const
          ).map((tier) => {
            const active = stageFilter === tier.id;
            const pct = summary.total > 0 ? Math.round((tier.count / summary.total) * 100) : 0;
            return (
              <button
                key={tier.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStageFilter(active ? "all" : tier.id);
                  setShowAllWords(false);
                }}
                className="rounded-xl px-2 py-2.5 text-center transition-all"
                style={{
                  border: active ? `1.5px solid ${tier.color}` : "1px solid #DDD3C1",
                  background: active ? tier.activeBg : "#F3ECE0",
                }}
              >
                <div
                  className="ww-mono text-base font-bold tabular-nums"
                  style={{ color: tier.count > 0 ? tier.color : "#84776D" }}
                >
                  {tier.count}
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#211B18]">{tier.label}</div>
                <div className="ww-mono text-[10px] tabular-nums text-[#5C5149]">{pct}%</div>
              </button>
            );
          })}
        </div>

        {(summary.learning > 0 || summary.consolidating > 0 || summary.mastered > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#DDD3C1] pt-2 text-[11px] text-[#5C5149] tabular-nums">
            <span>
              {t(
                `Master: ${summary.mastered} από ασκήσεις · ${summary.previouslyKnown + summary.acquired} γνωστές από σένα`,
                `Master: ${summary.mastered} via practice · ${summary.previouslyKnown + summary.acquired} marked known`,
              )}
            </span>
            {(summary.learning > 0 || summary.consolidating > 0) && (
              <span>
                {t(
                  `${summary.consolidating} αφομοίωση · ${summary.learning} εκμάθηση`,
                  `${summary.consolidating} consolidating · ${summary.learning} learning`,
                )}
              </span>
            )}
          </div>
        )}
      </div>

      <MasteryDiagnosticsPanel
        sixStage={summary.sixStage}
        diagnostics={summary.diagnostics}
        scopeTag={activeCategory ? activeCategory.name : "B2"}
      />

      <div className="ww-tag-card p-4">
        <div className="ww-tag-hole" />
        <div
          role="group"
          aria-label={t("Δυναμική ανάλυση B2", "B2 live analytics")}
          className="grid grid-cols-4 gap-1 rounded-xl border border-[#DDD3C1] bg-[#EAE2D3] p-1"
        >
          {(
            [
              { id: "games", label: t("Παιχνίδια", "Games") },
              { id: "daily7d", label: t("7 Ημ.", "7 Days") },
              { id: "pos", label: t("Είδη", "POS") },
              { id: "tests", label: t("Τεστ B2", "B2 Tests") },
            ] as const
          ).map((tab) => {
            const active = analyticsTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setAnalyticsTab(tab.id)}
                className="rounded-lg py-1.5 text-[11.5px] transition-all"
                style={{
                  background: active ? "#FCF9F2" : "transparent",
                  color: active ? "#6E242B" : "#5C5149",
                  fontWeight: active ? 700 : 500,
                  boxShadow: active ? "0 1px 3px rgba(33,27,24,0.08)" : "none",
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {analyticsTab === "games" && (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#211B18]">
                {t("Επίδοση B2 ανά παιχνίδι", "B2 performance by game")}
              </div>
              <div className="flex gap-1 rounded-lg bg-[#EAE2D3] p-0.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setGameMetricMode("accuracy")}
                  className="rounded-md px-2 py-0.5 font-semibold"
                  style={{
                    background: gameMetricMode === "accuracy" ? "#6E242B" : "transparent",
                    color: gameMetricMode === "accuracy" ? "#FAF5EB" : "#5C5149",
                  }}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => setGameMetricMode("attempts")}
                  className="rounded-md px-2 py-0.5 font-semibold"
                  style={{
                    background: gameMetricMode === "attempts" ? "#6E242B" : "transparent",
                    color: gameMetricMode === "attempts" ? "#FAF5EB" : "#5C5149",
                  }}
                >
                  {t("Προσπ.", "Tries")}
                </button>
              </div>
            </div>

            {summary.evidenceAttempts === 0 ? (
              <div className="py-8 text-center text-xs text-[#5C5149]">
                {t(
                  "Δεν υπάρχουν ακόμα καταγεγραμμένες B2 προσπάθειες. Ξεκίνα μια εξάσκηση ή τεστ B2!",
                  "No B2 attempts logged yet. Start a B2 practice or test!",
                )}
              </div>
            ) : (
              <>
                <div className="mt-2 h-[155px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={localizedByGame} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EAE2D3" vertical={false} />
                      <XAxis dataKey="displayLabel" tick={{ fill: "#5C5149", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis
                        allowDecimals={false}
                        domain={gameMetricMode === "accuracy" ? [0, 100] : [0, "auto"]}
                        tick={{ fill: "#84776D", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(110,36,43,0.06)" }}
                        content={({ active, payload }) => {
                          const pt = active && payload?.[0]?.payload;
                          if (!pt) return null;
                          return (
                            <div className="rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-2 text-xs shadow-sm">
                              <div className="font-bold text-[#211B18]">{pt.displayLabel}</div>
                              <div className="mt-0.5 text-[#3D3530]">
                                {pt.attempts > 0
                                  ? `${pt.correct}/${pt.attempts} (${pt.accuracy}%)`
                                  : t("Χωρίς προσπάθειες", "No attempts")}
                              </div>
                              {pt.isExposure && (
                                <div className="text-[10.5px] text-[#5C5149]">
                                  {t(
                                    "Αυτοαξιολόγηση (δεν μετράει ως κατάκτηση)",
                                    "Self-rating (does not count toward mastery)",
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey={gameMetricMode} radius={[5, 5, 0, 0]} maxBarSize={28}>
                        {localizedByGame.map((g) => (
                          <Cell key={g.mode} fill={g.attempts > 0 ? GAME_COLORS[g.mode] || "#6E242B" : "#DDD3C1"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {gameInsight && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#DDD3C1] pt-2 text-[11px] text-[#3D3530]">
                    <span>
                      {t("Δυνατότερο:", "Strongest:")}{" "}
                      <strong className="text-[#2F5E45]">{gameInsight.best.displayLabel}</strong> ({gameInsight.best.accuracy}%)
                    </span>
                    {gameInsight.weakest.mode !== gameInsight.best.mode && (
                      <span>
                        {t("Για ενίσχυση:", "Needs work:")}{" "}
                        <strong className="text-[#A63428]">{gameInsight.weakest.displayLabel}</strong> ({gameInsight.weakest.accuracy}%)
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {analyticsTab === "daily7d" && (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#211B18]">
                {t("Δραστηριότητα B2 · Τελευταίες 7 ημέρες", "B2 Activity · Last 7 days")}
              </div>
              <span className="ww-mono text-[11px] text-[#6E242B]">
                {localizedDaily7d.reduce((s, d) => s + d.attempts, 0)} {t("προσπάθειες", "attempts")}
              </span>
            </div>

            <div className="mt-2 h-[145px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={localizedDaily7d}
                  margin={{ top: 8, right: 6, left: -24, bottom: 0 }}
                  onClick={(state) => {
                    const pt = state?.activePayload?.[0]?.payload;
                    if (pt?.date) setSelectedDay(pt.date);
                  }}
                >
                  <defs>
                    <linearGradient id="wwB2DailyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6E242B" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#6E242B" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE2D3" vertical={false} />
                  <XAxis dataKey="displayDay" tick={{ fill: "#5C5149", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="att" allowDecimals={false} tick={{ fill: "#84776D", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="acc" orientation="right" hide domain={[0, 100]} />
                  <Tooltip
                    content={({ active, payload }) => {
                      const pt = active && payload?.[0]?.payload;
                      if (!pt) return null;
                      return (
                        <div className="rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-2 text-xs shadow-sm">
                          <div className="font-bold text-[#211B18]">
                            {pt.displayDay}
                            {pt.isToday ? t(" · Σήμερα", " · Today") : ""}
                          </div>
                          <div className="mt-0.5 font-semibold text-[#6E242B]">
                            {t(
                              `${pt.attempts} προσπάθειες (${pt.uniqueWords} B2 λέξεις)`,
                              `${pt.attempts} attempts (${pt.uniqueWords} B2 words)`,
                            )}
                          </div>
                          {pt.scored > 0 && (
                            <div className="text-[11px] text-[#3D3530]">
                              {t("Ακρίβεια:", "Accuracy:")} {pt.accuracy}% ({pt.correct}/{pt.scored})
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Area yAxisId="acc" type="monotone" dataKey="accuracy" stroke="#6E242B" strokeWidth={1.75} fill="url(#wwB2DailyGrad)" dot={false} />
                  <Bar yAxisId="att" dataKey="attempts" radius={[4, 4, 0, 0]} maxBarSize={20}>
                    {localizedDaily7d.map((pt) => (
                      <Cell
                        key={pt.date}
                        cursor="pointer"
                        fill={
                          pt.attempts === 0
                            ? "#EAE2D3"
                            : activeDayPoint?.date === pt.date
                              ? "#9A6B2F"
                              : "#6E242B"
                        }
                      />
                    ))}
                  </Bar>
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-2 grid grid-cols-7 gap-1">
              {localizedDaily7d.map((pt) => {
                const active = activeDayPoint?.date === pt.date;
                return (
                  <button
                    key={pt.date}
                    type="button"
                    onClick={() => setSelectedDay(pt.date)}
                    className="rounded-lg py-1 text-center text-[10px]"
                    style={{
                      border: active ? "1px solid #6E242B" : "1px solid #DDD3C1",
                      background: active ? "rgba(110,36,43,0.10)" : "#F3ECE0",
                      color: active ? "#211B18" : "#5C5149",
                      fontWeight: active ? 700 : 500,
                    }}
                  >
                    <div>{pt.isToday ? t("Σήμ.", "Tod.") : pt.displayDay.slice(0, 2)}</div>
                    <div className="ww-mono text-[9.5px] text-[#6E242B]">{pt.attempts}</div>
                  </button>
                );
              })}
            </div>

            {activeDayPoint && (
              <div className="mt-2 flex items-center justify-between border-t border-[#DDD3C1] pt-2 text-[11.5px] text-[#3D3530]">
                <span>
                  {activeDayPoint.displayDay}
                  {activeDayPoint.isToday ? t(" (Σήμερα)", " (Today)") : ""}
                </span>
                <span>
                  <strong>{activeDayPoint.uniqueWords}</strong> {t("B2 λέξεις", "B2 words")} ·{" "}
                  <strong>{activeDayPoint.attempts}</strong> {t("προσπ.", "tries")}
                  {activeDayPoint.scored > 0 ? ` · ${activeDayPoint.accuracy}%` : ""}
                </span>
              </div>
            )}
          </div>
        )}

        {analyticsTab === "pos" && (
          <div className="mt-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-[#211B18]">
                {t("B2 ανά γραμματικό είδος", "B2 by part of speech")}
              </div>
              {posFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setPosFilter("all")}
                  className="text-[11px] font-semibold text-[#6E242B] underline"
                >
                  {t("Καθαρισμός φίλτρου", "Clear filter")}
                </button>
              )}
            </div>
            {summary.byPos.map((row) => {
              const masterPct = row.total ? (row.covered / row.total) * 100 : 0;
              const recPct = row.total ? (row.recognized / row.total) * 100 : 0;
              const active = posFilter === row.type;
              const posEntry = POS_LABELS[row.type];
              const posLabel = posEntry ? t(posEntry.el, posEntry.en) : row.type;
              return (
                <button
                  key={row.type}
                  type="button"
                  onClick={() => {
                    setPosFilter(active ? "all" : row.type);
                    setShowAllWords(false);
                  }}
                  className="w-full rounded-xl p-2.5 text-left transition-colors"
                  style={{
                    border: active ? "1.5px solid #6E242B" : "1px solid #DDD3C1",
                    background: active ? "rgba(110,36,43,0.07)" : "#F3ECE0",
                  }}
                >
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-semibold text-[#211B18]">
                      {posLabel} <span className="font-normal text-[#5C5149]">({row.type})</span>
                    </span>
                    <span className="ww-mono text-[11px] font-semibold tabular-nums text-[#2F5E45]">
                      {row.overallPct}% · {row.covered}/{row.total} Master
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-[#EAE2D3]">
                    <div style={{ width: `${masterPct}%`, background: "#2F5E45", transition: "width 350ms ease" }} />
                    <div style={{ width: `${Math.min(100 - masterPct, recPct)}%`, background: "#B89352", transition: "width 350ms ease" }} />
                  </div>
                  <div className="mt-1 text-[10.5px] text-[#5C5149] tabular-nums">
                    {row.covered} Master · {row.recognized} {t("αναγνωρίσιμες", "recognizable")} · {row.unknown}{" "}
                    {t("άγνωστες", "unknown")}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {analyticsTab === "tests" && (
          <div className="mt-3">
            {b2Tests.length === 0 ? (
              <div className="py-6 text-center">
                <div className="text-xs font-semibold text-[#211B18]">
                  {t("Δεν υπάρχει ακόμα ιστορικό τεστ B2", "No B2 test history yet")}
                </div>
                <p className="mt-1 text-[11.5px] text-[#5C5149]">
                  {t(
                    "Ολοκλήρωσε ένα τεστ B2 (όλα τα παιχνίδια, 20 τυχαίες λέξεις) για να δεις την εξέλιξη βαθμολογίας.",
                    "Complete a B2 test (all games, 20 random words) to see your score trend.",
                  )}
                </p>
                {onStartB2Practice && (
                  <button
                    type="button"
                    onClick={onStartB2Practice}
                    className="ww-btn-primary mt-3 px-4 py-2 text-xs font-bold"
                  >
                    {t("Μετάβαση στο Τεστ B2", "Go to B2 Test")}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 font-semibold text-[#211B18]">
                    <TrendingUp size={14} color="#6E242B" />
                    {t(`Εξέλιξη Τεστ B2 (${b2Tests.length})`, `B2 Test Trend (${b2Tests.length})`)}
                  </span>
                  <span className="ww-mono text-[11px] font-semibold text-[#6E242B]">
                    {t("Καλύτερο:", "Best:")} {Math.max(...b2Tests.map((x) => x.pct))}%
                  </span>
                </div>
                <div className="mt-2 h-[140px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={b2Tests} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                      <defs>
                        <linearGradient id="wwB2TestGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#6E242B" stopOpacity={0.30} />
                          <stop offset="100%" stopColor="#6E242B" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EAE2D3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: "#5C5149", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: "#84776D", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        content={({ active, payload }) => {
                          const pt = active && payload?.[0]?.payload;
                          if (!pt) return null;
                          return (
                            <div className="rounded-lg border border-[#DDD3C1] bg-[#FCF9F2] px-2.5 py-2 text-xs shadow-sm">
                              <div className="font-bold text-[#211B18]">
                                {t(`Τεστ B2 #${pt.idx}`, `B2 Test #${pt.idx}`)} ({pt.date})
                              </div>
                              <div className="mt-0.5 font-bold text-[#6E242B]">
                                {pt.pct}% ({pt.exact}+{pt.near}/{pt.total})
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="pct"
                        stroke="#6E242B"
                        strokeWidth={2.5}
                        fill="url(#wwB2TestGrad)"
                        dot={{ r: 3.5, fill: "#FCF9F2", stroke: "#6E242B", strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 divide-y divide-[#EAE2D3] border-t border-[#DDD3C1]">
                  {b2Tests
                    .slice(-4)
                    .reverse()
                    .map((x) => (
                      <div key={`${x.date}-${x.idx}`} className="flex items-center justify-between py-1.5 text-xs">
                        <span className="text-[#5C5149]">
                          {x.date} · {t(`Τεστ #${x.idx}`, `Test #${x.idx}`)}
                        </span>
                        <span>
                          <strong className="text-[#211B18]">{x.pct}%</strong>{" "}
                          <span className="text-[#84776D]">
                            ({x.exact}+{x.near}/{x.total})
                          </span>
                        </span>
                      </div>
                    ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="ww-tag-card p-4">
        <div className="ww-tag-hole" />
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-[#211B18]">
              {t("Λέξεις B2", "B2 Words")} ({filteredWords.length}/{summary.total})
            </div>
            <div className="text-[11px] text-[#5C5149]">
              {t("Πάτησε μια λέξη για πλήρη ανάλυση τεκμηρίωσης", "Tap a word for full evidence breakdown")}
            </div>
          </div>
          <button
            type="button"
            aria-pressed={stageFilter === "due"}
            onClick={() => {
              setStageFilter(stageFilter === "due" ? "all" : "due");
              setShowAllWords(false);
            }}
            className="rounded-xl px-3 py-1.5 text-[11px] font-semibold transition-colors"
            style={{
              background: stageFilter === "due" ? "#A63428" : "rgba(166,52,40,0.12)",
              color: stageFilter === "due" ? "#FAF5EB" : "#A63428",
            }}
          >
            {t("Οφείλονται", "Due")} ({summary.due})
          </button>
        </div>

        <div className="mt-3 flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#84776D]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setShowAllWords(false);
              }}
              aria-label={t("Αναζήτηση B2 λέξης", "Search B2 word")}
              placeholder={t("Αναζήτηση B2 λέξης...", "Search B2 word...")}
              className="h-9 w-full rounded-lg border border-[#DDD3C1] bg-[#F3ECE0] pl-8 pr-2.5 text-xs text-[#211B18] outline-none focus:border-[#6E242B]"
            />
          </div>
          <select
            aria-label={t("Ταξινόμηση B2 λέξεων", "Sort B2 words")}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as WordSort)}
            className="h-9 rounded-lg border border-[#DDD3C1] bg-[#F3ECE0] px-2 text-xs text-[#211B18] outline-none"
          >
            <option value="closest">{t("Πιο κοντά", "Closest")}</option>
            <option value="weakest">{t("Ακρίβεια ↑", "Accuracy ↑")}</option>
            <option value="az">{t("Α–Ω", "A–Z")}</option>
          </select>
        </div>

        {(stageFilter !== "all" || posFilter !== "all" || search) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
            {stageFilter !== "all" && (
              <span className="rounded-full bg-[#EAE2D3] px-2 py-0.5 text-[#3D3530]">
                {t("Φίλτρο:", "Filter:")}{" "}
                {stageFilter === "due"
                  ? t("Οφείλονται", "Due")
                  : stageFilter === "tier_master"
                    ? "Master"
                    : stageFilter === "recognized"
                      ? t("Αναγνωρίσιμες", "Recognizable")
                      : stageFilter === "tier_unknown"
                        ? t("Άγνωστες", "Unknown")
                        : (() => {
                            const st = STAGE_META.find((s) => s.key === stageFilter);
                            return st ? t(st.labelEl, st.labelEn) : stageFilter;
                          })()}
              </span>
            )}
            {posFilter !== "all" && (
              <span className="rounded-full bg-[#EAE2D3] px-2 py-0.5 text-[#3D3530]">
                {t("Είδος:", "Type:")}{" "}
                {activePosEntry ? t(activePosEntry.el, activePosEntry.en) : posFilter}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setStageFilter("all");
                setPosFilter("all");
                setSearch("");
              }}
              className="font-semibold text-[#6E242B] underline"
            >
              {t("Επαναφορά", "Reset")}
            </button>
          </div>
        )}

        <div className="mt-3 divide-y divide-[#EAE2D3]">
          {visibleWords.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#5C5149]">
              {t("Καμία B2 λέξη δεν ταιριάζει με τα φίλτρα.", "No B2 words match these filters.")}
            </div>
          ) : (
            visibleWords.map((item) => {
              const isOpen = expandedId === item.id;
              const stageInfo = STAGE_META.find((s) => s.key === item.level) || STAGE_META[STAGE_META.length - 1]!;
              const isKnownItem =
                item.acquisitionState === "previously_known" || item.acquisitionState === "acquired";
              const isMasterItem = item.mastered || isKnownItem;
              const isRecognizedItem = item.acquisitionState === "recognized";
              const badgeColor = item.mastered
                ? "#2F5E45"
                : isKnownItem
                  ? "#6E242B"
                  : isRecognizedItem
                    ? "#784A10"
                    : stageInfo.color;
              const statusRightLabel = isMasterItem
                ? "Master"
                : isRecognizedItem
                  ? t("Αναγνωρίσιμη", "Recognizable")
                  : `${item.criteriaMet}/${item.criteriaTotal}`;
              const meaningLine =
                wordPrimaryMeanings(item.word, lang).join(", ") ||
                (lang === "el" ? item.greek : "");
              return (
                <div key={item.id} className="py-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : item.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13.5px] font-semibold text-[#211B18]">{item.label}</span>
                        {item.due && (
                          <span className="text-[10.5px] font-semibold text-[#A63428]">
                            · {t("Οφείλεται", "Due")}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11.5px] text-[#5C5149]">
                        {meaningLine} · {item.type}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="w-24">
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span style={{ color: badgeColor, fontWeight: 700 }}>
                            {statusRightLabel}
                          </span>
                          <span className="ww-mono text-[#5C5149]">{item.readinessPct}%</span>
                        </div>
                        <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE2D3]">
                          <div
                            style={{
                              width: `${Math.max(item.readinessPct, item.attempts > 0 ? 6 : 0)}%`,
                              background: badgeColor,
                              transition: "width 300ms ease",
                            }}
                            className="h-full rounded-full"
                          />
                        </div>
                      </div>
                      {isOpen ? (
                        <ChevronUp size={15} className="text-[#84776D]" />
                      ) : (
                        <ChevronDown size={15} className="text-[#84776D]" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="mt-2">
                      <MasteryEvidence word={item.word} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {filteredWords.length > 10 && (
          <button
            type="button"
            onClick={() => setShowAllWords((v) => !v)}
            className="mt-3 w-full rounded-lg border border-[#DDD3C1] bg-[#F3ECE0] py-2 text-xs font-semibold text-[#211B18] transition-colors hover:bg-[#EAE2D3]"
          >
            {showAllWords
              ? t("Εμφάνιση λιγότερων", "Show fewer")
              : t(`Εμφάνιση όλων των ${filteredWords.length} B2 λέξεων`, `Show all ${filteredWords.length} B2 words`)}
          </button>
        )}
      </div>
    </div>
  );
}

export default B2ProgressPanel;

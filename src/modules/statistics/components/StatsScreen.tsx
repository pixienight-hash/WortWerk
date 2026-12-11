import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  ListChecks,
  Minus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { getUiString, useAppLang, wordPrimaryMeanings, type AppLang } from "@/core/i18n";
import { TopBar } from "@/core/ui";
import { dateStr, now } from "@/core/utils";
import type { PracticeScope, ProgressMeta, Word } from "@/core/types";
import { computeOverallVocabProgress } from "@/modules/mastery-engine";
import {
  learningRate30d,
  vocabProgressStats,
  weeklyXpTimeline,
  type LearningRateCriterion,
} from "../services/analytics";
import { BackupRestoreSection } from "./BackupRestoreSection";
import { HomeProgressOverview } from "./HomeProgressOverview";
import {
  MasteryDiagnosticsPanel,
  MorphologyToggleCard,
} from "./MasteryDiagnosticsPanel";

function isB2Cefr(w: Word): boolean {
  return /^b2(\b|[.\s/+-]|$)/i.test(String(w?.cefr || "").trim());
}

function formatDuration(ms: number, lang: AppLang = "el"): string {
  const totalMin = Math.round(ms / 60000);
  if (totalMin < 1) {
    return getUiString("stats.duration.lt1", lang, undefined, lang === "el" ? "<1 λεπτό" : "<1 min");
  }
  if (totalMin < 60) {
    return getUiString(
      "stats.duration.min",
      lang,
      { m: totalMin },
      lang === "el" ? `${totalMin} λεπτά` : `${totalMin} min`,
    );
  }
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (m > 0) {
    return getUiString(
      "stats.duration.hm",
      lang,
      { h, m },
      lang === "el" ? `${h} ώρ. ${m} λεπ.` : `${h}h ${m}m`,
    );
  }
  return getUiString(
    "stats.duration.h",
    lang,
    { h },
    lang === "el" ? `${h} ώρες` : `${h}h`,
  );
}

export interface StatsScreenProps {
  vocab: Word[];
  meta: ProgressMeta;
  allVocab?: Word[];
  onOpenB2Practice?: () => void;
  initialScope?: PracticeScope;
  b2VocabOverride?: Word[] | undefined;
  b2CategoryLabel?: string | null | undefined;
  renderB2Panel?: (opts: {
    vocab: Word[];
    testLogs: {
      date: string;
      total: number;
      exact: number;
      near: number;
      synonym?: number;
      wrong: number;
      scope?: string;
    }[];
    onStartB2Practice?: (() => void) | undefined;
  }) => ReactNode;
}

export function StatsScreen({
  vocab,
  meta,
  allVocab,
  onOpenB2Practice,
  initialScope = "all",
  b2VocabOverride,
  b2CategoryLabel = null,
  renderB2Panel,
}: StatsScreenProps) {
  const { lang, t } = useAppLang();
  const [statsScope, setStatsScope] = useState<PracticeScope>(initialScope);
  useEffect(() => {
    setStatsScope(initialScope);
  }, [initialScope]);
  const [selectedXpDate, setSelectedXpDate] = useState<string | null>(null);
  const [learningCriterion, setLearningCriterion] = useState<LearningRateCriterion>("assimilated");
  const [selectedLearningDate, setSelectedLearningDate] = useState<string | null>(null);

  const b2Vocab = useMemo(() => vocab.filter(isB2Cefr), [vocab]);
  const isB2View = statsScope === "b2";
  const statsVocab = isB2View ? (b2VocabOverride ?? b2Vocab) : vocab;
  const statsVocabById = useMemo(
    () => new Map(statsVocab.map((w) => [String(w.id || w.word), w])),
    [statsVocab],
  );
  const progressStats = useMemo(() => vocabProgressStats(vocab, now()), [vocab]);
  const mastered = progressStats.mastered;
  const retained = progressStats.retained;
  const consolidating = progressStats.consolidating;
  const learning = progressStats.learning;
  const previouslyKnown = progressStats.previouslyKnown;
  const acquiredCount = progressStats.acquired;
  const tierMaster = progressStats.tierMaster;
  const tierRecognizable = progressStats.tierRecognizable;
  const tierUnknown = progressStats.tierUnknown;
  const due = progressStats.due;
  const typedMastered = progressStats.typedVerified;
  const accuracy = progressStats.overallAccuracy;
  const activeRecallAccuracy = progressStats.activeRecallAccuracy;
  const testLogs = meta.testLogs || [];

  const xpTimeline = useMemo(() => weeklyXpTimeline(meta.sessionLogs || []), [meta.sessionLogs]);
  const weeklyXpTotal = useMemo(() => xpTimeline.reduce((s, d) => s + d.xp, 0), [xpTimeline]);
  const todayXp = xpTimeline[xpTimeline.length - 1]?.xp || 0;
  const activeXpPoint = xpTimeline.find((d) => d.date === selectedXpDate) || xpTimeline[xpTimeline.length - 1];

  const learningRate = useMemo(
    () => learningRate30d(statsVocab, now(), learningCriterion, 30),
    [statsVocab, learningCriterion],
  );
  const learningTrendDelta = learningRate.last7dCount - learningRate.prev7dCount;
  const latestActiveLearningPoint = [...learningRate.days].reverse().find((d) => d.count > 0) || null;
  const defaultLearningPoint = latestActiveLearningPoint || learningRate.days[learningRate.days.length - 1];
  const activeLearningPoint =
    learningRate.days.find((d) => d.date === selectedLearningDate) || defaultLearningPoint;
  const activeLearningIdx = Math.max(
    0,
    learningRate.days.findIndex((d) => d.date === activeLearningPoint?.date),
  );
  const learningAccent =
    learningCriterion === "mastered" ? "#2F5E45" : learningCriterion === "started" ? "#2A4B6C" : "#9A6B2F";
  const learningCriterionMeta: Record<LearningRateCriterion, { label: string; hint: string }> = {
    assimilated: {
      label: t("Αφομοίωση (1ο επίπ.)", "Assimilated (Lvl 1)"),
      hint: t(
        "Λέξεις με σωστές απαντήσεις σε 3 διαφορετικά παιχνίδια (επιλογή, γραφή, πρόταση)",
        "Words answered accurately across 3 different games (choice, typing, sentence)",
      ),
    },
    mastered: {
      label: t("Κατάκτηση (Master)", "Mastered"),
      hint: t(
        "3 διαφορετικά παιχνίδια (γραφή & πρόταση) + επιβεβαίωση σε ~3 και ~10 ημέρες",
        "3 different games (typing & sentence) + retention checks at ~3 and ~10 days",
      ),
    },
    started: {
      label: t("Έναρξη", "Started"),
      hint: t("Λέξεις που μπήκαν σε μελέτη για πρώτη φορά", "Words studied for the first time"),
    },
  };

  const chartData = useMemo(() => {
    const byDate: Record<string, { date: string; correct: number; total: number }> = {};
    (meta.sessionLogs || []).forEach((l) => {
      if (!byDate[l.date]) byDate[l.date] = { date: l.date, correct: 0, total: 0 };
      const bucket = byDate[l.date]!;
      bucket.correct += l.correct ?? 0;
      bucket.total += l.total ?? 0;
    });
    return Object.values(byDate)
      .filter((d) => d.total > 0)
      .slice(-7)
      .map((d) => ({
        day: d.date.slice(5),
        accuracy: Math.round((d.correct / d.total) * 100),
      }));
  }, [meta.sessionLogs]);

  const todayStr = dateStr(now());
  const timeToday = (meta.sessionLogs || [])
    .filter((l) => l.date === todayStr)
    .reduce((s, l) => s + (l.durationMs || 0), 0);
  const totalTime = meta.totalStudyTimeMs || 0;

  const cefrLevels = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const cefrBreakdown = cefrLevels
    .map((lvl) => {
      const words = vocab.filter((w) => (lvl === "B2" ? isB2Cefr(w) : w.cefr === lvl));
      const prog = computeOverallVocabProgress(words);
      return {
        level: lvl,
        total: prog.total,
        mastered: prog.mastered,
        known: prog.known,
        recognized: prog.recognized,
        covered: prog.covered,
        pct: prog.pct,
        inWork: prog.learning,
      };
    })
    .filter((row) => row.total > 0);

  const sectionTitle = {
    fontSize: 12,
    color: "#84776D",
    marginTop: 22,
    marginBottom: 10,
    textTransform: "uppercase" as const,
    letterSpacing: 0.7,
  };

  return (
    <div style={{ padding: "4px 20px 30px" }}>
      <TopBar
        title="Fortschritt"
        subtitle={
          isB2View
            ? b2CategoryLabel
              ? t(
                  `Δυναμική πρόοδος B2 · ${b2CategoryLabel} (${statsVocab.length} λέξεις)`,
                  `Dynamic B2 progress · ${b2CategoryLabel} (${statsVocab.length} words)`,
                )
              : t(
                  `Δυναμική πρόοδος μόνο για B2 (${b2Vocab.length} λέξεις)`,
                  `Dynamic B2-only progress (${b2Vocab.length} words)`,
                )
            : t("Deine Werkstatt-Statistik", "Your workshop statistics")
        }
      />

      <div
        role="group"
        aria-label={t("Εύρος στατιστικών προόδου", "Progress statistics scope")}
        style={{
          display: "flex",
          gap: 6,
          padding: 4,
          marginBottom: 14,
          background: "#EAE2D3",
          border: "1px solid #DDD3C1",
          borderRadius: 12,
        }}
      >
        {(
          [
            { key: "all", label: t("Όλα τα επίπεδα", "All levels"), count: vocab.length },
            { key: "b2", label: t("Μόνο B2", "B2 only"), count: b2Vocab.length },
          ] as const
        ).map((opt) => {
          const active = statsScope === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setStatsScope(opt.key);
                setSelectedLearningDate(null);
              }}
              style={{
                flex: 1,
                padding: "9px 10px",
                borderRadius: 9,
                border: active ? "1px solid rgba(110, 36, 43, 0.28)" : "1px solid transparent",
                background: active ? "#FCF9F2" : "transparent",
                color: active ? "#211B18" : "#5C5149",
                fontSize: 12.5,
                fontWeight: active ? 700 : 600,
                boxShadow: active ? "0 2px 6px rgba(33, 27, 24, 0.08)" : "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                transition: "background 160ms ease, color 160ms ease",
              }}
            >
              <span>{opt.label}</span>
              <span
                className="ww-mono"
                style={{
                  fontSize: 11,
                  padding: "1px 6px",
                  borderRadius: 6,
                  background: active
                    ? opt.key === "b2"
                      ? "rgba(110, 36, 43, 0.11)"
                      : "#EFE8DA"
                    : "rgba(33, 27, 24, 0.06)",
                  color: active && opt.key === "b2" ? "#6E242B" : "#5C5149",
                }}
              >
                {opt.count}
              </span>
            </button>
          );
        })}
      </div>

      <MorphologyToggleCard />

      {isB2View ? (
        renderB2Panel?.({ vocab, testLogs, onStartB2Practice: onOpenB2Practice })
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 18 }}>
            <div className="ww-tag-card" style={{ padding: "16px" }}>
              <div className="ww-tag-hole" />
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#DFD4C0] bg-[#F4ECE0] text-[#9A6B2F]">
                <Flame size={16} strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div className="ww-display" style={{ fontSize: 24, fontWeight: 700, marginTop: 8 }}>
                {meta.streak || 0}
              </div>
              <div style={{ fontSize: 11.5, color: "#5C5149" }}>{t("Tage Serie", "Day streak")}</div>
            </div>
            <div className="ww-tag-card" style={{ padding: "16px" }}>
              <div className="ww-tag-hole" />
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#DFD4C0] bg-[#F4ECE0] text-[#9A6B2F]">
                <Trophy size={16} strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div className="ww-display" style={{ fontSize: 24, fontWeight: 700, marginTop: 8 }}>
                {tierMaster}
              </div>
              <div style={{ fontSize: 11.5, color: "#5C5149" }}>
                Master · {t("Συν.:", "All:")} {progressStats.overallProgressPct}%
              </div>
            </div>
            <div className="ww-tag-card" style={{ padding: "16px" }}>
              <div className="ww-tag-hole" />
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#C6D5CA] bg-[#E8EFEA] text-[#2F5E45]">
                <ListChecks size={16} strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div className="ww-display" style={{ fontSize: 24, fontWeight: 700, marginTop: 8 }}>
                {accuracy != null ? `${accuracy}%` : "—"}
              </div>
              <div style={{ fontSize: 11.5, color: "#5C5149" }}>
                {t("Συνολική ακρίβεια · Ενεργή ανάκλ.:", "Overall accuracy · Active recall:")}{" "}
                {activeRecallAccuracy != null ? `${activeRecallAccuracy}%` : "—"}
              </div>
            </div>
            <div className="ww-tag-card" style={{ padding: "16px" }}>
              <div className="ww-tag-hole" />
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#D4DCE4] bg-[#EBF0F4] text-[#2A4B6C]">
                <Sparkles size={16} strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div className="ww-display" style={{ fontSize: 17, fontWeight: 700, marginTop: 8 }}>
                {formatDuration(timeToday, lang)}
              </div>
              <div style={{ fontSize: 11.5, color: "#5C5149" }}>{t("Χρόνος σήμερα", "Time today")}</div>
            </div>
          </div>

          <HomeProgressOverview vocab={vocab} meta={meta} />

          <div style={sectionTitle}>{t("Αξιολόγηση Λεξιλογίου", "Vocabulary Evaluation")}</div>
          <div className="ww-tag-card" style={{ padding: "16px" }}>
            <div className="ww-tag-hole" />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                gap: 8,
                marginBottom: 10,
                flexWrap: "wrap",
              }}
            >
              <div style={{ fontSize: 13.5, fontWeight: 700, color: "#211B18" }}>
                {t("Συνολική πραγματική πρόοδος", "Real overall progress")}
              </div>
              <span className="ww-mono" style={{ fontSize: 12.5, fontWeight: 700, color: "#6E242B" }}>
                {progressStats.overallProgressPct}% · {vocab.length} {t("λέξεις", "words")}
              </span>
            </div>

            <div
              style={{
                height: 10,
                background: "#EAE2D3",
                borderRadius: 999,
                overflow: "hidden",
                display: "flex",
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${vocab.length ? (tierMaster / vocab.length) * 100 : 0}%`,
                  background: "#2F5E45",
                  transition: "width 300ms ease",
                }}
              />
              <div
                style={{
                  height: "100%",
                  width: `${vocab.length ? (tierRecognizable / vocab.length) * 100 : 0}%`,
                  background: "#B89352",
                  transition: "width 300ms ease",
                }}
              />
            </div>

            {[
              {
                label: "Master",
                hint: t(
                  `${mastered} από ασκήσεις${retained > 0 ? ` (${retained} διατηρ.)` : ""} · ${previouslyKnown + acquiredCount} γνωστές από σένα`,
                  `${mastered} via practice${retained > 0 ? ` (${retained} retained)` : ""} · ${previouslyKnown + acquiredCount} marked known`,
                ),
                value: tierMaster,
                color: "#2F5E45",
              },
              {
                label: t("Αναγνωρίσιμες", "Recognizable"),
                hint: t("Παθητική αναγνώριση (50% στη συν. πρόοδο)", "Passive recognition (50% weight)"),
                value: tierRecognizable,
                color: "#B89352",
              },
              {
                label: t("Άγνωστες", "Unknown"),
                hint:
                  consolidating + learning > 0
                    ? t(`${consolidating + learning} σε εξέλιξη μελέτης`, `${consolidating + learning} in active study`)
                    : t("Προς μελέτη", "To study"),
                value: tierUnknown,
                color: "#84776D",
              },
            ].map((row) => {
              const pct = vocab.length ? Math.round((row.value / vocab.length) * 100) : 0;
              return (
                <div key={row.label} style={{ marginBottom: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 12.5, marginBottom: 4 }}>
                    <span style={{ fontWeight: 600, color: "#211B18" }}>{row.label}</span>
                    <span className="ww-mono" style={{ color: row.color, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                      {row.value} ({pct}%)
                    </span>
                  </div>
                  <div style={{ height: 6, background: "#EAE2D3", borderRadius: 999, overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${vocab.length ? (row.value / vocab.length) * 100 : 0}%`,
                        background: row.color,
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 11, color: "#84776D", marginTop: 3 }}>{row.hint}</div>
                </div>
              );
            })}

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                gap: 8,
                paddingTop: 10,
                borderTop: "1px solid #ECE4D5",
                fontSize: 12,
                color: "#5C5149",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <span>
                {t("Οφειλόμενες (επανάληψη):", "Due for review:")}{" "}
                <strong className="ww-mono" style={{ color: due > 0 ? "#A63428" : "#2F5E45" }}>
                  {due}
                </strong>
              </span>
              <span>
                {t("Γραφή Recall:", "Typed recall:")}{" "}
                <strong className="ww-mono" style={{ color: "#211B18" }}>
                  {typedMastered}
                </strong>
              </span>
            </div>
          </div>

          <div style={sectionTitle}>{t("Εκπαιδευτική Ανάλυση & Δεξιότητες", "Mastery Stages & Skills")}</div>
          <MasteryDiagnosticsPanel
            sixStage={progressStats.sixStage}
            diagnostics={progressStats.diagnostics}
          />

          <div style={sectionTitle}>{t("Πρόοδος ανά επίπεδο", "Progress by CEFR level")}</div>
          <div className="ww-tag-card" style={{ padding: "16px" }}>
            <div className="ww-tag-hole" />
            {cefrBreakdown.length === 0 && (
              <div style={{ fontSize: 12.5, color: "#84776D" }}>
                {t("Δεν υπάρχουν λέξεις με επίπεδο ακόμα.", "No words with CEFR levels yet.")}
              </div>
            )}
            {cefrBreakdown.map((row) => {
              const masterPct = row.total ? (row.covered / row.total) * 100 : 0;
              const recPct = row.total ? (row.recognized / row.total) * 100 : 0;
              const unknownCount = Math.max(0, row.total - row.covered - row.recognized);
              return (
                <div key={row.level} style={{ marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, marginBottom: 4, gap: 8 }}>
                    <span style={{ color: "#3D3530", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <span>{row.level}</span>
                      {row.level === "B2" && (
                        <button
                          type="button"
                          onClick={() => {
                            setStatsScope("b2");
                            setSelectedLearningDate(null);
                          }}
                          style={{
                            padding: "2px 8px",
                            borderRadius: 6,
                            border: "1px solid rgba(110, 36, 43, 0.35)",
                            background: "rgba(110, 36, 43, 0.09)",
                            color: "#6E242B",
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          {t("Αναλυτικά B2 →", "B2 details →")}
                        </button>
                      )}
                    </span>
                    <span className="ww-mono" style={{ color: "#2F5E45", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                      {row.pct}% ({row.covered}/{row.total} Master)
                    </span>
                  </div>
                  <div style={{ height: 7, background: "#EAE2D3", borderRadius: 999, overflow: "hidden", display: "flex" }}>
                    <div style={{ height: "100%", width: `${masterPct}%`, background: "#2F5E45" }} />
                    <div style={{ height: "100%", width: `${Math.min(100 - masterPct, recPct)}%`, background: "#B89352" }} />
                  </div>
                  <div style={{ fontSize: 11, color: "#84776D", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
                    {row.covered} Master · {row.recognized} {t("αναγνωρίσιμες", "recognizable")} · {unknownCount}{" "}
                    {t("άγνωστες", "unknown")}
                    {row.inWork > 0 ? t(` (${row.inWork} σε εξέλιξη)`, ` (${row.inWork} in study)`) : ""}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <div style={sectionTitle}>
        {isB2View
          ? t("Ρυθμός εξάσκησης B2 · Τελευταίες 30 ημέρες", "B2 Practice Rate · Last 30 days")
          : t("Ρυθμός εξάσκησης · Τελευταίες 30 ημέρες", "Practice Rate · Last 30 days")}
      </div>
      <div className="ww-tag-card" style={{ padding: "16px 14px 14px" }}>
        <div className="ww-tag-hole" />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
          <div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
              <span
                className="ww-display ww-mono"
                style={{ fontSize: 26, fontWeight: 700, color: "#211B18", fontVariantNumeric: "tabular-nums" }}
              >
                {learningRate.ratePerDay.toFixed(2)}
              </span>
              <span style={{ fontSize: 12.5, color: "#84776D" }}>{t("λέξεις / ημέρα", "words / day")}</span>
            </div>
            <div style={{ fontSize: 11.5, color: "#84776D", marginTop: 2 }}>
              {learningRate.totalWords}{" "}
              {learningRate.totalWords === 1 ? t("νέα λέξη", "new word") : t("νέες λέξεις", "new words")}{" "}
              {t("σε 30 ημ.", "in 30d")} · {learningRate.activeDays}{" "}
              {learningRate.activeDays === 1 ? t("ενεργή ημέρα", "active day") : t("ενεργές ημέρες", "active days")}
            </div>
          </div>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              fontSize: 11.5,
              fontWeight: 600,
              color: learningTrendDelta > 0 ? "#2F5E45" : learningTrendDelta < 0 ? "#9A6B2F" : "#84776D",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {learningTrendDelta > 0 ? (
              <TrendingUp size={14} />
            ) : learningTrendDelta < 0 ? (
              <TrendingDown size={14} />
            ) : (
              <Minus size={14} />
            )}
            <span>
              {learningTrendDelta > 0
                ? t(`+${learningTrendDelta} vs προηγ. 7 ημ.`, `+${learningTrendDelta} vs prev 7d`)
                : learningTrendDelta < 0
                  ? t(`${learningTrendDelta} vs προηγ. 7 ημ.`, `${learningTrendDelta} vs prev 7d`)
                  : t(`${learningRate.last7dCount} τις τελευταίες 7 ημ.`, `${learningRate.last7dCount} in last 7d`)}
            </span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 4,
            padding: 3,
            background: "#EAE2D3",
            border: "1px solid #DDD3C1",
            borderRadius: 10,
            marginTop: 12,
          }}
          role="group"
          aria-label={t("Κριτήριο Learning Rate", "Learning Rate criterion")}
        >
          {(["assimilated", "mastered", "started"] as const).map((key) => {
            const active = learningCriterion === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setLearningCriterion(key);
                  setSelectedLearningDate(null);
                }}
                style={{
                  flex: 1,
                  padding: "7px 8px",
                  borderRadius: 7,
                  fontSize: 11.5,
                  fontWeight: active ? 700 : 500,
                  whiteSpace: "nowrap",
                  background: active ? "#FCF9F2" : "transparent",
                  color: active ? "#211B18" : "#5C5149",
                  boxShadow: active ? "0 1px 3px rgba(33, 27, 24, 0.08)" : "none",
                  border: "none",
                }}
              >
                {learningCriterionMeta[key].label}
              </button>
            );
          })}
        </div>
        <div style={{ fontSize: 11, color: "#84776D", marginTop: 6 }}>
          {learningCriterionMeta[learningCriterion].hint}
        </div>
        {learningRate.ratePerDay > 0 && (
          <div
            style={{
              fontSize: 11,
              color: "#4A453D",
              marginTop: 8,
              paddingTop: 8,
              borderTop: "1px solid #EAE2D3",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {t("Μ.ό. ενεργών ημερών:", "Active-day avg:")}{" "}
            <strong>{learningRate.activeDayRate.toFixed(2)}</strong> {t("λέξεις/ημέρα", "words/day")}
            {learningRate.estimatedDaysRemaining != null
              ? t(
                  ` · Εκτίμηση: ~${learningRate.estimatedDaysRemaining} ημ. για τις υπόλοιπες ${learningRate.remainingWords}`,
                  ` · Est.: ~${learningRate.estimatedDaysRemaining}d for remaining ${learningRate.remainingWords}`,
                )
              : ""}
          </div>
        )}
      </div>

      <div style={sectionTitle}>
        {isB2View
          ? t("Χρονογραμμή εκμάθησης B2 · Τελευταίες 30 ημέρες", "B2 learning timeline · Last 30 days")
          : t("Χρονογραμμή εκμάθησης · Τελευταίες 30 ημέρες", "Learning timeline · Last 30 days")}
      </div>
      <div className="ww-tag-card" style={{ padding: "16px 14px 14px" }}>
        <div className="ww-tag-hole" />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: "#211B18" }}>
              {learningRate.totalWords}{" "}
              {learningCriterion === "mastered"
                ? t("κατακτημένες", "mastered")
                : learningCriterion === "started"
                  ? t("νέες σε μελέτη", "newly started")
                  : t("αφομοιωμένες", "assimilated")}{" "}
              {isB2View ? t("B2 λέξεις", "B2 words") : t("λέξεις", "words")}
            </div>
            <div style={{ fontSize: 11, color: "#84776D", marginTop: 1 }}>
              {t("Ημερήσια πρόοδος & σωρευτική πορεία 30 ημερών", "Daily progress & 30-day cumulative curve")}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button
              type="button"
              aria-label={t("Προηγούμενη ημέρα", "Previous day")}
              disabled={activeLearningIdx <= 0}
              onClick={() => {
                const prev = learningRate.days[activeLearningIdx - 1];
                if (prev) setSelectedLearningDate(prev.date);
              }}
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                border: "1px solid #DDD3C1",
                background: "#F3ECE0",
                color: activeLearningIdx <= 0 ? "#C4B9A6" : "#211B18",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => setSelectedLearningDate(learningRate.days[learningRate.days.length - 1]?.date || null)}
              style={{
                padding: "5px 9px",
                borderRadius: 8,
                border: "1px solid #DDD3C1",
                background: activeLearningPoint?.isToday ? "#6E242B" : "#F3ECE0",
                color: activeLearningPoint?.isToday ? "#FAF5EB" : "#3D3530",
                fontSize: 11,
                fontWeight: 600,
                whiteSpace: "nowrap",
              }}
            >
              {t("Σήμερα", "Today")}
            </button>
            <button
              type="button"
              aria-label={t("Επόμενη ημέρα", "Next day")}
              disabled={activeLearningIdx >= learningRate.days.length - 1}
              onClick={() => {
                const next = learningRate.days[activeLearningIdx + 1];
                if (next) setSelectedLearningDate(next.date);
              }}
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                border: "1px solid #DDD3C1",
                background: "#F3ECE0",
                color: activeLearningIdx >= learningRate.days.length - 1 ? "#C4B9A6" : "#211B18",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        <div style={{ width: "100%", height: 145, marginTop: 10 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={learningRate.days}
              margin={{ top: 8, right: 6, left: -24, bottom: 0 }}
              onClick={(state) => {
                const pt = state?.activePayload?.[0]?.payload;
                if (pt?.date) setSelectedLearningDate(pt.date);
              }}
            >
              <defs>
                <linearGradient id="wwLearningCumGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={learningAccent} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={learningAccent} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" vertical={false} />
              <XAxis dataKey="day" interval={6} tick={{ fill: "#84776D", fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="daily" allowDecimals={false} tick={{ fill: "#84776D", fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="cum" orientation="right" hide domain={[0, "dataMax + 1"]} />
              <Tooltip
                cursor={{ fill: "rgba(154, 107, 47, 0.08)" }}
                content={({ active, payload }) => {
                  const pt = active && payload?.[0]?.payload;
                  if (!pt) return null;
                  return (
                    <div
                      style={{
                        background: "#FCF9F2",
                        border: "1px solid #DDD3C1",
                        borderRadius: 10,
                        padding: "8px 10px",
                        fontSize: 12,
                        boxShadow: "0 4px 12px rgba(33, 27, 24, 0.08)",
                        maxWidth: 220,
                      }}
                    >
                      <div style={{ fontWeight: 600, color: "#211B18" }}>
                        {pt.day}
                        {pt.isToday ? t(" · Σήμερα", " · Today") : ""}
                      </div>
                      <div style={{ color: learningAccent, fontWeight: 700, marginTop: 2 }}>
                        +{pt.count} {pt.count === 1 ? t("λέξη", "word") : t("λέξεις", "words")}
                        <span style={{ color: "#84776D", fontWeight: 500, fontSize: 11 }}>
                          {" "}
                          · {t("σύνολο", "total")} {pt.cumulative}
                        </span>
                      </div>
                      {pt.words.length > 0 && (
                        <div style={{ color: "#3D3530", fontSize: 11, marginTop: 3, lineHeight: 1.35 }}>
                          {pt.words.slice(0, 4).join(" · ")}
                          {pt.words.length > 4 ? ` (+${pt.words.length - 4})` : ""}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <Area
                yAxisId="cum"
                type="monotone"
                dataKey="cumulative"
                stroke={learningAccent}
                strokeWidth={1.75}
                strokeOpacity={0.65}
                fill="url(#wwLearningCumGrad)"
                dot={false}
                activeDot={{ r: 4, fill: learningAccent, stroke: "#FCF9F2", strokeWidth: 1.5 }}
              />
              <Bar yAxisId="daily" dataKey="count" radius={[3, 3, 0, 0]} maxBarSize={12}>
                {learningRate.days.map((pt) => {
                  const isSelected = activeLearningPoint?.date === pt.date;
                  const fill = pt.count === 0 ? "#EAE2D3" : isSelected ? learningAccent : `${learningAccent}99`;
                  return <Cell key={pt.date} fill={fill} cursor="pointer" />;
                })}
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div
          role="group"
          aria-label={t("Επιλογή ημέρας τελευταίων 30 ημερών", "Select day in last 30 days")}
          style={{ display: "grid", gridTemplateColumns: "repeat(10, minmax(0, 1fr))", gap: 4, marginTop: 10 }}
        >
          {learningRate.days.map((pt) => {
            const isSelected = activeLearningPoint?.date === pt.date;
            const hasActivity = pt.count > 0;
            const dayNum = pt.date.slice(8, 10);
            const dayWordLabel = pt.count === 1 ? t("λέξη", "word") : t("λέξεις", "words");
            return (
              <button
                key={pt.date}
                type="button"
                onClick={() => setSelectedLearningDate(pt.date)}
                aria-label={`${pt.day}: ${pt.count} ${dayWordLabel}`}
                aria-pressed={isSelected}
                title={`${pt.day}: ${pt.count} ${dayWordLabel}`}
                style={{
                  padding: "5px 2px",
                  borderRadius: 7,
                  border: isSelected
                    ? `1.5px solid ${learningAccent}`
                    : hasActivity
                      ? `1px solid ${learningAccent}55`
                      : "1px solid #DDD3C1",
                  background: isSelected ? `${learningAccent}24` : hasActivity ? `${learningAccent}12` : "#F3ECE0",
                  color: isSelected || hasActivity ? "#211B18" : "#84776D",
                  fontSize: 10.5,
                  fontWeight: isSelected || hasActivity ? 700 : 500,
                  lineHeight: 1.15,
                  textAlign: "center",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <div>{dayNum}</div>
                <div style={{ fontSize: 9.5, color: hasActivity ? learningAccent : "#C4B9A6", marginTop: 1 }}>
                  {hasActivity ? `+${pt.count}` : "·"}
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid #ECE4D5" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: "#211B18" }}>
              {activeLearningPoint?.day}
              {activeLearningPoint?.isToday ? t(" · Σήμερα", " · Today") : ""}
            </span>
            <span
              className="ww-mono"
              style={{
                fontSize: 12,
                color: activeLearningPoint?.count ? learningAccent : "#84776D",
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {activeLearningPoint?.count || 0}{" "}
              {activeLearningPoint?.count === 1 ? t("λέξη", "word") : t("λέξεις", "words")}
            </span>
          </div>

          {activeLearningPoint && activeLearningPoint.entries.length > 0 ? (
            <div style={{ marginTop: 8 }}>
              {activeLearningPoint.entries.map((entry, idx) => {
                const matchedWord = statsVocabById.get(entry.id);
                const entryMeaning = matchedWord
                  ? wordPrimaryMeanings(matchedWord, lang).slice(0, 2).join(", ")
                  : lang === "el"
                    ? entry.greek
                    : "";
                return (
                  <div
                    key={entry.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      gap: 10,
                      padding: "6px 0",
                      borderBottom: idx < activeLearningPoint.entries.length - 1 ? "1px solid #ECE4D5" : "none",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: "#211B18" }}>{entry.word}</span>
                      {entryMeaning && (
                        <span style={{ fontSize: 11.5, color: "#3D3530", marginLeft: 8 }}>{entryMeaning}</span>
                      )}
                    </div>
                    <div style={{ fontSize: 10.5, color: "#84776D", whiteSpace: "nowrap", flexShrink: 0 }}>
                      {[entry.cefr, entry.level].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ marginTop: 6, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11.5, color: "#84776D", lineHeight: 1.45 }}>
                {learningRate.totalWords === 0 && learningCriterion === "mastered"
                  ? t(
                      "Καμία πλήρης κατάκτηση τις τελευταίες 30 ημέρες (απαιτεί ελέγχους 1/3/7 ημερών).",
                      "No full mastery in the last 30 days (requires 1/3/7-day checks).",
                    )
                  : t(
                      `Καμία ${learningCriterion === "mastered" ? "κατακτημένη" : learningCriterion === "started" ? "νέα" : "αφομοιωμένη"} λέξη στις ${activeLearningPoint?.day}.`,
                      `No ${learningCriterion === "mastered" ? "mastered" : learningCriterion === "started" ? "started" : "assimilated"} words on ${activeLearningPoint?.day}.`,
                    )}
              </span>
              {latestActiveLearningPoint && latestActiveLearningPoint.date !== activeLearningPoint?.date && (
                <button
                  type="button"
                  onClick={() => setSelectedLearningDate(latestActiveLearningPoint.date)}
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: learningAccent,
                    background: "transparent",
                    border: "none",
                    padding: "3px 0",
                    textDecoration: "underline",
                  }}
                >
                  {t(`Τελευταία ενεργή (${latestActiveLearningPoint.day})`, `Latest active (${latestActiveLearningPoint.day})`)}
                </button>
              )}
              {learningRate.totalWords === 0 && learningCriterion === "mastered" && (
                <button
                  type="button"
                  onClick={() => {
                    setLearningCriterion("assimilated");
                    setSelectedLearningDate(null);
                  }}
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: "#9A6B2F",
                    background: "transparent",
                    border: "none",
                    padding: "3px 0",
                    textDecoration: "underline",
                  }}
                >
                  {t("Δες «Αφομοίωση»", 'View "Assimilated"')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {!isB2View && (
        <>
          <div style={sectionTitle}>{t("Χρονογραμμή XP · Τελευταίες 7 ημέρες", "XP Timeline · Last 7 days")}</div>
          <div className="ww-tag-card" style={{ padding: "16px 14px 12px" }}>
            <div className="ww-tag-hole" />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10, gap: 8, flexWrap: "wrap" }}>
              <div>
                <span className="ww-display" style={{ fontSize: 22, fontWeight: 700, color: "#211B18" }}>
                  {weeklyXpTotal} XP
                </span>
                <span style={{ fontSize: 12, color: "#84776D", marginLeft: 8 }}>
                  {t("την τελευταία εβδομάδα", "in the last week")}
                </span>
              </div>
              <span className="ww-mono" style={{ fontSize: 11.5, color: "#9A6B2F", fontWeight: 600 }}>
                {t("Σήμερα:", "Today:")} +{todayXp} XP
              </span>
            </div>
            <div style={{ width: "100%", height: 150 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={xpTimeline}
                  margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                  onClick={(state) => {
                    const pt = state?.activePayload?.[0]?.payload;
                    if (pt?.date) setSelectedXpDate(pt.date);
                  }}
                >
                  <defs>
                    <linearGradient id="wwXpGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#9A6B2F" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#9A6B2F" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: "#84776D", fontSize: 10.5 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "#84776D", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ stroke: "#9A6B2F", strokeDasharray: "3 3" }}
                    content={({ active, payload }) => {
                      const pt = active && payload?.[0]?.payload;
                      if (!pt) return null;
                      return (
                        <div
                          style={{
                            background: "#FCF9F2",
                            border: "1px solid #DDD3C1",
                            borderRadius: 10,
                            padding: "8px 10px",
                            fontSize: 12,
                            boxShadow: "0 4px 12px rgba(33, 27, 24, 0.08)",
                          }}
                        >
                          <div style={{ fontWeight: 600, color: "#211B18" }}>
                            {pt.day}
                            {pt.isToday ? t(" · Σήμερα", " · Today") : ""}
                          </div>
                          <div style={{ color: "#9A6B2F", fontWeight: 700, marginTop: 2 }}>+{pt.xp} XP</div>
                          <div style={{ color: "#84776D", fontSize: 11 }}>
                            {pt.sessions} {pt.sessions === 1 ? t("συνεδρία", "session") : t("συνεδρίες", "sessions")}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="xp"
                    stroke="#9A6B2F"
                    strokeWidth={2.5}
                    fill="url(#wwXpGradient)"
                    dot={{ r: 3.5, fill: "#FCF9F2", stroke: "#9A6B2F", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: "#9A6B2F", stroke: "#FCF9F2", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div style={{ display: "flex", gap: 4, marginTop: 10, justifyContent: "space-between" }}>
              {xpTimeline.map((pt) => {
                const active = activeXpPoint?.date === pt.date;
                return (
                  <button
                    key={pt.date}
                    type="button"
                    onClick={() => setSelectedXpDate(pt.date)}
                    style={{
                      flex: 1,
                      padding: "5px 2px",
                      borderRadius: 8,
                      fontSize: 10.5,
                      border: active ? "1px solid #9A6B2F" : "1px solid #E6DDD0",
                      background: active ? "rgba(154, 107, 47, 0.14)" : "#F3ECE0",
                      color: active ? "#211B18" : "#5C5149",
                      fontWeight: active ? 700 : 500,
                    }}
                  >
                    <div>{pt.isToday ? t("Σήμ.", "Today") : pt.day}</div>
                    <div className="ww-mono" style={{ fontSize: 10, color: pt.xp > 0 ? "#784A10" : "#84776D" }}>
                      {pt.xp}
                    </div>
                  </button>
                );
              })}
            </div>
            {activeXpPoint && (
              <div
                style={{
                  marginTop: 8,
                  fontSize: 12,
                  color: "#3D3530",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  paddingTop: 8,
                  borderTop: "1px solid #ECE4D5",
                }}
              >
                <span>
                  {activeXpPoint.day}
                  {activeXpPoint.isToday ? t(" (Σήμερα)", " (Today)") : ""}
                </span>
                <span>
                  <strong style={{ color: "#9A6B2F" }}>+{activeXpPoint.xp} XP</strong> · {activeXpPoint.sessions}{" "}
                  {activeXpPoint.sessions === 1 ? t("συνεδρία", "session") : t("συνεδρίες", "sessions")}
                </span>
              </div>
            )}
          </div>

          <div style={sectionTitle}>{t("Letzte Runden", "Recent rounds")}</div>
          <div className="ww-tag-card" style={{ padding: "16px 12px 8px", height: 160 }}>
            <div className="ww-tag-hole" />
            {chartData.length === 0 ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "#84776D", fontSize: 12.5 }}>
                {t("Noch keine Runden gespielt", "No rounds played yet")}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: "#84776D", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#84776D", fontSize: 10 }} axisLine={false} tickLine={false} domain={[0, 100]} />
                  <Tooltip contentStyle={{ background: "#FCF9F2", border: "1px solid #DDD3C1", borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="accuracy" fill="#6E242B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {testLogs.length > 0 && (
            <>
              <div style={sectionTitle}>{t("Εβδομαδιαία τεστ", "Weekly tests")}</div>
              <div className="ww-tag-card" style={{ padding: "14px 16px" }}>
                <div className="ww-tag-hole" />
                {testLogs
                  .slice(-5)
                  .reverse()
                  .map((tl, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        fontSize: 13,
                        padding: "5px 0",
                        borderBottom: i < Math.min(testLogs.length, 5) - 1 ? "1px solid #ECE4D5" : "none",
                      }}
                    >
                      <span style={{ color: "#5C5149", display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {tl.date}
                        {tl.scope === "b2" && (
                          <span
                            className="ww-mono"
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: "1px 5px",
                              borderRadius: 4,
                              background: "rgba(110, 36, 43, 0.11)",
                              color: "#6E242B",
                            }}
                          >
                            B2
                          </span>
                        )}
                      </span>
                      <span>
                        <strong>{Math.round(((tl.exact + tl.near) / tl.total) * 100)}%</strong>{" "}
                        <span style={{ color: "#84776D" }}>
                          ({tl.exact}+{tl.near}/{tl.total}
                          {tl.synonym ? t(` · ${tl.synonym} συν.`, ` · ${tl.synonym} syn.`) : ""})
                        </span>
                      </span>
                    </div>
                  ))}
              </div>
            </>
          )}

          <div style={sectionTitle}>{t("Σύνολο χρόνου εξάσκησης", "Total practice time")}</div>
          <div
            className="ww-tag-card"
            style={{ padding: "16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}
          >
            <div className="ww-tag-hole" />
            <div>
              <div className="ww-display" style={{ fontSize: 22, fontWeight: 700 }}>
                {formatDuration(totalTime, lang)}
              </div>
              <div style={{ fontSize: 11.5, color: "#84776D", marginTop: 2 }}>
                {t("από τότε που ξεκίνησες", "since you started")}
              </div>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#DFD4C0] bg-[#F4ECE0] text-[#9A6B2F]">
              <Trophy size={22} strokeWidth={1.85} aria-hidden="true" />
            </span>
          </div>
        </>
      )}

      <BackupRestoreSection vocab={vocab} allVocab={allVocab} />
    </div>
  );
}

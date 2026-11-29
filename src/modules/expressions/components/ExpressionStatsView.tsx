import { useMemo } from "react";
import { CheckCircle2, RefreshCw, Target } from "lucide-react";
import { useAppLang } from "@/core/i18n";
import {
  SENTENCE_CEFR_LEVELS,
  SENTENCE_STATUS_LABELS,
  type SentenceEntry,
  type SentenceMasteryStatus,
} from "@/core/storage/phrase-store";
import { EXPRESSION_TYPE_LABELS, EXPRESSION_TYPES } from "../model/types";
import { computeExpressionStats } from "../services/expressions-service";

const STATUS_ORDER: readonly SentenceMasteryStatus[] = [
  "new",
  "learning",
  "consolidating",
  "mastered",
  "retained",
];

export function ExpressionStatsView({ expressions }: { expressions: SentenceEntry[] }) {
  const { t } = useAppLang();
  const stats = useMemo(() => computeExpressionStats(expressions), [expressions]);
  const masteredAndRetained = stats.byStatus.mastered + stats.byStatus.retained;
  const masteryPct = stats.total > 0 ? Math.round((masteredAndRetained / stats.total) * 100) : 0;

  return (
    <div className="px-5 pt-4 pb-8">
      <h1 className="ww-display text-[26px] font-semibold leading-tight text-[#211F1C]">
        {t("Πρόοδος Εκφράσεων", "Expressions Progress")}
      </h1>
      <p className="mt-0.5 text-[13px] text-[#8B8680]">
        {t(
          "Στατιστικά αποκλειστικά για εκφράσεις & ιδιωματισμούς",
          "Statistics exclusively for expressions & idioms",
        )}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="ww-tag-card p-4">
          <div className="flex items-center gap-1.5 text-[#8B8680]">
            <Target size={14} />
            <span className="text-[11px]">{t("Σύνολο", "Total")}</span>
          </div>
          <div className="ww-display mt-1 text-2xl font-bold text-[#211F1C]">{stats.total}</div>
        </div>
        <div className="ww-tag-card p-4">
          <div className="flex items-center gap-1.5 text-[#3F8C5F]">
            <CheckCircle2 size={14} />
            <span className="text-[11px]">{t("Επιτυχία", "Accuracy")}</span>
          </div>
          <div className="ww-display mt-1 text-2xl font-bold text-[#211F1C]">
            {stats.successRate !== null ? `${stats.successRate}%` : "—"}
          </div>
        </div>
        <div className="ww-tag-card p-4">
          <div className="flex items-center gap-1.5 text-[#4FA091]">
            <RefreshCw size={14} />
            <span className="text-[11px]">{t("Οφείλονται", "Due")}</span>
          </div>
          <div className="ww-display mt-1 text-2xl font-bold text-[#211F1C]">{stats.dueCount}</div>
        </div>
      </div>

      <div className="ww-tag-card mt-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="ww-display text-lg font-semibold text-[#211F1C]">
            {t("Επίπεδα Κατάκτησης", "Mastery Levels")}
          </h2>
          <span className="ww-mono text-xs font-semibold text-[#3F8C5F]">
            {masteryPct}% Mastered+
          </span>
        </div>
        <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#ECE4D3]">
          {STATUS_ORDER.map((st) => {
            const count = stats.byStatus[st];
            if (!count || stats.total === 0) return null;
            return (
              <div
                key={st}
                style={{
                  width: `${(count / stats.total) * 100}%`,
                  background: SENTENCE_STATUS_LABELS[st].color,
                }}
              />
            );
          })}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {STATUS_ORDER.map((st) => {
            const metaSt = SENTENCE_STATUS_LABELS[st];
            return (
              <div
                key={st}
                className="rounded-2xl border border-[#ECE4D3] bg-[#FAF8F4] p-3 text-center"
              >
                <div
                  className="ww-mono text-[10px] font-semibold uppercase"
                  style={{ color: metaSt.color }}
                >
                  {metaSt.label}
                </div>
                <div className="ww-display mt-1 text-2xl font-bold text-[#211F1C]">
                  {stats.byStatus[st]}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="ww-tag-card p-5">
          <h2 className="ww-display text-base font-semibold text-[#211F1C]">
            {t("Κατανομή ανά κατηγορία", "By category")}
          </h2>
          <div className="mt-3 space-y-2">
            {EXPRESSION_TYPES.map((tp) => {
              const metaT = EXPRESSION_TYPE_LABELS[tp];
              return (
                <div key={tp} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[#4A453D]">
                    <span className="h-2 w-2 rounded-full" style={{ background: metaT.color }} />
                    {metaT.de}
                  </span>
                  <span className="ww-mono font-semibold text-[#211F1C]">{stats.byType[tp]}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ww-tag-card p-5">
          <h2 className="ww-display text-base font-semibold text-[#211F1C]">
            {t("Ανά επίπεδο CEFR", "By CEFR level")}
          </h2>
          <div className="mt-3 space-y-2.5">
            {SENTENCE_CEFR_LEVELS.map((lvl) => {
              const row = stats.byCefr[lvl];
              if (row.total === 0) return null;
              const pct = Math.round((row.mastered / row.total) * 100);
              return (
                <div key={lvl}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="ww-mono font-semibold text-[#211F1C]">{lvl}</span>
                    <span className="text-[#8B8680]">
                      {row.mastered}/{row.total} Mastered ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#ECE4D3]">
                    <div
                      className="h-full rounded-full bg-[#3F8C5F]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

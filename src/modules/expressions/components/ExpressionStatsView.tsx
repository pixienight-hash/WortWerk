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
      <h1 className="ww-display text-[26px] font-semibold leading-tight text-[#211B18]">
        {t("Πρόοδος Εκφράσεων", "Expressions Progress")}
      </h1>
      <p className="mt-0.5 text-[13px] text-[#5C5149]">
        {t(
          "Στατιστικά αποκλειστικά για εκφράσεις & ιδιωματισμούς",
          "Statistics exclusively for expressions & idioms",
        )}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="ww-tag-card p-4">
          <div className="flex items-center gap-2 text-[#5C5149]">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-[#DFD4C0] bg-[#F4ECE0] text-[#6E242B]">
              <Target size={14} strokeWidth={1.85} />
            </span>
            <span className="text-[11px]">{t("Σύνολο", "Total")}</span>
          </div>
          <div className="ww-display mt-2 text-2xl font-bold text-[#211B18]">{stats.total}</div>
        </div>
        <div className="ww-tag-card p-4">
          <div className="flex items-center gap-2 text-[#2F5E45]">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-[#C6D5CA] bg-[#E8EFEA] text-[#2F5E45]">
              <CheckCircle2 size={14} strokeWidth={1.85} />
            </span>
            <span className="text-[11px]">{t("Επιτυχία", "Accuracy")}</span>
          </div>
          <div className="ww-display mt-2 text-2xl font-bold text-[#211B18]">
            {stats.successRate !== null ? `${stats.successRate}%` : "—"}
          </div>
        </div>
        <div className="ww-tag-card p-4">
          <div className="flex items-center gap-2 text-[#2A4B6C]">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-[#C7D2DE] bg-[#E9EEF4] text-[#2A4B6C]">
              <RefreshCw size={14} strokeWidth={1.85} />
            </span>
            <span className="text-[11px]">{t("Οφείλονται", "Due")}</span>
          </div>
          <div className="ww-display mt-2 text-2xl font-bold text-[#211B18]">{stats.dueCount}</div>
        </div>
      </div>

      <div className="ww-tag-card mt-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="ww-display text-lg font-semibold text-[#211B18]">
            {t("Επίπεδα Κατάκτησης", "Mastery Levels")}
          </h2>
          <span className="ww-mono text-xs font-semibold text-[#2F5E45]">
            {masteryPct}% Mastered+
          </span>
        </div>
        <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#EAE2D3]">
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
                className="rounded-2xl border border-[#DDD3C1] bg-[#F5F1E8] p-3 text-center"
              >
                <div
                  className="ww-mono text-[10px] font-semibold uppercase"
                  style={{ color: metaSt.color }}
                >
                  {metaSt.label}
                </div>
                <div className="ww-display mt-1 text-2xl font-bold text-[#211B18]">
                  {stats.byStatus[st]}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="ww-tag-card p-5">
          <h2 className="ww-display text-base font-semibold text-[#211B18]">
            {t("Κατανομή ανά κατηγορία", "By category")}
          </h2>
          <div className="mt-3 space-y-2">
            {EXPRESSION_TYPES.map((tp) => {
              const metaT = EXPRESSION_TYPE_LABELS[tp];
              return (
                <div key={tp} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[#5C5149]">
                    <span className="h-2 w-2 rounded-full" style={{ background: metaT.color }} />
                    {metaT.de}
                  </span>
                  <span className="ww-mono font-semibold text-[#211B18]">{stats.byType[tp]}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ww-tag-card p-5">
          <h2 className="ww-display text-base font-semibold text-[#211B18]">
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
                    <span className="ww-mono font-semibold text-[#211B18]">{lvl}</span>
                    <span className="text-[#84776D]">
                      {row.mastered}/{row.total} Mastered ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE2D3]">
                    <div
                      className="h-full rounded-full bg-[#2F5E45]"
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

import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { getUiString, useAppLang, type AppLang } from "@/core/i18n";
import type { ProgressMeta, Word } from "@/core/types";
import { homeProgressSummary } from "../services/analytics";

export type HomeProgressOverviewProps = {
  vocab: Word[];
  meta: ProgressMeta;
  onOpenStats?: () => void;
};

const RING_SIZE = 68;
const STROKE_WIDTH = 6;
const CENTER = RING_SIZE / 2;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2 - 1;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function formatCompactDuration(ms: number, lang: AppLang): string {
  if (!ms || ms <= 0) return getUiString("stats.compactDuration.zero", lang, undefined, lang === "el" ? "0 λ." : "0m");
  const totalMin = Math.round(ms / 60000);
  if (totalMin < 1) return getUiString("stats.compactDuration.lt1", lang, undefined, lang === "el" ? "<1 λ." : "<1m");
  if (totalMin < 60) {
    return getUiString(
      "stats.compactDuration.min",
      lang,
      { m: totalMin },
      lang === "el" ? `${totalMin} λ.` : `${totalMin}m`,
    );
  }
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (m > 0) {
    return getUiString(
      "stats.compactDuration.hm",
      lang,
      { h, m },
      lang === "el" ? `${h}ώ ${m}λ` : `${h}h ${m}m`,
    );
  }
  return getUiString("stats.compactDuration.h", lang, { h }, lang === "el" ? `${h}ώ` : `${h}h`);
}

function formatDayLabel(dateStr: string, fallback: string, lang: AppLang): string {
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
    return d.toLocaleDateString(lang === "en" ? "en-GB" : lang, { day: "numeric", month: "short" });
  } catch {
    return fallback;
  }
}

export function HomeProgressOverview({ vocab, meta, onOpenStats }: HomeProgressOverviewProps) {
  const { lang, t } = useAppLang();
  const summary = useMemo(() => homeProgressSummary(vocab, meta, Date.now()), [vocab, meta]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const { daily, monthly } = summary;
  const ringOffset = CIRCUMFERENCE * (1 - daily.goalRatio);
  const dailyComplete = daily.wordsPracticed >= daily.targetWords;

  const maxDaySignal = useMemo(() => {
    return Math.max(
      1,
      ...monthly.days.map((d) => Math.max(d.wordsPracticed, d.assimilated * 2, d.sessions)),
    );
  }, [monthly.days]);

  const activeDay = useMemo(() => {
    if (selectedDate) {
      return monthly.days.find((d) => d.date === selectedDate) || null;
    }
    const latest = [...monthly.days].reverse().find((d) => d.active);
    return latest || monthly.days[monthly.days.length - 1] || null;
  }, [monthly.days, selectedDate]);

  return (
    <section aria-label={t("Ημερήσια και μηνιαία πρόοδος", "Daily and monthly progress")}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="ww-display text-[19px] font-semibold leading-tight text-[#211B18]">
          {t("Ημερήσια & Μηνιαία πρόοδος", "Daily & Monthly Progress")}
        </h2>
        {onOpenStats && (
          <button
            type="button"
            onClick={onOpenStats}
            className="inline-flex min-h-[36px] items-center gap-0.5 whitespace-nowrap text-xs font-medium text-[#5C5149] transition-colors hover:text-[#211B18]"
          >
            <span>{t("Fortschritt", "Progress")}</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Daily Card */}
        <article aria-label={t("Ημερήσια πρόοδος", "Daily progress")} className="ww-tag-card flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#5C5149]">
              <span className="font-semibold text-[#211B18]">{t("Ημερήσια πρόοδος", "Daily progress")}</span>
              <span className="tabular-nums">{t("Σήμερα", "Today")}</span>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <div
                role="progressbar"
                aria-label={t("Ημερήσιος στόχος εξάσκησης", "Daily practice goal")}
                aria-valuemin={0}
                aria-valuemax={daily.targetWords}
                aria-valuenow={Math.min(daily.wordsPracticed, daily.targetWords)}
                aria-valuetext={t(
                  `${daily.wordsPracticed} από ${daily.targetWords} λέξεις σήμερα (${daily.goalPct}%)`,
                  `${daily.wordsPracticed} of ${daily.targetWords} words today (${daily.goalPct}%)`,
                )}
                className="relative shrink-0"
                style={{ width: RING_SIZE, height: RING_SIZE }}
              >
                <svg
                  width={RING_SIZE}
                  height={RING_SIZE}
                  viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
                  className="-rotate-90"
                  aria-hidden="true"
                >
                  <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke="#EAE2D3" strokeWidth={STROKE_WIDTH} />
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={RADIUS}
                    fill="none"
                    stroke={dailyComplete ? "#2F5E45" : "#6E242B"}
                    strokeWidth={STROKE_WIDTH}
                    strokeLinecap="round"
                    strokeDasharray={CIRCUMFERENCE}
                    strokeDashoffset={ringOffset}
                    className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500 motion-safe:ease-out"
                  />
                </svg>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="ww-mono text-sm font-bold tabular-nums text-[#211B18]">
                    {daily.goalPct}%
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="ww-display text-[20px] font-bold leading-tight tabular-nums text-[#211B18]">
                  {daily.wordsPracticed} / {daily.targetWords} {t("λέξεις", "words")}
                </div>
                <p className="mt-1 text-xs leading-snug text-[#5C5149]">
                  {dailyComplete
                    ? t("Στόχος ημέρας επιτεύχθηκε.", "Today's goal complete.")
                    : daily.wordsPracticed > 0
                      ? t(
                          `${daily.targetWords - daily.wordsPracticed} ακόμα για σήμερα.`,
                          `${daily.targetWords - daily.wordsPracticed} more for today.`,
                        )
                      : t("Έτοιμο για την πρώτη εξάσκηση.", "Ready for today's session.")}
                </p>
              </div>
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-[#ECE4D5] pt-3">
            <div>
              <dt className="text-[11px] text-[#84776D]">{t("Ακρίβεια", "Accuracy")}</dt>
              <dd className="ww-mono mt-0.5 text-[13px] font-semibold tabular-nums text-[#211B18]">
                {daily.accuracyPct != null ? `${daily.accuracyPct}%` : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#84776D]">XP</dt>
              <dd className="ww-mono mt-0.5 text-[13px] font-semibold tabular-nums text-[#9A6B2F]">
                +{daily.xp}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#84776D]">{t("Χρόνος", "Time")}</dt>
              <dd className="ww-mono mt-0.5 text-[13px] font-semibold tabular-nums text-[#211B18]">
                {formatCompactDuration(daily.durationMs, lang)}
              </dd>
            </div>
          </dl>
        </article>

        {/* Monthly Card */}
        <article aria-label={t("Μηνιαία πρόοδος", "Monthly progress")} className="ww-tag-card flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#5C5149]">
              <span className="font-semibold text-[#211B18]">{t("Μηνιαία πρόοδος", "Monthly progress")}</span>
              <span className="tabular-nums">
                {monthly.activeDays}/{monthly.windowDays} {t("ημ.", "d.")}
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-3 gap-2">
              <div>
                <dt className="text-[11px] text-[#84776D]">{t("Αφομοιωμένες", "Assimilated")}</dt>
                <dd className="ww-display mt-0.5 text-[22px] font-bold leading-none tabular-nums text-[#211B18]">
                  {monthly.assimilated}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#84776D]">{t("Εξασκημένες", "Practiced")}</dt>
                <dd className="ww-display mt-0.5 text-[22px] font-bold leading-none tabular-nums text-[#211B18]">
                  {monthly.practicedWords}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#84776D]">{t("XP μήνα", "30d XP")}</dt>
                <dd className="ww-display mt-0.5 text-[22px] font-bold leading-none tabular-nums text-[#9A6B2F]">
                  {monthly.xp}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-4 border-t border-[#ECE4D5] pt-3">
            <div
              role="group"
              aria-label={t("Ημερήσια δραστηριότητα τελευταίων 30 ημερών", "Daily activity over the last 30 days")}
              className="flex h-9 items-end gap-[3px]"
            >
              {monthly.days.map((pt) => {
                const signal = Math.max(pt.wordsPracticed, pt.assimilated * 2, pt.sessions);
                const heightPct = pt.active ? Math.max(24, Math.round((signal / maxDaySignal) * 100)) : 12;
                const isSelected = activeDay?.date === pt.date;
                const dayLabel = formatDayLabel(pt.date, pt.day, lang);
                return (
                  <button
                    key={pt.date}
                    type="button"
                    aria-label={t(
                      `${dayLabel}: ${pt.wordsPracticed} λέξεις, +${pt.xp} XP`,
                      `${dayLabel}: ${pt.wordsPracticed} words, +${pt.xp} XP`,
                    )}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedDate(pt.date)}
                    className="flex h-full flex-1 items-end justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#6E242B]"
                  >
                    <span
                      className="block w-full rounded-t-[2px] transition-opacity"
                      style={{
                        height: `${heightPct}%`,
                        background: isSelected ? "#6E242B" : pt.active ? "#2F5E45" : "#E6DDD0",
                        opacity: isSelected ? 1 : pt.active ? 0.85 : 0.75,
                      }}
                    />
                  </button>
                );
              })}
            </div>

            {activeDay && (
              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#84776D] tabular-nums">
                <span className="font-medium text-[#211B18]">
                  {formatDayLabel(activeDay.date, activeDay.day, lang)}
                  {activeDay.isToday ? t(" · Σήμερα", " · Today") : ""}
                </span>
                <span>
                  {activeDay.active
                    ? `${activeDay.wordsPracticed} ${t("λέξ.", "w.")} · +${activeDay.xp} XP`
                    : t("Χωρίς εξάσκηση", "No practice")}
                </span>
              </div>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}

export default HomeProgressOverview;

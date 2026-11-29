import { useMemo } from "react";
import { ChevronRight, Flame } from "lucide-react";
import { useAppLang } from "@/core/i18n";
import { now } from "@/core/utils";
import type { AppTab, ProgressMeta, Word } from "@/core/types";
import { isKnownOrAcquired, isMasteredToday, isScheduledReviewDue, mastery } from "@/modules/mastery-engine";
import {
  getHeuteLernenPlan,
  HEUTE_LERNEN_BONUS_STEP,
  HEUTE_LERNEN_GOAL_OPTIONS,
  resolveDailyWordGoal,
} from "@/modules/games-practice";
import { HomeProgressOverview } from "./HomeProgressOverview";

export interface HomeScreenProps {
  vocab: Word[];
  meta: ProgressMeta;
  goTo: (tab: AppTab) => void;
  onStartDaily: () => void;
  onOpenB2Practice?: () => void;
  onSetDailyGoal?: (goal: number) => void;
  onAddDailyBonus?: () => void;
}

export function HomeScreen({
  vocab,
  meta,
  goTo,
  onStartDaily,
  onOpenB2Practice,
  onSetDailyGoal,
  onAddDailyBonus,
}: HomeScreenProps) {
  const { t } = useAppLang();
  const dailyGoal = useMemo(() => resolveDailyWordGoal(meta, now()), [meta]);
  const heutePlan = useMemo(
    () => getHeuteLernenPlan(vocab, now(), dailyGoal.effectiveGoal),
    [vocab, dailyGoal.effectiveGoal],
  );
  const eligibleHeuteCount = useMemo(
    () =>
      vocab.filter(
        (w) =>
          w &&
          !w.queued &&
          !isKnownOrAcquired(w) &&
          (isMasteredToday(w, now()) || !mastery(w).mastered || isScheduledReviewDue(w, now())),
      ).length,
    [vocab],
  );
  const canAddBonus =
    heutePlan.remaining.length === 0 && heutePlan.words.length > 0 && heutePlan.words.length < eligibleHeuteCount;
  const b2Count = useMemo(
    () => vocab.filter((w) => /^b2(\b|[.\s/+-]|$)/i.test(String(w?.cefr || "").trim())).length,
    [vocab],
  );
  const estMin = dailyGoal.baseGoal === 10 ? "8–10′" : dailyGoal.baseGoal === 20 ? "15–18′" : "10–14′";

  return (
    <div style={{ padding: "18px 20px 24px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#5E584F" }}>
        <span style={{ fontSize: 14 }}>🇩🇪</span>
        <span className="ww-mono" style={{ fontSize: 11, letterSpacing: 1, textTransform: "uppercase" }}>
          {t("Mein Wortschatz", "My Vocabulary")}
        </span>
      </div>
      <div className="ww-display" style={{ fontSize: 40, fontWeight: 700, marginTop: 4, marginBottom: 22 }}>
        WortWerk
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
        <div className="ww-tag-card" style={{ padding: "18px 16px" }}>
          <div className="ww-display" style={{ fontSize: 30, fontWeight: 700 }}>
            {vocab.length}
          </div>
          <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 2 }}>{t("Wörter gelernt", "Words in deck")}</div>
        </div>
        <div className="ww-tag-card" style={{ padding: "18px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <Flame size={22} color="#C1543C" />
            <span className="ww-display" style={{ fontSize: 30, fontWeight: 700 }}>
              {meta.streak || 0}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 2 }}>{t("Tage Lernserie", "Day streak")}</div>
        </div>
      </div>

      <div className="ww-hero-card" style={{ padding: "24px 22px", marginBottom: 24, color: "#F5F0E6" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <div style={{ fontSize: 13, color: "rgba(245,240,230,0.88)" }}>
            {t("Heute lernen", "Study today")} · <span className="ww-mono" style={{ fontSize: 11, opacity: 0.85 }}>~{estMin}</span>
          </div>
          {onSetDailyGoal && (
            <div
              role="group"
              aria-label={t("Ημερήσιος στόχος λέξεων", "Daily word goal")}
              style={{ display: "inline-flex", background: "rgba(245,240,230,0.12)", padding: 2, borderRadius: 999, gap: 2 }}
            >
              {HEUTE_LERNEN_GOAL_OPTIONS.map((opt) => {
                const active = dailyGoal.baseGoal === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSetDailyGoal(opt)}
                    className="ww-mono"
                    style={{
                      padding: "4px 8px",
                      borderRadius: 999,
                      border: "none",
                      fontSize: 11,
                      fontWeight: 700,
                      background: active ? "#F5F0E6" : "transparent",
                      color: active ? "#211F1C" : "rgba(245,240,230,0.82)",
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="ww-display" style={{ fontSize: 34, fontWeight: 700, marginTop: 8 }}>
          {heutePlan.remaining.length} {t("Wörter", "Words")}
        </div>
        <div style={{ fontSize: 12.5, color: "rgba(245,240,230,0.84)", marginTop: 4, marginBottom: 14, lineHeight: 1.45 }}>
          {heutePlan.remaining.length > 0
            ? t(
                `${heutePlan.completed.length}/${heutePlan.words.length} ολοκληρωμένες σήμερα${heutePlan.addedTodayCount > 0 ? ` · ${heutePlan.addedTodayCount} νέες σήμερα` : ""} · 3 συνεχόμενες σωστές ανά λέξη`,
                `${heutePlan.completed.length}/${heutePlan.words.length} completed today${heutePlan.addedTodayCount > 0 ? ` · ${heutePlan.addedTodayCount} added today` : ""} · 3 consecutive correct per word`,
              )
            : heutePlan.words.length > 0
              ? t(
                  `Ολοκλήρωσες και τις ${heutePlan.completed.length} λέξεις για σήμερα!`,
                  `You completed all ${heutePlan.completed.length} words for today!`,
                )
              : t("Όλες οι λέξεις έχουν κατακτηθεί!", "All words are mastered!")}
        </div>
        {heutePlan.words.length > 0 && (
          <div style={{ height: 5, background: "rgba(245,240,230,0.16)", borderRadius: 999, overflow: "hidden", marginBottom: 18 }}>
            <div style={{ height: "100%", width: `${heutePlan.pct}%`, background: "#9CE0CE", transition: "width 0.3s" }} />
          </div>
        )}
        {canAddBonus && onAddDailyBonus ? (
          <button
            type="button"
            onClick={onAddDailyBonus}
            style={{
              width: "100%",
              padding: "15px 0",
              borderRadius: 999,
              background: "#9CE0CE",
              border: "none",
              color: "#211F1C",
              fontWeight: 700,
              fontSize: 14.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            {t(`Συνέχισε με +${HEUTE_LERNEN_BONUS_STEP} λέξεις`, `Continue with +${HEUTE_LERNEN_BONUS_STEP} words`)}{" "}
            <ChevronRight size={16} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartDaily}
            style={{
              width: "100%",
              padding: "15px 0",
              borderRadius: 999,
              background: "#F5F0E6",
              border: "none",
              color: "#211F1C",
              fontWeight: 700,
              fontSize: 14.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            {t("Jetzt lernen", "Start learning")} <ChevronRight size={16} />
          </button>
        )}
        {b2Count > 0 && onOpenB2Practice && (
          <button
            type="button"
            onClick={onOpenB2Practice}
            style={{
              marginTop: 10,
              width: "100%",
              padding: "11px 0",
              borderRadius: 999,
              background: "rgba(245,240,230,0.10)",
              border: "1px solid rgba(245,240,230,0.22)",
              color: "#F5F0E6",
              fontWeight: 600,
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
            }}
          >
            {t(`Εξάσκηση μόνο B2 (${b2Count} λέξεις)`, `B2-only practice (${b2Count} words)`)} <ChevronRight size={15} />
          </button>
        )}
      </div>

      <HomeProgressOverview vocab={vocab} meta={meta} onOpenStats={() => goTo("stats")} />
    </div>
  );
}

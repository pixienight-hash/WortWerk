import { Palette } from "lucide-react";
import { useAppLang, useMorphologyColors } from "@/core";
import type {
  DiagnosticDimensionKey,
  DiagnosticDimensionMetric,
  WordSixStageBreakdown,
} from "@/modules/mastery-engine";

const SIX_STAGE_ORDER: {
  key: keyof Pick<
    WordSixStageBreakdown,
    "new" | "introduced" | "recognition" | "recall" | "production" | "mastered"
  >;
  el: string;
  en: string;
  color: string;
  bg: string;
}[] = [
  { key: "new", el: "Νέες", en: "New", color: "#84776D", bg: "rgba(132,119,109,0.12)" },
  { key: "introduced", el: "Γνωριμία", en: "Introduced", color: "#784A10", bg: "rgba(154,107,47,0.14)" },
  { key: "recognition", el: "Αναγνώριση", en: "Recognition", color: "#2A4B6C", bg: "rgba(42,75,108,0.13)" },
  { key: "recall", el: "Ανάκληση", en: "Recall", color: "#6E242B", bg: "rgba(110,36,43,0.11)" },
  { key: "production", el: "Παραγωγή", en: "Production", color: "#587A4F", bg: "rgba(88,122,79,0.14)" },
  { key: "mastered", el: "Κατάκτηση", en: "Mastered", color: "#2F5E45", bg: "rgba(47,94,69,0.14)" },
];

const DIAGNOSTIC_META: Record<DiagnosticDimensionKey, { el: string; en: string }> = {
  meaningRecognition: { el: "Αναγνώριση σημασίας", en: "Meaning Recognition" },
  meaningRecall: { el: "Ανάκληση σημασίας", en: "Meaning Recall" },
  article: { el: "Άρθρο (der/die/das)", en: "Article (der/die/das)" },
  spelling: { el: "Ορθογραφία", en: "Spelling" },
  grammarSyntax: { el: "Γραμματική & Σύνταξη", en: "Grammar & Syntax" },
  semanticUse: { el: "Σημασιολογική χρήση", en: "Semantic Use" },
};

export function MorphologyToggleCard() {
  const { t } = useAppLang();
  const { enabled, toggle } = useMorphologyColors();

  return (
    <div
      className="ww-tag-card mb-3.5 flex items-center justify-between gap-3 px-4 py-3"
      role="region"
      aria-label={t("Χρώματα μορφολογίας", "Morphology colors")}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#DFD4C0] bg-[#F3ECE0] text-[#6E242B]">
          <Palette size={15} strokeWidth={1.85} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="text-[12.5px] font-bold text-[#211B18]">
            {t("Χρωματισμός προθέματος, ρίζας & κατάληξης", "Prefix, root & suffix highlights")}
          </div>
          <div className="text-[11px] leading-snug text-[#5C5149]">
            {t(
              "Ενεργό σε κάρτες, λεξικό και διορθώσεις· απενεργοποιημένο στις εκφωνήσεις ασκήσεων.",
              "Shown on cards, dictionary & corrections; hidden inside exercise prompts.",
            )}
          </div>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={t("Εναλλαγή χρωμάτων μορφολογίας", "Toggle morphology color highlights")}
        onClick={() => toggle?.()}
        className="shrink-0 rounded-xl border px-3 py-1.5 text-[11.5px] font-bold transition-colors"
        style={{
          borderColor: enabled ? "#2F5E45" : "#CBB690",
          background: enabled ? "#2F5E45" : "#F3ECE0",
          color: enabled ? "#FAF5EB" : "#5C5149",
        }}
      >
        {enabled ? t("Ενεργό", "On") : t("Ανενεργό", "Off")}
      </button>
    </div>
  );
}

export function MasteryDiagnosticsPanel({
  sixStage,
  diagnostics,
  scopeTag,
}: {
  sixStage: WordSixStageBreakdown;
  diagnostics: Record<DiagnosticDimensionKey, DiagnosticDimensionMetric>;
  scopeTag?: string | undefined;
}) {
  const { t } = useAppLang();
  const total = Math.max(0, sixStage.total || 0);

  return (
    <div className="flex flex-col gap-3.5">
      {/* 6 Per-Word Mastery Stages */}
      <div
        className="ww-tag-card p-4"
        role="region"
        aria-label={t("6 Στάδια Κατάκτησης Λέξεων", "6 Word Mastery Stages")}
      >
        <div className="ww-tag-hole" />
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-[#211B18]">
              {scopeTag
                ? t(`6 Στάδια Κατάκτησης · ${scopeTag}`, `6 Mastery Stages · ${scopeTag}`)
                : t("6 Στάδια Κατάκτησης Λέξεων", "6 Word Mastery Stages")}
            </div>
            <div className="text-[11px] text-[#5C5149]">
              {t(
                "Προοδευτική πορεία από τη γνωριμία έως την επιβεβαιωμένη κατάκτηση",
                "Progressive path from first introduction to verified mastery",
              )}
            </div>
          </div>
          <span className="ww-mono text-[11px] font-semibold text-[#6E242B]">
            {total} {t("λέξεις", "words")}
          </span>
        </div>

        <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-[#EAE2D3]">
          {total > 0 &&
            SIX_STAGE_ORDER.map((stage) => {
              const count = sixStage[stage.key];
              if (count <= 0) return null;
              return (
                <div
                  key={stage.key}
                  title={`${t(stage.el, stage.en)}: ${count}`}
                  style={{
                    width: `${(count / total) * 100}%`,
                    background: stage.color,
                    transition: "width 300ms ease",
                  }}
                />
              );
            })}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SIX_STAGE_ORDER.map((stage) => {
            const count = sixStage[stage.key];
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <div
                key={stage.key}
                className="rounded-xl border border-[#E4DAC7] px-2.5 py-2"
                style={{ background: stage.bg }}
              >
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-[11.5px] font-semibold text-[#211B18]">
                    {t(stage.el, stage.en)}
                  </span>
                  <span className="ww-mono text-xs font-bold tabular-nums" style={{ color: stage.color }}>
                    {count}
                  </span>
                </div>
                <div className="ww-mono mt-0.5 text-[10px] text-[#5C5149]">{pct}%</div>
              </div>
            );
          })}
        </div>

        {sixStage.knownExternal > 0 && (
          <div className="mt-2.5 border-t border-[#ECE4D5] pt-2 text-[11px] text-[#5C5149]">
            {t(
              `Εκτός διδακτικής σειράς (δηλωμένες ως γνωστές): ${sixStage.knownExternal}`,
              `External known / acquired (tracked separately): ${sixStage.knownExternal}`,
            )}
          </div>
        )}
      </div>

      {/* 6 Diagnostic Skill Dimensions */}
      <div
        className="ww-tag-card p-4"
        role="region"
        aria-label={t("6 Διαγνωστικές Διαστάσεις Δεξιοτήτων", "6 Diagnostic Skill Dimensions")}
      >
        <div className="ww-tag-hole" />
        <div className="text-sm font-bold text-[#211B18]">
          {scopeTag
            ? t(`Διαγνωστικές Δεξιότητες · ${scopeTag}`, `Diagnostic Skills · ${scopeTag}`)
            : t("Διαγνωστικές Δεξιότητες", "Diagnostic Skills")}
        </div>
        <div className="mt-0.5 text-[11px] text-[#5C5149]">
          {t(
            "Ακρίβεια ανά δεξιότητα με βάση το ιστορικό απαντήσεων",
            "Accuracy per linguistic dimension based on answer evidence",
          )}
        </div>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {(Object.keys(DIAGNOSTIC_META) as DiagnosticDimensionKey[]).map((key) => {
            const metric = diagnostics[key];
            const meta = DIAGNOSTIC_META[key];
            const hasAttempts = metric && metric.attempts > 0 && metric.accuracyPct !== null;
            const pct = hasAttempts ? metric.accuracyPct! : 0;
            const barColor = !hasAttempts
              ? "#DDD3C1"
              : pct >= 80
                ? "#2F5E45"
                : pct >= 60
                  ? "#9A6B2F"
                  : "#A63428";

            return (
              <div key={key} className="rounded-xl border border-[#E5DBC8] bg-[#F7F1E5] px-3 py-2.5">
                <div className="flex items-baseline justify-between gap-2 text-[12px]">
                  <span className="font-semibold text-[#211B18]">{t(meta.el, meta.en)}</span>
                  <span
                    className="ww-mono text-[11.5px] font-bold tabular-nums"
                    style={{ color: hasAttempts ? barColor : "#84776D" }}
                  >
                    {hasAttempts ? `${pct}%` : "—"}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6DDD0]">
                  <div
                    style={{
                      width: `${hasAttempts ? Math.max(pct, 6) : 0}%`,
                      background: barColor,
                      transition: "width 300ms ease",
                    }}
                    className="h-full rounded-full"
                  />
                </div>
                <div className="mt-1 text-[10.5px] text-[#5C5149] tabular-nums">
                  {hasAttempts
                    ? `${metric.correct}/${metric.attempts} ${t("σωστές", "correct")}`
                    : t("Δεν έχει ελεγχθεί ακόμη", "Not yet tested")}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

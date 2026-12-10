import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Play, Target } from "lucide-react";
import { useAppLang, wordPrimaryMeanings } from "@/core/i18n";
import type { Word } from "@/core/types";
import {
  MasteryEvidence,
  hasWorkedOnWord,
  isKnownOrAcquired,
  mastery,
  masteryScheduleState,
} from "@/modules/mastery-engine";
import { b2GoalProgress, isB2Word } from "../services/b2-analytics";

export type B2GoalTrackerProps = {
  vocab: Word[];
  categoryName?: string | null;
  skipCefrFilter?: boolean;
  onPracticeModule?: (words: Word[]) => void;
  /** @deprecated Prefer onPracticeModule */
  onPracticeClosest?: (words: Word[]) => void;
};

const RING_SIZE = 132;
const STROKE_WIDTH = 11;
const CENTER = RING_SIZE / 2;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2 - 4;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const TICK_ANGLES = [0, 90, 180, 270];
const MODULE_PRACTICE_BATCH_SIZE = 15;

export function B2GoalTracker({
  vocab,
  categoryName = null,
  skipCefrFilter = false,
  onPracticeModule,
  onPracticeClosest,
}: B2GoalTrackerProps) {
  const { lang, t } = useAppLang();
  const goal = useMemo(
    () => b2GoalProgress(vocab, Date.now(), skipCefrFilter ? { skipCefrFilter: true } : undefined),
    [vocab, skipCefrFilter],
  );
  const practiceHandler = onPracticeModule || onPracticeClosest;
  const modulePracticeWords = useMemo(() => {
    const nowTs = Date.now();
    const scoped = (Array.isArray(vocab) ? vocab : []).filter(
      (w) => w && !w.queued && (skipCefrFilter || isB2Word(w)),
    );
    if (!scoped.length) return [];

    const inWindow: Word[] = [];
    const closestIds = new Set(goal.closestWords.map((item) => String(item.word.id)));
    const closest: Word[] = goal.closestWords.map((item) => item.word);
    const inProgress: Word[] = [];
    const unworked: Word[] = [];
    const rest: Word[] = [];

    for (const w of scoped) {
      if (!isKnownOrAcquired(w) && masteryScheduleState(w, nowTs).inWindow) {
        inWindow.push(w);
      } else if (closestIds.has(String(w.id))) {
        continue;
      } else if (!isKnownOrAcquired(w) && !mastery(w).mastered) {
        if (hasWorkedOnWord(w)) inProgress.push(w);
        else unworked.push(w);
      } else {
        rest.push(w);
      }
    }

    const limit = categoryName ? scoped.length : MODULE_PRACTICE_BATCH_SIZE;
    const picked: Word[] = [];
    const seen = new Set<string>();
    for (const bucket of [inWindow, closest, inProgress, unworked, rest]) {
      for (const w of bucket) {
        if (picked.length >= limit) break;
        const key = String(w.id || w.word);
        if (seen.has(key)) continue;
        seen.add(key);
        picked.push(w);
      }
      if (picked.length >= limit) break;
    }
    return picked;
  }, [vocab, skipCefrFilter, goal.closestWords, categoryName]);
  const [selectedMilestonePct, setSelectedMilestonePct] = useState<number | null>(null);
  const [showClosest, setShowClosest] = useState(false);
  const [expandedWordId, setExpandedWordId] = useState<string | null>(null);

  const milestoneLabel = (pct: number, fallback: string) => {
    if (pct === 25) return t(fallback, "Foundation");
    if (pct === 50) return t(fallback, "Halfway");
    if (pct === 75) return t(fallback, "Readiness");
    if (pct === 100) return t(fallback, "Full B2 Mastery");
    return fallback;
  };

  const hasSelfMarked = goal.previouslyKnown + goal.acquired + goal.recognized > 0;
  const displayMasterCount = goal.covered;
  const displayRemaining = Math.max(0, goal.total - displayMasterCount);
  const displayPct = hasSelfMarked ? goal.overallProgressPct : goal.masteredPct;
  const displayRatio = goal.total > 0 ? Math.min(1, displayMasterCount / goal.total) : 0;

  const displayMilestones = useMemo(() => {
    return goal.milestones.map((ms) => {
      const reached = goal.total > 0 && displayMasterCount >= ms.targetCount;
      return {
        ...ms,
        reached,
        remaining: goal.total > 0 ? Math.max(0, ms.targetCount - displayMasterCount) : 0,
      };
    });
  }, [goal.milestones, goal.total, displayMasterCount]);

  const activeMilestone = useMemo(() => {
    if (selectedMilestonePct != null) {
      return displayMilestones.find((m) => m.pct === selectedMilestonePct) || displayMilestones[0] || null;
    }
    return displayMilestones.find((m) => !m.reached) || displayMilestones[displayMilestones.length - 1] || null;
  }, [displayMilestones, selectedMilestonePct]);

  const masteredOffset = CIRCUMFERENCE * (1 - displayRatio);
  const assimilatedOffset = CIRCUMFERENCE * (1 - goal.assimilatedRatio);
  const isComplete = goal.total > 0 && displayMasterCount >= goal.total;

  if (goal.total === 0) {
    return (
      <section aria-label={t("Στόχος κατάκτησης B2", "B2 Mastery Goal")} className="ww-tag-card mb-4 p-5">
        <div className="flex items-center gap-2 text-[#6E242B]">
          <Target size={16} aria-hidden="true" />
          <h2 className="ww-display text-lg font-bold text-[#211B18]">
            {categoryName
              ? `${t("Στόχος κατάκτησης B2", "B2 Mastery Goal")} · ${categoryName}`
              : t("Στόχος κατάκτησης B2", "B2 Mastery Goal")}
          </h2>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#5C5149]">
          {categoryName
            ? t(
                `Η κατηγορία «${categoryName}» δεν έχει ακόμα λέξεις. Εισήγαγε JSON ή πρόσθεσε λέξεις στην κατηγορία για να παρακολουθείς την πρόοδό της.`,
                `Category “${categoryName}” has no words yet. Import JSON or assign words to track its progress.`,
              )
            : t(
                "Δεν υπάρχουν ακόμα ενεργές λέξεις επιπέδου B2. Πρόσθεσε ή ενεργοποίησε B2 λέξεις για να παρακολουθείς τον στόχο κατάκτησης.",
                "No active B2 words yet. Add or enable B2 words to track your mastery goal.",
              )}
        </p>
      </section>
    );
  }

  return (
    <section aria-label={t("Στόχος κατάκτησης B2", "B2 Mastery Goal")} className="ww-tag-card ww-pop mb-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#DFD4C0] bg-[#F4ECE0] text-[#6E242B]">
            <Target size={16} strokeWidth={1.85} aria-hidden="true" />
          </span>
          <h2 className="ww-display text-lg font-bold leading-tight text-[#211B18]">
            {categoryName
              ? `${t("Στόχος κατάκτησης B2", "B2 Mastery Goal")} · ${categoryName}`
              : t("Στόχος κατάκτησης B2", "B2 Mastery Goal")}
          </h2>
        </div>
        <div className="ww-mono text-xs font-semibold tabular-nums text-[#5C5149]">
          {displayMasterCount} / {goal.total} {t("λέξεις", "words")}
        </div>
      </div>

      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <div
          role="progressbar"
          aria-label={t("Πρόοδος κατάκτησης λέξεων B2", "B2 word mastery progress")}
          aria-valuemin={0}
          aria-valuemax={goal.total}
          aria-valuenow={displayMasterCount}
          aria-valuetext={t(
            `${displayMasterCount} από ${goal.total} κατακτημένες λέξεις B2 (${displayPct}%)`,
            `${displayMasterCount} of ${goal.total} B2 words mastered (${displayPct}%)`,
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
            {TICK_ANGLES.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const innerR = RADIUS - STROKE_WIDTH / 2 - 1;
              const outerR = RADIUS + STROKE_WIDTH / 2 + 1;
              return (
                <line
                  key={deg}
                  x1={CENTER + Math.cos(rad) * innerR}
                  y1={CENTER + Math.sin(rad) * innerR}
                  x2={CENTER + Math.cos(rad) * outerR}
                  y2={CENTER + Math.sin(rad) * outerR}
                  stroke="#FCF9F2"
                  strokeWidth={1.75}
                />
              );
            })}
            {goal.assimilated > 0 && (
              <circle
                cx={CENTER}
                cy={CENTER}
                r={RADIUS}
                fill="none"
                stroke="#9A6B2F"
                strokeOpacity={0.34}
                strokeWidth={STROKE_WIDTH}
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={assimilatedOffset}
                className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500 motion-safe:ease-out"
              />
            )}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke={isComplete ? "#2F5E45" : "#6E242B"}
              strokeWidth={STROKE_WIDTH}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={masteredOffset}
              className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500 motion-safe:ease-out"
            />
          </svg>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="ww-display text-[28px] font-bold leading-none tabular-nums text-[#211B18]">
              {displayPct}%
            </span>
            <span className="ww-mono mt-1 text-[11px] font-medium tabular-nums text-[#5C5149]">
              {displayMasterCount}/{goal.total}
            </span>
          </div>
        </div>

        <div className="w-full min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-[#211B18]">
            {isComplete
              ? categoryName
                ? t(
                    `Όλες οι λέξεις της κατηγορίας «${categoryName}» είναι στο επίπεδο Master.`,
                    `All words in “${categoryName}” have reached Master.`,
                  )
                : t(
                    "Όλες οι B2 λέξεις είναι στο επίπεδο Master.",
                    "All B2 words have reached Master.",
                  )
              : categoryName
                ? t(
                    `${displayRemaining} ${displayRemaining === 1 ? "λέξη απομένει" : "λέξεις απομένουν"} για πλήρες Master (${categoryName}).`,
                    `${displayRemaining} ${displayRemaining === 1 ? "word left" : "words left"} for full ${categoryName} Master.`,
                  )
                : t(
                    `${displayRemaining} ${displayRemaining === 1 ? "λέξη απομένει" : "λέξεις απομένουν"} για πλήρες Master B2.`,
                    `${displayRemaining} ${displayRemaining === 1 ? "word left" : "words left"} for full B2 Master.`,
                  )}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#5C5149]">
            {t(
              "Περιλαμβάνει λέξεις που κατέκτησες στις ασκήσεις και όσες σημείωσες ως Master.",
              "Includes words mastered through exercises and words you marked as Master.",
            )}
          </p>

          <dl className="mt-3.5 grid grid-cols-3 gap-3 border-t border-[#DDD3C1] pt-3">
            <div>
              <dt className="flex items-center gap-1.5 text-[11px] text-[#5C5149]">
                <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-sm bg-[#2F5E45]" />
                <span className="truncate">Master</span>
              </dt>
              <dd className="ww-mono mt-0.5 text-sm font-bold tabular-nums text-[#211B18]">{displayMasterCount}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-[11px] text-[#5C5149]">
                <span aria-hidden="true" className="inline-block h-2 w-2 shrink-0 rounded-sm bg-[#B89352]" />
                <span className="truncate">{t("Αναγνωρίσ.", "Recog.")}</span>
              </dt>
              <dd className="ww-mono mt-0.5 text-sm font-bold tabular-nums text-[#211B18]">{goal.recognized}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#5C5149]">{t("Οφείλονται", "Due")}</dt>
              <dd className="ww-mono mt-0.5 text-sm font-bold tabular-nums text-[#211B18]">{goal.due}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="mt-4 border-t border-[#DDD3C1] pt-3.5">
        <div role="group" aria-label={t("Ορόσημα στόχου B2", "B2 goal milestones")} className="grid grid-cols-4 gap-1.5">
          {displayMilestones.map((ms) => {
            const isSelected = activeMilestone?.pct === ms.pct;
            return (
              <button
                key={ms.pct}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedMilestonePct(ms.pct)}
                className={`flex min-h-[44px] flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6E242B] ${
                  isSelected
                    ? "border-[#6E242B] bg-[#F3ECE0] text-[#211B18]"
                    : ms.reached
                      ? "border-[#2F5E45]/35 bg-[#2F5E45]/10 text-[#2F5E45] hover:border-[#2F5E45]"
                      : "border-[#DDD3C1] bg-[#F3ECE0]/60 text-[#5C5149] hover:border-[#C5B9A4]"
                }`}
              >
                <span className="ww-mono flex items-center gap-0.5 text-xs font-bold tabular-nums">
                  {ms.reached && <Check size={12} className="shrink-0 text-[#2F5E45]" aria-hidden="true" />}
                  {ms.pct}%
                </span>
                <span className="mt-0.5 w-full truncate text-[10px] leading-tight">
                  {ms.targetCount} {t("λ.", "w.")}
                </span>
              </button>
            );
          })}
        </div>

        {activeMilestone && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-[#3D3530]">
            <span>
              <strong className="font-semibold text-[#211B18]">
                {milestoneLabel(activeMilestone.pct, activeMilestone.label)} ({activeMilestone.pct}%)
              </strong>{" "}
              <span aria-hidden="true">·</span>{" "}
              <span className="tabular-nums">
                {t(`στόχος ${activeMilestone.targetCount} κατακτημένες`, `target ${activeMilestone.targetCount} mastered`)}
              </span>
            </span>
            <span className="ww-mono text-[11px] font-semibold tabular-nums text-[#2F5E45]">
              {activeMilestone.reached
                ? t("Επιτεύχθηκε", "Reached")
                : t(`Απομένουν ${activeMilestone.remaining}`, `${activeMilestone.remaining} left`)}
            </span>
          </div>
        )}
      </div>

      {goal.closestWords.length > 0 && (
        <div className="mt-3.5 border-t border-[#DDD3C1] pt-3">
          <button
            type="button"
            aria-expanded={showClosest}
            onClick={() => setShowClosest((v) => !v)}
            className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-1 text-left text-xs font-semibold text-[#211B18] transition-colors hover:text-[#6E242B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6E242B]"
          >
            <span>
              {t(`Πιο κοντά στην κατάκτηση (${goal.closestWords.length})`, `Closest to mastery (${goal.closestWords.length})`)}
            </span>
            {showClosest ? (
              <ChevronUp size={15} className="shrink-0 text-[#5C5149]" aria-hidden="true" />
            ) : (
              <ChevronDown size={15} className="shrink-0 text-[#5C5149]" aria-hidden="true" />
            )}
          </button>

          {showClosest && (
            <div className="mt-1.5 divide-y divide-[#EAE2D3]">
              {goal.closestWords.map((item) => {
                const isWordOpen = expandedWordId === item.id;
                const meaningLine =
                  wordPrimaryMeanings(item.word, lang).join(", ") ||
                  (lang === "el" ? item.greek : "");
                return (
                  <div key={item.id} className="py-2">
                    <button
                      type="button"
                      aria-expanded={isWordOpen}
                      onClick={() => setExpandedWordId(isWordOpen ? null : item.id)}
                      className="flex w-full items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6E242B]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold text-[#211B18]">{item.label}</div>
                        <div className="truncate text-[11px] text-[#5C5149]">{meaningLine}</div>
                      </div>
                      <div className="w-20 shrink-0">
                        <div className="flex items-center justify-between text-[10.5px] tabular-nums">
                          <span className="font-semibold text-[#6E242B]">
                            {item.criteriaMet}/{item.criteriaTotal}
                          </span>
                          <span className="ww-mono text-[#5C5149]">{item.readinessPct}%</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE2D3]">
                          <div
                            className="h-full rounded-full bg-[#6E242B]"
                            style={{ width: `${Math.max(item.readinessPct, item.attempts > 0 ? 8 : 0)}%` }}
                          />
                        </div>
                      </div>
                    </button>
                    {isWordOpen && (
                      <div className="mt-2">
                        <MasteryEvidence word={item.word} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {practiceHandler && modulePracticeWords.length > 0 && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[#DDD3C1] pt-3.5">
          <button
            type="button"
            onClick={() => practiceHandler(modulePracticeWords)}
            className="ww-btn-primary flex min-h-[42px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2 text-xs font-semibold"
          >
            <Play size={13} aria-hidden="true" />
            <span>
              {categoryName
                ? t(
                    `Εξάσκηση ${categoryName} (${modulePracticeWords.length})`,
                    `Practice ${categoryName} (${modulePracticeWords.length})`,
                  )
                : t(
                    `Εξάσκηση Module (${modulePracticeWords.length})`,
                    `Practice Module (${modulePracticeWords.length})`,
                  )}
            </span>
          </button>
        </div>
      )}
    </section>
  );
}

export default B2GoalTracker;

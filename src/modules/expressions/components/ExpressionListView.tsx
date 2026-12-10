import { useMemo, useState } from "react";
import { Check, Pencil, Plus, Search, Sparkles, Trash2, Volume2, X } from "lucide-react";
import {
  phraseExampleTranslation,
  phraseTypeLabel,
  sentenceMemoryHook,
  sentencePrimaryMeaning,
  sentenceSecondaryMeaning,
  sentenceUsage,
  useAppLang,
} from "@/core/i18n";
import {
  SENTENCE_CEFR_LEVELS,
  SENTENCE_STATUS_LABELS,
  speakGerman,
  type SentenceCefr,
  type SentenceEntry,
  type SentenceMasteryStatus,
} from "@/core/storage/phrase-store";
import {
  EXPRESSION_TYPE_LABELS,
  EXPRESSION_TYPES,
  type ExpressionType,
} from "../model/types";
import { computeExpressionMasteryStatus } from "../services/expressions-service";

interface ExpressionListViewProps {
  expressions: SentenceEntry[];
  onOpenAdd: () => void;
  onEdit: (entry: SentenceEntry) => void;
  onDelete: (id: string) => void;
}

const STATUS_OPTIONS: readonly SentenceMasteryStatus[] = [
  "new",
  "learning",
  "consolidating",
  "mastered",
  "retained",
];

export function ExpressionListView({
  expressions,
  onOpenAdd,
  onEdit,
  onDelete,
}: ExpressionListViewProps) {
  const { lang, isEn, t } = useAppLang();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<ExpressionType | "all">("all");
  const [cefrFilter, setCefrFilter] = useState<SentenceCefr | "all">("all");
  const [statusFilter, setStatusFilter] = useState<SentenceMasteryStatus | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selected = useMemo(
    () => expressions.find((e) => e.id === selectedId) ?? null,
    [expressions, selectedId],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return expressions.filter((e) => {
      if (typeFilter !== "all" && e.type !== typeFilter) return false;
      if (cefrFilter !== "all" && e.cefr !== cefrFilter) return false;
      if (statusFilter !== "all" && computeExpressionMasteryStatus(e).status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        e.sentence.toLowerCase().includes(q) ||
        sentencePrimaryMeaning(e, lang).toLowerCase().includes(q) ||
        sentencePrimaryMeaning(e, "el").toLowerCase().includes(q) ||
        sentencePrimaryMeaning(e, "en").toLowerCase().includes(q) ||
        e.meaning.el.toLowerCase().includes(q) ||
        e.meaning.en.toLowerCase().includes(q) ||
        e.context.toLowerCase().includes(q) ||
        sentenceUsage(e, lang).toLowerCase().includes(q) ||
        e.usage.toLowerCase().includes(q) ||
        e.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [expressions, query, typeFilter, cefrFilter, statusFilter, lang]);

  const availableCefrs = SENTENCE_CEFR_LEVELS.filter((lvl) =>
    expressions.some((e) => e.cefr === lvl),
  );

  const chipClass = (active: boolean) =>
    `whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
      active
        ? "border-[#6E242B] bg-[#6E242B] text-[#FAF5EB] shadow-xs"
        : "border-[#DDD3C1] bg-[#FCF9F2] text-[#5C5149] hover:border-[#C2B39B]"
    }`;

  return (
    <div className="px-5 pt-4 pb-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="ww-display text-[26px] font-semibold leading-tight text-[#211B18]">
            Ausdrücke &amp; Redewendungen
          </h1>
          <p className="mt-0.5 text-[13px] text-[#5C5149]">
            {t(
              `${expressions.length} εκφράσεις & ιδιωματισμοί`,
              `${expressions.length} expressions & idioms`,
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAdd}
          aria-label={t("Προσθήκη νέας έκφρασης", "Add new expression")}
          className="ww-btn-primary flex h-10 items-center gap-1.5 px-3.5 text-xs font-semibold"
        >
          <Plus size={15} />
          <span>{t("Νέα", "New")}</span>
        </button>
      </div>

      <div className="relative mt-4">
        <Search size={16} className="pointer-events-none absolute top-3 left-3.5 text-[#84776D]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(
            "Αναζήτηση εκφράσεων, ιδιωματισμών, περίστασης…",
            "Search expressions, idioms, context…",
          )}
          className="w-full rounded-xl border border-[#DDD3C1] bg-[#FCF9F2] py-2.5 pr-4 pl-10 text-sm text-[#211B18] outline-none focus:border-[#6E242B]"
        />
      </div>

      <div className="ww-scrollbar-none mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setTypeFilter("all")}
          className={chipClass(typeFilter === "all")}
        >
          {t("Όλοι οι τύποι", "All types")}
        </button>
        {EXPRESSION_TYPES.map((tp) => (
          <button
            key={tp}
            type="button"
            onClick={() => setTypeFilter(tp)}
            className={chipClass(typeFilter === tp)}
          >
            {EXPRESSION_TYPE_LABELS[tp].de}
          </button>
        ))}
      </div>

      <div className="ww-scrollbar-none mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setCefrFilter("all")}
          className={chipClass(cefrFilter === "all")}
        >
          {t("Όλα τα CEFR", "All CEFR")}
        </button>
        {availableCefrs.map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setCefrFilter(lvl)}
            className={chipClass(cefrFilter === lvl)}
          >
            {lvl}
          </button>
        ))}
        <span className="mx-1 self-center text-[#DDD3C1]">|</span>
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={chipClass(statusFilter === "all")}
        >
          {t("Όλα τα status", "All statuses")}
        </button>
        {STATUS_OPTIONS.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={chipClass(statusFilter === st)}
          >
            {SENTENCE_STATUS_LABELS[st].label}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-2.5">
        {filtered.length === 0 && (
          <div className="ww-tag-card p-8 text-center text-sm text-[#5C5149]">
            {t("Δεν βρέθηκαν εκφράσεις με αυτά τα κριτήρια.", "No expressions match these filters.")}
          </div>
        )}
        {filtered.map((item) => {
          const typeMeta =
            EXPRESSION_TYPE_LABELS[item.type as ExpressionType] ??
            EXPRESSION_TYPE_LABELS.everyday_expression;
          const report = computeExpressionMasteryStatus(item);
          const statusMeta = SENTENCE_STATUS_LABELS[report.status];
          return (
            <div
              key={item.id}
              className="ww-tag-card flex items-start justify-between gap-3 p-4 transition hover:border-[#C4B9A6]"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  setConfirmDelete(false);
                }}
                className="flex-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="ww-mono rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{ color: typeMeta.color, background: typeMeta.bg }}
                  >
                    {typeMeta.de}
                  </span>
                  <span className="ww-mono rounded-full bg-[#EAE2D3] px-2 py-0.5 text-[10px] font-semibold text-[#5C5149]">
                    {item.cefr}
                  </span>
                  <span
                    className="ww-mono rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{ color: statusMeta.color, background: statusMeta.bg }}
                  >
                    {statusMeta.label}
                  </span>
                </div>
                <div className="ww-display mt-2 text-[17px] font-semibold leading-snug text-[#211B18]">
                  {item.sentence}
                </div>
                <div className="mt-1 text-[13px] text-[#5C5149]">
                  {sentencePrimaryMeaning(item, lang)}
                </div>
                {item.context && <div className="mt-1 text-[11px] text-[#84776D]">{item.context}</div>}
              </button>
              <button
                type="button"
                onClick={() => speakGerman(item.sentence)}
                aria-label={t(`Ακρόαση ${item.sentence}`, `Listen to ${item.sentence}`)}
                className="ww-icon-btn h-9 w-9 shrink-0"
              >
                <Volume2 size={15} />
              </button>
            </div>
          );
        })}
      </div>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selected.sentence}
          onClick={() => {
            setSelectedId(null);
            setConfirmDelete(false);
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ww-pop max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-[#DDD3C1] bg-[#FCF9F2] p-6 sm:rounded-3xl"
          >
            {(() => {
              const typeMeta =
                EXPRESSION_TYPE_LABELS[selected.type as ExpressionType] ??
                EXPRESSION_TYPE_LABELS.everyday_expression;
              const report = computeExpressionMasteryStatus(selected);
              const statusMeta = SENTENCE_STATUS_LABELS[report.status];
              const primaryM = sentencePrimaryMeaning(selected, lang);
              const secondaryM = sentenceSecondaryMeaning(selected, lang);
              return (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="ww-mono rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                        style={{ color: typeMeta.color, background: typeMeta.bg }}
                      >
                        {typeMeta.de} ·{" "}
                        {phraseTypeLabel(selected.type, lang, isEn ? typeMeta.en : typeMeta.el)}
                      </span>
                      <span className="ww-mono rounded-full bg-[#EAE2D3] px-2 py-0.5 text-[10px] font-semibold text-[#5C5149]">
                        {selected.cefr}
                      </span>
                      <span
                        className="ww-mono rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{ color: statusMeta.color, background: statusMeta.bg }}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(null);
                        setConfirmDelete(false);
                      }}
                      aria-label={t("Κλείσιμο", "Close")}
                      className="ww-icon-btn h-8 w-8 shrink-0"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-3">
                    <h2 className="ww-display text-2xl font-bold leading-snug text-[#211B18]">
                      {selected.sentence}
                    </h2>
                    <button
                      type="button"
                      onClick={() => speakGerman(selected.sentence)}
                      aria-label={t("Ακρόαση έκφρασης", "Listen to expression")}
                      className="ww-icon-btn h-10 w-10 shrink-0 text-[#211B18]"
                    >
                      <Volume2 size={17} />
                    </button>
                  </div>

                  <div className="mt-3 rounded-2xl bg-[#F3ECE0] p-4">
                    {primaryM && (
                      <div className="text-[15px] font-semibold text-[#211B18]">{primaryM}</div>
                    )}
                    {secondaryM && (
                      <div className="mt-1 text-xs text-[#5C5149]">{secondaryM}</div>
                    )}
                  </div>

                  {(selected.context || sentenceUsage(selected, lang)) && (
                    <div className="mt-4 space-y-1.5 text-sm">
                      {selected.context && (
                        <div>
                          <span className="font-semibold text-[#211B18]">
                            {t("Περίσταση: ", "Context: ")}
                          </span>
                          <span className="text-[#5C5149]">{selected.context}</span>
                        </div>
                      )}
                      {sentenceUsage(selected, lang) && (
                        <div>
                          <span className="font-semibold text-[#211B18]">
                            {t("Χρήση: ", "Usage: ")}
                          </span>
                          <span className="text-[#5C5149]">{sentenceUsage(selected, lang)}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {selected.examples.length > 0 && (
                    <div className="mt-4">
                      <div className="ww-mono text-[10px] font-semibold uppercase tracking-wider text-[#84776D]">
                        {t("Παραδείγματα", "Examples")}
                      </div>
                      <div className="mt-1.5 space-y-2">
                        {selected.examples.map((ex, idx) => {
                          const trans = phraseExampleTranslation(selected, idx, ex, lang);
                          return (
                            <div
                              key={idx}
                              className="rounded-xl bg-[#F3ECE0] px-3.5 py-2.5 text-xs"
                            >
                              <div className="font-medium text-[#211B18]">{ex.de}</div>
                              {trans && <div className="mt-0.5 text-[#5C5149]">{trans}</div>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {sentenceMemoryHook(selected, lang) && (
                    <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#D8B780]/55 bg-[#F6E9CE]/70 p-3 text-xs text-[#704C1B]">
                      <Sparkles size={14} className="mt-0.5 shrink-0 text-[#9A6B2F]" />
                      <span>{sentenceMemoryHook(selected, lang)}</span>
                    </div>
                  )}

                  <div className="mt-4 rounded-2xl border border-[#DDD3C1] p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#211B18]">
                      <span>{t("Πρόοδος Κατάκτησης", "Mastery Progress")}</span>
                      <span className="ww-mono text-[11px] text-[#5C5149]">
                        {selected.learning.timesCorrect}/{selected.learning.timesSeen}{" "}
                        {t("σωστές", "correct")}
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] text-[#5C5149]">
                      {[
                        {
                          label: t(
                            `Ενεργές επιτυχίες (${report.activeSuccesses}/3)`,
                            `Active successes (${report.activeSuccesses}/3)`,
                          ),
                          ok: report.activeSuccesses >= 3,
                        },
                        {
                          label: t("Πλήρης γραφή (Schreiben)", "Written recall (Schreiben)"),
                          ok: report.writtenRecalls >= 1,
                        },
                      ].map((req, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                              req.ok ? "bg-[#2F5E45] text-[#FAF5EB]" : "bg-[#EAE2D3] text-[#84776D]"
                            }`}
                          >
                            <Check size={10} />
                          </span>
                          <span>{req.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {!confirmDelete ? (
                    <div className="mt-5 flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const target = selected;
                          setSelectedId(null);
                          onEdit(target);
                        }}
                        className="ww-btn-secondary flex flex-1 items-center justify-center gap-1.5 py-3 text-xs font-semibold"
                      >
                        <Pencil size={14} /> {t("Επεξεργασία", "Edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="flex items-center justify-center gap-1.5 rounded-xl border border-[#A63428]/35 bg-[#A63428]/10 px-4 py-3 text-xs font-semibold text-[#A63428] transition hover:bg-[#A63428]/15"
                      >
                        <Trash2 size={14} /> {t("Διαγραφή", "Delete")}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-5 rounded-2xl border border-[#A63428]/40 bg-[#A63428]/10 p-3.5">
                      <p className="text-xs font-semibold text-[#7A2319]">
                        {t(
                          "Σίγουρα θέλεις να διαγράψεις αυτή την έκφραση;",
                          "Are you sure you want to delete this expression?",
                        )}
                      </p>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const id = selected.id;
                            setSelectedId(null);
                            setConfirmDelete(false);
                            onDelete(id);
                          }}
                          className="flex-1 rounded-xl bg-[#A63428] py-2.5 text-xs font-semibold text-[#FAF5EB] transition hover:bg-[#8E2A20]"
                        >
                          {t("Επιβεβαίωση διαγραφής", "Confirm delete")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="ww-btn-secondary flex-1 py-2.5 text-xs font-semibold"
                        >
                          {t("Ακύρωση", "Cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

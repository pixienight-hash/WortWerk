import { useMemo, useState } from "react";
import { Check, Pencil, Plus, Search, Sparkles, Trash2, Volume2, X } from "lucide-react";
import {
  exampleTranslation,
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
        e.meaning.el.toLowerCase().includes(q) ||
        e.meaning.en.toLowerCase().includes(q) ||
        e.context.toLowerCase().includes(q) ||
        e.usage.toLowerCase().includes(q) ||
        e.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [expressions, query, typeFilter, cefrFilter, statusFilter]);

  const availableCefrs = SENTENCE_CEFR_LEVELS.filter((lvl) =>
    expressions.some((e) => e.cefr === lvl),
  );

  const chipClass = (active: boolean) =>
    `whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition ${
      active
        ? "border-[#211F1C] bg-[#211F1C] text-[#F5F0E6]"
        : "border-[#E8E0CE] bg-white/70 text-[#6B655D]"
    }`;

  return (
    <div className="px-5 pt-4 pb-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="ww-display text-[26px] font-semibold leading-tight text-[#211F1C]">
            Ausdrücke &amp; Redewendungen
          </h1>
          <p className="mt-0.5 text-[13px] text-[#57524A]">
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
          className="flex h-10 items-center gap-1.5 rounded-full bg-[#CB9146] px-3.5 text-xs font-semibold text-[#211F1C]"
        >
          <Plus size={15} />
          <span>{t("Νέα", "New")}</span>
        </button>
      </div>

      <div className="relative mt-4">
        <Search size={16} className="pointer-events-none absolute top-3 left-3.5 text-[#A79F8E]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(
            "Αναζήτηση εκφράσεων, ιδιωματισμών, περίστασης…",
            "Search expressions, idioms, context…",
          )}
          className="w-full rounded-xl border border-[#E8E0CE] bg-white py-2.5 pr-4 pl-10 text-sm text-[#211F1C] outline-none focus:border-[#CB9146]"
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
        <span className="mx-1 self-center text-[#D9D2C0]">|</span>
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
          <div className="ww-tag-card p-8 text-center text-sm text-[#57524A]">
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
              className="ww-tag-card flex items-start justify-between gap-3 p-4 transition hover:border-[#D9CEB8]"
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
                  <span className="ww-mono rounded-full bg-[#ECE4D3] px-2 py-0.5 text-[10px] font-semibold text-[#3D3933]">
                    {item.cefr}
                  </span>
                  <span
                    className="ww-mono rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{ color: statusMeta.color, background: statusMeta.bg }}
                  >
                    {statusMeta.label}
                  </span>
                </div>
                <div className="ww-display mt-2 text-[17px] font-semibold leading-snug text-[#211F1C]">
                  {item.sentence}
                </div>
                <div className="mt-1 text-[13px] text-[#4A453D]">
                  {sentencePrimaryMeaning(item, lang)}
                </div>
                {item.context && <div className="mt-1 text-[11px] text-[#57524A]">{item.context}</div>}
              </button>
              <button
                type="button"
                onClick={() => speakGerman(item.sentence)}
                aria-label={t(`Ακρόαση ${item.sentence}`, `Listen to ${item.sentence}`)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F0E6] text-[#4A453D]"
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
            className="ww-pop max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl"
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
                        {typeMeta.de} · {isEn ? typeMeta.en : typeMeta.el}
                      </span>
                      <span className="ww-mono rounded-full bg-[#ECE4D3] px-2 py-0.5 text-[10px] font-semibold text-[#4A453D]">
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
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ECE4D3] text-[#4A453D]"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-3">
                    <h2 className="ww-display text-2xl font-bold leading-snug text-[#211F1C]">
                      {selected.sentence}
                    </h2>
                    <button
                      type="button"
                      onClick={() => speakGerman(selected.sentence)}
                      aria-label={t("Ακρόαση έκφρασης", "Listen to expression")}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F5F0E6] text-[#211F1C]"
                    >
                      <Volume2 size={17} />
                    </button>
                  </div>

                  <div className="mt-3 rounded-2xl bg-[#F5F0E6] p-4">
                    {primaryM && (
                      <div className="text-[15px] font-semibold text-[#211F1C]">{primaryM}</div>
                    )}
                    {secondaryM && (
                      <div className="mt-1 text-xs text-[#6B655D]">{secondaryM}</div>
                    )}
                  </div>

                  {(selected.context || sentenceUsage(selected, lang)) && (
                    <div className="mt-4 space-y-1.5 text-sm">
                      {selected.context && (
                        <div>
                          <span className="font-semibold text-[#211F1C]">
                            {t("Περίσταση: ", "Context: ")}
                          </span>
                          <span className="text-[#4A453D]">{selected.context}</span>
                        </div>
                      )}
                      {sentenceUsage(selected, lang) && (
                        <div>
                          <span className="font-semibold text-[#211F1C]">
                            {t("Χρήση: ", "Usage: ")}
                          </span>
                          <span className="text-[#4A453D]">{sentenceUsage(selected, lang)}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {selected.examples.length > 0 && (
                    <div className="mt-4">
                      <div className="ww-mono text-[10px] font-semibold uppercase tracking-wider text-[#57524A]">
                        {t("Παραδείγματα", "Examples")}
                      </div>
                      <div className="mt-1.5 space-y-2">
                        {selected.examples.map((ex, idx) => {
                          const trans = exampleTranslation(ex, lang);
                          return (
                            <div
                              key={idx}
                              className="rounded-xl bg-[#F5F0E6]/70 px-3.5 py-2.5 text-xs"
                            >
                              <div className="font-medium text-[#211F1C]">{ex.de}</div>
                              {trans && <div className="mt-0.5 text-[#4A453D]">{trans}</div>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {sentenceMemoryHook(selected, lang) && (
                    <div className="mt-4 flex items-start gap-2 rounded-2xl border border-[#E8DFC8] bg-[#FCF8EE] p-3 text-xs text-[#6B4F1D]">
                      <Sparkles size={14} className="mt-0.5 shrink-0 text-[#8A5B1A]" />
                      <span>{sentenceMemoryHook(selected, lang)}</span>
                    </div>
                  )}

                  <div className="mt-4 rounded-2xl border border-[#ECE4D3] p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#211F1C]">
                      <span>{t("Πρόοδος Κατάκτησης", "Mastery Progress")}</span>
                      <span className="ww-mono text-[11px] text-[#57524A]">
                        {selected.learning.timesCorrect}/{selected.learning.timesSeen}{" "}
                        {t("σωστές", "correct")}
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] text-[#5E584F]">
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
                              req.ok ? "bg-[#3F8C5F] text-white" : "bg-[#ECE4D3] text-[#A79F8E]"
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
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E8E0CE] bg-[#F5F0E6] py-3 text-xs font-semibold text-[#211F1C]"
                      >
                        <Pencil size={14} /> {t("Επεξεργασία", "Edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="flex items-center justify-center gap-1.5 rounded-full border border-[#C1543C]/30 bg-[#C1543C]/10 px-4 py-3 text-xs font-semibold text-[#C1543C]"
                      >
                        <Trash2 size={14} /> {t("Διαγραφή", "Delete")}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-5 rounded-2xl border border-[#C1543C]/40 bg-[#C1543C]/10 p-3.5">
                      <p className="text-xs font-semibold text-[#8A2F1C]">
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
                          className="flex-1 rounded-full bg-[#C1543C] py-2.5 text-xs font-semibold text-white"
                        >
                          {t("Επιβεβαίωση διαγραφής", "Confirm delete")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="flex-1 rounded-full border border-[#E8E0CE] bg-white py-2.5 text-xs font-semibold text-[#211F1C]"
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

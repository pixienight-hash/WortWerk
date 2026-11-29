import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, List, PlusCircle, Sparkles } from "lucide-react";
import { useAppLang } from "@/core/i18n";
import type {
  SentenceAnswerVerdict,
  SentenceEntry,
  SentenceExerciseMode,
  SentenceMeta,
} from "@/core/storage/phrase-store";
import type { ExpressionSubTab } from "../model/types";
import {
  addOrUpdateExpressionsNonDestructive,
  applyExpressionAnswer,
  expressionIdentityKey,
  filterExpressions,
  isExpressionDue,
  loadExpressionStore,
  saveExpressionStore,
  updateExpressionMeta,
} from "../services/expressions-service";
import { ExpressionAddView } from "./ExpressionAddView";
import { ExpressionListView } from "./ExpressionListView";
import { ExpressionPracticeView } from "./ExpressionPracticeView";
import { ExpressionStatsView } from "./ExpressionStatsView";

interface ExpressionsModuleProps {
  onDueCountChange?: ((count: number) => void) | undefined;
}

export function ExpressionsModule({ onDueCountChange }: ExpressionsModuleProps) {
  const { t } = useAppLang();
  const [subTab, setSubTab] = useState<ExpressionSubTab>("list");
  const [store, setStore] = useState<{ allEntries: SentenceEntry[]; meta: SentenceMeta }>(() =>
    loadExpressionStore(),
  );
  const storeRef = useRef(store);
  storeRef.current = store;
  const [editingEntry, setEditingEntry] = useState<SentenceEntry | null>(null);

  const expressions = useMemo(() => filterExpressions(store.allEntries), [store.allEntries]);
  const dueCount = useMemo(
    () => expressions.filter((e) => isExpressionDue(e)).length,
    [expressions],
  );

  useEffect(() => {
    onDueCountChange?.(dueCount);
  }, [dueCount, onDueCountChange]);

  const commit = useCallback(
    (next: { allEntries: SentenceEntry[]; meta: SentenceMeta }, persistMeta = false) => {
      storeRef.current = next;
      setStore(next);
      saveExpressionStore(next.allEntries, persistMeta ? next.meta : undefined);
    },
    [],
  );

  const handleImportItems = useCallback(
    (rawItems: Record<string, unknown>[]) => {
      const prev = storeRef.current;
      const res = addOrUpdateExpressionsNonDestructive(prev.allEntries, rawItems);
      commit({ allEntries: res.nextAll, meta: prev.meta }, false);
      return { added: res.added, skipped: res.skipped };
    },
    [commit],
  );

  const handleSaveEdited = useCallback(
    (updated: SentenceEntry) => {
      const prev = storeRef.current;
      const nextAll = prev.allEntries.map((item) => (item.id === updated.id ? updated : item));
      commit({ allEntries: nextAll, meta: prev.meta }, false);
      setEditingEntry(null);
      setSubTab("list");
    },
    [commit],
  );

  const handleDelete = useCallback(
    (id: string) => {
      const prev = storeRef.current;
      const target = prev.allEntries.find((item) => item.id === id);
      const nextAll = prev.allEntries.filter((item) => item.id !== id);
      const key = target ? expressionIdentityKey(target.sentence) : "";
      const deletedKeys = key
        ? Array.from(new Set([...prev.meta.deletedKeys, key]))
        : prev.meta.deletedKeys;
      commit({ allEntries: nextAll, meta: { ...prev.meta, deletedKeys } }, true);
    },
    [commit],
  );

  const handleRecordAnswer = useCallback(
    (
      entryId: string,
      payload: {
        mode: SentenceExerciseMode;
        verdict: SentenceAnswerVerdict;
        hintUsed: boolean;
        promptKey: string;
      },
    ): SentenceEntry | null => {
      const prev = storeRef.current;
      const ts = Date.now();
      let updated: SentenceEntry | null = null;
      const nextAll = prev.allEntries.map((item) => {
        if (item.id !== entryId) return item;
        updated = applyExpressionAnswer(item, { ...payload, timestamp: ts });
        return updated;
      });
      const nextMeta = updateExpressionMeta(
        prev.meta,
        entryId,
        payload.verdict !== "wrong",
        payload.mode,
        ts,
      );
      commit({ allEntries: nextAll, meta: nextMeta }, true);
      return updated;
    },
    [commit],
  );

  const navItems: Array<{
    id: ExpressionSubTab;
    label: string;
    icon: typeof List;
    isCenter?: boolean;
  }> = [
    { id: "list", label: t("Εκφράσεις", "Expressions"), icon: List },
    { id: "add", label: t("Νέα", "New"), icon: PlusCircle },
    { id: "practice", label: t("Εξάσκηση", "Practice"), icon: Sparkles, isCenter: true },
    { id: "stats", label: t("Πρόοδος", "Progress"), icon: BarChart3 },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-3xl flex-1 pb-4">
        {subTab === "list" && (
          <ExpressionListView
            expressions={expressions}
            onOpenAdd={() => {
              setEditingEntry(null);
              setSubTab("add");
            }}
            onEdit={(entry) => {
              setEditingEntry(entry);
              setSubTab("add");
            }}
            onDelete={handleDelete}
          />
        )}

        {subTab === "add" && (
          <ExpressionAddView
            key={editingEntry?.id ?? "new-expr"}
            editingEntry={editingEntry}
            onImportItems={handleImportItems}
            onSaveEdited={handleSaveEdited}
            onCancelEdit={() => {
              setEditingEntry(null);
              setSubTab("list");
            }}
            onGoToList={() => {
              setEditingEntry(null);
              setSubTab("list");
            }}
          />
        )}

        {subTab === "practice" && (
          <ExpressionPracticeView
            expressions={expressions}
            onRecordAnswer={handleRecordAnswer}
          />
        )}

        {subTab === "stats" && <ExpressionStatsView expressions={expressions} />}
      </div>

      <nav
        aria-label={t("Πλοήγηση Εκφράσεων", "Expressions navigation")}
        className="sticky right-0 bottom-0 left-0 z-20 grid grid-cols-4 items-end border-t border-[#ECE4D3] bg-[#FDFAF3]/95 px-1.5 pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom))] backdrop-blur-md"
      >
        {navItems.map((it) => {
          const Icon = it.icon;
          const active = subTab === it.id;
          return (
            <button
              key={it.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => {
                if (it.id !== "add") setEditingEntry(null);
                setSubTab(it.id);
              }}
              className={`relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-1 transition ${
                active ? "text-[#B5542E]" : "text-[#8B8680]"
              }`}
            >
              {it.isCenter ? (
                <span
                  className={`relative flex h-9 w-9 items-center justify-center rounded-full transition ${
                    active ? "bg-[#211F1C] text-[#F5F0E6]" : "bg-[#ECE4D3] text-[#211F1C]"
                  }`}
                >
                  <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                  {dueCount > 0 && (
                    <span className="ww-mono absolute -top-1 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C1543C] px-1 text-[9px] text-white">
                      {dueCount}
                    </span>
                  )}
                </span>
              ) : (
                <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
              )}
              <span
                className={`max-w-full truncate text-[10px] ${
                  active || it.isCenter ? "font-semibold" : "font-normal"
                }`}
              >
                {it.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default ExpressionsModule;

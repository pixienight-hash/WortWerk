import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { List, PlusCircle, Sparkles, Dumbbell, BarChart3 } from "lucide-react";
import SENTENCES_CORE from "@/data/core/sentences-core.json";
import {
  PHRASES_MULTILINGUAL_MIGRATED_KEY,
  migrateStoredPhrasesToMultilingual,
  phraseHasInlineTranslations,
  stripPhraseTranslations,
} from "@/core/storage/phrase-store";
import {
  batchUpsertPhraseTranslationsInOverlay,
  ensureLanguagePackLoaded,
  extractPhraseTranslationsByLang,
  getLoadedLanguagePack,
  preloadAllBuiltinPacks,
} from "@/core/language-engine";
import {
  SENTENCES_STORAGE_KEY,
  SENTENCES_META_KEY,
  DEFAULT_SENTENCE_META,
  applySentenceAnswer,
  applySentenceImport,
  filterSentenceOnlyEntries,
  isSentenceDue,
  mergeSentenceSeed,
  normalizeSentenceEntry,
  sentenceIdentityKey,
  updateSentenceMetaOnAnswer,
  type SentenceEntry,
  type SentenceMeta,
  type SentenceImportReviewRow,
  type SentenceAnswerVerdict,
  type SentenceExerciseMode,
} from "../services/sentence-engine";
import SentenceListView from "./SentenceListView";
import SentenceAddView from "./SentenceAddView";
import SentenceLearnView from "./SentenceLearnView";
import SentenceExercisesView from "./SentenceExercisesView";
import SentenceStatsView from "./SentenceStatsView";
import { useAppLang } from "@/core/i18n";

type SentencesSubTab = "list" | "add" | "learn" | "exercises" | "stats";

function readStorageItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota errors
  }
}

function loadInitialSentencesState(): { sentences: SentenceEntry[]; meta: SentenceMeta } {
  let meta: SentenceMeta = { ...DEFAULT_SENTENCE_META };
  const rawMeta = readStorageItem(SENTENCES_META_KEY);
  if (rawMeta) {
    try {
      const parsed = JSON.parse(rawMeta) as Partial<SentenceMeta>;
      meta = {
        streak: typeof parsed.streak === "number" ? parsed.streak : 0,
        lastDate: typeof parsed.lastDate === "string" ? parsed.lastDate : "",
        dailyLog: parsed.dailyLog && typeof parsed.dailyLog === "object" ? parsed.dailyLog : {},
        deletedKeys: Array.isArray(parsed.deletedKeys) ? parsed.deletedKeys : [],
      };
    } catch {
      meta = { ...DEFAULT_SENTENCE_META };
    }
  }

  const seedRaw = SENTENCES_CORE as unknown as Record<string, unknown>[];
  const rawList = readStorageItem(SENTENCES_STORAGE_KEY);
  if (rawList) {
    try {
      const parsed = JSON.parse(rawList) as Record<string, unknown>[];
      if (Array.isArray(parsed)) {
        const storedNorm = parsed.map((item, idx) =>
          normalizeSentenceEntry(item, `S${String(idx + 1).padStart(4, "0")}`),
        );
        const existingIds = new Set(storedNorm.map((s) => s.id));
        const merged = mergeSentenceSeed(storedNorm, seedRaw, meta.deletedKeys).map((entry) =>
          existingIds.has(entry.id) ? entry : stripPhraseTranslations(entry),
        );
        if (merged.length !== storedNorm.length) {
          writeStorageItem(SENTENCES_STORAGE_KEY, JSON.stringify(merged));
        }
        return { sentences: merged, meta };
      }
    } catch {
      // Fallback to seed below
    }
  }

  const seeded = seedRaw.map((item, idx) =>
    stripPhraseTranslations(normalizeSentenceEntry(item, `S${String(idx + 1).padStart(4, "0")}`)),
  );
  writeStorageItem(SENTENCES_STORAGE_KEY, JSON.stringify(seeded));
  writeStorageItem(PHRASES_MULTILINGUAL_MIGRATED_KEY, "1");
  return { sentences: seeded, meta };
}

interface Props {
  onDueCountChange?: (count: number) => void;
}

export default function SentencesModule({ onDueCountChange }: Props) {
  const { lang, t } = useAppLang();
  const [subTab, setSubTab] = useState<SentencesSubTab>("list");
  const [state, setState] = useState<{ sentences: SentenceEntry[]; meta: SentenceMeta }>(() =>
    loadInitialSentencesState(),
  );
  const stateRef = useRef(state);
  stateRef.current = state;
  const [editingEntry, setEditingEntry] = useState<SentenceEntry | null>(null);

  const { sentences, meta } = state;

  const sentenceOnlyEntries = useMemo(
    () => filterSentenceOnlyEntries(sentences),
    [sentences],
  );

  const dueCount = useMemo(
    () => sentenceOnlyEntries.filter((s) => isSentenceDue(s)).length,
    [sentenceOnlyEntries],
  );

  useEffect(() => {
    onDueCountChange?.(dueCount);
  }, [dueCount, onDueCountChange]);

  useEffect(() => {
    void ensureLanguagePackLoaded(lang);
  }, [lang]);

  const commitState = useCallback(
    (next: { sentences: SentenceEntry[]; meta: SentenceMeta }, persistMetaFlag = false) => {
      stateRef.current = next;
      setState(next);
      writeStorageItem(SENTENCES_STORAGE_KEY, JSON.stringify(next.sentences));
      if (persistMetaFlag) {
        writeStorageItem(SENTENCES_META_KEY, JSON.stringify(next.meta));
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const cur = stateRef.current.sentences;
    const alreadyMigrated = readStorageItem(PHRASES_MULTILINGUAL_MIGRATED_KEY) === "1";
    const hasInline = cur.some(phraseHasInlineTranslations);
    if (alreadyMigrated && !hasInline) return;
    void (async () => {
      await preloadAllBuiltinPacks();
      const latest = stateRef.current;
      const migrated = migrateStoredPhrasesToMultilingual(
        latest.sentences,
        SENTENCES_CORE as unknown as Array<{ id?: string }>,
        {
          el: getLoadedLanguagePack("el"),
          en: getLoadedLanguagePack("en"),
        },
      );
      if (Object.keys(migrated.overlayUpdates).length > 0) {
        batchUpsertPhraseTranslationsInOverlay(migrated.overlayUpdates);
      }
      writeStorageItem(PHRASES_MULTILINGUAL_MIGRATED_KEY, "1");
      if (!cancelled && migrated.changed) {
        commitState({ sentences: migrated.phrases, meta: latest.meta }, false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [commitState]);

  const handleImportRows = useCallback(
    (rows: SentenceImportReviewRow[]) => {
      const prev = stateRef.current;
      const overlayUpdates: Record<
        string,
        Record<string, ReturnType<typeof extractPhraseTranslationsByLang>[string]>
      > = {};
      const strippedRows = rows.map((row) => {
        if (row.action === "skip") return row;
        const targetId =
          row.action === "replace" && row.duplicateMatch ? row.duplicateMatch.id : row.entry.id;
        const extracted = extractPhraseTranslationsByLang(row.entry);
        for (const [l, payload] of Object.entries(extracted)) {
          overlayUpdates[l] = overlayUpdates[l] || {};
          overlayUpdates[l]![targetId] = payload;
        }
        return { ...row, entry: stripPhraseTranslations(row.entry) };
      });
      if (Object.keys(overlayUpdates).length > 0) {
        batchUpsertPhraseTranslationsInOverlay(overlayUpdates);
      }

      const res = applySentenceImport(prev.sentences, strippedRows);
      const importedKeys = new Set(
        strippedRows
          .filter((r) => r.action !== "skip")
          .map((r) => sentenceIdentityKey(r.entry.sentence)),
      );
      const nextDeleted = prev.meta.deletedKeys.filter((k) => !importedKeys.has(k));
      const metaChanged = nextDeleted.length !== prev.meta.deletedKeys.length;
      const nextMeta = metaChanged ? { ...prev.meta, deletedKeys: nextDeleted } : prev.meta;
      commitState({ sentences: res.next, meta: nextMeta }, metaChanged);
      return { added: res.added, replaced: res.replaced, skipped: res.skipped };
    },
    [commitState],
  );

  const handleSaveEdited = useCallback(
    (updated: SentenceEntry) => {
      const prev = stateRef.current;
      const extracted = extractPhraseTranslationsByLang(updated);
      const overlayUpdates: Record<
        string,
        Record<string, ReturnType<typeof extractPhraseTranslationsByLang>[string]>
      > = {};
      for (const [l, payload] of Object.entries(extracted)) {
        overlayUpdates[l] = { [updated.id]: payload };
      }
      if (Object.keys(overlayUpdates).length > 0) {
        batchUpsertPhraseTranslationsInOverlay(overlayUpdates);
      }
      const strippedUpdated = stripPhraseTranslations(updated);
      const nextSentences = prev.sentences.map((s) =>
        s.id === strippedUpdated.id ? strippedUpdated : s,
      );
      commitState({ ...prev, sentences: nextSentences }, false);
      setEditingEntry(null);
      setSubTab("list");
    },
    [commitState],
  );

  const handleDelete = useCallback(
    (id: string) => {
      const prev = stateRef.current;
      const target = prev.sentences.find((s) => s.id === id);
      const nextSentences = prev.sentences.filter((s) => s.id !== id);
      const key = target ? sentenceIdentityKey(target.sentence) : "";
      const deletedKeys = key
        ? Array.from(new Set([...prev.meta.deletedKeys, key]))
        : prev.meta.deletedKeys;
      const nextMeta = { ...prev.meta, deletedKeys };
      commitState({ sentences: nextSentences, meta: nextMeta }, true);
    },
    [commitState],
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
      const prev = stateRef.current;
      const ts = Date.now();
      let updatedItem: SentenceEntry | null = null;
      const nextSentences = prev.sentences.map((s) => {
        if (s.id !== entryId) return s;
        const nextEntry = applySentenceAnswer(s, { ...payload, timestamp: ts });
        updatedItem = nextEntry;
        return nextEntry;
      });
      const nextMeta = updateSentenceMetaOnAnswer(
        prev.meta,
        entryId,
        payload.verdict !== "wrong",
        payload.mode,
        ts,
      );
      commitState({ sentences: nextSentences, meta: nextMeta }, true);
      return updatedItem;
    },
    [commitState],
  );

  const navItems: Array<{
    id: SentencesSubTab;
    label: string;
    icon: typeof List;
    isCenter?: boolean;
  }> = [
    { id: "list", label: "Alle Sätze", icon: List },
    { id: "add", label: "Neue hinzufügen", icon: PlusCircle },
    { id: "learn", label: "Lernen", icon: Sparkles, isCenter: true },
    { id: "exercises", label: "Übungen", icon: Dumbbell },
    { id: "stats", label: "Fortschritt", icon: BarChart3 },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto w-full max-w-3xl flex-1 pb-4">
        {subTab === "list" && (
          <SentenceListView
            sentences={sentenceOnlyEntries}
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
          <SentenceAddView
            key={editingEntry?.id ?? "new"}
            existing={sentences}
            editingEntry={editingEntry}
            onImportRows={handleImportRows}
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

        {subTab === "learn" && (
          <SentenceLearnView
            sentences={sentenceOnlyEntries}
            meta={meta}
            onRecordAnswer={handleRecordAnswer}
            onOpenExercises={() => setSubTab("exercises")}
          />
        )}

        {subTab === "exercises" && (
          <SentenceExercisesView
            sentences={sentenceOnlyEntries}
            onRecordAnswer={handleRecordAnswer}
          />
        )}

        {subTab === "stats" && <SentenceStatsView sentences={sentenceOnlyEntries} meta={meta} />}
      </div>

      {/* Dedicated Bottom Navigation for Sätze matching WortWerk aesthetic */}
      <nav
        aria-label={t("Πλοήγηση Sätze", "Sätze navigation")}
        className="sticky right-0 bottom-0 left-0 z-20 grid grid-cols-5 items-end border-t border-[#211B18]/8 bg-[#F7F2E8]/95 px-2 pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom))] backdrop-blur-md"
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
              className={`relative flex min-h-[46px] min-w-0 flex-col items-center justify-center gap-[3px] px-0.5 py-1 transition ${
                active ? "text-[#6E242B]" : "text-[#6B5F57]"
              }`}
            >
              {it.isCenter ? (
                <span
                  className={`relative flex h-[38px] w-[38px] items-center justify-center rounded-full border transition ${
                    active
                      ? "border-[#D8B780]/45 bg-[#6E242B] text-[#FAF5EB] shadow-[0_4px_12px_rgba(110,36,43,0.25)]"
                      : "border-[#D8CEBC] bg-[#EFE8DA] text-[#211B18]"
                  }`}
                >
                  <Icon size={17} strokeWidth={active ? 2.2 : 1.9} />
                  {dueCount > 0 && (
                    <span className="ww-mono absolute -top-1 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full border-[1.5px] border-[#FCF9F2] bg-[#211B18] px-1 text-[9px] font-bold text-[#FAF5EB]">
                      {dueCount}
                    </span>
                  )}
                </span>
              ) : (
                <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
              )}
              <span
                className={`max-w-full truncate text-[10.5px] ${
                  active || it.isCenter ? "font-semibold" : "font-medium"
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

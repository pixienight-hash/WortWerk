import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import VOCAB_SEED_RAW from "@/data/vocab-seed.json";
import {
  AppContext,
  DEFAULT_META,
  STORAGE_KEYS,
  WordInspectorContext,
  dateStr,
  installWindowStorageFallback,
  now,
  storeGet,
  storeSet,
  wordKey,
  type AppContextValue,
  type ProgressMeta,
  type Word,
  type WordInspectorContextValue,
} from "@/core";
import {
  WordDetailSheet,
  activateQueued,
  hydrateVocabCollection,
  mergeIncoming,
  parseImport,
  reconcileImportMeta,
} from "@/modules/vocabulary";
import { applyFreshProgressReset, toggleWordAcquired } from "@/modules/mastery-engine";
import { B2CategoriesProvider } from "@/modules/b2-practice";
import { WordFamilyModal } from "@/modules/word-families";
import { fullBackup, restoreState } from "@/modules/statistics";

// Ensure fallback window.storage is always installed in browser environments
installWindowStorageFallback();

const VOCAB_SEED = VOCAB_SEED_RAW as Word[];

export interface AppRuntimeState {
  vocab: Word[] | null;
  activeVocab: Word[];
  meta: ProgressMeta | null;
  loading: boolean;
  updateVocab: (updater: Word[] | ((prev: Word[]) => Word[])) => void;
  updateMeta: (next: ProgressMeta) => void;
}

const AppRuntimeContext = createContext<AppRuntimeState | null>(null);

export function useAppRuntime(): AppRuntimeState {
  const ctx = useContext(AppRuntimeContext);
  if (!ctx) {
    throw new Error("useAppRuntime must be used inside AppProvider");
  }
  return ctx;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [vocab, setVocab] = useState<Word[] | null>(null);
  const [meta, setMeta] = useState<ProgressMeta | null>(null);
  const [loading, setLoading] = useState(true);

  const [inspectedWord, setInspectedWord] = useState<{
    word: Word;
    onDelete?: ((word: Word) => void) | undefined;
  } | null>(null);
  const [inspectedFamily, setInspectedFamily] = useState<Word | null>(null);

  const vocabRef = useRef<Word[] | null>(null);
  const metaRef = useRef<ProgressMeta | null>(null);
  const backupExtrasRef = useRef<Record<string, unknown>>({});
  const stateExtrasRef = useRef<Record<string, unknown>>({});

  useEffect(() => {
    (async () => {
      let loadedMeta: ProgressMeta | null = null;
      try {
        const m = await storeGet(STORAGE_KEYS.PROGRESS_META);
        if (m) loadedMeta = { ...DEFAULT_META, ...JSON.parse(m) };
        const ext = await storeGet(STORAGE_KEYS.BACKUP_EXTRAS);
        if (ext) {
          const parsed = JSON.parse(ext);
          backupExtrasRef.current = parsed.extras || {};
          stateExtrasRef.current = parsed.stateExtras || {};
        }
      } catch {
        loadedMeta = null;
      }

      let rawStored: Word[] | null = null;
      try {
        const v = await storeGet(STORAGE_KEYS.VOCAB_LIST);
        if (v) rawStored = JSON.parse(v) as Word[];
      } catch {
        rawStored = null;
      }

      const hydrated = hydrateVocabCollection(rawStored, VOCAB_SEED, loadedMeta?.deletedKeys || []);
      let loadedVocab = hydrated.vocab;
      loadedMeta = loadedMeta || { ...DEFAULT_META };
      if (hydrated.shouldPersist) {
        await storeSet(STORAGE_KEYS.VOCAB_LIST, JSON.stringify(loadedVocab));
      }

      if (!(await storeGet(STORAGE_KEYS.PROGRESS_RESET_V1))) {
        const reset = applyFreshProgressReset(loadedVocab, loadedMeta);
        loadedVocab = reset.vocab;
        loadedMeta = reset.meta;
        await storeSet(STORAGE_KEYS.VOCAB_LIST, JSON.stringify(loadedVocab));
        await storeSet(STORAGE_KEYS.PROGRESS_META, JSON.stringify(loadedMeta));
        await storeSet(STORAGE_KEYS.PROGRESS_RESET_V1, "1");
      }

      vocabRef.current = loadedVocab;
      metaRef.current = loadedMeta;
      setVocab(loadedVocab);
      setMeta(loadedMeta);
      setLoading(false);
    })();
  }, []);

  const persistVocab = useCallback((next: Word[]) => {
    storeSet(STORAGE_KEYS.VOCAB_LIST, JSON.stringify(next));
  }, []);

  const updateVocab = useCallback(
    (updater: Word[] | ((prev: Word[]) => Word[])) => {
      const base = vocabRef.current || [];
      const next = typeof updater === "function" ? updater(base) : updater;
      vocabRef.current = next;
      setVocab(next);
      persistVocab(next);
    },
    [persistVocab],
  );

  const updateMeta = useCallback((next: ProgressMeta) => {
    metaRef.current = next;
    setMeta(next);
    storeSet(STORAGE_KEYS.PROGRESS_META, JSON.stringify(next));
  }, []);

  const toggleFav = useCallback(
    (wordId: string) => {
      const target = String(wordId);
      updateVocab((prev) => prev.map((w) => (String(w.id) === target ? { ...w, fav: !w.fav } : w)));
    },
    [updateVocab],
  );

  const toggleAcquired = useCallback(
    (wordId: string) => {
      const target = String(wordId);
      updateVocab((prev) => prev.map((w) => (String(w.id) === target ? toggleWordAcquired(w) : w)));
    },
    [updateVocab],
  );

  const deleteWord = useCallback(
    (wordId: string) => {
      const target = String(wordId);
      const deletedName = (vocabRef.current || []).find((w) => String(w.id) === target)?.word || target;
      updateVocab((prev) => prev.filter((w) => String(w.id) !== target));
      const m = metaRef.current || DEFAULT_META;
      updateMeta({
        ...m,
        deletedKeys: Array.from(new Set([...(m.deletedKeys || []), wordKey(deletedName)])),
      });
    },
    [updateVocab, updateMeta],
  );

  const importWords = useCallback(
    (incoming: Word[], decisions?: unknown[]) => {
      const res = mergeIncoming(vocabRef.current || [], incoming, decisions);
      const reconciled = reconcileImportMeta(
        metaRef.current || DEFAULT_META,
        res.next,
        incoming,
        dateStr(now()),
      );
      if (reconciled.metaChanged) updateMeta(reconciled.meta);
      vocabRef.current = reconciled.vocab;
      setVocab(reconciled.vocab);
      persistVocab(reconciled.vocab);
      return res;
    },
    [persistVocab, updateMeta],
  );

  const activateMore = useCallback(
    (n?: number) => {
      const act = activateQueued(vocabRef.current || [], n || 10, dateStr(now()));
      vocabRef.current = act.next;
      setVocab(act.next);
      persistVocab(act.next);
      return act.activated;
    },
    [persistVocab],
  );

  const restoreBackup = useCallback(
    (payload: unknown, decisions?: unknown[]) => {
      const parsed = parseImport(JSON.stringify(payload));
      const restored = restoreState(
        {
          vocab: vocabRef.current || [],
          meta: metaRef.current || DEFAULT_META,
          extras: backupExtrasRef.current,
          stateExtras: stateExtrasRef.current,
        },
        parsed,
        decisions,
      );
      updateVocab(restored.vocab);
      updateMeta(restored.meta);
      backupExtrasRef.current = restored.extras;
      stateExtrasRef.current = restored.stateExtras;
      storeSet(
        STORAGE_KEYS.BACKUP_EXTRAS,
        JSON.stringify({ extras: restored.extras, stateExtras: restored.stateExtras }),
      );
      return restored;
    },
    [updateVocab, updateMeta],
  );

  // Daily activation of queued words
  useEffect(() => {
    if (loading || !vocab || !meta) return;
    const today = dateStr(now());
    if (meta.lastActivation === today) return;
    if (!vocab.some((w) => w.queued)) return;
    const act = activateQueued(vocab, meta.newPerDay || 10, today);
    vocabRef.current = act.next;
    setVocab(act.next);
    persistVocab(act.next);
    updateMeta({ ...meta, lastActivation: today });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, vocab === null, meta === null]);

  const activeVocab = useMemo(() => (vocab || []).filter((w) => !w.queued), [vocab]);
  const queuedCount = (vocab || []).length - activeVocab.length;

  const ctxValue = useMemo<AppContextValue>(
    () => ({
      vocab: vocab || [],
      toggleFav,
      toggleAcquired,
      importWords,
      activateMore,
      restoreBackup,
      deleteWord,
      queuedCount,
      getBackup: () =>
        fullBackup(
          vocabRef.current || [],
          metaRef.current || DEFAULT_META,
          backupExtrasRef.current,
          stateExtrasRef.current,
        ),
    }),
    [vocab, toggleFav, toggleAcquired, importWords, activateMore, restoreBackup, deleteWord, queuedCount],
  );

  const inspectorValue = useMemo<WordInspectorContextValue>(
    () => ({
      openWordDetail: (word, options) => {
        setInspectedFamily(null);
        setInspectedWord({ word, onDelete: options?.onDelete });
      },
      openWordFamily: (word) => {
        setInspectedWord(null);
        setInspectedFamily(word);
      },
      closeAll: () => {
        setInspectedWord(null);
        setInspectedFamily(null);
      },
    }),
    [],
  );

  const runtimeValue = useMemo<AppRuntimeState>(
    () => ({
      vocab,
      activeVocab,
      meta,
      loading,
      updateVocab,
      updateMeta,
    }),
    [vocab, activeVocab, meta, loading, updateVocab, updateMeta],
  );

  return (
    <AppContext.Provider value={ctxValue}>
      <B2CategoriesProvider vocab={vocab || undefined} enableDefaultSeeds>
        <WordInspectorContext.Provider value={inspectorValue}>
          <AppRuntimeContext.Provider value={runtimeValue}>
            {children}
            {inspectedWord && (
              <WordDetailSheet
                word={inspectedWord.word}
                vocab={vocab || []}
                onClose={() => setInspectedWord(null)}
                {...(inspectedWord.onDelete ? { onDelete: inspectedWord.onDelete } : {})}
                onOpenFamily={(owner) => {
                  setInspectedWord(null);
                  setInspectedFamily(owner);
                }}
              />
            )}
            {inspectedFamily && (
              <WordFamilyModal
                word={inspectedFamily}
                vocab={vocab || []}
                onClose={() => setInspectedFamily(null)}
                onOpenWord={(nextWord) => {
                  setInspectedFamily(null);
                  setInspectedWord({ word: nextWord });
                }}
              />
            )}
          </AppRuntimeContext.Provider>
        </WordInspectorContext.Provider>
      </B2CategoriesProvider>
    </AppContext.Provider>
  );
}

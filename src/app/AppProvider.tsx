import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import VOCAB_CORE_RAW from "@/data/core/vocab-core.json";
import {
  AppContext,
  DEFAULT_META,
  STORAGE_KEYS,
  WordInspectorContext,
  batchUpsertVocabTranslationsInOverlay,
  composeWordWithPacks,
  dateStr,
  ensureLanguagePackLoaded,
  extractWordTranslationsByLang,
  getLoadedLanguagePack,
  installWindowStorageFallback,
  normalizeLangCode,
  now,
  preloadAllBuiltinPacks,
  storeGet,
  storeSet,
  wordKey,
  type AppContextValue,
  type ProgressMeta,
  type Word,
  type WordInspectorContextValue,
  type WordTranslationPayload,
} from "@/core";
import {
  WordDetailSheet,
  activateQueued,
  hydrateVocabCollection,
  mergeIncoming,
  migrateStoredVocabToMultilingual,
  normalizeEntry,
  parseImport,
  reconcileImportMeta,
  stripWordTranslations,
} from "@/modules/vocabulary";
import { applyFreshProgressReset, toggleWordAcquired } from "@/modules/mastery-engine";
import { B2CategoriesProvider } from "@/modules/b2-practice";
import { WordFamilyModal } from "@/modules/word-families";
import { fullBackup, restoreState } from "@/modules/statistics";

// Ensure fallback window.storage is always installed in browser environments
installWindowStorageFallback();

const VOCAB_CORE = VOCAB_CORE_RAW as Word[];
const MULTILINGUAL_MIGRATED_KEY = "wortwerk-multilingual-migrated-v1";

function wordHasInlineTranslations(w: Word): boolean {
  if (!w || typeof w !== "object") return false;
  if (
    w.usage ||
    w.usageEn ||
    w.memoryHook ||
    w.memoryHookEn ||
    w.etymology ||
    w.etymologyEn ||
    w.funFact ||
    w.funFactEn ||
    w.translations
  ) {
    return true;
  }
  if (w.meaning && ((Array.isArray(w.meaning.greek) && w.meaning.greek.length > 0) || (Array.isArray(w.meaning.english) && w.meaning.english.length > 0))) {
    return true;
  }
  if (Array.isArray(w.examples) && w.examples.some((ex: Record<string, unknown>) => Boolean(ex?.el || ex?.en))) {
    return true;
  }
  return false;
}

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
      // Lazy-load active language pack first
      let activeLang = "el";
      if (typeof window !== "undefined") {
        try {
          activeLang = normalizeLangCode(window.localStorage.getItem(STORAGE_KEYS.APP_LANG)) || "el";
        } catch {
          activeLang = "el";
        }
      }
      await ensureLanguagePackLoaded(activeLang);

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

      const hydrated = hydrateVocabCollection(rawStored, VOCAB_CORE, loadedMeta?.deletedKeys || []);
      let loadedVocab = hydrated.vocab;
      loadedMeta = loadedMeta || { ...DEFAULT_META };
      let shouldWriteVocab = hydrated.shouldPersist;

      const migratedFlag = await storeGet(MULTILINGUAL_MIGRATED_KEY);
      if (rawStored === null) {
        loadedVocab = loadedVocab.map(stripWordTranslations);
        if (!migratedFlag) {
          await storeSet(MULTILINGUAL_MIGRATED_KEY, "1");
        }
      } else if (!migratedFlag || loadedVocab.some(wordHasInlineTranslations)) {
        // One-time safe, idempotent migration: move custom/legacy translations into Language Engine overlays
        // without touching any user progress, mastery evidence, or B2 category IDs.
        await preloadAllBuiltinPacks();
        const mig = migrateStoredVocabToMultilingual(loadedVocab, VOCAB_CORE, {
          el: getLoadedLanguagePack("el"),
          en: getLoadedLanguagePack("en"),
        });
        if (Object.keys(mig.overlayUpdates).length > 0) {
          batchUpsertVocabTranslationsInOverlay(mig.overlayUpdates);
        }
        if (mig.changed) {
          loadedVocab = mig.vocab;
          shouldWriteVocab = true;
        }
        await storeSet(MULTILINGUAL_MIGRATED_KEY, "1");
      }

      if (shouldWriteVocab) {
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

  const extractAndStripImportedVocab = useCallback((words: Word[]): Word[] => {
    const overlayUpdates: Record<string, Record<string, WordTranslationPayload>> = {};
    const stripped = words.map((w) => {
      const id = w?.id != null ? String(w.id) : "";
      if (id) {
        const extracted = extractWordTranslationsByLang(w);
        for (const [langCode, payload] of Object.entries(extracted)) {
          const packEntry = getLoadedLanguagePack(langCode)?.vocab?.[id];
          // Store overlay when pack isn't loaded yet or entry isn't identically covered by built-in pack
          if (!packEntry || JSON.stringify(payload) !== JSON.stringify(packEntry)) {
            overlayUpdates[langCode] = overlayUpdates[langCode] || {};
            overlayUpdates[langCode]![id] = payload;
          }
        }
      }
      return stripWordTranslations(w);
    });
    if (Object.keys(overlayUpdates).length > 0) {
      batchUpsertVocabTranslationsInOverlay(overlayUpdates);
    }
    return stripped;
  }, []);

  const importWords = useCallback(
    (incoming: Word[], decisions?: unknown[]) => {
      const res = mergeIncoming(vocabRef.current || [], incoming, decisions);
      // Extract translations for newly added/merged records (e.g., B2 module JSON or manual word)
      const normalizedIncoming = incoming.map((raw) => {
        try {
          return normalizeEntry(raw);
        } catch {
          return raw;
        }
      });
      const overlayUpdates: Record<string, Record<string, WordTranslationPayload>> = {};
      normalizedIncoming.forEach((inc) => {
        const extracted = extractWordTranslationsByLang(inc);
        if (!Object.keys(extracted).length) return;
        const matched = res.next.find(
          (w) =>
            (inc.id && String(w.id) === String(inc.id)) ||
            (Array.isArray(w.aliasIds) && inc.id && w.aliasIds.map(String).includes(String(inc.id))) ||
            w.word === inc.word,
        );
        const targetId = matched?.id ? String(matched.id) : inc?.id ? String(inc.id) : "";
        if (!targetId) return;
        for (const [langCode, payload] of Object.entries(extracted)) {
          const packEntry = getLoadedLanguagePack(langCode)?.vocab?.[targetId];
          if (!packEntry || JSON.stringify(payload) !== JSON.stringify(packEntry)) {
            overlayUpdates[langCode] = overlayUpdates[langCode] || {};
            overlayUpdates[langCode]![targetId] = payload;
          }
        }
      });
      if (Object.keys(overlayUpdates).length > 0) {
        batchUpsertVocabTranslationsInOverlay(overlayUpdates);
      }

      const reconciled = reconcileImportMeta(
        metaRef.current || DEFAULT_META,
        res.next.map(stripWordTranslations),
        incoming,
        dateStr(now()),
      );
      if (reconciled.metaChanged) updateMeta(reconciled.meta);
      vocabRef.current = reconciled.vocab;
      setVocab(reconciled.vocab);
      persistVocab(reconciled.vocab);
      return { ...res, next: reconciled.vocab };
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
      const cleanVocab = extractAndStripImportedVocab(restored.vocab);
      updateVocab(cleanVocab);
      updateMeta(restored.meta);
      backupExtrasRef.current = restored.extras;
      stateExtrasRef.current = restored.stateExtras;
      storeSet(
        STORAGE_KEYS.BACKUP_EXTRAS,
        JSON.stringify({ extras: restored.extras, stateExtras: restored.stateExtras }),
      );
      return { ...restored, vocab: cleanVocab };
    },
    [extractAndStripImportedVocab, updateVocab, updateMeta],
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
          (vocabRef.current || []).map((w) => composeWordWithPacks(w)),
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

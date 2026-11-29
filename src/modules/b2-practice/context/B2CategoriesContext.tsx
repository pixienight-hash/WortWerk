import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Word } from "@/core/types";
import type { B2Category, B2CategoryStoreData } from "../model/types";
import {
  B2_DEFAULT_CATEGORY_SEEDS,
  EMPTY_B2_CATEGORY_STORE,
  assignWordsToB2Category,
  createB2Category,
  deleteB2Category,
  ensureSeededB2Categories,
  loadB2CategoryStore,
  readB2CategoryStoreSync,
  removeWordFromAllB2Categories,
  removeWordFromB2Category,
  renameB2Category,
  saveB2CategoryStore,
  setWordB2Categories,
} from "../services/b2-categories";

export interface B2CategoriesContextValue {
  store: B2CategoryStoreData;
  categories: B2Category[];
  loaded: boolean;
  selectedCategoryId: string | null;
  setSelectedCategoryId: (id: string | null) => void;
  createCategory: (input: { name: string; description?: string | undefined }) => B2Category;
  renameCategory: (categoryId: string, name: string, description?: string) => void;
  deleteCategory: (categoryId: string) => void;
  assignWordsToCategory: (categoryId: string, wordIds: readonly (string | number)[]) => void;
  removeWordFromCategory: (categoryId: string, wordId: string | number) => void;
  setWordCategories: (wordId: string | number, categoryIds: readonly string[]) => void;
  removeWordFromAllCategories: (wordId: string | number) => void;
}

const DEFAULT_CTX: B2CategoriesContextValue = {
  store: EMPTY_B2_CATEGORY_STORE,
  categories: [],
  loaded: true,
  selectedCategoryId: null,
  setSelectedCategoryId: () => {},
  createCategory: ({ name, description }) => ({
    id: `b2cat-fallback-${Date.now()}`,
    name,
    createdAt: Date.now(),
    ...(description ? { description } : {}),
  }),
  renameCategory: () => {},
  deleteCategory: () => {},
  assignWordsToCategory: () => {},
  removeWordFromCategory: () => {},
  setWordCategories: () => {},
  removeWordFromAllCategories: () => {},
};

const B2CategoriesContext = createContext<B2CategoriesContextValue>(DEFAULT_CTX);

export function useB2Categories(): B2CategoriesContextValue {
  return useContext(B2CategoriesContext);
}

export function B2CategoriesProvider({
  children,
  vocab,
  enableDefaultSeeds = false,
}: {
  children: React.ReactNode;
  vocab?: Word[] | undefined;
  enableDefaultSeeds?: boolean | undefined;
}) {
  const [store, setStore] = useState<B2CategoryStoreData>(() => readB2CategoryStoreSync());
  const [loaded, setLoaded] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const storeRef = useRef<B2CategoryStoreData>(store);
  const mutatedRef = useRef(false);
  storeRef.current = store;

  useEffect(() => {
    let active = true;
    (async () => {
      const fromStore = await loadB2CategoryStore();
      if (!active) return;
      if (!mutatedRef.current) {
        if (fromStore.categories.length > 0 || storeRef.current.categories.length === 0) {
          storeRef.current = fromStore;
          setStore(fromStore);
        }
      }
      setLoaded(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const commit = useCallback((next: B2CategoryStoreData) => {
    mutatedRef.current = true;
    storeRef.current = next;
    setStore(next);
    void saveB2CategoryStore(next);
  }, []);

  useEffect(() => {
    if (!loaded || !enableDefaultSeeds || !vocab || vocab.length === 0) return;
    const seeded = ensureSeededB2Categories(storeRef.current, vocab, B2_DEFAULT_CATEGORY_SEEDS);
    if (seeded.changed) {
      commit(seeded.store);
    }
  }, [loaded, enableDefaultSeeds, vocab, commit]);

  const createCategory = useCallback(
    (input: { name: string; description?: string | undefined }) => {
      const res = createB2Category(storeRef.current, input);
      commit(res.store);
      return res.category;
    },
    [commit],
  );

  const renameCategory = useCallback(
    (categoryId: string, name: string, description?: string) => {
      const next = renameB2Category(storeRef.current, categoryId, name, description);
      commit(next);
    },
    [commit],
  );

  const deleteCategory = useCallback(
    (categoryId: string) => {
      const next = deleteB2Category(storeRef.current, categoryId);
      commit(next);
      setSelectedCategoryId((prev) => (prev === categoryId ? null : prev));
    },
    [commit],
  );

  const assignWordsToCategory = useCallback(
    (categoryId: string, wordIds: readonly (string | number)[]) => {
      const next = assignWordsToB2Category(storeRef.current, categoryId, wordIds);
      commit(next);
    },
    [commit],
  );

  const removeWordFromCategory = useCallback(
    (categoryId: string, wordId: string | number) => {
      const next = removeWordFromB2Category(storeRef.current, categoryId, wordId);
      commit(next);
    },
    [commit],
  );

  const setWordCategories = useCallback(
    (wordId: string | number, categoryIds: readonly string[]) => {
      const next = setWordB2Categories(storeRef.current, wordId, categoryIds);
      commit(next);
    },
    [commit],
  );

  const removeWordFromAllCategories = useCallback(
    (wordId: string | number) => {
      const next = removeWordFromAllB2Categories(storeRef.current, wordId);
      commit(next);
    },
    [commit],
  );

  const value = useMemo<B2CategoriesContextValue>(
    () => ({
      store,
      categories: store.categories,
      loaded,
      selectedCategoryId,
      setSelectedCategoryId,
      createCategory,
      renameCategory,
      deleteCategory,
      assignWordsToCategory,
      removeWordFromCategory,
      setWordCategories,
      removeWordFromAllCategories,
    }),
    [
      store,
      loaded,
      selectedCategoryId,
      createCategory,
      renameCategory,
      deleteCategory,
      assignWordsToCategory,
      removeWordFromCategory,
      setWordCategories,
      removeWordFromAllCategories,
    ],
  );

  return <B2CategoriesContext.Provider value={value}>{children}</B2CategoriesContext.Provider>;
}

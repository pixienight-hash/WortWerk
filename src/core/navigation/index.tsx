import { createContext, useContext } from "react";
import { type Word } from "@/core/types";

export interface ImportResult {
  added: number;
  upgraded?: number;
  updated?: number;
  skipped?: number;
  next?: Word[];
  resolvedWordIds?: string[];
}

export interface AppContextValue {
  vocab: Word[];
  toggleFav: (wordId: string) => void;
  toggleAcquired?: (wordId: string) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  importWords: (incoming: Word[], decisions?: any[]) => ImportResult;
  activateMore: (count?: number) => number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  restoreBackup: (payload: any, decisions?: any[]) => ImportResult;
  deleteWord: (wordId: string) => void;
  queuedCount: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getBackup?: () => any;
}

const DEFAULT_APP_CTX: AppContextValue = {
  vocab: [],
  toggleFav: () => {},
  importWords: () => ({ added: 0, upgraded: 0, skipped: 0 }),
  activateMore: () => 0,
  restoreBackup: () => ({ added: 0, updated: 0 }),
  deleteWord: () => {},
  queuedCount: 0,
};

export const AppContext = createContext<AppContextValue>(DEFAULT_APP_CTX);

export function useAppContext(): AppContextValue {
  return useContext(AppContext);
}

export interface WordInspectorContextValue {
  openWordDetail: (
    word: Word,
    options?: { onDelete?: (word: Word) => void },
  ) => void;
  openWordFamily: (word: Word) => void;
  closeAll: () => void;
}

const DEFAULT_INSPECTOR_CTX: WordInspectorContextValue = {
  openWordDetail: () => {},
  openWordFamily: () => {},
  closeAll: () => {},
};

export const WordInspectorContext = createContext<WordInspectorContextValue>(DEFAULT_INSPECTOR_CTX);

export function useWordInspector(): WordInspectorContextValue {
  return useContext(WordInspectorContext);
}

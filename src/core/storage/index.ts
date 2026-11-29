// Shared localStorage & window.storage adapter preserving 100% key compatibility.

export const STORAGE_KEYS = {
  VOCAB_LIST: "vocab-list",
  PROGRESS_META: "progress-meta",
  BACKUP_EXTRAS: "backup-extras",
  PROGRESS_RESET_V1: "progress-reset-v1",
  APP_LANG: "wortwerk-app-lang",
  SENTENCES_LIST: "wortwerk-sentences-list",
  SENTENCES_META: "wortwerk-sentences-meta",
  B2_CATEGORIES: "wortwerk-b2-categories",
} as const;

interface WindowStorageLike {
  get?: (key: string, shared?: boolean) => Promise<{ key: string; value: string } | null>;
  set?: (key: string, value: string, shared?: boolean) => Promise<{ key: string; value: string }>;
  delete?: (key: string) => Promise<{ key: string; deleted: boolean }>;
}

function getWindowStorage(): WindowStorageLike | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { storage?: WindowStorageLike }).storage;
}

export function installWindowStorageFallback(): void {
  if (typeof window === "undefined") return;
  const win = window as unknown as { storage?: WindowStorageLike };
  if (!win.storage) {
    win.storage = {
      get: async (k: string) => {
        const v = localStorage.getItem(k);
        return v == null ? null : { key: k, value: v };
      },
      set: async (k: string, v: string) => {
        localStorage.setItem(k, v);
        return { key: k, value: v };
      },
      delete: async (k: string) => {
        localStorage.removeItem(k);
        return { key: k, deleted: true };
      },
    };
  }
}

export async function storeGet(key: string): Promise<string | null> {
  try {
    const ws = getWindowStorage();
    if (ws && ws.get) {
      const r = await ws.get(key, false);
      if (r && r.value) return r.value;
    }
  } catch {
    // Fall through to localStorage fallback
  }
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

export async function storeSet(key: string, value: string): Promise<void> {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore quota or privacy storage errors
  }
  try {
    const ws = getWindowStorage();
    if (ws && ws.set) {
      await ws.set(key, value, false);
    }
  } catch {
    // localStorage mirror already persisted synchronously above
  }
}

export * from "./phrase-store";


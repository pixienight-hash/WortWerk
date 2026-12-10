import PREFIXES_CORE from "@/data/core/prefixes-core.json";
import { prefixMeaning, prefixMeaningTable } from "@/core/language-engine";

export interface PrefixInfo {
  label: string;
  meaning: string;
}

export const PREFIX_KEYS: readonly string[] = PREFIXES_CORE as string[];

export function getPrefixMeanings(lang: string): Record<string, PrefixInfo> {
  return prefixMeaningTable(lang);
}

function createPrefixProxy(lang: string): Record<string, PrefixInfo> {
  return new Proxy({} as Record<string, PrefixInfo>, {
    get(_target, prop) {
      if (typeof prop !== "string") return undefined;
      return prefixMeaning(prop, lang) ?? undefined;
    },
    has(_target, prop) {
      return typeof prop === "string" && Boolean(prefixMeaning(prop, lang));
    },
    ownKeys() {
      return [...PREFIX_KEYS];
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (typeof prop !== "string") return undefined;
      const val = prefixMeaning(prop, lang);
      if (!val) return undefined;
      return { enumerable: true, configurable: true, value: val };
    },
  });
}

export const PREFIX_MEANINGS: Record<string, PrefixInfo> = createPrefixProxy("el");
export const PREFIX_MEANINGS_EN: Record<string, PrefixInfo> = createPrefixProxy("en");

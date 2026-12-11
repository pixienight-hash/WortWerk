import type { LanguageDescriptor, LanguagePackV1 } from "./types";

const CUSTOM_PACKS_STORAGE_KEY = "wortwerk-language-packs-v1";
const OVERLAY_STORAGE_KEY = "wortwerk-translation-overlay-v1";

export const LANGUAGE_STORAGE_KEYS = {
  CUSTOM_PACKS: CUSTOM_PACKS_STORAGE_KEY,
  OVERLAYS: OVERLAY_STORAGE_KEY,
} as const;

const registryMap = new Map<string, LanguageDescriptor>();
let defaultsInitialized = false;

export function normalizeLangCode(code: unknown): string {
  return String(code ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
}

function registerDefaults(): void {
  if (defaultsInitialized) return;
  defaultsInitialized = true;

  registryMap.set("el", {
    code: "el",
    nativeName: "Ελληνικά",
    shortLabel: "ΕΛ",
    builtin: true,
    load: async () => {
      const mod = await import("@/data/packs/el.pack.json");
      return (mod.default ?? mod) as unknown as LanguagePackV1;
    },
  });

  registryMap.set("en", {
    code: "en",
    nativeName: "English",
    shortLabel: "EN",
    builtin: true,
    load: async () => {
      const mod = await import("@/data/packs/en.pack.json");
      return (mod.default ?? mod) as unknown as LanguagePackV1;
    },
  });

  registryMap.set("ru", {
    code: "ru",
    nativeName: "Русский",
    shortLabel: "РУ",
    builtin: true,
    load: async () => {
      const mod = await import("@/data/packs/ru.pack.json");
      return (mod.default ?? mod) as unknown as LanguagePackV1;
    },
  });
}

export function registerLanguageDescriptor(descriptor: LanguageDescriptor): void {
  registerDefaults();
  const code = normalizeLangCode(descriptor.code);
  if (!code) return;
  const existing = registryMap.get(code);
  registryMap.set(code, {
    ...existing,
    ...descriptor,
    code,
    builtin: existing?.builtin ?? descriptor.builtin,
    load: descriptor.load ?? existing?.load,
  });
}

export function getRegisteredLanguages(): LanguageDescriptor[] {
  registerDefaults();
  return Array.from(registryMap.values());
}

export function getLanguageDescriptor(code: string): LanguageDescriptor | undefined {
  registerDefaults();
  return registryMap.get(normalizeLangCode(code));
}

export function isRegisteredLanguage(code: string): boolean {
  registerDefaults();
  return registryMap.has(normalizeLangCode(code));
}

export function resetRegistryToDefaultsForTest(): void {
  registryMap.clear();
  defaultsInitialized = false;
  registerDefaults();
}

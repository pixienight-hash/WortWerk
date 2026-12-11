import {
  LANGUAGE_STORAGE_KEYS,
  getLanguageDescriptor,
  normalizeLangCode,
  registerLanguageDescriptor,
} from "./registry";
import {
  LANGUAGE_PACK_FORMAT,
  LANGUAGE_PACK_SCHEMA_VERSION,
  type LanguagePackV1,
  type PhraseTranslationPayload,
  type WordTranslationPayload,
} from "./types";

const loadedPacks = new Map<string, LanguagePackV1>();
const inFlightLoads = new Map<string, Promise<LanguagePackV1 | null>>();
const userOverlays = new Map<string, Partial<LanguagePackV1>>();
const listeners = new Set<() => void>();

let customStorageHydrated = false;
let engineRevision = 0;

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function notifyListeners(): void {
  engineRevision++;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeLanguageEngine(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLanguageEngineRevision(): number {
  return engineRevision;
}

function hydrateStoredPacksAndOverlaysOnce(): void {
  if (customStorageHydrated) return;
  customStorageHydrated = true;
  if (typeof window === "undefined") return;

  try {
    const rawCustom = window.localStorage.getItem(LANGUAGE_STORAGE_KEYS.CUSTOM_PACKS);
    if (rawCustom) {
      const parsed = JSON.parse(rawCustom) as Record<string, LanguagePackV1>;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [k, pack] of Object.entries(parsed)) {
          if (UNSAFE_KEYS.has(k) || !pack || typeof pack !== "object") continue;
          const code = normalizeLangCode(pack.lang || k);
          if (!code) continue;
          registerLanguageDescriptor({
            code,
            nativeName: String(pack.nativeName || code.toUpperCase()),
            shortLabel: String(pack.shortLabel || code.toUpperCase().slice(0, 3)),
            builtin: false,
          });
          loadedPacks.set(code, pack);
        }
      }
    }
  } catch {
    // Ignore malformed custom pack storage
  }

  try {
    const rawOverlays = window.localStorage.getItem(LANGUAGE_STORAGE_KEYS.OVERLAYS);
    if (rawOverlays) {
      const parsed = JSON.parse(rawOverlays) as Record<string, Partial<LanguagePackV1>>;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [k, overlay] of Object.entries(parsed)) {
          if (UNSAFE_KEYS.has(k) || !overlay || typeof overlay !== "object") continue;
          const code = normalizeLangCode(k);
          if (!code) continue;
          userOverlays.set(code, overlay);
        }
      }
    }
  } catch {
    // Ignore malformed overlay storage
  }
}

function persistOverlays(): void {
  if (typeof window === "undefined") return;
  try {
    const out: Record<string, Partial<LanguagePackV1>> = {};
    for (const [lang, ov] of userOverlays.entries()) {
      out[lang] = ov;
    }
    window.localStorage.setItem(LANGUAGE_STORAGE_KEYS.OVERLAYS, JSON.stringify(out));
  } catch {
    // Ignore storage quota errors
  }
}

function persistCustomPacks(): void {
  if (typeof window === "undefined") return;
  try {
    const out: Record<string, LanguagePackV1> = {};
    for (const [lang, pack] of loadedPacks.entries()) {
      const desc = getLanguageDescriptor(lang);
      if (desc && !desc.builtin) {
        out[lang] = pack;
      }
    }
    window.localStorage.setItem(LANGUAGE_STORAGE_KEYS.CUSTOM_PACKS, JSON.stringify(out));
  } catch {
    // Ignore storage quota errors
  }
}

function emptyOverlay(lang: string): Partial<LanguagePackV1> {
  return {
    format: LANGUAGE_PACK_FORMAT,
    schemaVersion: LANGUAGE_PACK_SCHEMA_VERSION,
    lang,
    wordTypes: {},
    phraseTypes: {},
    prefixes: {},
    ui: {},
    vocab: {},
    phrases: {},
  };
}

export function getLoadedLanguagePack(lang: string): LanguagePackV1 | null {
  hydrateStoredPacksAndOverlaysOnce();
  const code = normalizeLangCode(lang);
  return loadedPacks.get(code) ?? null;
}

export function getLanguageOverlay(lang: string): Partial<LanguagePackV1> | null {
  hydrateStoredPacksAndOverlaysOnce();
  const code = normalizeLangCode(lang);
  return userOverlays.get(code) ?? null;
}

export function isLanguagePackLoaded(lang: string): boolean {
  hydrateStoredPacksAndOverlaysOnce();
  const code = normalizeLangCode(lang);
  return loadedPacks.has(code);
}

export async function ensureLanguagePackLoaded(lang: string): Promise<LanguagePackV1 | null> {
  hydrateStoredPacksAndOverlaysOnce();
  const code = normalizeLangCode(lang);
  if (!code) return null;

  const existing = loadedPacks.get(code);
  if (existing) return existing;

  const inflight = inFlightLoads.get(code);
  if (inflight) return inflight;

  const desc = getLanguageDescriptor(code);
  if (!desc?.load) return null;

  const promise = desc
    .load()
    .then((pack) => {
      if (pack && typeof pack === "object") {
        loadedPacks.set(code, pack);
        notifyListeners();
        return pack;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inFlightLoads.delete(code);
    });

  inFlightLoads.set(code, promise);
  return promise;
}

export async function preloadAllBuiltinPacks(): Promise<void> {
  await Promise.all([
    ensureLanguagePackLoaded("el"),
    ensureLanguagePackLoaded("en"),
    ensureLanguagePackLoaded("ru"),
  ]);
}

export function installPackInMemory(pack: LanguagePackV1, options?: { persistAsCustom?: boolean }): void {
  hydrateStoredPacksAndOverlaysOnce();
  const code = normalizeLangCode(pack.lang);
  if (!code) return;

  const existingDesc = getLanguageDescriptor(code);
  if (existingDesc?.builtin) {
    // Store imported updates to a built-in language inside the user overlay so built-in seed stays non-destructive
    const cur = userOverlays.get(code) ?? emptyOverlay(code);
    userOverlays.set(code, {
      ...cur,
      nativeName: pack.nativeName || cur.nativeName,
      shortLabel: pack.shortLabel || cur.shortLabel,
      wordTypes: { ...(cur.wordTypes || {}), ...(pack.wordTypes || {}) },
      phraseTypes: { ...(cur.phraseTypes || {}), ...(pack.phraseTypes || {}) },
      prefixes: { ...(cur.prefixes || {}), ...(pack.prefixes || {}) },
      ui: { ...(cur.ui || {}), ...(pack.ui || {}) },
      vocab: mergeVocabMaps(cur.vocab || {}, pack.vocab || {}),
      phrases: mergePhraseMaps(cur.phrases || {}, pack.phrases || {}),
    });
    persistOverlays();
  } else {
    registerLanguageDescriptor({
      code,
      nativeName: pack.nativeName || code.toUpperCase(),
      shortLabel: pack.shortLabel || code.toUpperCase().slice(0, 3),
      builtin: false,
    });
    const base = loadedPacks.get(code);
    const merged: LanguagePackV1 = base
      ? {
          ...pack,
          wordTypes: { ...base.wordTypes, ...pack.wordTypes },
          phraseTypes: { ...base.phraseTypes, ...pack.phraseTypes },
          prefixes: { ...base.prefixes, ...pack.prefixes },
          ui: { ...base.ui, ...pack.ui },
          vocab: mergeVocabMaps(base.vocab, pack.vocab),
          phrases: mergePhraseMaps(base.phrases, pack.phrases),
        }
      : pack;
    loadedPacks.set(code, merged);
    if (options?.persistAsCustom !== false) {
      persistCustomPacks();
    }
  }
  notifyListeners();
}

function mergeWordTranslationPayload(
  prev: WordTranslationPayload | undefined,
  next: WordTranslationPayload,
): WordTranslationPayload {
  if (!prev) return next;
  const mergedMeanings = Array.from(
    new Set([...(prev.meanings || []), ...(next.meanings || [])].filter(Boolean)),
  );
  const mergedExamples = {
    ...(prev.exampleTranslations || {}),
    ...(next.exampleTranslations || {}),
  };
  const mergedPf = {
    ...(prev.prefixFamilyMeanings || {}),
    ...(next.prefixFamilyMeanings || {}),
  };
  const mergedFam =
    prev.familyMeanings || next.familyMeanings
      ? {
          ...(prev.familyMeanings?.verbs || next.familyMeanings?.verbs
            ? { verbs: { ...(prev.familyMeanings?.verbs || {}), ...(next.familyMeanings?.verbs || {}) } }
            : {}),
          ...(prev.familyMeanings?.nouns || next.familyMeanings?.nouns
            ? { nouns: { ...(prev.familyMeanings?.nouns || {}), ...(next.familyMeanings?.nouns || {}) } }
            : {}),
          ...(prev.familyMeanings?.adjectives || next.familyMeanings?.adjectives
            ? {
                adjectives: {
                  ...(prev.familyMeanings?.adjectives || {}),
                  ...(next.familyMeanings?.adjectives || {}),
                },
              }
            : {}),
        }
      : undefined;

  return {
    ...(mergedMeanings.length ? { meanings: mergedMeanings } : {}),
    ...(next.usage || prev.usage ? { usage: next.usage || prev.usage } : {}),
    ...(next.memoryHook || prev.memoryHook
      ? { memoryHook: next.memoryHook || prev.memoryHook }
      : {}),
    ...(next.etymology || prev.etymology ? { etymology: next.etymology || prev.etymology } : {}),
    ...(next.funFact || prev.funFact ? { funFact: next.funFact || prev.funFact } : {}),
    ...(Object.keys(mergedExamples).length ? { exampleTranslations: mergedExamples } : {}),
    ...(Object.keys(mergedPf).length ? { prefixFamilyMeanings: mergedPf } : {}),
    ...(mergedFam && Object.keys(mergedFam).length ? { familyMeanings: mergedFam } : {}),
    ...(prev.synonymNotes || next.synonymNotes
      ? { synonymNotes: { ...(prev.synonymNotes || {}), ...(next.synonymNotes || {}) } }
      : {}),
    ...(prev.antonymNotes || next.antonymNotes
      ? { antonymNotes: { ...(prev.antonymNotes || {}), ...(next.antonymNotes || {}) } }
      : {}),
  };
}

function mergeVocabMaps(
  base: Record<string, WordTranslationPayload>,
  incoming: Record<string, WordTranslationPayload>,
): Record<string, WordTranslationPayload> {
  const out: Record<string, WordTranslationPayload> = { ...base };
  for (const [id, payload] of Object.entries(incoming)) {
    if (UNSAFE_KEYS.has(id) || !payload) continue;
    out[id] = mergeWordTranslationPayload(out[id], payload);
  }
  return out;
}

function mergePhraseMaps(
  base: Record<string, PhraseTranslationPayload>,
  incoming: Record<string, PhraseTranslationPayload>,
): Record<string, PhraseTranslationPayload> {
  const out: Record<string, PhraseTranslationPayload> = { ...base };
  for (const [id, payload] of Object.entries(incoming)) {
    if (UNSAFE_KEYS.has(id) || !payload) continue;
    const prev = out[id];
    out[id] = prev
      ? {
          ...(payload.meaning || prev.meaning ? { meaning: payload.meaning || prev.meaning } : {}),
          ...(payload.usage || prev.usage ? { usage: payload.usage || prev.usage } : {}),
          ...(payload.memoryHook || prev.memoryHook
            ? { memoryHook: payload.memoryHook || prev.memoryHook }
            : {}),
          ...(prev.exampleTranslations || payload.exampleTranslations
            ? {
                exampleTranslations: {
                  ...(prev.exampleTranslations || {}),
                  ...(payload.exampleTranslations || {}),
                },
              }
            : {}),
        }
      : payload;
  }
  return out;
}

export function upsertWordTranslationInOverlay(
  lang: string,
  wordId: string,
  payload: WordTranslationPayload,
  persist = true,
): void {
  hydrateStoredPacksAndOverlaysOnce();
  const code = normalizeLangCode(lang);
  if (!code || !wordId || UNSAFE_KEYS.has(wordId)) return;
  const cur = userOverlays.get(code) ?? emptyOverlay(code);
  const nextVocab = mergeVocabMaps(cur.vocab || {}, { [wordId]: payload });
  userOverlays.set(code, { ...cur, vocab: nextVocab });
  if (persist) persistOverlays();
  notifyListeners();
}

export function batchUpsertVocabTranslationsInOverlay(
  updatesByLang: Record<string, Record<string, WordTranslationPayload>>,
): void {
  hydrateStoredPacksAndOverlaysOnce();
  let changed = false;
  for (const [rawLang, vocabMap] of Object.entries(updatesByLang)) {
    const code = normalizeLangCode(rawLang);
    if (!code || !vocabMap || !Object.keys(vocabMap).length) continue;
    const cur = userOverlays.get(code) ?? emptyOverlay(code);
    userOverlays.set(code, {
      ...cur,
      vocab: mergeVocabMaps(cur.vocab || {}, vocabMap),
    });
    changed = true;
  }
  if (changed) {
    persistOverlays();
    notifyListeners();
  }
}

export function batchUpsertPhraseTranslationsInOverlay(
  updatesByLang: Record<string, Record<string, PhraseTranslationPayload>>,
): void {
  hydrateStoredPacksAndOverlaysOnce();
  let changed = false;
  for (const [rawLang, phraseMap] of Object.entries(updatesByLang)) {
    const code = normalizeLangCode(rawLang);
    if (!code || !phraseMap || !Object.keys(phraseMap).length) continue;
    const cur = userOverlays.get(code) ?? emptyOverlay(code);
    userOverlays.set(code, {
      ...cur,
      phrases: mergePhraseMaps(cur.phrases || {}, phraseMap),
    });
    changed = true;
  }
  if (changed) {
    persistOverlays();
    notifyListeners();
  }
}

export function clearLanguageEngineCacheForTest(): void {
  loadedPacks.clear();
  inFlightLoads.clear();
  userOverlays.clear();
  customStorageHydrated = false;
  notifyListeners();
}

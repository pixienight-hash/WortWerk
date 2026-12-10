import vocabCoreRaw from "@/data/core/vocab-core.json";
import sentencesCoreRaw from "@/data/core/sentences-core.json";
import { getLanguageOverlay, getLoadedLanguagePack, installPackInMemory } from "./loader";
import { getLanguageDescriptor, normalizeLangCode } from "./registry";
import {
  LANGUAGE_PACK_FORMAT,
  LANGUAGE_PACK_SCHEMA_VERSION,
  type LanguagePackV1,
  type PackValidationResult,
  type PhraseTranslationPayload,
  type WordTranslationPayload,
} from "./types";

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

export function validateLanguagePack(
  raw: unknown,
  coreVocabIds?: ReadonlySet<string>,
  corePhraseIds?: ReadonlySet<string>,
): PackValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const vocabSet =
    coreVocabIds ??
    new Set((vocabCoreRaw as Array<{ id?: string }>).map((w) => String(w.id || "")).filter(Boolean));
  const phraseSet =
    corePhraseIds ??
    new Set((sentencesCoreRaw as Array<{ id?: string }>).map((s) => String(s.id || "")).filter(Boolean));

  if (!isPlainObject(raw)) {
    return {
      valid: false,
      errors: ["Language pack root must be a JSON object."],
      warnings: [],
      stats: {
        lang: "",
        vocabEntries: 0,
        matchedVocabIds: 0,
        unknownVocabIds: [],
        phraseEntries: 0,
        matchedPhraseIds: 0,
        unknownPhraseIds: [],
        prefixesCount: 0,
        uiKeysCount: 0,
      },
    };
  }

  if (raw.format !== LANGUAGE_PACK_FORMAT) {
    errors.push(`Unsupported pack format: expected "${LANGUAGE_PACK_FORMAT}".`);
  }

  if (raw.schemaVersion !== LANGUAGE_PACK_SCHEMA_VERSION) {
    errors.push(
      `Unsupported schemaVersion: expected ${LANGUAGE_PACK_SCHEMA_VERSION}, got ${String(raw.schemaVersion)}.`,
    );
  }

  const lang = normalizeLangCode(raw.lang);
  if (!lang || lang.length < 2 || lang.length > 16) {
    errors.push("Invalid or missing language code ('lang').");
  }

  if (raw.vocab !== undefined && !isPlainObject(raw.vocab)) {
    errors.push("'vocab' must be a key-value map indexed by core word IDs.");
  }
  if (raw.phrases !== undefined && !isPlainObject(raw.phrases)) {
    errors.push("'phrases' must be a key-value map indexed by core phrase IDs.");
  }
  if (raw.ui !== undefined && !isPlainObject(raw.ui)) {
    errors.push("'ui' must be a key-value map of localized interface strings.");
  }

  const rawVocab = isPlainObject(raw.vocab) ? raw.vocab : {};
  const rawPhrases = isPlainObject(raw.phrases) ? raw.phrases : {};
  const rawPrefixes = isPlainObject(raw.prefixes) ? raw.prefixes : {};
  const rawWordTypes = isPlainObject(raw.wordTypes) ? raw.wordTypes : {};
  const rawPhraseTypes = isPlainObject(raw.phraseTypes) ? raw.phraseTypes : {};
  const rawUi = isPlainObject(raw.ui) ? raw.ui : {};

  const cleanVocab: Record<string, WordTranslationPayload> = {};
  const unknownVocabIds: string[] = [];
  let matchedVocabIds = 0;

  for (const [id, payload] of Object.entries(rawVocab)) {
    if (UNSAFE_KEYS.has(id) || !isPlainObject(payload)) continue;
    cleanVocab[id] = payload as WordTranslationPayload;
    if (vocabSet.has(id)) matchedVocabIds++;
    else unknownVocabIds.push(id);
  }

  const cleanPhrases: Record<string, PhraseTranslationPayload> = {};
  const unknownPhraseIds: string[] = [];
  let matchedPhraseIds = 0;

  for (const [id, payload] of Object.entries(rawPhrases)) {
    if (UNSAFE_KEYS.has(id) || !isPlainObject(payload)) continue;
    cleanPhrases[id] = payload as PhraseTranslationPayload;
    if (phraseSet.has(id)) matchedPhraseIds++;
    else unknownPhraseIds.push(id);
  }

  if (unknownVocabIds.length > 0) {
    warnings.push(`${unknownVocabIds.length} vocab IDs are not present in German Core.`);
  }
  if (unknownPhraseIds.length > 0) {
    warnings.push(`${unknownPhraseIds.length} phrase IDs are not present in German Core.`);
  }

  const pack: LanguagePackV1 = {
    format: LANGUAGE_PACK_FORMAT,
    schemaVersion: LANGUAGE_PACK_SCHEMA_VERSION,
    lang,
    nativeName: typeof raw.nativeName === "string" && raw.nativeName.trim() ? raw.nativeName.trim() : lang.toUpperCase(),
    shortLabel: typeof raw.shortLabel === "string" && raw.shortLabel.trim() ? raw.shortLabel.trim() : lang.toUpperCase().slice(0, 3),
    ...(typeof raw.version === "string" && raw.version.trim() ? { version: raw.version.trim() } : { version: "1.0.0" }),
    ...(typeof raw.updatedAt === "string" && raw.updatedAt.trim() ? { updatedAt: raw.updatedAt.trim() } : {}),
    wordTypes: Object.fromEntries(
      Object.entries(rawWordTypes).filter(([k, v]) => !UNSAFE_KEYS.has(k) && typeof v === "string"),
    ) as Record<string, string>,
    phraseTypes: Object.fromEntries(
      Object.entries(rawPhraseTypes).filter(([k, v]) => !UNSAFE_KEYS.has(k) && typeof v === "string"),
    ) as Record<string, string>,
    prefixes: Object.fromEntries(
      Object.entries(rawPrefixes).filter(([k, v]) => !UNSAFE_KEYS.has(k) && isPlainObject(v)),
    ) as LanguagePackV1["prefixes"],
    ui: Object.fromEntries(
      Object.entries(rawUi).filter(([k, v]) => !UNSAFE_KEYS.has(k) && typeof v === "string"),
    ) as Record<string, string>,
    vocab: cleanVocab,
    phrases: cleanPhrases,
  };

  const vocabEntries = Object.keys(cleanVocab).length;
  const phraseEntries = Object.keys(cleanPhrases).length;
  const prefixesCount = Object.keys(pack.prefixes).length;
  const uiKeysCount = Object.keys(pack.ui).length;

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    pack: errors.length === 0 ? pack : undefined,
    stats: {
      lang,
      vocabEntries,
      matchedVocabIds,
      unknownVocabIds,
      phraseEntries,
      matchedPhraseIds,
      unknownPhraseIds,
      prefixesCount,
      uiKeysCount,
    },
  };
}

export function parseLanguagePackJson(
  text: string,
  coreVocabIds?: ReadonlySet<string>,
  corePhraseIds?: ReadonlySet<string>,
): PackValidationResult {
  try {
    const parsed = JSON.parse(text);
    return validateLanguagePack(parsed, coreVocabIds, corePhraseIds);
  } catch (err) {
    return {
      valid: false,
      errors: [err instanceof Error ? err.message : "Invalid JSON syntax."],
      warnings: [],
      stats: {
        lang: "",
        vocabEntries: 0,
        matchedVocabIds: 0,
        unknownVocabIds: [],
        phraseEntries: 0,
        matchedPhraseIds: 0,
        unknownPhraseIds: [],
        prefixesCount: 0,
        uiKeysCount: 0,
      },
    };
  }
}

export function exportLanguagePack(lang: string): LanguagePackV1 {
  const code = normalizeLangCode(lang);
  const desc = getLanguageDescriptor(code);
  const base = getLoadedLanguagePack(code);
  const overlay = getLanguageOverlay(code);

  const mergedVocab: Record<string, WordTranslationPayload> = {
    ...(base?.vocab || {}),
  };
  if (overlay?.vocab) {
    for (const [id, payload] of Object.entries(overlay.vocab)) {
      const prev = mergedVocab[id];
      mergedVocab[id] = prev ? { ...prev, ...payload } : payload;
    }
  }

  const mergedPhrases: Record<string, PhraseTranslationPayload> = {
    ...(base?.phrases || {}),
  };
  if (overlay?.phrases) {
    for (const [id, payload] of Object.entries(overlay.phrases)) {
      const prev = mergedPhrases[id];
      mergedPhrases[id] = prev ? { ...prev, ...payload } : payload;
    }
  }

  return {
    format: LANGUAGE_PACK_FORMAT,
    schemaVersion: LANGUAGE_PACK_SCHEMA_VERSION,
    lang: code,
    nativeName: overlay?.nativeName || base?.nativeName || desc?.nativeName || code.toUpperCase(),
    shortLabel: overlay?.shortLabel || base?.shortLabel || desc?.shortLabel || code.toUpperCase().slice(0, 3),
    version: base?.version || "1.0.0",
    updatedAt: new Date().toISOString(),
    wordTypes: { ...(base?.wordTypes || {}), ...(overlay?.wordTypes || {}) },
    phraseTypes: { ...(base?.phraseTypes || {}), ...(overlay?.phraseTypes || {}) },
    prefixes: { ...(base?.prefixes || {}), ...(overlay?.prefixes || {}) },
    ui: { ...(base?.ui || {}), ...(overlay?.ui || {}) },
    vocab: mergedVocab,
    phrases: mergedPhrases,
  };
}

export function importLanguagePack(
  rawOrText: string | unknown,
  coreVocabIds?: ReadonlySet<string>,
  corePhraseIds?: ReadonlySet<string>,
): {
  ok: boolean;
  validation: PackValidationResult;
  pack?: LanguagePackV1 | undefined;
} {
  const validation =
    typeof rawOrText === "string"
      ? parseLanguagePackJson(rawOrText, coreVocabIds, corePhraseIds)
      : validateLanguagePack(rawOrText, coreVocabIds, corePhraseIds);

  if (!validation.valid || !validation.pack) {
    return { ok: false, validation };
  }

  installPackInMemory(validation.pack, { persistAsCustom: true });
  return { ok: true, validation, pack: validation.pack };
}

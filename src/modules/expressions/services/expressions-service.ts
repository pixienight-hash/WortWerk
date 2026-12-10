// Independent Expressions & Idioms domain service.
// Non-destructively shares the underlying `wortwerk-sentences-list` and `wortwerk-sentences-meta` storage
// so user data is 100% preserved across both Sätze and Ausdrücke modules without cross-module coupling.

import SENTENCES_CORE from "@/data/core/sentences-core.json";
import { getUiString, sentencePrimaryMeaning } from "@/core/i18n";
import {
  getLoadedLanguagePack,
  preloadAllBuiltinPacks,
  batchUpsertPhraseTranslationsInOverlay,
  extractPhraseTranslationsByLang,
} from "@/core/language-engine";
import {
  DEFAULT_SENTENCE_META,
  PHRASES_MULTILINGUAL_MIGRATED_KEY,
  SENTENCE_CEFR_LEVELS,
  SENTENCE_DAY_MS,
  SENTENCES_STORAGE_KEY,
  isExpressionEntry,
  isExpressionType,
  migrateStoredPhrasesToMultilingual,
  phraseHasInlineTranslations,
  readPhraseStorageItem,
  readStoredPhraseMeta,
  stripPhraseTranslations,
  writePhraseStorageItem,
  writeStoredPhraseList,
  writeStoredPhraseMeta,
  type ExpressionType,
  type SentenceAnswerVerdict,
  type SentenceCefr,
  type SentenceEntry,
  type SentenceEvidence,
  type SentenceExerciseMode,
  type SentenceMasteryStatus,
  type SentenceMeta,
} from "@/core/storage/phrase-store";
import {
  EXPRESSION_TYPES,
  type ExpressionEvalResult,
  type ExpressionPracticeMode,
  type ExpressionPracticeQuestion,
  type ExpressionStatsSummary,
} from "../model/types";

const ACTIVE_MODES = new Set<SentenceExerciseMode>(["erinnern", "lueckentext", "schreiben"]);

export function expressionDateStr(ts: number = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function expressionIdentityKey(text: string): string {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!?…]+$/g, "")
    .trim();
}

export function filterExpressions(entries: readonly SentenceEntry[]): SentenceEntry[] {
  return entries.filter((entry) => isExpressionEntry(entry));
}

function normalizeCefr(val: unknown): SentenceCefr {
  const up = String(val || "B1")
    .trim()
    .toUpperCase();
  return (SENTENCE_CEFR_LEVELS as readonly string[]).includes(up) ? (up as SentenceCefr) : "B1";
}

function normalizeExpressionType(val: unknown): ExpressionType {
  const raw = String(val || "").trim();
  if (isExpressionType(raw)) return raw;
  return "everyday_expression";
}

export function generateNextExpressionId(allEntries: readonly SentenceEntry[]): string {
  let maxNum = 0;
  for (const e of allEntries) {
    const match = /^S(\d+)$/i.exec(e.id || "");
    if (match && match[1]) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `S${String(maxNum + 1).padStart(4, "0")}`;
}

export function normalizeExpressionEntry(
  raw: Record<string, unknown>,
  fallbackId: string,
): SentenceEntry {
  const meaningObj =
    raw["meaning"] && typeof raw["meaning"] === "object"
      ? (raw["meaning"] as Record<string, unknown>)
      : {};
  const learningObj =
    raw["learning"] && typeof raw["learning"] === "object"
      ? (raw["learning"] as Record<string, unknown>)
      : {};
  const rawExamples = Array.isArray(raw["examples"]) ? raw["examples"] : [];
  const examples = rawExamples
    .filter((ex): ex is Record<string, unknown> => Boolean(ex && typeof ex === "object"))
    .map((ex) => {
      const de = String(ex["de"] || "").trim();
      const out: SentenceEntry["examples"][number] = { de };
      for (const [k, v] of Object.entries(ex)) {
        if (k === "de" || typeof v !== "string") continue;
        const trimmed = v.trim();
        if (trimmed) out[k] = trimmed;
      }
      return out;
    })
    .filter((ex) => ex.de.length > 0);

  const rawEvidence = Array.isArray(raw["evidence"]) ? (raw["evidence"] as SentenceEvidence[]) : [];

  const toStringList = (v: unknown): string[] =>
    Array.isArray(v)
      ? v.map((item) => String(item || "").trim()).filter(Boolean)
      : [];

  const rawType = String(raw["type"] || "").trim();
  const preservedType = isExpressionType(rawType)
    ? rawType
    : rawType === "sentence" ||
        rawType === "sentence_pattern" ||
        rawType === "polite_request" ||
        rawType === "polite_question"
      ? rawType
      : normalizeExpressionType(rawType);

  const usageEn = typeof raw["usageEn"] === "string" ? raw["usageEn"].trim() : undefined;
  const memoryHookEn =
    typeof raw["memoryHookEn"] === "string" ? raw["memoryHookEn"].trim() : undefined;

  const meaning: SentenceEntry["meaning"] = {
    el: String(meaningObj["el"] || "").trim(),
    en: String(meaningObj["en"] || "").trim(),
  };
  for (const [k, v] of Object.entries(meaningObj)) {
    if (k === "el" || k === "en") continue;
    if (typeof v === "string" && v.trim()) meaning[k] = v.trim();
  }
  const rawTranslations = raw["translations"];
  const translations =
    rawTranslations && typeof rawTranslations === "object" && !Array.isArray(rawTranslations)
      ? (rawTranslations as SentenceEntry["translations"])
      : undefined;

  return {
    id: typeof raw["id"] === "string" && raw["id"].trim() ? raw["id"].trim() : fallbackId,
    sentence: String(raw["sentence"] || "").trim(),
    type: preservedType,
    cefr: normalizeCefr(raw["cefr"]),
    meaning,
    usage: String(raw["usage"] || "").trim(),
    ...(usageEn ? { usageEn } : {}),
    context: String(raw["context"] || "").trim(),
    grammar: String(raw["grammar"] || "").trim(),
    structure: String(raw["structure"] || "").trim(),
    examples,
    alternatives: toStringList(raw["alternatives"]),
    synonyms: toStringList(raw["synonyms"]),
    memoryHook: String(raw["memoryHook"] || "").trim(),
    ...(memoryHookEn ? { memoryHookEn } : {}),
    tags: toStringList(raw["tags"]),
    ...(translations ? { translations } : {}),
    learning: {
      status:
        (learningObj["status"] as SentenceMasteryStatus) || "new",
      timesSeen: Number(learningObj["timesSeen"] || 0),
      timesCorrect: Number(learningObj["timesCorrect"] || 0),
      confidence: Number(learningObj["confidence"] || 0),
      nextReview:
        typeof learningObj["nextReview"] === "number" ? learningObj["nextReview"] : null,
      lastReviewed:
        typeof learningObj["lastReviewed"] === "number" ? learningObj["lastReviewed"] : null,
    },
    evidence: rawEvidence,
    dateAdded:
      typeof raw["dateAdded"] === "string" && raw["dateAdded"].trim()
        ? raw["dateAdded"].trim()
        : expressionDateStr(),
  };
}

export function loadExpressionStore(): { allEntries: SentenceEntry[]; meta: SentenceMeta } {
  const meta = readStoredPhraseMeta();
  const seedRaw = SENTENCES_CORE as unknown as Record<string, unknown>[];
  const rawList = readPhraseStorageItem(SENTENCES_STORAGE_KEY);
  const deletedSet = new Set(meta.deletedKeys.map((k) => expressionIdentityKey(k)));

  let entries: SentenceEntry[] = [];
  if (rawList) {
    try {
      const parsed = JSON.parse(rawList) as Record<string, unknown>[];
      if (Array.isArray(parsed)) {
        entries = parsed.map((item, idx) =>
          normalizeExpressionEntry(item, `S${String(idx + 1).padStart(4, "0")}`),
        );
      }
    } catch {
      entries = [];
    }
  }

  if (entries.length === 0) {
    entries = seedRaw
      .map((item, idx) =>
        stripPhraseTranslations(normalizeExpressionEntry(item, `S${String(idx + 1).padStart(4, "0")}`)),
      )
      .filter((e) => !deletedSet.has(expressionIdentityKey(e.sentence)));
    writeStoredPhraseList(entries);
    writePhraseStorageItem(PHRASES_MULTILINGUAL_MIGRATED_KEY, "1");
    return { allEntries: entries, meta };
  }

  // Ensure any missing core entries (not deleted) are merged without touching existing progress
  const existingKeys = new Set(entries.map((e) => expressionIdentityKey(e.sentence)));
  let appended = false;
  for (let i = 0; i < seedRaw.length; i++) {
    const norm = stripPhraseTranslations(
      normalizeExpressionEntry(seedRaw[i]!, `S${String(i + 1).padStart(4, "0")}`),
    );
    const key = expressionIdentityKey(norm.sentence);
    if (!key || existingKeys.has(key) || deletedSet.has(key)) continue;
    const id = entries.some((e) => e.id === norm.id) ? generateNextExpressionId(entries) : norm.id;
    entries.push({ ...norm, id });
    existingKeys.add(key);
    appended = true;
  }
  if (appended) {
    writeStoredPhraseList(entries);
  }
  return { allEntries: entries, meta };
}

export async function migratePhraseStoreOnceIfNeeded(
  currentEntries: readonly SentenceEntry[],
): Promise<{ entries: SentenceEntry[]; changed: boolean }> {
  const alreadyFlagged = readPhraseStorageItem(PHRASES_MULTILINGUAL_MIGRATED_KEY) === "1";
  const hasInline = currentEntries.some((e) => phraseHasInlineTranslations(e));
  if (alreadyFlagged && !hasInline) {
    return { entries: [...currentEntries], changed: false };
  }

  await preloadAllBuiltinPacks();
  const seedRaw = SENTENCES_CORE as unknown as Array<{ id?: string }>;
  const packsByLang = {
    el: getLoadedLanguagePack("el"),
    en: getLoadedLanguagePack("en"),
  };
  const migrated = migrateStoredPhrasesToMultilingual([...currentEntries], seedRaw, packsByLang);
  if (Object.keys(migrated.overlayUpdates).length > 0) {
    batchUpsertPhraseTranslationsInOverlay(migrated.overlayUpdates);
  }
  if (migrated.changed) {
    writeStoredPhraseList(migrated.phrases);
  }
  writePhraseStorageItem(PHRASES_MULTILINGUAL_MIGRATED_KEY, "1");
  return { entries: migrated.phrases, changed: migrated.changed };
}

export function extractAndOverlayCustomPhraseTranslations(entries: readonly SentenceEntry[]): void {
  const coreIds = new Set(
    (SENTENCES_CORE as unknown as Array<{ id?: string }>).map((p) => String(p.id || "")).filter(Boolean),
  );
  const overlayUpdates: Record<string, Record<string, ReturnType<typeof extractPhraseTranslationsByLang>[string]>> = {};
  for (const entry of entries) {
    const id = String(entry.id || "");
    if (!id) continue;
    const extracted = extractPhraseTranslationsByLang(entry);
    for (const [lang, payload] of Object.entries(extracted)) {
      const packEntry = coreIds.has(id) ? getLoadedLanguagePack(lang)?.phrases?.[id] : undefined;
      if (packEntry && JSON.stringify(packEntry) === JSON.stringify(payload)) continue;
      overlayUpdates[lang] = overlayUpdates[lang] || {};
      overlayUpdates[lang]![id] = payload;
    }
  }
  if (Object.keys(overlayUpdates).length > 0) {
    batchUpsertPhraseTranslationsInOverlay(overlayUpdates);
  }
}

export function saveExpressionStore(
  allEntries: readonly SentenceEntry[],
  meta?: SentenceMeta,
): void {
  writeStoredPhraseList(allEntries);
  if (meta) {
    writeStoredPhraseMeta(meta);
  }
}

export function computeExpressionMasteryStatus(entry: SentenceEntry): {
  status: SentenceMasteryStatus;
  activeSuccesses: number;
  writtenRecalls: number;
  activeModesCount: number;
  delayedSteps: number;
} {
  const sorted = [...(entry.evidence || [])].sort((a, b) => a.timestamp - b.timestamp);
  const activeExact = sorted.filter(
    (e) => ACTIVE_MODES.has(e.mode) && e.exact && !e.hintUsed,
  );
  const activeSuccesses = activeExact.length;
  const writtenRecalls = activeExact.filter((e) => e.mode === "schreiben").length;
  const activeModesCount = new Set(activeExact.map((e) => e.mode)).size;
  const uniqueDays = Array.from(new Set(activeExact.map((e) => expressionDateStr(e.timestamp)))).sort();

  let delayedSteps = 0;
  let masteryTs: number | null = null;
  if (uniqueDays.length >= 2) {
    const firstByDay = uniqueDays.map(
      (d) => activeExact.find((e) => expressionDateStr(e.timestamp) === d)!,
    );
    let lastTs = firstByDay[0]!.timestamp;
    for (let i = 1; i < firstByDay.length; i++) {
      const gapDays = (firstByDay[i]!.timestamp - lastTs) / SENTENCE_DAY_MS;
      if (delayedSteps === 0 && gapDays >= 1 && gapDays <= 7) {
        delayedSteps = 1;
        lastTs = firstByDay[i]!.timestamp;
      } else if (delayedSteps === 1 && gapDays >= 3 && gapDays <= 14) {
        delayedSteps = 2;
        masteryTs = firstByDay[i]!.timestamp;
        break;
      }
    }
  }

  const latestActiveFailure = sorted
    .filter((e) => ACTIVE_MODES.has(e.mode) && !e.correct)
    .slice(-1)[0];
  const latestActiveSuccess = activeExact.slice(-1)[0];
  const noRecentFailure =
    !latestActiveFailure ||
    Boolean(latestActiveSuccess && latestActiveSuccess.timestamp > latestActiveFailure.timestamp);

  const isMastered =
    activeSuccesses >= 3 &&
    writtenRecalls >= 1 &&
    activeModesCount >= 2 &&
    delayedSteps >= 2 &&
    noRecentFailure;

  if (isMastered && masteryTs !== null) {
    const hasRetention = activeExact.some(
      (e) => e.timestamp - masteryTs! >= 14 * SENTENCE_DAY_MS,
    );
    return {
      status: hasRetention ? "retained" : "mastered",
      activeSuccesses,
      writtenRecalls,
      activeModesCount,
      delayedSteps,
    };
  }

  if (activeSuccesses >= 2 && (activeModesCount >= 2 || uniqueDays.length >= 2)) {
    return { status: "consolidating", activeSuccesses, writtenRecalls, activeModesCount, delayedSteps };
  }

  if (sorted.length > 0 || entry.learning.timesSeen > 0) {
    return { status: "learning", activeSuccesses, writtenRecalls, activeModesCount, delayedSteps };
  }

  return { status: "new", activeSuccesses, writtenRecalls, activeModesCount, delayedSteps };
}

export function isExpressionDue(entry: SentenceEntry, nowTs: number = Date.now()): boolean {
  const { status } = computeExpressionMasteryStatus(entry);
  if (status === "new") return true;
  if (entry.learning.nextReview == null) return true;
  return entry.learning.nextReview <= nowTs;
}

export function sortExpressionsByPriority(
  entries: readonly SentenceEntry[],
  nowTs: number = Date.now(),
): SentenceEntry[] {
  const rank = (e: SentenceEntry): number => {
    const st = computeExpressionMasteryStatus(e).status;
    const due = isExpressionDue(e, nowTs);
    if (due && (st === "learning" || st === "consolidating")) return 0;
    if (st === "new") return 1;
    if (due) return 2;
    if (st === "learning") return 3;
    if (st === "consolidating") return 4;
    if (st === "mastered") return 5;
    return 6;
  };
  return [...entries].sort((a, b) => rank(a) - rank(b));
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n]!;
}

function normalizeForCompare(text: string): string {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/[„“"‚‘'.,!?;:()–—-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function evaluateExpressionAnswer(
  userInput: string,
  expected: string,
  alternatives: readonly string[] = [],
  lang: string = "el",
): ExpressionEvalResult {
  const actualNorm = normalizeForCompare(userInput);
  if (!actualNorm) {
    return {
      verdict: "wrong",
      correct: false,
      exact: false,
      feedback: getUiString(
        "exprEval.empty",
        lang,
        undefined,
        lang === "el" ? "Κενή απάντηση." : "Empty answer.",
      ),
    };
  }
  const candidates = [expected, ...alternatives].filter(Boolean);
  for (const cand of candidates) {
    const expNorm = normalizeForCompare(cand);
    if (actualNorm === expNorm) {
      return {
        verdict: "exact",
        correct: true,
        exact: true,
        feedback: getUiString(
          "exprEval.exact",
          lang,
          undefined,
          lang === "el" ? "Ακριβώς σωστό!" : "Exactly right!",
        ),
      };
    }
  }
  const primaryNorm = normalizeForCompare(expected);
  const dist = levenshtein(actualNorm, primaryNorm);
  const maxTypos = primaryNorm.length >= 16 ? 2 : 1;
  if (dist <= maxTypos) {
    return {
      verdict: "typo",
      correct: true,
      exact: false,
      feedback: getUiString(
        "exprEval.typo",
        lang,
        undefined,
        lang === "el"
          ? "Σχεδόν σωστό — μικρό ορθογραφικό λάθος."
          : "Almost right — minor spelling typo.",
      ),
    };
  }
  return {
    verdict: "wrong",
    correct: false,
    exact: false,
    feedback: getUiString(
      "exprEval.wrong",
      lang,
      undefined,
      lang === "el"
        ? "Λανθασμένη απάντηση — δες τη σωστή γερμανική έκφραση παρακάτω."
        : "Incorrect — compare with the German expression below.",
    ),
  };
}

export function applyExpressionAnswer(
  entry: SentenceEntry,
  payload: {
    mode: SentenceExerciseMode;
    verdict: SentenceAnswerVerdict;
    hintUsed: boolean;
    promptKey: string;
    timestamp?: number;
  },
): SentenceEntry {
  const ts = payload.timestamp ?? Date.now();
  const correct = payload.verdict !== "wrong";
  const exact = payload.verdict === "exact";
  const evidenceItem: SentenceEvidence = {
    id: `ev_${ts}_${Math.random().toString(36).slice(2, 7)}`,
    mode: payload.mode,
    timestamp: ts,
    correct,
    exact,
    verdict: payload.verdict,
    hintUsed: payload.hintUsed,
    promptKey: payload.promptKey,
  };
  const nextEvidence = [...(entry.evidence || []), evidenceItem];
  const isFlashcard = payload.mode === "flashcard";
  const timesSeen = entry.learning.timesSeen + 1;
  const timesCorrect = entry.learning.timesCorrect + (correct && !isFlashcard ? 1 : 0);
  const nextConf = isFlashcard
    ? entry.learning.confidence
    : correct
      ? Math.min(5, entry.learning.confidence + (exact && !payload.hintUsed ? 1 : 0))
      : Math.max(0, entry.learning.confidence - 1);

  const intervalDays = !correct ? 1 : [1, 2, 4, 7, 14, 21][nextConf] ?? 1;
  const candidate: SentenceEntry = {
    ...entry,
    evidence: nextEvidence,
    learning: {
      ...entry.learning,
      timesSeen,
      timesCorrect,
      confidence: nextConf,
      lastReviewed: ts,
      nextReview: ts + intervalDays * SENTENCE_DAY_MS,
    },
  };
  const status = computeExpressionMasteryStatus(candidate).status;
  return {
    ...candidate,
    learning: {
      ...candidate.learning,
      status,
    },
  };
}

export function updateExpressionMeta(
  meta: SentenceMeta,
  entryId: string,
  correct: boolean,
  mode: SentenceExerciseMode,
  nowTs: number = Date.now(),
): SentenceMeta {
  if (mode === "flashcard") return meta;
  const today = expressionDateStr(nowTs);
  const prevLog = meta.dailyLog[today] || { attempts: 0, correct: 0, uniqueIds: [] };
  const uniqueIds = prevLog.uniqueIds.includes(entryId)
    ? prevLog.uniqueIds
    : [...prevLog.uniqueIds, entryId];

  const yesterday = expressionDateStr(nowTs - SENTENCE_DAY_MS);
  const streak =
    meta.lastDate === today
      ? Math.max(1, meta.streak)
      : meta.lastDate === yesterday
        ? meta.streak + 1
        : 1;

  return {
    ...meta,
    streak,
    lastDate: today,
    dailyLog: {
      ...meta.dailyLog,
      [today]: {
        attempts: prevLog.attempts + 1,
        correct: prevLog.correct + (correct ? 1 : 0),
        uniqueIds,
      },
    },
  };
}

export function buildExpressionSession(
  expressions: readonly SentenceEntry[],
  mode: ExpressionPracticeMode | "guided",
  lang: string = "el",
  limit = 10,
): ExpressionPracticeQuestion[] {
  const ordered = sortExpressionsByPriority(expressions).slice(0, limit);
  const modes: ExpressionPracticeMode[] = ["bedeutung", "situation", "erinnern", "schreiben"];

  return ordered.map((entry, idx) => {
    const chosenMode: ExpressionPracticeMode =
      mode === "guided" ? modes[idx % modes.length]! : mode;

    if (chosenMode === "bedeutung" || chosenMode === "situation") {
      const distractors = expressions
        .filter((other) => other.id !== entry.id)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
      const optionLabel = (item: SentenceEntry) =>
        chosenMode === "bedeutung" ? sentencePrimaryMeaning(item, lang) : item.sentence;

      const options = [
        { id: entry.id, label: optionLabel(entry), isCorrect: true },
        ...distractors.map((d) => ({ id: d.id, label: optionLabel(d), isCorrect: false })),
      ].sort(() => Math.random() - 0.5);

      return {
        key: `${entry.id}::expr::${chosenMode}`,
        mode: chosenMode,
        entry,
        options,
      };
    }

    return {
      key: `${entry.id}::expr::${chosenMode}`,
      mode: chosenMode,
      entry,
    };
  });
}

export function parseExpressionJsonInput(
  rawText: string,
  lang: string = "el",
): { ok: true; items: Record<string, unknown>[] } | { ok: false; error: string } {
  const isEn = lang !== "el";
  const trimmed = rawText.trim().replace(/^\uFEFF/, "");
  if (!trimmed) {
    return {
      ok: false,
      error: isEn ? "Paste valid JSON first." : "Επικόλλησε πρώτα έγκυρο JSON.",
    };
  }
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    const rawItems = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object"
        ? [parsed]
        : [];
    const valid = rawItems
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
      .filter((x) => typeof x["sentence"] === "string" && x["sentence"].trim().length > 0)
      .map((x) => ({
        ...x,
        type: normalizeExpressionType(x["type"]),
      }));
    if (valid.length === 0) {
      return {
        ok: false,
        error: isEn
          ? 'No valid expressions found (each item needs a "sentence" field).'
          : 'Δεν βρέθηκαν έγκυρες εκφράσεις (κάθε εγγραφή χρειάζεται πεδίο "sentence").',
      };
    }
    return { ok: true, items: valid };
  } catch {
    return {
      ok: false,
      error: isEn
        ? "Invalid JSON syntax. Check brackets and quotes."
        : "Μη έγκυρη σύνταξη JSON. Έλεγξε αγκύλες και εισαγωγικά.",
    };
  }
}

export function addOrUpdateExpressionsNonDestructive(
  allEntries: readonly SentenceEntry[],
  incomingRaw: readonly Record<string, unknown>[],
): { nextAll: SentenceEntry[]; added: number; skipped: number } {
  const nextAll = [...allEntries];
  const existingKeys = new Set(nextAll.map((e) => expressionIdentityKey(e.sentence)));
  let added = 0;
  let skipped = 0;

  for (const raw of incomingRaw) {
    const candidate = normalizeExpressionEntry(
      { ...raw, type: normalizeExpressionType(raw["type"]) },
      generateNextExpressionId(nextAll),
    );
    const key = expressionIdentityKey(candidate.sentence);
    if (!key || existingKeys.has(key)) {
      skipped++;
      continue;
    }
    extractAndOverlayCustomPhraseTranslations([candidate]);
    nextAll.push(stripPhraseTranslations(candidate));
    existingKeys.add(key);
    added++;
  }
  return { nextAll, added, skipped };
}

export function computeExpressionStats(
  expressions: readonly SentenceEntry[],
  nowTs: number = Date.now(),
): ExpressionStatsSummary {
  const byStatus: Record<SentenceMasteryStatus, number> = {
    new: 0,
    learning: 0,
    consolidating: 0,
    mastered: 0,
    retained: 0,
  };
  const byCefr: Record<SentenceCefr, { total: number; mastered: number }> = {
    A1: { total: 0, mastered: 0 },
    A2: { total: 0, mastered: 0 },
    B1: { total: 0, mastered: 0 },
    B2: { total: 0, mastered: 0 },
    C1: { total: 0, mastered: 0 },
    C2: { total: 0, mastered: 0 },
  };
  const byType: Record<ExpressionType, number> = {
    everyday_expression: 0,
    idiom: 0,
    fixed_expression: 0,
    professional_expression: 0,
  };

  let reviewedCount = 0;
  let dueCount = 0;
  let totalAttempts = 0;
  let totalCorrect = 0;

  for (const entry of expressions) {
    const report = computeExpressionMasteryStatus(entry);
    byStatus[report.status]++;
    byCefr[entry.cefr].total++;
    if (report.status === "mastered" || report.status === "retained") {
      byCefr[entry.cefr].mastered++;
    }
    if (isExpressionType(entry.type)) {
      byType[entry.type]++;
    }
    const scored = (entry.evidence || []).filter((e) => e.mode !== "flashcard");
    if (scored.length > 0 || entry.learning.timesSeen > 0) reviewedCount++;
    if (isExpressionDue(entry, nowTs)) dueCount++;
    totalAttempts += scored.length;
    totalCorrect += scored.filter((e) => e.correct).length;
  }

  return {
    total: expressions.length,
    byStatus,
    reviewedCount,
    dueCount,
    totalAttempts,
    totalCorrect,
    successRate: totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : null,
    byCefr,
    byType,
  };
}

export { DEFAULT_SENTENCE_META, EXPRESSION_TYPES };

import { type Word } from "@/core/types";
import { normalizedWord } from "@/core/utils";
import {
  ACQUIRED_STATUS,
  FLASHCARD_RATING_CODES,
  PREVIOUSLY_KNOWN_STATUS,
  PREVIOUSLY_KNOWN_DEMOTE_THRESHOLD,
  type FlashcardRatingCode,
} from "@/modules/mastery-engine/model/constants";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function canonicalContextKey(word: Word, e: any): string {
  const raw = String(e?.context || e?.prompt || "");
  if (raw.includes("______") && word?.exercise?.answer) {
    return normalizedWord(raw.replace("______", String(word.exercise.answer)));
  }
  return normalizedWord(raw);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isActiveRecallSuccess(word: Word, e: any): boolean {
  return !!(
    e &&
    e.category === "recall/production" &&
    e.correct === true &&
    e.exact === true &&
    !e.hintUsed &&
    !e.neutral &&
    e.status !== "synonym" &&
    e.verified !== false &&
    (!word?.article || e.articleCorrect === true)
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isRecognitionSuccess(e: any): boolean {
  return !!(
    e &&
    e.category === "recognition" &&
    e.correct === true &&
    !e.hintUsed &&
    !e.neutral &&
    e.status !== "synonym"
  );
}

export function normalizeFlashcardRating(raw: unknown): FlashcardRatingCode | null {
  if (typeof raw !== "string") return null;
  const norm = raw.trim().toLowerCase();
  if (norm === "dont_know" || norm === "nochmal") return FLASHCARD_RATING_CODES.DONT_KNOW;
  if (norm === "moderate") return FLASHCARD_RATING_CODES.MODERATE;
  if (norm === "well" || norm === "gut") return FLASHCARD_RATING_CODES.WELL;
  if (norm === "perfect" || norm === "super") return FLASHCARD_RATING_CODES.PERFECT;
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function isValidFlashcardExposure(e: any): boolean {
  return !!(
    e &&
    (e.mode === "flashcard" || e.category === "exposure") &&
    !e.neutral &&
    e.status !== "synonym"
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isFlashcardDontKnow(e: any): boolean {
  return (
    isValidFlashcardExposure(e) &&
    normalizeFlashcardRating(e.selfRating) === FLASHCARD_RATING_CODES.DONT_KNOW
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isFlashcardModerate(e: any): boolean {
  return (
    isValidFlashcardExposure(e) &&
    normalizeFlashcardRating(e.selfRating) === FLASHCARD_RATING_CODES.MODERATE
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isFlashcardWell(e: any): boolean {
  return (
    isValidFlashcardExposure(e) &&
    normalizeFlashcardRating(e.selfRating) === FLASHCARD_RATING_CODES.WELL
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isFlashcardPerfect(e: any): boolean {
  return (
    isValidFlashcardExposure(e) &&
    normalizeFlashcardRating(e.selfRating) === FLASHCARD_RATING_CODES.PERFECT
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isFlashcardSuccess(e: any): boolean {
  return isFlashcardWell(e) || isFlashcardPerfect(e);
}

export function makeEvidence(word: Word, correct: boolean, opts: Word) {
  const mode = opts.mode || "unknown";
  const timestamp = opts.timestamp ?? Date.now();
  const isNeutral = !!(opts.neutral || opts.status === "synonym");
  const category = isNeutral
    ? "unscored"
    : mode === "flashcard"
      ? "exposure"
      : mode === "mc"
        ? "recognition"
        : ["recall", "fill", "context", "production"].includes(mode)
          ? "recall/production"
          : "unscored";
  const rawPrompt = typeof opts.prompt === "string" ? opts.prompt.trim() : "";
  const rawContext = typeof opts.context === "string" ? opts.context.trim() : "";
  const resolvedPrompt = rawPrompt || rawContext || String(word.word || "").trim();
  const resolvedContext = rawContext || resolvedPrompt;
  const rawContextId = typeof opts.contextId === "string" ? opts.contextId.trim() : "";
  const resolvedContextId =
    rawContextId && rawContextId !== "undefined" && rawContextId !== "null"
      ? rawContextId
      : `${mode}:${resolvedPrompt}`;
  const stableWordId = word?.id != null && String(word.id).trim() !== "" ? String(word.id).trim() : "";
  const resolvedId =
    opts.id != null && String(opts.id).trim() !== ""
      ? String(opts.id).trim()
      : `${stableWordId || "w"}-${timestamp}-${Math.random().toString(36).slice(2)}`;
  const evidenceEntry: Record<string, unknown> = {
    id: resolvedId,
    wordId: stableWordId,
    timestamp,
    mode,
    contextId: resolvedContextId,
    context: resolvedContext,
    prompt: resolvedPrompt,
    answer: opts.answer ?? "",
    correct: mode === "flashcard" || isNeutral ? null : correct,
    exact: isNeutral ? false : !!opts.exact,
    near: opts.status === "near",
    neutral: isNeutral,
    status: opts.status || "",
    hintUsed: !!opts.hintUsed,
    articleCorrect: opts.articleCorrect ?? !word.article,
    responseTime: opts.responseTime ?? null,
    sessionId: opts.sessionId || "",
    category,
    selfRating: mode === "flashcard" ? opts.selfRating || (correct ? "Gut" : "Nochmal") : null,
    newContext: !!opts.newContext,
    verified: mode !== "production" || opts.verified === true,
  };
  if (typeof opts.reason === "string" && opts.reason.trim()) {
    evidenceEntry.reason = opts.reason.trim();
  }
  return evidenceEntry;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isNonNeutralEvidence(e: any): boolean {
  return !!(
    e &&
    typeof e === "object" &&
    e.category !== "unscored" &&
    !e.neutral &&
    e.status !== "synonym"
  );
}

/**
 * Deduplicates evidence entries by id (falling back to a structural key when id is absent)
 * while preserving every distinct attempt and ordering chronologically.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function dedupeEvidenceList(...lists: any[][]): any[] {
  const seen = new Set<string>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any[] = [];
  for (const arr of lists) {
    if (!Array.isArray(arr)) continue;
    for (const entry of arr) {
      if (!entry || typeof entry !== "object") continue;
      const key =
        entry.id != null && String(entry.id).trim() !== ""
          ? `id:${String(entry.id).trim()}`
          : `sig:${entry.timestamp ?? ""}|${entry.mode ?? ""}|${entry.contextId ?? ""}|${entry.answer ?? ""}|${entry.sessionId ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(entry);
    }
  }
  return out.sort((a, b) => (Number(a?.timestamp) || 0) - (Number(b?.timestamp) || 0));
}

export function isPreviouslyKnown(word: Word): boolean {
  return word?.status === PREVIOUSLY_KNOWN_STATUS;
}

export function isAcquired(word: Word): boolean {
  return word?.status === ACQUIRED_STATUS;
}

export function isKnownOrAcquired(word: Word): boolean {
  return isPreviouslyKnown(word) || isAcquired(word);
}

/**
 * Marks a word as Acquired (already known/assimilated outside WortWerk)
 * WITHOUT altering its evidence ledger or automatically granting Mastered.
 */
export function markWordAsAcquired(word: Word): Word {
  const next: Word = { ...word, status: ACQUIRED_STATUS };
  delete next.previouslyKnownMistakes;
  return next;
}

/**
 * Semantic alias for the "I already know this word" action: registers the word as Acquired
 * (never Mastered) while preserving all existing history and evidence untouched.
 */
export function markAlreadyKnownAsAcquired(word: Word): Word {
  return markWordAsAcquired(word);
}

export function unmarkWordAsAcquired(word: Word): Word {
  if (!isAcquired(word)) return word;
  const next: Word = { ...word };
  delete next.status;
  return next;
}

export function toggleWordAcquired(word: Word): Word {
  return isAcquired(word) ? unmarkWordAsAcquired(word) : markWordAsAcquired(word);
}

export function applyAcquiredSelection(vocab: Word[], selectedIds: Iterable<string | number>): Word[] {
  const chosen = new Set(Array.from(selectedIds, (id) => String(id)));
  return (vocab || []).map((w) => {
    const wantAcquired = chosen.has(String(w.id));
    const currentlyAcquired = isAcquired(w);
    if (wantAcquired && !currentlyAcquired) return markWordAsAcquired(w);
    if (!wantAcquired && currentlyAcquired) return unmarkWordAsAcquired(w);
    return w;
  });
}

export function applyPreviouslyKnownSelection(
  vocab: Word[],
  selectedIds: Iterable<string | number>,
): Word[] {
  const chosen = new Set(Array.from(selectedIds, (id) => String(id)));
  return (vocab || []).map((w) => {
    const wantKnown = chosen.has(String(w.id));
    const currentlyKnown = isPreviouslyKnown(w);
    if (wantKnown && !currentlyKnown) {
      return { ...w, status: PREVIOUSLY_KNOWN_STATUS, previouslyKnownMistakes: 0 };
    }
    if (!wantKnown && currentlyKnown) {
      const next = { ...w };
      delete next.status;
      delete next.previouslyKnownMistakes;
      return next;
    }
    return w;
  });
}

export function updatePreviouslyKnownOnAnswer(
  word: Word,
  correct: boolean,
  opts?: {
    neutral?: boolean | undefined;
    status?: string | undefined;
    exact?: boolean | undefined;
    threshold?: number | undefined;
  },
): Word {
  if (!isPreviouslyKnown(word)) return word;
  if (opts?.neutral || opts?.status === "synonym") return word;
  const threshold = Math.max(1, opts?.threshold ?? PREVIOUSLY_KNOWN_DEMOTE_THRESHOLD);
  if (correct) {
    if (!word.previouslyKnownMistakes) return word;
    return { ...word, previouslyKnownMistakes: 0 };
  }
  const mistakes = (Number(word.previouslyKnownMistakes) || 0) + 1;
  if (mistakes >= threshold) {
    const next = { ...word };
    delete next.status;
    delete next.previouslyKnownMistakes;
    return next;
  }
  return { ...word, previouslyKnownMistakes: mistakes };
}

export type WordFamiliarityLevel = "unknown" | "recognized" | "perfect";

export function isRecognizedWord(word: Word): boolean {
  return !isKnownOrAcquired(word) && word?.familiarity === "recognized";
}

export function applyWordFamiliarity(
  vocab: Word[],
  wordId: string | number,
  level: WordFamiliarityLevel,
): Word[] {
  const targetId = String(wordId);
  return (vocab || []).map((w) => {
    if (String(w?.id) !== targetId) return w;
    if (level === "perfect") {
      const next: Word = {
        ...w,
        status: PREVIOUSLY_KNOWN_STATUS,
        previouslyKnownMistakes: 0,
      };
      delete next.familiarity;
      return next;
    }
    const next: Word = { ...w };
    if (next.status === PREVIOUSLY_KNOWN_STATUS || next.status === ACQUIRED_STATUS) {
      delete next.status;
      delete next.previouslyKnownMistakes;
    }
    if (level === "recognized") {
      next.familiarity = "recognized";
    } else {
      delete next.familiarity;
    }
    return next;
  });
}


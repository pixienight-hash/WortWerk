import {
  ALL_PRACTICE_GAMES,
  getUiString,
  normalizedWord,
  now,
  secureRandom,
  trueShuffle,
  wordPrimaryMeanings,
  wordSecondaryMeanings,
  wordSynonymOrAntonymText,
  wordUsage,
  type AppLang,
  type PracticeGame,
  type PracticeQuestion,
  type Word,
} from "@/core";
import {
  MASTERY_MIN_CONTEXTS,
  TODAY_WORD_PASS_TARGET,
  canonicalContextKey,
  getWordMasteryStage,
  hasPriorDayActiveSuccess,
  isActiveRecallSuccess,
  isFlashcardGutToday,
  isPreviouslyKnown,
  isSuperFastTrackedToday,
  mastery,
  masteryScheduleState,
  todayWordStatus,
} from "@/modules/mastery-engine";

export function hasFillExercise(word: Word): boolean {
  const ex = word?.exercise;
  return !!(ex && typeof ex.sentence === "string" && /_{3,}/.test(ex.sentence) && ex.answer);
}

const SEPARABLE_PREFIXES = [
  "zusammen", "wieder", "zurück", "weiter", "vorbei", "heraus", "herein", "hinaus", "hinein",
  "voraus", "dazu", "fest", "frei", "heim", "hoch", "klar", "teil", "nach", "über", "unter",
  "durch", "statt", "vor", "weg", "aus", "auf", "ein", "mit", "hin", "her", "los", "bei",
  "ab", "an", "um", "zu",
] as const;

function buildSingleBareMatchers(bare: string): RegExp[] {
  if (!bare) return [];
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pats: RegExp[] = [
    new RegExp(
      `(?<![A-Za-zÄÖÜäöüß])(${esc(bare)}(?:e|en|er|es|em|n|s|t|st|te|ten)?)(?![A-Za-zÄÖÜäöüß])`,
      "i",
    ),
  ];
  const lowerBare = bare.toLocaleLowerCase("de");
  if (!bare.includes(" ")) {
    if (lowerBare.endsWith("in") && bare.length > 4) {
      pats.push(
        new RegExp(`(?<![A-Za-zÄÖÜäöüß])(${esc(bare)}(?:nen)?)(?![A-Za-zÄÖÜäöüß])`, "i"),
      );
    }
    if (lowerBare.endsWith("en") && bare.length > 4) {
      const stem = bare.slice(0, -2);
      pats.push(
        new RegExp(
          `(?<![A-Za-zÄÖÜäöüß])((?:ge)?${esc(stem)}(?:e|st|est|t|et|en|te|ten|test|tet|ete|eten|etest|etet|end|ende|enden|endes|endem|er|es|em)?)(?![A-Za-zÄÖÜäöüß])`,
          "i",
        ),
      );
      for (const prefix of SEPARABLE_PREFIXES) {
        if (lowerBare.startsWith(prefix) && stem.length > prefix.length + 2) {
          const rest = stem.slice(prefix.length);
          pats.push(
            new RegExp(
              `(?<![A-Za-zÄÖÜäöüß])(${esc(prefix)}(?:ge${esc(rest)}(?:t|et|en|e|er|es|em)?|zu${esc(rest)}en))(?![A-Za-zÄÖÜäöüß])`,
              "i",
            ),
          );
          break;
        }
      }
    } else if (lowerBare.endsWith("n") && bare.length > 4) {
      const stem = bare.slice(0, -1);
      pats.push(
        new RegExp(
          `(?<![A-Za-zÄÖÜäöüß])((?:ge)?${esc(stem)}(?:e|st|t|n|te|ten|et|ete|eten)?)(?![A-Za-zÄÖÜäöüß])`,
          "i",
        ),
      );
      for (const prefix of SEPARABLE_PREFIXES) {
        if (lowerBare.startsWith(prefix) && stem.length > prefix.length + 2) {
          const rest = stem.slice(prefix.length);
          pats.push(
            new RegExp(
              `(?<![A-Za-zÄÖÜäöüß])(${esc(prefix)}(?:ge${esc(rest)}(?:t|et|en|n|e|er|es|em)?|zu${esc(rest)}n))(?![A-Za-zÄÖÜäöüß])`,
              "i",
            ),
          );
          break;
        }
      }
    }
  } else {
    // Multi-word verb/idiom complement fallback (e.g. "zur Verfügung stellen" -> "zur Verfügung",
    // "Beratung anbieten" -> "Beratung", "zu Hause fühlen" -> "zu Hause", "Heiratsantrag machen" -> "Heiratsantrag")
    const parts = bare.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1]!.toLocaleLowerCase("de");
      const isTrailingVerb =
        /(?:en|eln|ern|sein|tun)$/.test(last) &&
        parts.slice(0, -1).join(" ").length >= 4;
      if (isTrailingVerb) {
        const complement = parts.slice(0, -1).join(" ");
        pats.push(
          new RegExp(
            `(?<![A-Za-zÄÖÜäöüß])(${esc(complement)}(?:e|en|er|es|em|n|s)?)(?![A-Za-zÄÖÜäöüß])`,
            "i",
          ),
        );
      }
    }
  }
  return pats;
}

function buildContextMatchers(word: Word): RegExp[] {
  const raw = String(word?.word || "").trim();
  if (!raw) return [];
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripPrefixes = (s: string) =>
    s
      .trim()
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s*\+\s*(?:dat|akk|gen|nom)\.?(?=\s|$|[.,;)])/gi, "")
      .replace(/^(?:der\/die|die\/der|der|die|das)\s+/i, "")
      .replace(/^(?:jdn\.?\s*\/\s*sich|sich\s*\/\s*jdn\.?|sich|etwas|etw\.?|jdn\.?|jdm\.?)(?:\s+(?:etwas|etw\.?|jemanden|jemandem|jdn\.?|jdm\.?))?\s+/i, "")
      .trim()
      .replace(/[.,;:!?]+$/g, "")
      .trim()
      .replace(/\s+(?:auf|an|für|mit|nach|über|von|zu|gegen|bei|in|vor)$/i, "")
      .replace(/\s+/g, " ")
      .trim();
  const cleanedRaw = raw.replace(/\b(?:jdn\.?\s*\/\s*sich|sich\s*\/\s*jdn\.?)\s+/i, "");
  const variants = cleanedRaw.includes("/")
    ? cleanedRaw
        .replace(/^(?:der\/die|die\/der)\s+/i, "")
        .split("/")
        .map(stripPrefixes)
        .filter((v) => v.length >= 2)
    : [stripPrefixes(cleanedRaw)].filter(Boolean);

  const pats: RegExp[] = [];
  for (const v of variants) {
    pats.push(...buildSingleBareMatchers(v));
  }
  if (word?.plural && typeof word.plural === "string") {
    const pluralParts = word.plural
      .split("/")
      .map((part) => part.replace(/^(die|der|das)\s+/i, "").trim())
      .filter((pl) => pl.length >= 3 && !pl.startsWith("-") && !pl.includes(" "));
    for (const pl of pluralParts) {
      pats.push(
        new RegExp(`(?<![A-Za-zÄÖÜäöüß])(${esc(pl)}(?:n|s|en)?)(?![A-Za-zÄÖÜäöüß])`, "i"),
      );
    }
  }
  const exAns = typeof word?.exercise?.answer === "string" ? word.exercise.answer.trim() : "";
  if (
    exAns.length >= 6 &&
    !exAns.includes(" ") &&
    !/^(?:darin|daran|darauf|dafür|damit|davon|dazu|dabei)$/i.test(exAns)
  ) {
    pats.push(
      new RegExp(`(?<![A-Za-zÄÖÜäöüß])(${esc(exAns)})(?![A-Za-zÄÖÜäöüß])`, "i"),
    );
  }
  return pats;
}

export function findAllContextExamples(
  word: Word,
): { sentence: string; answer: string; context: string; key: string }[] {
  const pats = buildContextMatchers(word);
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const fillFullKey = hasFillExercise(word)
    ? normalizedWord(String(word.exercise.sentence).replace(/_{3,}/g, String(word.exercise.answer)))
    : "";
  const examples = Array.isArray(word?.examples) ? word.examples : [];
  const seenKeys = new Set<string>();
  const out: { sentence: string; answer: string; context: string; key: string }[] = [];

  for (const ex of examples) {
    const de = typeof ex?.de === "string" ? ex.de.trim() : "";
    if (!de) continue;
    const key = normalizedWord(de);
    if (!key || seenKeys.has(key) || (fillFullKey && key === fillFullKey)) continue;

    if (typeof ex?.target === "string" && ex.target.trim()) {
      const targetPat = new RegExp(
        `(?<![A-Za-zÄÖÜäöüß])(${esc(ex.target.trim())})(?![A-Za-zÄÖÜäöüß])`,
        "i",
      );
      const tMatch = de.match(targetPat);
      if (tMatch && tMatch[1]) {
        seenKeys.add(key);
        out.push({
          sentence: de.replace(targetPat, "______"),
          answer: tMatch[1],
          context: de,
          key,
        });
        continue;
      }
    }

    for (const pat of pats) {
      const match = de.match(pat);
      if (match && match[1]) {
        seenKeys.add(key);
        out.push({
          sentence: de.replace(pat, "______"),
          answer: match[1],
          context: de,
          key,
        });
        break;
      }
    }
  }
  return out;
}

export function findContextExample(
  word: Word,
): { sentence: string; answer: string; context: string; isNovel: boolean } | null {
  const candidates = findAllContextExamples(word);
  if (!candidates.length) return null;

  const evidenceList = Array.isArray(word?.evidence) ? word.evidence : [];
  const seenContexts = new Set<string>();
  const succeededContexts = new Set<string>();
  const lastSeenByKey = new Map<string, number>();

  for (const e of evidenceList) {
    const ck = canonicalContextKey(word, e);
    if (!ck) continue;
    seenContexts.add(ck);
    if (typeof e?.timestamp === "number" && Number.isFinite(e.timestamp)) {
      const prev = lastSeenByKey.get(ck) ?? -Infinity;
      if (e.timestamp > prev) lastSeenByKey.set(ck, e.timestamp);
    }
    if (isActiveRecallSuccess(word, e)) {
      succeededContexts.add(ck);
    }
  }

  const novelCandidate = candidates.find((c) => !seenContexts.has(c.key));
  if (novelCandidate) {
    return {
      sentence: novelCandidate.sentence,
      answer: novelCandidate.answer,
      context: novelCandidate.context,
      isNovel: true,
    };
  }

  const unsucceeded = candidates.find((c) => !succeededContexts.has(c.key));
  if (unsucceeded) {
    return {
      sentence: unsucceeded.sentence,
      answer: unsucceeded.answer,
      context: unsucceeded.context,
      isNovel: false,
    };
  }

  const oldest = [...candidates].sort(
    (a, b) => (lastSeenByKey.get(a.key) ?? 0) - (lastSeenByKey.get(b.key) ?? 0),
  )[0]!;
  return {
    sentence: oldest.sentence,
    answer: oldest.answer,
    context: oldest.context,
    isNovel: false,
  };
}

export function eligibleGamesForWord(
  word: Word,
  candidateGames: readonly PracticeGame[] = ALL_PRACTICE_GAMES,
): PracticeGame[] {
  const out: PracticeGame[] = [];
  for (const g of candidateGames) {
    if (g === "fill" && !hasFillExercise(word)) continue;
    if (g === "context" && !findContextExample(word)) continue;
    out.push(g);
  }
  return out.length ? out : ["recall"];
}

export function buildPracticeQuestion(word: Word, requestedGame: PracticeGame): PracticeQuestion {
  let t: PracticeGame = requestedGame;
  if (t === "fill" && !hasFillExercise(word)) {
    t = "recall";
  }
  if (t === "context") {
    const ctxEx = findContextExample(word);
    if (!ctxEx) return { word, type: "recall" };
    return {
      word: { ...word, exercise: { sentence: ctxEx.sentence, answer: ctxEx.answer } },
      type: "context",
      newContext: ctxEx.isNovel,
      context: ctxEx.context,
    };
  }
  return { word, type: t };
}

export function preferredActiveGameForWord(
  word: Word,
  allowedGames: readonly PracticeGame[] = ["recall", "fill", "context"],
): PracticeGame {
  const activeAllowed = allowedGames.filter((g) => g === "recall" || g === "fill" || g === "context");
  const canRecall = activeAllowed.includes("recall");
  const canFill = activeAllowed.includes("fill") && hasFillExercise(word);
  const ctxEx = activeAllowed.includes("context") ? findContextExample(word) : null;
  const canContext = ctxEx !== null;

  const m = mastery(word);
  if (!m.typed && canRecall) return "recall";
  if (!m.novel) {
    if (canFill) return "fill";
    if (canContext) return "context";
  }

  const evidenceList = Array.isArray(word?.evidence) ? word.evidence : [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const activeSuccesses = evidenceList.filter((e: any) => isActiveRecallSuccess(word, e));
  const activeSucceededKeys = new Set(
    activeSuccesses
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((e: any) => canonicalContextKey(word, e))
      .filter(Boolean),
  );
  if (canFill) {
    const fillKey = normalizedWord(
      String(word.exercise.sentence).replace(/_{3,}/g, String(word.exercise.answer)),
    );
    if (fillKey && !activeSucceededKeys.has(fillKey)) return "fill";
  }
  if (ctxEx?.isNovel) return "context";
  if (canContext && ctxEx) {
    const ctxKey = normalizedWord(ctxEx.context);
    if (ctxKey && !activeSucceededKeys.has(ctxKey)) return "context";
  }
  // When all active contexts have been passed at least once (e.g. Day +3 / Day +10 delayed checks),
  // rotate to a different active game from the last verified active success.
  const lastActiveMode = activeSuccesses
    .slice()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .sort((a: any, b: any) => (Number(a?.timestamp) || 0) - (Number(b?.timestamp) || 0))
    .at(-1)?.mode;
  const eligibleActive: PracticeGame[] = [
    ...(canRecall ? (["recall"] as const) : []),
    ...(canFill ? (["fill"] as const) : []),
    ...(canContext ? (["context"] as const) : []),
  ];
  const rotated = eligibleActive.find((g) => g !== lastActiveMode);
  if (rotated) return rotated;
  if (canRecall) return "recall";
  if (canContext) return "context";
  if (canFill) return "fill";
  return "recall";
}

export function selectRecallPrompt(
  word: Word,
  lang: AppLang = "el",
): { prompt: string; cueLabel: string | null } {
  const primaryList = wordPrimaryMeanings(word, lang);
  const secondaryList = wordSecondaryMeanings(word, lang);
  const primaryPrompt = primaryList.join(" · ");

  if (!primaryPrompt) {
    return { prompt: secondaryList.join(" · "), cueLabel: null };
  }

  const m = mastery(word);
  if (m.activeContexts >= MASTERY_MIN_CONTEXTS) {
    return { prompt: primaryPrompt, cueLabel: null };
  }

  const evidenceList = Array.isArray(word?.evidence) ? word.evidence : [];
  const activeSucceededKeys = new Set(
    evidenceList
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((e: any) => isActiveRecallSuccess(word, e))
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((e: any) => canonicalContextKey(word, e))
      .filter(Boolean),
  );

  if (!activeSucceededKeys.has(normalizedWord(primaryPrompt))) {
    return { prompt: primaryPrompt, cueLabel: null };
  }

  const targetCore = normalizedWord(
    String(word?.word || "").replace(/^(?:(?:der|die|das)\s+)+/i, ""),
  );
  const leaksAnswer = (text: string): boolean => {
    if (!targetCore || targetCore.length < 3) return false;
    return normalizedWord(text).includes(targetCore);
  };

  if (secondaryList.length) {
    const altPrompt = secondaryList.join(" · ");
    if (altPrompt && !activeSucceededKeys.has(normalizedWord(altPrompt)) && !leaksAnswer(altPrompt)) {
      return { prompt: altPrompt, cueLabel: lang === "en" ? "EL" : "EN" };
    }
  }

  if (primaryList.length > 1) {
    for (const single of primaryList.slice(1)) {
      if (single && !activeSucceededKeys.has(normalizedWord(single)) && !leaksAnswer(single)) {
        return {
          prompt: single,
          cueLabel: getUiString(
            "recall.altMeaning",
            lang,
            undefined,
            lang === "el" ? "Εναλλακτική σημασία" : "Alt meaning",
          ),
        };
      }
    }
  }

  const usageNote = wordUsage(word, lang);
  if (
    usageNote &&
    usageNote.length <= 140 &&
    !activeSucceededKeys.has(normalizedWord(usageNote)) &&
    !leaksAnswer(usageNote)
  ) {
    return {
      prompt: usageNote,
      cueLabel: getUiString("recall.usageCue", lang, undefined, lang === "el" ? "Χρήση" : "Usage cue"),
    };
  }

  const syns = Array.isArray(word?.synonyms)
    ? word.synonyms
        .map((s: string, idx: number) =>
          wordSynonymOrAntonymText(word, String(s || "").trim(), idx, "synonyms", lang),
        )
        .filter((s: string) => s && !leaksAnswer(s))
    : [];
  if (syns.length) {
    const synPrompt = `≈ ${syns.slice(0, 3).join(" · ")}`;
    if (!activeSucceededKeys.has(normalizedWord(synPrompt))) {
      return {
        prompt: synPrompt,
        cueLabel: getUiString(
          "recall.synonymCue",
          lang,
          undefined,
          lang === "el" ? "Συνώνυμο" : "Synonym cue",
        ),
      };
    }
  }

  return { prompt: primaryPrompt, cueLabel: null };
}

export function buildAllGamesQuestions(
  words: Word[],
  opts?: {
    games?: readonly PracticeGame[];
    rng?: () => number;
    shuffleOrder?: boolean;
    prioritizeMasteryWindows?: boolean;
    nowTs?: number;
  },
): PracticeQuestion[] {
  if (!words || !words.length) return [];
  const rng = opts?.rng ?? secureRandom;
  const nowTs = opts?.nowTs ?? Date.now();
  const candidateGames = opts?.games?.length ? [...opts.games] : [...ALL_PRACTICE_GAMES];
  const assigned: (PracticeGame | null)[] = words.map(() => null);
  const unassigned = new Set<number>(words.map((_, i) => i));

  if (opts?.prioritizeMasteryWindows) {
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!;
      if (isPreviouslyKnown(w)) continue;
      if (masteryScheduleState(w, nowTs).inWindow) {
        assigned[i] = preferredActiveGameForWord(w, candidateGames);
        unassigned.delete(i);
      }
    }
  }

  const constrained = trueShuffle(
    candidateGames.filter((g) => g === "context" || g === "fill"),
    rng,
  );
  const open = trueShuffle(
    candidateGames.filter((g) => g !== "context" && g !== "fill"),
    rng,
  );

  for (const game of [...constrained, ...open]) {
    if (assigned.includes(game)) continue;
    const eligibleIndices = [...unassigned].filter((idx) => {
      const w = words[idx];
      if (game === "fill") return hasFillExercise(w);
      if (game === "context") return findContextExample(w) !== null;
      return true;
    });
    if (!eligibleIndices.length) continue;
    const raw = rng();
    const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999999) : 0;
    const chosenIdx = eligibleIndices[Math.floor(clamped * eligibleIndices.length)]!;
    assigned[chosenIdx] = game;
    unassigned.delete(chosenIdx);
  }

  for (const idx of unassigned) {
    const eligible = eligibleGamesForWord(words[idx], candidateGames);
    const raw = rng();
    const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999999) : 0;
    assigned[idx] = eligible[Math.floor(clamped * eligible.length)]!;
  }

  const questions = words.map((w, i) => buildPracticeQuestion(w, assigned[i] ?? "recall"));
  return opts?.shuffleOrder === false ? questions : trueShuffle(questions, rng);
}

export const MASTERY_TEST_GAMES: readonly PracticeGame[] = ["recall", "fill", "context"];

export type ProgressiveTestStep = "flashcard" | "mc" | "schreiben";

/**
 * Determines the next progressive step for a word inside a TestSession,
 * strictly gated by the word's 6-stage mastery level:
 * - "new" -> "flashcard" (always starts as a learning card)
 * - "introduced" without well/perfect flashcard -> "flashcard"
 * - "introduced" with flashcard done -> "mc"
 * - "recognition" / "recall" / "production" / "mastered" / weakened -> "schreiben"
 */
export function nextTestStepForWord(word: Word): ProgressiveTestStep {
  const m = mastery(word);
  const stage = getWordMasteryStage(word);
  if (stage === "new") return "flashcard";
  if (m.mastered || m.triad.weakened || m.triad.typed) return "schreiben";
  if (stage === "introduced" && !m.triad.flashcard) return "flashcard";
  if (!m.triad.mc) return "mc";
  return "schreiben";
}

/**
 * Builds a unified Schreiben writing round combining Lückentext (fill),
 * New Context (context), and Typed Recall (recall) across words so every round
 * feels varied while storing accurate underlying evidence modes.
 */
export function buildSchreibenQuestions(
  words: Word[],
  opts?: {
    rng?: () => number;
    shuffleOrder?: boolean;
  },
): PracticeQuestion[] {
  if (!words || !words.length) return [];
  const rng = opts?.rng ?? secureRandom;
  const rotation: PracticeGame[] = ["fill", "context", "recall"];
  const questions = words.map((w, idx) => {
    const eligible = eligibleGamesForWord(w, MASTERY_TEST_GAMES);
    const hasPriorActive = Array.isArray(w?.evidence) && w.evidence.some((e: unknown) => isActiveRecallSuccess(w, e));
    if (hasPriorActive) {
      return buildPracticeQuestion(w, preferredActiveGameForWord(w, MASTERY_TEST_GAMES));
    }
    const desired = rotation[idx % rotation.length]!;
    const picked = eligible.includes(desired) ? desired : preferredActiveGameForWord(w, MASTERY_TEST_GAMES);
    return buildPracticeQuestion(w, picked);
  });
  return opts?.shuffleOrder === false ? questions : trueShuffle(questions, rng);
}

/**
 * Builds a Mastery-advancing test where every word is tested with an active-recall /
 * production exercise (recall, fill, or novel context) targeted to its next missing
 * Mastery requirement. Never emits passive flashcard or multiple-choice items.
 */
export function buildMasteryTestQuestions(
  words: Word[],
  opts?: {
    rng?: () => number;
    shuffleOrder?: boolean;
  },
): PracticeQuestion[] {
  if (!words || !words.length) return [];
  const rng = opts?.rng ?? secureRandom;
  const questions = words.map((w) =>
    buildPracticeQuestion(w, preferredActiveGameForWord(w, MASTERY_TEST_GAMES)),
  );
  return opts?.shuffleOrder === false ? questions : trueShuffle(questions, rng);
}

export function buildQuestions(words: Word[], mode: string): PracticeQuestion[] {
  if (mode === "mix" || mode === "daily") {
    return buildAllGamesQuestions(words, { shuffleOrder: true, prioritizeMasteryWindows: true });
  }
  if (mode === "schreiben") {
    return buildSchreibenQuestions(words, { shuffleOrder: true });
  }
  return words.map((w) => buildPracticeQuestion(w, mode as PracticeGame));
}

export function pickIntensiveType(word: Word, ts = now()): PracticeGame {
  const stage = getWordMasteryStage(word);
  // New words must always appear first as a learning card before any quiz/typing test.
  if (stage === "new") return "flashcard";

  if (!isPreviouslyKnown(word) && masteryScheduleState(word, ts).inWindow) {
    return preferredActiveGameForWord(word);
  }
  if (
    isSuperFastTrackedToday(word, ts) ||
    isFlashcardGutToday(word, ts) ||
    hasPriorDayActiveSuccess(word, ts)
  ) {
    return preferredActiveGameForWord(word);
  }
  const todayStats = todayWordStatus(word, ts);
  if (todayStats.streak >= TODAY_WORD_PASS_TARGET - 1 && todayStats.activePasses < 1) {
    return preferredActiveGameForWord(word);
  }
  const seen = (word.learning && word.learning.timesSeen) || 0;
  if (stage === "introduced") {
    return seen <= 0 ? "flashcard" : "mc";
  }
  if (stage === "recognition") {
    return preferredActiveGameForWord(word, ["recall", "fill", "context"]);
  }
  return preferredActiveGameForWord(word);
}

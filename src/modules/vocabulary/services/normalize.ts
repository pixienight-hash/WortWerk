import {
  LEADING_COMPOUND_ART_RE,
  LEADING_REPEATED_ART_RE,
  SINGLE_ARTICLE_RE,
  clone,
  distance,
  hash,
  list,
  normalizedWord,
  pos,
  senses,
  unique,
  wordKey,
  type ProgressMeta,
  type Word,
} from "@/core";

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Pure article sanitizer that heals repeated or mismatched leading German articles
 * without mutating learning/evidence data or harming nouns like "der Dieb".
 */
export function sanitizeArticleWord(raw: Word): Word {
  if (!raw || typeof raw !== "object" || typeof raw.word !== "string") return raw;
  let word = raw.word.normalize("NFC").trim().replace(/\s+/g, " ");
  let article = typeof raw.article === "string" ? raw.article.trim().replace(/\s+/g, " ") : "";
  let plural =
    typeof raw.plural === "string"
      ? raw.plural.normalize("NFC").trim().replace(/\s+/g, " ")
      : raw.plural;

  while (LEADING_COMPOUND_ART_RE.test(word)) {
    const rest = word.replace(LEADING_COMPOUND_ART_RE, "").trim();
    if (/^(?:der|die|das)(?:\s|\/)/i.test(rest)) {
      word = rest;
    } else {
      break;
    }
  }

  const multiArtMatch = word.match(/^((?:(?:der|die|das)\s+){2,})(.+)$/i);
  if (multiArtMatch && multiArtMatch[1] && multiArtMatch[2]) {
    const tokens = multiArtMatch[1]
      .trim()
      .split(/\s+/)
      .map((t: string) => t.toLowerCase());
    const rest = multiArtMatch[2].trim();
    if (rest) {
      const keepArt = tokens[tokens.length - 1]!;
      word = `${keepArt} ${rest}`;
      if (!article || !SINGLE_ARTICLE_RE.test(article) || !tokens.includes(article.toLowerCase())) {
        article = keepArt;
      } else if (tokens.every((t: string) => t === article.toLowerCase())) {
        word = `${article.toLowerCase()} ${rest}`;
      } else {
        article = keepArt;
      }
    }
  }

  if (article && !SINGLE_ARTICLE_RE.test(article)) {
    if (/^(?:der|die|das)\s*\/\s*(?:der|die|das)\s+/i.test(word)) {
      article = "";
    } else {
      const lead = word.match(/^(der|die|das)\s+/i)?.[1]?.toLowerCase() || "";
      article = lead;
    }
  }

  const isSentenceExpression =
    pos(raw.type || raw.pos) === "Ausdruck" &&
    word.split(/\s+/).length >= 4 &&
    /[.!?]|,/.test(word);
  if (isSentenceExpression) {
    article = "";
  } else if (article && SINGLE_ARTICLE_RE.test(article)) {
    const canonArt = article.toLowerCase();
    const startsWithSlashArticle = /^(?:der|die|das)\s*\/\s*(?:der|die|das)\s+/i.test(word);
    const existingLead = word.match(LEADING_REPEATED_ART_RE)?.[1]?.trim().toLowerCase() || "";
    if (!startsWithSlashArticle && !existingLead) {
      word = `${canonArt} ${word}`;
    } else if (existingLead && SINGLE_ARTICLE_RE.test(existingLead) && existingLead !== canonArt) {
      article = existingLead;
    } else {
      article = canonArt;
    }
  }

  if (typeof plural === "string" && plural) {
    const multiPl = plural.match(/^((?:(?:der|die|das)\s+){2,})(.+)$/i);
    if (multiPl && multiPl[1] && multiPl[2]) {
      const plTokens = multiPl[1]
        .trim()
        .split(/\s+/)
        .map((t: string) => t.toLowerCase());
      plural = `${plTokens[plTokens.length - 1]} ${multiPl[2].trim()}`;
    }
  }

  if (word === raw.word && article === (raw.article ?? "") && plural === raw.plural) {
    return raw;
  }
  const out = { ...raw, word, article };
  if (typeof plural === "string") out.plural = plural;
  return out;
}

export function identity(w: Word): string {
  return JSON.stringify([normalizedWord(w.word), pos(w.type), w.senseId || senses(w)]);
}

export function normalizeEntry(raw: Word): Word {
  if (
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw) ||
    typeof raw.word !== "string" ||
    !normalizedWord(raw.word)
  ) {
    throw new Error("Κάθε εγγραφή χρειάζεται έγκυρη λέξη.");
  }
  const w = sanitizeArticleWord(clone(raw));
  w.type = pos(w.type || w.pos);
  if (!w.cefr && typeof w.level === "string" && w.level.trim()) w.cefr = w.level.trim();
  const rawMeaning =
    w.meaning && typeof w.meaning === "object" && !Array.isArray(w.meaning) ? w.meaning : {};
  const fallbackGreek =
    typeof w.meaning === "string"
      ? w.meaning
      : (w.meaning_el ?? w.meaningEl ?? w.greek ?? w.translation);
  const fallbackEnglish =
    w.meaning_en ?? w.meaningEn ?? w.english ?? w.translation_en ?? w.translationEn;
  w.meaning = {
    ...rawMeaning,
    greek: list(rawMeaning.greek ?? rawMeaning.el ?? fallbackGreek),
    english: list(rawMeaning.english ?? rawMeaning.en ?? fallbackEnglish),
  };
  const aliases: Array<[string, string]> = [
    ["usage", "grammar_usage"],
    ["usageEn", "usage_en"],
    ["usageEn", "grammar_usage_en"],
    ["memoryHook", "memory_hook"],
    ["memoryHookEn", "memory_hook_en"],
    ["plural", "plural_or_form"],
    ["etymology", "etymology_note"],
    ["etymologyEn", "etymology_en"],
    ["etymologyEn", "etymology_note_en"],
    ["funFact", "fun_fact"],
    ["funFactEn", "fun_fact_en"],
    ["prefixFamily", "morphology_word_family"],
    ["verificationStatus", "verification_status"],
  ];
  for (const [field, alias] of aliases) {
    if ((w[field] == null || w[field] === "") && w[alias] != null && w[alias] !== "") {
      w[field] = clone(w[alias]);
    }
  }
  if (Array.isArray(w.examples)) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    w.examples = w.examples.map((ex: any) => {
      if (!ex || typeof ex !== "object") return ex;
      const nextEx = { ...ex };
      if (!nextEx.el && typeof nextEx.greek === "string" && nextEx.greek.trim()) {
        nextEx.el = nextEx.greek.trim();
      }
      if (!nextEx.en && typeof nextEx.english === "string" && nextEx.english.trim()) {
        nextEx.en = nextEx.english.trim();
      }
      return nextEx;
    });
  } else if (!w.examples && w.example_de) {
    const enList = list(w.example_en);
    w.examples = list(w.example_de).map((de: Word, i: number) => ({
      de,
      el: list(w.example_el)[i] || "",
      ...(enList[i] ? { en: enList[i] } : {}),
    }));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const normalizeFamilyItem = (item: any) => {
    if (!item || typeof item !== "object") return item;
    if (!item.meaningEn && typeof item.meaning_en === "string" && item.meaning_en.trim()) {
      return { ...item, meaningEn: item.meaning_en.trim() };
    }
    return item;
  };
  if (Array.isArray(w.prefixFamily)) {
    w.prefixFamily = w.prefixFamily.map(normalizeFamilyItem);
  }
  if (w.family && typeof w.family === "object") {
    for (const grp of ["verbs", "nouns", "adjectives"] as const) {
      if (Array.isArray(w.family[grp])) {
        w.family[grp] = w.family[grp].map(normalizeFamilyItem);
      }
    }
  }
  const isSentenceExpression =
    w.type === "Ausdruck" && w.word.split(/\s+/).length >= 4 && /[.!?]|,/.test(w.word);
  if (
    !w.article &&
    !isSentenceExpression &&
    !/^(?:der|die|das)\s*\/\s*(?:der|die|das)\s+/i.test(w.word)
  ) {
    w.article = w.word.match(/^(der|die|das)\s/i)?.[1]?.toLowerCase() || "";
  }
  w.id =
    w.id != null && String(w.id).trim() !== ""
      ? String(w.id).trim()
      : `ww-${hash(identity(w))}`;
  return w;
}

export function classify(incoming: Word, existing: Word[]) {
  const key = normalizedWord(incoming.word);
  const exact = existing.find((w) => identity(w) === identity(incoming));
  if (exact) return { kind: "exact" as const, match: exact };
  const same = existing.find(
    (w) =>
      normalizedWord(w.word) === key &&
      pos(w.type) === pos(incoming.type) &&
      (!w.senseId || !incoming.senseId || w.senseId === incoming.senseId) &&
      (senses(w).length === 0 ||
        senses(incoming).length === 0 ||
        senses(w).some((s) => senses(incoming).includes(s))),
  );
  if (same) return { kind: "mergeable" as const, match: same };
  const near = existing.find(
    (w) =>
      normalizedWord(w.word) !== key &&
      key.length >= 4 &&
      distance(normalizedWord(w.word), key) <= 1,
  );
  return near
    ? { kind: "near" as const, match: near }
    : { kind: "new" as const, match: undefined };
}

export function mergeFields(a: Word, b: Word): Word {
  const out = clone(a);
  for (const [k, v] of Object.entries(b)) {
    if (UNSAFE_KEYS.has(k)) continue;
    if (out[k] == null || out[k] === "") out[k] = clone(v);
    else if (Array.isArray(out[k]) && Array.isArray(v)) out[k] = unique(out[k], v);
    else if (
      out[k] &&
      v &&
      typeof out[k] === "object" &&
      typeof v === "object" &&
      !Array.isArray(v)
    ) {
      out[k] = mergeFields(out[k], v);
    } else if (typeof out[k] === "string" && typeof v === "string" && v.length > out[k].length) {
      out[k] = v;
    }
  }
  return out;
}

export function safeMerge(a: Word, b: Word, restore = false): Word {
  if (JSON.stringify(a) === JSON.stringify(b)) return clone(a);
  const trusted = ["verified", "approved"].includes(b.verificationStatus || b.verification_status);
  const out = mergeFields(a, b);
  if (!trusted) {
    for (const k of Object.keys(a)) {
      if (typeof a[k] === "string" && a[k]) out[k] = a[k];
    }
  }
  if (Array.isArray(a.examples) && Array.isArray(b.examples)) {
    const existingExamples = clone(a.examples);
    const seenKeys = new Set(
      existingExamples
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((e: any) => (typeof e?.de === "string" ? normalizedWord(e.de) : ""))
        .filter(Boolean),
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mergedExamples = existingExamples.map((ex: any) => {
      if (typeof ex?.de !== "string") return ex;
      const exKey = normalizedWord(ex.de);
      const match = b.examples.find(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (be: any) => typeof be?.de === "string" && normalizedWord(be.de) === exKey,
      );
      if (!match) return ex;
      const patch: Record<string, string> = {};
      if (!ex.target && match.target) patch["target"] = match.target;
      if (!ex.el && match.el) patch["el"] = match.el;
      if (!ex.en && match.en) patch["en"] = match.en;
      return Object.keys(patch).length ? { ...ex, ...patch } : ex;
    });
    for (const be of b.examples) {
      const key = typeof be?.de === "string" ? normalizedWord(be.de) : "";
      if (key && !seenKeys.has(key)) {
        seenKeys.add(key);
        mergedExamples.push(clone(be));
      }
    }
    out.examples = mergedExamples;
  }
  out.id = a.id || b.id;
  out.word = a.word;
  out.aliasIds = unique(a.aliasIds || [], [
    ...(b.aliasIds || []),
    ...(b.id && b.id !== out.id ? [b.id] : []),
  ]);
  if (!out.aliasIds.length && !a.aliasIds && !b.aliasIds) delete out.aliasIds;
  out.learning = clone(a.learning || b.learning || {});
  if (restore && b.learning) {
    out.learning = mergeFields(a.learning || {}, b.learning);
    for (const k of ["timesSeen", "timesCorrect", "typedSeen", "typedCorrect", "lastReviewed"]) {
      out.learning[k] = Math.max(a.learning?.[k] || 0, b.learning[k] || 0);
    }
    const newer =
      (b.learning.lastReviewed || 0) > (a.learning?.lastReviewed || 0) ? b.learning : a.learning;
    if (newer) {
      for (const k of ["confidence", "nextReview"]) {
        if (newer[k] != null) out.learning[k] = newer[k];
      }
    }
  }
  out.fav = !!(a.fav || b.fav);
  if (!("fav" in a) && !("fav" in b)) delete out.fav;
  const mergedEvRaw = [...(Array.isArray(a.evidence) ? a.evidence : []), ...(Array.isArray(b.evidence) ? b.evidence : [])];
  if (mergedEvRaw.length) {
    const seenEv = new Set<string>();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dedupedEv: any[] = [];
    for (const ev of mergedEvRaw) {
      if (!ev || typeof ev !== "object") continue;
      const key =
        ev.id != null && String(ev.id).trim() !== ""
          ? `id:${String(ev.id).trim()}`
          : `sig:${ev.timestamp ?? ""}|${ev.mode ?? ""}|${ev.contextId ?? ""}|${ev.answer ?? ""}|${ev.sessionId ?? ""}`;
      if (seenEv.has(key)) continue;
      seenEv.add(key);
      dedupedEv.push(ev);
    }
    dedupedEv.sort((x, y) => (Number(x?.timestamp) || 0) - (Number(y?.timestamp) || 0));
    out.evidence = dedupedEv;
    const nonNeutralEvCount = dedupedEv.filter(
      (ev) => ev && ev.category !== "unscored" && !ev.neutral && ev.status !== "synonym",
    ).length;
    if (nonNeutralEvCount > 0) {
      out.learning = out.learning || {};
      out.learning.timesSeen = Math.max(Number(out.learning.timesSeen) || 0, nonNeutralEvCount);
    }
    const maxEvTs = dedupedEv.reduce((m, ev) => Math.max(m, Number(ev?.timestamp) || 0), 0);
    if (maxEvTs > 0) {
      out.learning = out.learning || {};
      out.learning.lastReviewed = Math.max(Number(out.learning.lastReviewed) || 0, maxEvTs);
    }
  } else if (!a.evidence && !b.evidence) {
    delete out.evidence;
  } else {
    out.evidence = [];
  }
  for (const k of ["dateAdded", "createdAt", "updatedAt"]) {
    if (a[k] != null) out[k] = a[k];
  }
  return out;
}

export function mergeSeedEnrichments(stored: Word, seed: Word): Word {
  if (!seed) return stored;
  const out: Word = { ...stored };
  if (!out.memoryHook && seed.memoryHook) out.memoryHook = seed.memoryHook;
  if (!out.memoryHookEn && seed.memoryHookEn) out.memoryHookEn = seed.memoryHookEn;
  if (!out.funFact && seed.funFact) out.funFact = seed.funFact;
  if (!out.funFactEn && seed.funFactEn) out.funFactEn = seed.funFactEn;
  if (!out.etymology && seed.etymology) out.etymology = seed.etymology;
  if (!out.etymologyEn && seed.etymologyEn) out.etymologyEn = seed.etymologyEn;
  if (!out.usage && seed.usage) out.usage = seed.usage;
  if (!out.usageEn && seed.usageEn) out.usageEn = seed.usageEn;
  if (
    Array.isArray(seed.meaning?.english) &&
    seed.meaning.english.length > 0 &&
    (!out.meaning || !Array.isArray(out.meaning.english) || out.meaning.english.length === 0)
  ) {
    out.meaning = {
      ...(out.meaning && typeof out.meaning === "object" ? out.meaning : {}),
      english: clone(seed.meaning.english),
    };
  }

  const existingExamples = Array.isArray(out.examples) ? out.examples : [];
  const seedExamples = Array.isArray(seed.examples) ? seed.examples : [];
  if (seedExamples.length) {
    const existingKeys = new Set(
      existingExamples
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((e: any) => (typeof e?.de === "string" ? normalizedWord(e.de) : ""))
        .filter(Boolean),
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mergedExamples = existingExamples.map((ex: any) => {
      if (typeof ex?.de !== "string") return ex;
      const exKey = normalizedWord(ex.de);
      const seedMatch = seedExamples.find(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (se: any) => typeof se?.de === "string" && normalizedWord(se.de) === exKey,
      );
      if (!seedMatch) return ex;
      const patch: Record<string, string> = {};
      if (!ex.target && seedMatch.target) patch["target"] = seedMatch.target;
      if (!ex.en && seedMatch.en) patch["en"] = seedMatch.en;
      if (!ex.el && seedMatch.el) patch["el"] = seedMatch.el;
      return Object.keys(patch).length ? { ...ex, ...patch } : ex;
    });
    for (const se of seedExamples) {
      const key = typeof se?.de === "string" ? normalizedWord(se.de) : "";
      if (key && !existingKeys.has(key)) {
        existingKeys.add(key);
        mergedExamples.push(se);
      }
    }
    if (
      mergedExamples.length !== existingExamples.length ||
      JSON.stringify(mergedExamples) !== JSON.stringify(existingExamples)
    ) {
      out.examples = mergedExamples;
    }
  }

  if (Array.isArray(out.prefixFamily) && Array.isArray(seed.prefixFamily) && seed.prefixFamily.length) {
    const seedByWord = new Map(
      seed.prefixFamily
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .filter((it: any) => it?.word && it?.meaningEn)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((it: any) => [normalizedWord(it.word), it.meaningEn]),
    );
    if (seedByWord.size) {
      let changed = false;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const nextPf = out.prefixFamily.map((it: any) => {
        if (!it || it.meaningEn || !it.word) return it;
        const en = seedByWord.get(normalizedWord(it.word));
        if (!en) return it;
        changed = true;
        return { ...it, meaningEn: en };
      });
      if (changed) out.prefixFamily = nextPf;
    }
  }

  if (
    out.family &&
    seed.family &&
    typeof out.family === "object" &&
    typeof seed.family === "object"
  ) {
    let familyChanged = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nextFamily: Record<string, any> = { ...out.family };
    for (const group of ["verbs", "nouns", "adjectives"] as const) {
      const curList = out.family[group];
      const seedList = seed.family[group];
      if (!Array.isArray(curList) || !Array.isArray(seedList) || !seedList.length) continue;
      const seedByWord = new Map(
        seedList
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .filter((it: any) => it?.word && it?.meaningEn)
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .map((it: any) => [normalizedWord(it.word), it.meaningEn]),
      );
      if (!seedByWord.size) continue;
      let groupChanged = false;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const nextList = curList.map((it: any) => {
        if (!it || it.meaningEn || !it.word) return it;
        const en = seedByWord.get(normalizedWord(it.word));
        if (!en) return it;
        groupChanged = true;
        return { ...it, meaningEn: en };
      });
      if (groupChanged) {
        nextFamily[group] = nextList;
        familyChanged = true;
      }
    }
    if (familyChanged) out.family = nextFamily;
  }

  const storedHasValidFill = !!(
    out.exercise &&
    typeof out.exercise.sentence === "string" &&
    out.exercise.sentence.includes("______") &&
    out.exercise.answer
  );
  if (!storedHasValidFill && seed.exercise && seed.exercise.sentence && seed.exercise.answer) {
    out.exercise = { ...seed.exercise };
  }
  return out;
}

export function activateQueued(vocab: Word[], n: number, today: string) {
  let left = n;
  let activated = 0;
  const next = vocab.map((w) => {
    if (left > 0 && w.queued) {
      left--;
      activated++;
      return { ...w, queued: false, dateAdded: today };
    }
    return w;
  });
  return { next, activated };
}

/**
 * Hydrates stored vocabulary with article healing, seed enrichments, and any
 * non-deleted seed entries, preserving 100% of stored user fields & learning data.
 */
export function hydrateVocabCollection(
  rawStored: Word[] | null,
  seed: Word[],
  deletedKeys: Iterable<string> = [],
): { vocab: Word[]; shouldPersist: boolean } {
  if (!rawStored) {
    return { vocab: seed.map(normalizeEntry), shouldPersist: false };
  }
  const deletedSet = deletedKeys instanceof Set ? deletedKeys : new Set(deletedKeys);
  const stored = rawStored.map(sanitizeArticleWord);
  const seedByKey = new Map(seed.map((w) => [identity(normalizeEntry(w)), w]));
  // Safe unambiguous (word, pos) fallback index so legacy stored entries whose meaning text
  // slightly shifted still receive verified English seed enrichments without risking homonym collisions.
  const seedByWordPosCount = new Map<string, number>();
  const seedByWordPos = new Map<string, Word>();
  for (const s of seed) {
    const ns = normalizeEntry(s);
    const wpKey = `${normalizedWord(ns.word)}|${pos(ns.type)}`;
    seedByWordPosCount.set(wpKey, (seedByWordPosCount.get(wpKey) || 0) + 1);
    seedByWordPos.set(wpKey, s);
  }
  const enriched = stored.map((w) => {
    const nw = normalizeEntry(w);
    const wpKey = `${normalizedWord(nw.word)}|${pos(nw.type)}`;
    const s =
      seedByKey.get(identity(nw)) ||
      (seedByWordPosCount.get(wpKey) === 1 ? seedByWordPos.get(wpKey) : undefined);
    return s ? mergeSeedEnrichments(w, s) : w;
  });
  const healedOrEnriched = JSON.stringify(enriched) !== JSON.stringify(rawStored);
  const known = new Set(enriched.map((w) => identity(normalizeEntry(w))));
  const missing = seed.filter(
    (w) => !known.has(identity(normalizeEntry(w))) && !deletedSet.has(wordKey(w.word)),
  );
  const combined = missing.length ? [...enriched, ...missing] : enriched;
  return {
    vocab: combined.map(normalizeEntry),
    shouldPersist: missing.length > 0 || healedOrEnriched,
  };
}

/**
 * Reconciles queued word activation and deletedKeys cleanup after importing words.
 */
export function reconcileImportMeta(
  meta: ProgressMeta,
  nextVocab: Word[],
  incoming: Word[],
  today: string,
): { vocab: Word[]; meta: ProgressMeta; metaChanged: boolean } {
  let vocab = nextVocab;
  let nextMeta = meta;
  if (vocab.some((w) => w.queued) && meta.lastActivation !== today) {
    vocab = activateQueued(vocab, meta.newPerDay || 10, today).next;
    nextMeta = { ...nextMeta, lastActivation: today };
  }
  if ((meta.deletedKeys || []).length) {
    const inKeys = new Set(incoming.map((w) => wordKey(w.word)));
    const keep = (meta.deletedKeys || []).filter((k) => !inKeys.has(k));
    if (keep.length !== (meta.deletedKeys || []).length) {
      nextMeta = { ...nextMeta, deletedKeys: keep };
    }
  }
  return { vocab, meta: nextMeta, metaChanged: nextMeta !== meta };
}

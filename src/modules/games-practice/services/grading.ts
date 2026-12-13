import {
  coreForm,
  coreFormDe,
  distance,
  foldGerman,
  foldGreek,
  getUiString,
  leadingArticleDe,
  normalizedWord,
  wordPrimaryMeanings,
  type AppLang,
  type TypedDiagnosis,
  type Word,
} from "@/core";
import {
  analyzeArticleContext,
  coreNounFormDe,
  extractLeadingGermanArticle,
  extractPluralForms,
  extractSingularBaseForms,
  isDefiniteArticle,
  isLikelyPluralNounForm,
  stripLeadingGermanArticle,
  type ArticleContextAnalysis,
  type DefiniteArticleForm,
  type GermanCase,
} from "./article-evaluation";

function classifyNearReason(iCore: string, tCore: string): "umlaut" | "eszett" | "typo" {
  const il = iCore.toLocaleLowerCase("de");
  const tl = tCore.toLocaleLowerCase("de");
  const stripUmlauts = (s: string) =>
    s
      .replace(/ä/g, "a")
      .replace(/ö/g, "o")
      .replace(/ü/g, "u")
      .replace(/ae/g, "a")
      .replace(/oe/g, "o")
      .replace(/ue/g, "u");
  const stripEszett = (s: string) => s.replace(/ß/g, "ss");
  if (stripEszett(il) === stripEszett(tl) && il !== tl) return "eszett";
  if (stripUmlauts(il) === stripUmlauts(tl) && il !== tl) return "umlaut";
  if (foldGerman(il) === foldGerman(tl)) return "umlaut";
  return "typo";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function compareTyped(input: any, target: any): "empty" | "exact" | "near" | "wrong" {
  const i = coreFormDe(input);
  const t = coreFormDe(target);
  if (!i) return "empty";
  if (i.toLocaleLowerCase("de") === t.toLocaleLowerCase("de")) return "exact";
  const fi = foldGerman(i);
  const ft = foldGerman(t);
  if (fi === ft) return "near";
  if (ft.length >= 5 && distance(fi, ft) <= 1) return "near";
  return "wrong";
}

interface AnswerVariant {
  text: string;
  article: string;
}

function cleanLemmaAnnotations(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s*\+\s*(?:dat|akk|gen|nom)\.?(?=\s|$|[.,;)])/gi, "")
    .replace(/\s+/g, " ")
    .replace(/[.,;:!?]+$/g, "")
    .trim();
}

export function expandWordAnswerVariants(w: Word): AnswerVariant[] {
  const raw = String(w?.word || "").trim();
  if (!raw) return [];
  const rawArtField = String(w?.article || "").trim().toLowerCase();
  const singleFallbackArt = /^(der|die|das)$/.test(rawArtField) ? rawArtField : "";

  const out: AnswerVariant[] = [];
  const seen = new Set<string>();
  const pushVariant = (text: string, explicitArt?: string) => {
    const cleaned = text.replace(/\s+/g, " ").trim();
    if (!cleaned) return;
    const art = explicitArt ?? (leadingArticleDe(cleaned) || singleFallbackArt);
    const key = `${art}|${cleaned.toLocaleLowerCase("de")}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ text: cleaned, article: art });
  };

  // 1. Compound article prefix: "der/die Einheimische", "der/die Angehörige"
  const dualArtMatch = raw.match(/^(der|die|das)\s*\/\s*(der|die|das)\s+(.+)$/i);
  if (dualArtMatch) {
    const a1 = dualArtMatch[1]!.toLowerCase();
    const a2 = dualArtMatch[2]!.toLowerCase();
    const rest = cleanLemmaAnnotations(dualArtMatch[3]!);
    pushVariant(`${a1} ${rest}`, a1);
    pushVariant(`${a2} ${rest}`, a2);
    return out;
  }

  // 2. Reflexive / object pronoun slash prefix: "jdn. / sich anlügen", "sich / jdn. ..."
  const reflSlashMatch = raw.match(/^(?:jdn\.?|jdm\.?|etw\.?)\s*\/\s*sich\s+(.+)$/i)
    || raw.match(/^sich\s*\/\s*(?:jdn\.?|jdm\.?|etw\.?)\s+(.+)$/i);
  if (reflSlashMatch) {
    const rest = cleanLemmaAnnotations(reflSlashMatch[1]!);
    pushVariant(`sich ${rest}`, "");
    pushVariant(rest, "");
  }

  // 3. Slash-separated full gender forms: "der Gastarbeiter / die Gastarbeiterin"
  if (raw.includes("/") && !/ob\s*\/\s*wie/i.test(raw)) {
    const parts = raw
      .split("/")
      .map((p) => cleanLemmaAnnotations(p))
      .filter((p) => p.length >= 2);
    if (parts.length >= 2 && parts.every((p) => !/^(?:der|die|das|sich|jdn\.?|jdm\.?|etw\.?)$/i.test(p))) {
      for (const part of parts) {
        const partArt = leadingArticleDe(part);
        pushVariant(part, partArt);
      }
    }
  }

  // 4. Clean base lemma without "(nur Sg.)" and "+ Akk./Dat./Gen."
  const cleaned = cleanLemmaAnnotations(raw);
  if (cleaned) {
    const baseArt = leadingArticleDe(cleaned) || singleFallbackArt;
    pushVariant(cleaned, baseArt);

    // Also allow omitting optional trailing governing preposition on verbs/nouns/adjectives
    // e.g. "die Begeisterung für", "zusammenhängen mit", "beitragen zu", "liegen in"
    const withoutTrailingPrep = cleaned
      .replace(/\s+(?:für|mit|zu|an|auf|in|über|von|nach|gegen|bei|vor)$/i, "")
      .trim();
    if (withoutTrailingPrep && withoutTrailingPrep !== cleaned && withoutTrailingPrep.length >= 3) {
      pushVariant(withoutTrailingPrep, leadingArticleDe(withoutTrailingPrep) || baseArt);
    }

    // Also allow stripping leading "jdn./jdm./etw." helper pronoun
    const withoutHelper = cleaned
      .replace(/^(?:jdn\.?|jdm\.?|etw\.?|etwas|jemanden|jemandem)\s+/i, "")
      .trim();
    if (withoutHelper && withoutHelper !== cleaned) {
      pushVariant(withoutHelper, "");
    }
  }

  // Always allow matching original raw string as fallback
  pushVariant(raw, leadingArticleDe(raw) || singleFallbackArt);
  return out;
}

const STATUS_RANK: Record<string, number> = {
  exact: 4,
  near: 3,
  article: 2,
  synonym: 1,
  wrong: 0,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function checkTyped(input: any, w: Word, allWords?: Word[]) {
  const raw = String(input || "").trim();
  if (!raw) return { status: "empty" as const };
  const inArt = extractLeadingGermanArticle(raw);
  const inputCore = inArt ? stripLeadingGermanArticle(raw) : raw;
  const variants = expandWordAnswerVariants(w);

  let best:
    | { status: "exact" }
    | { status: "near"; note?: "article"; article?: string; matchedTarget?: string }
    | { status: "article"; article: string }
    | null = null;
  let bestRank = -1;

  for (const variant of variants) {
    const base = compareTyped(inputCore, variant.text);
    if (base !== "exact" && base !== "near") continue;

    let candidate:
      | { status: "exact" }
      | { status: "near"; note?: "article"; article?: string; matchedTarget?: string }
      | { status: "article"; article: string };
    let rank: number;

    if (variant.article && inArt && inArt !== variant.article) {
      candidate = { status: "article", article: variant.article };
      rank = STATUS_RANK.article!;
    } else if (variant.article && !inArt) {
      candidate = {
        status: "near",
        note: "article",
        article: variant.article,
        matchedTarget: variant.text,
      };
      rank = STATUS_RANK.near!;
    } else if (base === "exact") {
      candidate = { status: "exact" };
      rank = STATUS_RANK.exact!;
    } else {
      candidate = { status: "near", matchedTarget: variant.text };
      rank = STATUS_RANK.near!;
    }

    if (rank > bestRank) {
      best = candidate;
      bestRank = rank;
      if (rank === STATUS_RANK.exact) break;
    }
  }

  if (best) {
    if (best.status === "near" && best.note === "article") {
      return { status: "near" as const, note: "article" as const };
    }
    if (best.status === "article") {
      return { status: "article" as const, article: best.article };
    }
    return { status: best.status };
  }

  const key = foldGerman(coreFormDe(raw));
  const syns: string[] = w.synonyms || [];
  if (syns.some((s) => foldGerman(coreFormDe(s)) === key)) return { status: "synonym" as const };
  if (allWords) {
    const getFoldedMeanings = (entry: Word): string[] => {
      const inline = [
        ...((entry?.meaning && entry.meaning.greek) || []),
        ...((entry?.meaning && entry.meaning.english) || []),
      ];
      const packed = [
        ...wordPrimaryMeanings(entry, "el"),
        ...wordPrimaryMeanings(entry, "en"),
      ];
      return Array.from(new Set([...inline, ...packed])).map(foldGreek).filter(Boolean);
    };
    const mine = getFoldedMeanings(w);
    const other = allWords.find(
      (o) => o.word !== w.word && foldGerman(coreFormDe(o.word)) === key,
    );
    if (other && getFoldedMeanings(other).some((g: string) => mine.indexOf(g) > -1)) {
      return { status: "synonym" as const };
    }
  }
  return { status: "wrong" as const };
}

export function diagnoseTyped(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  input: any,
  w: Word,
  opts?: {
    target?: string | undefined;
    sentence?: string | undefined;
    allWords?: Word[] | undefined;
    contextArticle?: string | undefined;
    requireContextArticle?: boolean | undefined;
    explicitArticlePractice?: boolean | undefined;
    expectedCase?: GermanCase | undefined;
    isPlural?: boolean | undefined;
  },
): TypedDiagnosis {
  const raw = String(input || "").trim();
  if (!raw) return { status: "empty" };
  const target = opts?.target ?? w.word;
  const isFill = opts?.target != null;

  if (!isFill) {
    const res = checkTyped(raw, w, opts?.allWords);
    const inArt = extractLeadingGermanArticle(raw);
    const targetArt = leadingArticleDe(w.word) || String(w.article || "").toLowerCase();
    if (res.status === "article") {
      return {
        status: "article",
        article: res.article || targetArt,
        inputArticle: inArt,
        reason: "article_wrong",
      };
    }
    if (res.status === "near" && "note" in res && res.note === "article") {
      const variants = expandWordAnswerVariants(w);
      const matched = variants.find((v) => v.article && compareTyped(raw, v.text) !== "wrong");
      return {
        status: "near",
        note: "article",
        reason: "article_missing",
        article: matched?.article || targetArt,
      };
    }
    if (res.status === "near") {
      const variants = expandWordAnswerVariants(w);
      const bestTarget =
        variants.find((v) => compareTyped(inArt ? stripLeadingGermanArticle(raw) : raw, v.text) === "near")?.text ||
        w.word;
      return { status: "near", reason: classifyNearReason(coreNounFormDe(raw), coreNounFormDe(bestTarget)) };
    }
    if (res.status === "synonym") return { status: "synonym", reason: "synonym" };
    if (res.status === "exact") {
      const isReflexiveMissing = /^sich\s+/i.test(String(w.word || "")) && !/^sich\s+/i.test(raw);
      return isReflexiveMissing ? { status: "exact", isReflexiveMissing: true } : { status: "exact" };
    }
    return { status: "wrong" };
  }

  const analysis = analyzeArticleContext({
    sentence: opts?.sentence,
    target,
    word: w,
    requireContextArticle: opts?.requireContextArticle,
    explicitArticlePractice: opts?.explicitArticlePractice,
    expectedCase: opts?.expectedCase,
    isPlural: opts?.isPlural,
  });

  // 1. Explicit article-only blank (e.g. "___ Hund ist groß." -> "der", "Ich sehe ___ Hund." -> "den")
  if (analysis.role === "article_only_blank" && analysis.expectedArticle) {
    const expectedArt = analysis.expectedArticle;
    if (isDefiniteArticle(raw)) {
      const typedArt = raw.toLowerCase();
      if (typedArt === expectedArt) return { status: "exact" };
      return {
        status: "article",
        article: expectedArt,
        inputArticle: typedArt,
        reason: "article_wrong",
      };
    }
    const leadArt = extractLeadingGermanArticle(raw);
    const rest = stripLeadingGermanArticle(raw);
    if (
      leadArt &&
      analysis.followingToken &&
      compareTyped(rest, analysis.followingToken) !== "wrong"
    ) {
      if (leadArt === expectedArt) return { status: "exact" };
      return {
        status: "article",
        article: expectedArt,
        inputArticle: leadArt,
        reason: "article_wrong",
      };
    }
    return { status: "wrong", article: expectedArt, reason: "article_missing" };
  }

  const candidates = buildFillTargetCandidates(target, String(opts?.sentence ?? ""), w, analysis);

  // 2. Article + noun hidden together inside the blank (e.g. "Ich sehe ______." -> "den Hund")
  if (analysis.role === "article_and_noun_blank" && analysis.expectedArticle) {
    let bestDiag: TypedDiagnosis = { status: "wrong" };
    let bestScore = -1;
    for (const cand of candidates) {
      const expectedArt = cand.validArticles?.[0] || analysis.expectedArticle;
      const inputArt = extractLeadingGermanArticle(raw);
      const nounBase = compareTyped(
        stripLeadingGermanArticle(raw),
        stripLeadingGermanArticle(cand.text),
      );
      let diag: TypedDiagnosis = { status: "wrong" };
      if (nounBase === "exact" || nounBase === "near") {
        const allowedArts = cand.validArticles?.length ? cand.validArticles : [expectedArt];
        if (!inputArt) {
          diag = {
            status: "near",
            note: "article",
            reason: "article_missing",
            article: expectedArt,
          };
        } else if (!allowedArts.includes(inputArt)) {
          diag = {
            status: "article",
            article: expectedArt,
            inputArticle: inputArt,
            reason: "article_wrong",
          };
        } else if (nounBase === "exact") {
          diag = { status: "exact" };
        } else {
          diag = {
            status: "near",
            reason: classifyNearReason(coreNounFormDe(raw), coreNounFormDe(cand.text)),
          };
        }
      }
      const score = DIAG_RANK[diag.status] ?? 0;
      if (score > bestScore) {
        bestDiag = diag;
        bestScore = score;
        if (diag.status === "exact") return diag;
      }
    }
    if (bestDiag.status !== "wrong") return bestDiag;
    if (compareTyped(stripLeadingGermanArticle(raw), w.word) === "exact") {
      return { status: "wrong", reason: "lemma" };
    }
    const key = foldGerman(coreNounFormDe(raw));
    if ((w.synonyms || []).some((s: string) => foldGerman(coreNounFormDe(s)) === key)) {
      return { status: "wrong", reason: "synonym" };
    }
    return { status: "wrong" };
  }

  // 3. Noun-only blank (with smart awareness of whether article is already visible in the prompt)
  const inputArt = extractLeadingGermanArticle(raw);
  let bestDiag: TypedDiagnosis = { status: "wrong" };
  let bestScore = -1;

  for (const cand of candidates) {
    const nounBase = compareTyped(inputArt ? stripLeadingGermanArticle(raw) : raw, cand.text);
    let diag: TypedDiagnosis = { status: "wrong" };

    if (
      analysis.shouldEvaluateArticle &&
      (cand.validArticles?.length || analysis.expectedArticle) &&
      (nounBase === "exact" || nounBase === "near")
    ) {
      const allowedArts =
        cand.validArticles && cand.validArticles.length > 0
          ? cand.validArticles
          : analysis.expectedArticle
            ? [analysis.expectedArticle]
            : [];
      const expectedArt = allowedArts[0] || analysis.expectedArticle;
      const chosenArt = String(opts?.contextArticle || "").trim().toLowerCase() || inputArt;
      if (!chosenArt) {
        diag = { status: "near", note: "article", reason: "article_missing", article: expectedArt };
      } else if (allowedArts.length > 0 && !allowedArts.includes(chosenArt as DefiniteArticleForm)) {
        diag = {
          status: "article",
          article: expectedArt,
          inputArticle: chosenArt,
          reason: "article_wrong",
        };
      } else if (nounBase === "exact") {
        diag = { status: "exact" };
      } else {
        diag = {
          status: "near",
          reason: classifyNearReason(coreNounFormDe(raw), coreNounFormDe(cand.text)),
        };
      }
    } else if (
      !analysis.shouldEvaluateArticle &&
      inputArt &&
      (cand.validArticles?.length || analysis.detectedArticle || analysis.expectedArticle) &&
      (nounBase === "exact" || nounBase === "near")
    ) {
      // Article was already visible in the prompt (not required), so bare noun is exact.
      // Only flag if the learner explicitly typed a conflicting wrong article.
      const validArticles = new Set<string>(
        analysis.detectedArticle
          ? [analysis.detectedArticle]
          : cand.validArticles && cand.validArticles.length > 0
            ? cand.validArticles
            : [analysis.expectedArticle].filter(Boolean),
      );
      const expectedArt = analysis.detectedArticle || cand.validArticles?.[0] || analysis.expectedArticle;
      if (validArticles.size > 0 && !validArticles.has(inputArt)) {
        diag = {
          status: "article",
          article: expectedArt,
          inputArticle: inputArt,
          reason: "article_wrong",
        };
      } else if (nounBase === "exact") {
        diag = { status: "exact" };
      } else {
        diag = {
          status: "near",
          reason: classifyNearReason(coreNounFormDe(raw), coreNounFormDe(cand.text)),
        };
      }
    } else if (nounBase === "exact") {
      diag = { status: "exact" };
    } else if (nounBase === "near") {
      diag = {
        status: "near",
        reason: classifyNearReason(coreNounFormDe(raw), coreNounFormDe(cand.text)),
      };
    }

    const score = DIAG_RANK[diag.status] ?? 0;
    if (score > bestScore) {
      bestDiag = diag;
      bestScore = score;
      if (diag.status === "exact") return diag;
    }
  }

  if (bestDiag.status !== "wrong") return bestDiag;
  if (compareTyped(raw, w.word) === "exact") return { status: "wrong", reason: "lemma" };
  const key = foldGerman(coreFormDe(raw));
  if ((w.synonyms || []).some((s: string) => foldGerman(coreFormDe(s)) === key)) {
    return { status: "wrong", reason: "synonym" };
  }
  return { status: "wrong" };
}

const DIAG_RANK: Record<TypedDiagnosis["status"], number> = {
  exact: 5,
  near: 4,
  article: 3,
  synonym: 2,
  wrong: 1,
  empty: 0,
};

interface FillTargetCandidate {
  text: string;
  validArticles?: DefiniteArticleForm[];
}

function buildFillTargetCandidates(
  target: string,
  sentence: string,
  w: Word,
  analysis: ArticleContextAnalysis,
): FillTargetCandidate[] {
  const out: FillTargetCandidate[] = [];
  const seen = new Set<string>();
  const push = (text: string, validArticles?: DefiniteArticleForm[]) => {
    const t = String(text || "").trim();
    if (!t) return;
    const key = `${normalizedWord(t)}|${(validArticles || []).join(",")}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(validArticles?.length ? { text: t, validArticles } : { text: t });
  };

  push(target);

  const effectiveSentence = sentence || String(w?.exercise?.sentence || "");
  const blankCount = (effectiveSentence.match(/_{3,}/g) || []).length;
  if (blankCount > 1 || isDefiniteArticle(target) || analysis.role === "article_only_blank") {
    return out;
  }

  const singularForms = extractSingularBaseForms(w);
  const pluralForms = extractPluralForms(w);
  const pluralArts: DefiniteArticleForm[] = analysis.detectedArticle
    ? [analysis.detectedArticle]
    : analysis.expectedArticle
      ? [analysis.expectedArticle]
      : ["die"];

  if (analysis.role === "article_and_noun_blank") {
    if (analysis.isPlural || isLikelyPluralNounForm(target, w)) {
      const leadArt = extractLeadingGermanArticle(target) || analysis.expectedArticle || "die";
      for (const pl of pluralForms) {
        push(`${leadArt} ${pl}`, [leadArt]);
      }
    }
    return out;
  }

  const isSeparableVerbTarget =
    /\s+\/\s+/.test(target) && String(w?.type || "").toLowerCase() === "verb";

  if (target.includes("/") && !/ob\s*\/\s*wie/i.test(target) && !isSeparableVerbTarget) {
    const parts = target
      .split("/")
      .map((p) => p.trim())
      .filter((p) => p.length >= 2);
    if (parts.length >= 2) {
      for (const part of parts) {
        const partNoun = stripLeadingGermanArticle(part);
        const partClean = normalizedWord(partNoun);
        const arts: DefiniteArticleForm[] = [];
        const leadArt = extractLeadingGermanArticle(part);
        if (leadArt) arts.push(leadArt);
        for (const s of singularForms) {
          if (normalizedWord(s.noun) === partClean && s.article) {
            arts.push(s.article);
          }
        }
        if (pluralForms.some((p) => normalizedWord(p) === partClean)) {
          arts.push("die");
        }
        push(part, Array.from(new Set(arts)));
      }

      const beforeBlank = (sentence || effectiveSentence).split(/_{3,}/)[0] || "";
      const hasDeterminerBeforeBlank =
        /\b(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|kein|keine|keinen|keinem|keiner|mein|meine|dein|deine|sein|seine|ihr|ihre|unser|unsere|dieser|diese|dieses)\s*(?:[a-zäöüß-]+\s*){0,3}$/i.test(
          beforeBlank.trim(),
        );
      const isGenericMetaPrompt =
        !analysis.articleVisibleInPrompt && !hasDeterminerBeforeBlank;
      if (isGenericMetaPrompt) {
        for (const pl of pluralForms) {
          push(pl, ["die"]);
        }
      }
    }
  }

  if (analysis.isPlural || isLikelyPluralNounForm(target, w)) {
    if (/\s+und\s+/i.test(target)) {
      const undParts = target
        .split(/\s+und\s+/i)
        .map((p) => p.trim())
        .filter((p) => p.length >= 2);
      if (undParts.length === 2) {
        push(`${undParts[1]} und ${undParts[0]}`, pluralArts);
      }
      for (const part of undParts) {
        push(part, pluralArts);
      }
    }
    for (const pl of pluralForms) {
      push(pl, pluralArts);
    }
  }

  return out;
}

export function makeHint(target: string, lang: AppLang = "el"): string {
  const raw = String(target || "").trim();
  let primary = raw;
  const dualArt = raw.match(/^(?:der|die|das)\s*\/\s*(?:der|die|das)\s+(.+)$/i);
  if (dualArt) {
    primary = dualArt[1]!;
  } else if (/^(?:jdn\.?|jdm\.?|etw\.?)\s*\/\s*sich\s+/i.test(raw) || /^sich\s*\/\s*(?:jdn\.?|jdm\.?|etw\.?)\s+/i.test(raw)) {
    primary = raw.replace(/^(?:jdn\.?|jdm\.?|etw\.?)\s*\/\s*sich\s+/i, "").replace(/^sich\s*\/\s*(?:jdn\.?|jdm\.?|etw\.?)\s+/i, "");
  } else if (raw.includes("/") && !/ob\s*\/\s*wie/i.test(raw)) {
    primary = raw.split("/")[0]!.trim();
  }
  const t = coreForm(cleanLemmaAnnotations(primary));
  if (!t) return "";
  const parts = t.split(" ").map((p) => p.charAt(0) + new Array(p.length).join("_"));
  const suffix = getUiString(
    "grading.lettersSuffix",
    lang,
    undefined,
    lang === "el" ? "γράμματα" : "letters",
  );
  return (
    parts.join("  ") +
    "   (" +
    t.replace(/ /g, "").length +
    ` ${suffix})`
  );
}

export function nearReasonText(
  reason?: string,
  detail?: { article?: string; inputArticle?: string } | null,
  lang: AppLang = "el",
): string {
  const isEn = lang !== "el";
  if (reason === "umlaut") {
    return getUiString(
      "grading.near.umlaut",
      lang,
      undefined,
      isEn ? "Watch the umlauts (ä / ö / ü)." : "Προσοχή στα διαλυτικά (ä / ö / ü).",
    );
  }
  if (reason === "eszett") {
    return getUiString(
      "grading.near.eszett",
      lang,
      undefined,
      isEn ? "Watch the ß letter (instead of ss)." : "Προσοχή στο γράμμα ß (αντί για ss).",
    );
  }
  if (reason === "typo") {
    return getUiString(
      "grading.near.typo",
      lang,
      undefined,
      isEn ? "Minor typo (1 character)." : "Μικρό τυπογραφικό λάθος (1 γράμμα).",
    );
  }
  if (reason === "article_missing") {
    const base = getUiString(
      "grading.near.articleMissingBase",
      lang,
      undefined,
      isEn ? "Remember the article" : "Θυμήσου και το άρθρο",
    );
    return `${base}${detail?.article ? ` (${detail.article})` : ""}.`;
  }
  if (reason === "article_wrong") {
    if (detail?.inputArticle && detail?.article) {
      return getUiString(
        "grading.near.articleWrongDetailed",
        lang,
        { input: detail.inputArticle, expected: detail.article },
        isEn
          ? `You wrote “${detail.inputArticle}” instead of “${detail.article}”.`
          : `Έγραψες «${detail.inputArticle}» αντί για «${detail.article}».`,
      );
    }
    return getUiString(
      "grading.near.articleWrongGeneric",
      lang,
      undefined,
      isEn ? "Wrong article." : "Λάθος άρθρο.",
    );
  }
  if (reason === "lemma") {
    return getUiString(
      "grading.near.lemma",
      lang,
      undefined,
      isEn
        ? "You typed the base form — this sentence needs the inflected form."
        : "Έγραψες τη βασική μορφή — εδώ χρειάζεται η μορφή της πρότασης.",
    );
  }
  if (reason === "synonym") {
    return getUiString(
      "grading.near.synonym",
      lang,
      undefined,
      isEn
        ? "Valid synonym, though we are testing the target word here."
        : "Δεκτό συνώνυμο, αλλά εδώ ζητάμε τη λέξη-στόχο.",
    );
  }
  return "";
}

export function typedBorder(result: string | null): string {
  if (result === "exact") return "#2F5E45";
  if (result === "near" || result === "hinted" || result === "synonym") return "#9A6B2F";
  if (result === "wrong" || result === "article") return "#A63428";
  return "#DDD3C1";
}

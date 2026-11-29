import {
  coreForm,
  coreFormDe,
  distance,
  foldGerman,
  foldGreek,
  leadingArticleDe,
  type AppLang,
  type TypedDiagnosis,
  type Word,
} from "@/core";
import {
  analyzeArticleContext,
  coreNounFormDe,
  extractLeadingGermanArticle,
  isDefiniteArticle,
  stripLeadingGermanArticle,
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function checkTyped(input: any, w: Word, allWords?: Word[]) {
  const raw = String(input || "").trim();
  if (!raw) return { status: "empty" as const };
  const targetArt = leadingArticleDe(w.word) || String(w.article || "").toLowerCase();
  const inArt = extractLeadingGermanArticle(raw);
  const base = compareTyped(inArt ? stripLeadingGermanArticle(raw) : raw, w.word);
  if (base === "exact" || base === "near") {
    if (targetArt && inArt && inArt !== targetArt) {
      return { status: "article" as const, article: targetArt };
    }
    if (targetArt && !inArt) return { status: "near" as const, note: "article" as const };
    return { status: base };
  }
  const key = foldGerman(coreFormDe(raw));
  const syns: string[] = w.synonyms || [];
  if (syns.some((s) => foldGerman(coreFormDe(s)) === key)) return { status: "synonym" as const };
  if (allWords) {
    const mine = ((w.meaning && w.meaning.greek) || []).map(foldGreek);
    const other = allWords.find(
      (o) => o.word !== w.word && foldGerman(coreFormDe(o.word)) === key,
    );
    if (
      other &&
      ((other.meaning && other.meaning.greek) || [])
        .map(foldGreek)
        .some((g: string) => mine.indexOf(g) > -1)
    ) {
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
      return {
        status: "near",
        note: "article",
        reason: "article_missing",
        article: targetArt,
      };
    }
    if (res.status === "near") {
      return { status: "near", reason: classifyNearReason(coreNounFormDe(raw), coreNounFormDe(w.word)) };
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

  // 2. Article + noun hidden together inside the blank (e.g. "Ich sehe ______." -> "den Hund")
  if (analysis.role === "article_and_noun_blank" && analysis.expectedArticle) {
    const expectedArt = analysis.expectedArticle;
    const inputArt = extractLeadingGermanArticle(raw);
    const nounBase = compareTyped(
      stripLeadingGermanArticle(raw),
      stripLeadingGermanArticle(target),
    );
    if (nounBase === "exact" || nounBase === "near") {
      if (!inputArt) {
        return {
          status: "near",
          note: "article",
          reason: "article_missing",
          article: expectedArt,
        };
      }
      if (inputArt !== expectedArt) {
        return {
          status: "article",
          article: expectedArt,
          inputArticle: inputArt,
          reason: "article_wrong",
        };
      }
      if (nounBase === "exact") return { status: "exact" };
      return {
        status: "near",
        reason: classifyNearReason(coreNounFormDe(raw), coreNounFormDe(target)),
      };
    }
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
  const nounBase = compareTyped(inputArt ? stripLeadingGermanArticle(raw) : raw, target);

  if (analysis.shouldEvaluateArticle && analysis.expectedArticle && (nounBase === "exact" || nounBase === "near")) {
    const expectedArt = analysis.expectedArticle;
    const chosenArt = String(opts?.contextArticle || "").trim().toLowerCase() || inputArt;
    if (!chosenArt) {
      return { status: "near", note: "article", reason: "article_missing", article: expectedArt };
    }
    if (chosenArt !== expectedArt) {
      return {
        status: "article",
        article: expectedArt,
        inputArticle: chosenArt,
        reason: "article_wrong",
      };
    }
  } else if (
    !analysis.shouldEvaluateArticle &&
    inputArt &&
    (analysis.detectedArticle || analysis.expectedArticle) &&
    (nounBase === "exact" || nounBase === "near")
  ) {
    // Article was already visible in the prompt (not required), so bare noun is exact.
    // Only flag if the learner explicitly typed a conflicting wrong article.
    const validArticles = new Set(
      [analysis.detectedArticle, analysis.expectedArticle].filter(Boolean),
    );
    if (!validArticles.has(inputArt)) {
      const expectedArt = analysis.detectedArticle || analysis.expectedArticle;
      return {
        status: "article",
        article: expectedArt,
        inputArticle: inputArt,
        reason: "article_wrong",
      };
    }
  }

  if (nounBase === "exact") return { status: "exact" };
  if (nounBase === "near") {
    return { status: "near", reason: classifyNearReason(coreNounFormDe(raw), coreNounFormDe(target)) };
  }
  if (compareTyped(raw, w.word) === "exact") return { status: "wrong", reason: "lemma" };
  const key = foldGerman(coreFormDe(raw));
  if ((w.synonyms || []).some((s: string) => foldGerman(coreFormDe(s)) === key)) {
    return { status: "wrong", reason: "synonym" };
  }
  return { status: "wrong" };
}

export function makeHint(target: string, lang: AppLang = "el"): string {
  const t = coreForm(target);
  if (!t) return "";
  const parts = t.split(" ").map((p) => p.charAt(0) + new Array(p.length).join("_"));
  return (
    parts.join("  ") +
    "   (" +
    t.replace(/ /g, "").length +
    (lang === "en" ? " letters)" : " γράμματα)")
  );
}

export function nearReasonText(
  reason?: string,
  detail?: { article?: string; inputArticle?: string } | null,
  lang: AppLang = "el",
): string {
  if (lang === "en") {
    if (reason === "umlaut") return "Watch the umlauts (ä / ö / ü).";
    if (reason === "eszett") return "Watch the ß letter (instead of ss).";
    if (reason === "typo") return "Minor typo (1 character).";
    if (reason === "article_missing") {
      return `Remember the article${detail?.article ? ` (${detail.article})` : ""}.`;
    }
    if (reason === "article_wrong") {
      return detail?.inputArticle && detail?.article
        ? `You wrote “${detail.inputArticle}” instead of “${detail.article}”.`
        : "Wrong article.";
    }
    if (reason === "lemma") {
      return "You typed the base form — this sentence needs the inflected form.";
    }
    if (reason === "synonym") {
      return "Valid synonym, though we are testing the target word here.";
    }
    return "";
  }
  if (reason === "umlaut") return "Προσοχή στα διαλυτικά (ä / ö / ü).";
  if (reason === "eszett") return "Προσοχή στο γράμμα ß (αντί για ss).";
  if (reason === "typo") return "Μικρό τυπογραφικό λάθος (1 γράμμα).";
  if (reason === "article_missing") {
    return `Θυμήσου και το άρθρο${detail?.article ? ` (${detail.article})` : ""}.`;
  }
  if (reason === "article_wrong") {
    return detail?.inputArticle && detail?.article
      ? `Έγραψες «${detail.inputArticle}» αντί για «${detail.article}».`
      : "Λάθος άρθρο.";
  }
  if (reason === "lemma") {
    return "Έγραψες τη βασική μορφή — εδώ χρειάζεται η μορφή της πρότασης.";
  }
  if (reason === "synonym") return "Δεκτό συνώνυμο, αλλά εδώ ζητάμε τη λέξη-στόχο.";
  return "";
}

export function typedBorder(result: string | null): string {
  if (result === "exact") return "#2B6E47";
  if (result === "near" || result === "hinted" || result === "synonym") return "#8A5B1A";
  if (result === "wrong" || result === "article") return "#B83B2E";
  return "#D9D0BE";
}

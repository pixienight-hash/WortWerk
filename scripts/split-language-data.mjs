import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const SRC_VOCAB_CANDIDATES = [
  path.join(ROOT, "src/data/vocab-seed.json"),
  "/tmp/ww-baseline-backup/vocab-seed.json",
];
const SRC_SENT_CANDIDATES = [
  path.join(ROOT, "src/data/sentences.json"),
  "/tmp/ww-baseline-backup/sentences.json",
];
const SRC_PREFIX_CANDIDATES = [
  "/tmp/ww-baseline-backup/prefixes.ts",
  path.join(ROOT, "src/modules/word-families/data/prefixes.ts"),
];

function findExisting(paths) {
  for (const p of paths) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`None of the candidate files exist: ${paths.join(", ")}`);
}

// Canonical helpers matching src/core/utils/index.ts & src/modules/vocabulary/services/normalize.ts EXACTLY
function hash(s) {
  let n = 2166136261;
  for (const c of s) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return (n >>> 0).toString(36);
}

function normalizedWord(s) {
  return String(s || "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(?:(?:der|die|das)\s*\/\s*(?:der|die|das)\s+|(?:der|die|das)\s+)+/i, "")
    .replace(/[.,;:!?…]+$/u, "")
    .trim()
    .toLocaleLowerCase("de");
}

function pos(v) {
  return (
    {
      noun: "Nomen",
      nomen: "Nomen",
      verb: "Verb",
      adjective: "Adjektiv",
      adjektiv: "Adjektiv",
    }[String(v || "").toLowerCase()] ||
    v ||
    "Sonstiges"
  );
}

function list(v) {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

function senses(w) {
  return list(w.meaning?.greek?.length ? w.meaning.greek : w.meaning?.english)
    .map(normalizedWord)
    .sort();
}

function identity(w) {
  return JSON.stringify([normalizedWord(w.word), pos(w.type || w.pos), w.senseId || senses(w)]);
}

const SINGLE_ARTICLE_RE = /^(der|die|das)$/i;
const LEADING_COMPOUND_ART_RE = /^(?:der|die|das)\s*\/\s*(?:der|die|das)\s+/i;
const LEADING_REPEATED_ART_RE = /^((?:(?:der|die|das)\s+)+)/i;

function computeCanonicalWordId(raw) {
  if (raw.id != null && String(raw.id).trim() !== "") return String(raw.id).trim();
  let word = String(raw.word || "").normalize("NFC").trim().replace(/\s+/g, " ");
  let article = typeof raw.article === "string" ? raw.article.trim().replace(/\s+/g, " ") : "";
  while (LEADING_COMPOUND_ART_RE.test(word)) {
    const rest = word.replace(LEADING_COMPOUND_ART_RE, "").trim();
    if (/^(?:der|die|das)(?:\s|\/)/i.test(rest)) word = rest;
    else break;
  }
  const multiArtMatch = word.match(/^((?:(?:der|die|das)\s+){2,})(.+)$/i);
  if (multiArtMatch && multiArtMatch[1] && multiArtMatch[2]) {
    const tokens = multiArtMatch[1].trim().split(/\s+/).map((t) => t.toLowerCase());
    const rest = multiArtMatch[2].trim();
    if (rest) {
      const keepArt = tokens[tokens.length - 1];
      word = `${keepArt} ${rest}`;
      if (!article || !SINGLE_ARTICLE_RE.test(article) || !tokens.includes(article.toLowerCase())) {
        article = keepArt;
      } else if (tokens.every((t) => t === article.toLowerCase())) {
        word = `${article.toLowerCase()} ${rest}`;
      } else {
        article = keepArt;
      }
    }
  }
  const type = pos(raw.type || raw.pos);
  const isSentenceExpression = type === "Ausdruck" && word.split(/\s+/).length >= 4 && /[.!?]|,/.test(word);
  if (!isSentenceExpression && article && SINGLE_ARTICLE_RE.test(article)) {
    const canonArt = article.toLowerCase();
    const startsWithSlashArticle = /^(?:der|die|das)\s*\/\s*(?:der|die|das)\s+/i.test(word);
    const existingLead = word.match(LEADING_REPEATED_ART_RE)?.[1]?.trim().toLowerCase() || "";
    if (!startsWithSlashArticle && !existingLead) {
      word = `${canonArt} ${word}`;
    }
  }
  const temp = {
    ...raw,
    word,
    type,
    meaning: {
      greek: list(raw.meaning?.greek ?? raw.meaning?.el ?? raw.meaning_el ?? raw.greek),
      english: list(raw.meaning?.english ?? raw.meaning?.en ?? raw.meaning_en ?? raw.english),
    },
  };
  return `ww-${hash(identity(temp))}`;
}

const GREEK_SCRIPT_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;

function splitInlineTermNote(raw) {
  const text = String(raw || "");
  if (!GREEK_SCRIPT_RE.test(text)) {
    return { base: text, elNote: null, enNote: null };
  }
  // Parenthetical Greek note at the end: "die Oberschenkel (ανάλογα με τα συμφραζόμενα)"
  const parenMatch = text.match(/^(.+?)(\s+\([^)]+\))$/);
  if (parenMatch && parenMatch[1] && parenMatch[2]) {
    const base = parenMatch[1];
    const elNote = parenMatch[2];
    let enNote = null;
    if (elNote.includes("(ανάλογα με τα συμφραζόμενα)")) {
      enNote = " (depending on context)";
    } else if (elNote.includes("(σε αρνητικά συμφραζόμενα)")) {
      enNote = " (in negative contexts)";
    }
    return { base, elNote, enNote };
  }
  // Dash gloss: "Enthusiasmus – ενθουσιασμός"
  const dashMatch = text.match(/^(.+?)(\s+[–—-]\s+.+)$/);
  if (dashMatch && dashMatch[1] && dashMatch[2]) {
    return { base: dashMatch[1], elNote: dashMatch[2], enNote: null };
  }
  return { base: text, elNote: null, enNote: null };
}

function parsePrefixesTs(tsPath) {
  const code = fs.readFileSync(tsPath, "utf8");
  const stripped = code
    .replace(/export interface PrefixInfo \{[\s\S]*?\}\s*/m, "")
    .replace(/export const PREFIX_MEANINGS:\s*Record<string,\s*PrefixInfo>\s*=/g, "const PREFIX_MEANINGS =")
    .replace(/export const PREFIX_MEANINGS_EN:\s*Record<string,\s*PrefixInfo>\s*=/g, "const PREFIX_MEANINGS_EN =");
  const sandbox = { result: null };
  vm.runInNewContext(`${stripped}\nresult = { PREFIX_MEANINGS, PREFIX_MEANINGS_EN };`, sandbox);
  return sandbox.result;
}

const UI_EL = {
  "wordTypes.Nomen": "Nomen",
  "wordTypes.Verb": "Verb",
  "wordTypes.Adjektiv": "Adj.",
  "wordTypes.default": "Wort",
  "phraseTypes.everyday_expression": "Καθημερινή έκφραση",
  "phraseTypes.polite_request": "Ευγενικό αίτημα",
  "phraseTypes.polite_question": "Ευγενική ερώτηση",
  "phraseTypes.idiom": "Ιδιωματισμός",
  "phraseTypes.fixed_expression": "Σταθερή έκφραση",
  "phraseTypes.sentence": "Πρόταση",
  "phraseTypes.sentence_pattern": "Μοτίβο πρότασης",
  "phraseTypes.professional_expression": "Επαγγελματική έκφραση",
  "grading.lettersSuffix": "γράμματα",
  "grading.near.umlaut": "Προσοχή στα διαλυτικά (ä / ö / ü).",
  "grading.near.eszett": "Προσοχή στο γράμμα ß (αντί για ss).",
  "grading.near.typo": "Μικρό τυπογραφικό λάθος (1 γράμμα).",
  "grading.near.articleMissingBase": "Θυμήσου και το άρθρο",
  "grading.near.articleWrongGeneric": "Λάθος άρθρο.",
  "grading.near.articleWrongDetailed": "Έγραψες «{input}» αντί για «{expected}».",
  "grading.near.lemma": "Έγραψες τη βασική μορφή — εδώ χρειάζεται η μορφή της πρότασης.",
  "grading.near.synonym": "Δεκτό συνώνυμο, αλλά εδώ ζητάμε τη λέξη-στόχο.",
  "sentenceEval.empty": "Δεν πληκτρολογήθηκε απάντηση.",
  "sentenceEval.exact": "Ακριβώς σωστό!",
  "sentenceEval.exactAlt": "Ακριβώς σωστό (εναλλακτική διατύπωση)!",
  "sentenceEval.missingWords": "Λείπουν λέξεις από την πρόταση — έλεγξε ολόκληρη τη δομή.",
  "sentenceEval.extraWords": "Υπάρχουν επιπλέον ή διαφορετικές λέξεις στη δομή της πρότασης.",
  "sentenceEval.typoCaseOrUmlaut": "Σχεδόν σωστό — μικρή διαφορά σε κεφαλαία ή διαλυτικά (ä/ö/ü/ß).",
  "sentenceEval.typoSpelling": "Σχεδόν σωστό — μικρό ορθογραφικό λάθος. Δες τη σωστή γραφή παρακάτω.",
  "sentenceEval.wrong": "Λανθασμένη απάντηση — έλεγξε τις λέξεις και τη σειρά τους.",
  "sentenceImport.empty": "Επικόλλησε ένα έγκυρο JSON αντικείμενο ή JSON πίνακα προτάσεων.",
  "exprEval.empty": "Κενή απάντηση.",
  "exprEval.exact": "Ακριβώς σωστό!",
  "exprEval.typo": "Σχεδόν σωστό — μικρό ορθογραφικό λάθος.",
  "exprEval.wrong": "Λανθασμένη απάντηση — δες τη σωστή γερμανική έκφραση παρακάτω.",
  "families.linkedCards": " · {count} με δική τους καρτέλα",
  "families.separable": "trennbar",
  "stats.weekday.0": "Κυρ",
  "stats.weekday.1": "Δευ",
  "stats.weekday.2": "Τρί",
  "stats.weekday.3": "Τετ",
  "stats.weekday.4": "Πέμ",
  "stats.weekday.5": "Παρ",
  "stats.weekday.6": "Σάβ",
  "stats.duration.lt1": "<1 λεπτό",
  "stats.duration.min": "{m} λεπτά",
  "stats.duration.hm": "{h} ώρ. {m} λεπ.",
  "stats.duration.h": "{h} ώρες",
  "stats.compactDuration.zero": "0 λ.",
  "stats.compactDuration.lt1": "<1 λ.",
  "stats.compactDuration.min": "{m} λ.",
  "stats.compactDuration.hm": "{h}ώ {m}λ",
  "stats.compactDuration.h": "{h}ώ",
};

const UI_EN = {
  "wordTypes.Nomen": "Noun",
  "wordTypes.Verb": "Verb",
  "wordTypes.Adjektiv": "Adj.",
  "wordTypes.Adverb": "Adverb",
  "wordTypes.Ausdruck": "Expression",
  "wordTypes.Präposition": "Preposition",
  "wordTypes.Konjunktion": "Conjunction",
  "wordTypes.Partikel": "Particle",
  "wordTypes.Nomenverbindung": "Noun collocation",
  "wordTypes.Verbverbindung": "Verb collocation",
  "wordTypes.Adjektivische Verbindung": "Adjective phrase",
  "wordTypes.Sonstiges": "Other",
  "wordTypes.default": "Word",
  "phraseTypes.everyday_expression": "Everyday expression",
  "phraseTypes.polite_request": "Polite request",
  "phraseTypes.polite_question": "Polite question",
  "phraseTypes.idiom": "Idiom",
  "phraseTypes.fixed_expression": "Fixed expression",
  "phraseTypes.sentence": "Sentence",
  "phraseTypes.sentence_pattern": "Sentence pattern",
  "phraseTypes.professional_expression": "Professional expression",
  "grading.lettersSuffix": "letters",
  "grading.near.umlaut": "Watch the umlauts (ä / ö / ü).",
  "grading.near.eszett": "Watch the ß letter (instead of ss).",
  "grading.near.typo": "Minor typo (1 character).",
  "grading.near.articleMissingBase": "Remember the article",
  "grading.near.articleWrongGeneric": "Wrong article.",
  "grading.near.articleWrongDetailed": "You wrote “{input}” instead of “{expected}”.",
  "grading.near.lemma": "You typed the base form — this sentence needs the inflected form.",
  "grading.near.synonym": "Valid synonym, though we are testing the target word here.",
  "sentenceEval.empty": "No answer entered.",
  "sentenceEval.exact": "Exactly right!",
  "sentenceEval.exactAlt": "Exactly right (accepted alternative)!",
  "sentenceEval.missingWords": "Words are missing from the sentence — check the full structure.",
  "sentenceEval.extraWords": "There are extra or different words in the sentence structure.",
  "sentenceEval.typoCaseOrUmlaut": "Almost right — minor capitalization or umlaut/ß difference (ä/ö/ü/ß).",
  "sentenceEval.typoSpelling": "Almost right — minor spelling typo. Check the exact spelling below.",
  "sentenceEval.wrong": "Incorrect answer — check the words and their order.",
  "sentenceImport.empty": "Paste a valid JSON object or JSON array of sentences.",
  "exprEval.empty": "Empty answer.",
  "exprEval.exact": "Exactly right!",
  "exprEval.typo": "Almost right — minor spelling typo.",
  "exprEval.wrong": "Incorrect — compare with the German expression below.",
  "families.linkedCards": " · {count} with own card",
  "families.separable": "separable",
  "stats.weekday.0": "Sun",
  "stats.weekday.1": "Mon",
  "stats.weekday.2": "Tue",
  "stats.weekday.3": "Wed",
  "stats.weekday.4": "Thu",
  "stats.weekday.5": "Fri",
  "stats.weekday.6": "Sat",
  "stats.duration.lt1": "<1 min",
  "stats.duration.min": "{m} min",
  "stats.duration.hm": "{h}h {m}m",
  "stats.duration.h": "{h}h",
  "stats.compactDuration.zero": "0m",
  "stats.compactDuration.lt1": "<1m",
  "stats.compactDuration.min": "{m}m",
  "stats.compactDuration.hm": "{h}h {m}m",
  "stats.compactDuration.h": "{h}h",
};

const WORD_TYPES_EL = {
  Nomen: "Nomen",
  Verb: "Verb",
  Adjektiv: "Adj.",
};

const WORD_TYPES_EN = {
  Nomen: "Noun",
  Verb: "Verb",
  Adjektiv: "Adj.",
  Adverb: "Adverb",
  Ausdruck: "Expression",
  Präposition: "Preposition",
  Konjunktion: "Conjunction",
  Partikel: "Particle",
  Nomenverbindung: "Noun collocation",
  Verbverbindung: "Verb collocation",
  "Adjektivische Verbindung": "Adjective phrase",
  Sonstiges: "Other",
};

const PHRASE_TYPES_EL = {
  everyday_expression: "Καθημερινή έκφραση",
  polite_request: "Ευγενικό αίτημα",
  polite_question: "Ευγενική ερώτηση",
  idiom: "Ιδιωματισμός",
  fixed_expression: "Σταθερή έκφραση",
  sentence: "Πρόταση",
  sentence_pattern: "Μοτίβο πρότασης",
  professional_expression: "Επαγγελματική έκφραση",
};

const PHRASE_TYPES_EN = {
  everyday_expression: "Everyday expression",
  polite_request: "Polite request",
  polite_question: "Polite question",
  idiom: "Idiom",
  fixed_expression: "Fixed expression",
  sentence: "Sentence",
  sentence_pattern: "Sentence pattern",
  professional_expression: "Professional expression",
};

function main() {
  const vocabPath = findExisting(SRC_VOCAB_CANDIDATES);
  const sentPath = findExisting(SRC_SENT_CANDIDATES);
  const prefixPath = findExisting(SRC_PREFIX_CANDIDATES);

  const vocabRaw = JSON.parse(fs.readFileSync(vocabPath, "utf8"));
  const sentRaw = JSON.parse(fs.readFileSync(sentPath, "utf8"));
  const { PREFIX_MEANINGS, PREFIX_MEANINGS_EN } = parsePrefixesTs(prefixPath);

  const vocabCore = [];
  const vocabEl = {};
  const vocabEn = {};
  const seenIds = new Set();

  for (const raw of vocabRaw) {
    const id = computeCanonicalWordId(raw);
    if (seenIds.has(id)) {
      throw new Error(`Duplicate canonical ID ${id} for ${raw.word}`);
    }
    seenIds.add(id);

    const core = { id, word: raw.word, type: raw.type };
    if (raw.cefr !== undefined) core.cefr = raw.cefr;
    if (raw.article !== undefined) core.article = raw.article;
    if (raw.plural !== undefined) core.plural = raw.plural;
    if (raw.exercise !== undefined) core.exercise = raw.exercise;
    if (raw.tags !== undefined) core.tags = raw.tags;
    if (raw.stem !== undefined) core.stem = raw.stem;
    if (raw.dateAdded !== undefined) core.dateAdded = raw.dateAdded;

    const elEntry = {};
    const enEntry = {};

    const greekMeanings = Array.isArray(raw.meaning?.greek) ? raw.meaning.greek : [];
    const enMeanings = Array.isArray(raw.meaning?.english) ? raw.meaning.english : [];
    if (greekMeanings.length > 0) elEntry.meanings = greekMeanings;
    if (enMeanings.length > 0) enEntry.meanings = enMeanings;

    if (typeof raw.usage === "string" && raw.usage) elEntry.usage = raw.usage;
    if (typeof raw.usageEn === "string" && raw.usageEn) enEntry.usage = raw.usageEn;

    if (typeof raw.memoryHook === "string" && raw.memoryHook) elEntry.memoryHook = raw.memoryHook;
    if (typeof raw.memoryHookEn === "string" && raw.memoryHookEn) enEntry.memoryHook = raw.memoryHookEn;

    if (typeof raw.etymology === "string" && raw.etymology) elEntry.etymology = raw.etymology;
    if (typeof raw.etymologyEn === "string" && raw.etymologyEn) enEntry.etymology = raw.etymologyEn;

    if (typeof raw.funFact === "string" && raw.funFact) elEntry.funFact = raw.funFact;
    if (typeof raw.funFactEn === "string" && raw.funFactEn) enEntry.funFact = raw.funFactEn;

    // Synonyms & Antonyms (strip inline Greek notes into pack notes so core stays 100% pure German)
    if (Array.isArray(raw.synonyms)) {
      const coreSyns = [];
      const elNotes = {};
      const enNotes = {};
      raw.synonyms.forEach((syn, idx) => {
        const { base, elNote, enNote } = splitInlineTermNote(syn);
        coreSyns.push(base);
        if (elNote) elNotes[String(idx)] = elNote;
        if (enNote) enNotes[String(idx)] = enNote;
      });
      core.synonyms = coreSyns;
      if (Object.keys(elNotes).length) elEntry.synonymNotes = elNotes;
      if (Object.keys(enNotes).length) enEntry.synonymNotes = enNotes;
    }

    if (Array.isArray(raw.antonyms)) {
      const coreAnts = [];
      const elNotes = {};
      const enNotes = {};
      raw.antonyms.forEach((ant, idx) => {
        const { base, elNote, enNote } = splitInlineTermNote(ant);
        coreAnts.push(base);
        if (elNote) elNotes[String(idx)] = elNote;
        if (enNote) enNotes[String(idx)] = enNote;
      });
      core.antonyms = coreAnts;
      if (Object.keys(elNotes).length) elEntry.antonymNotes = elNotes;
      if (Object.keys(enNotes).length) enEntry.antonymNotes = enNotes;
    }

    // Examples
    if (Array.isArray(raw.examples)) {
      const coreEx = [];
      const elEx = {};
      const enEx = {};
      raw.examples.forEach((ex, idx) => {
        const cEx = { de: ex.de };
        if (ex.target !== undefined) cEx.target = ex.target;
        coreEx.push(cEx);
        if (typeof ex.el === "string" && ex.el !== "") elEx[String(idx)] = ex.el;
        if (typeof ex.en === "string" && ex.en !== "") enEx[String(idx)] = ex.en;
      });
      core.examples = coreEx;
      if (Object.keys(elEx).length) elEntry.exampleTranslations = elEx;
      if (Object.keys(enEx).length) enEntry.exampleTranslations = enEx;
    }

    // PrefixFamily
    if (Array.isArray(raw.prefixFamily)) {
      const corePf = [];
      const elPf = {};
      const enPf = {};
      raw.prefixFamily.forEach((pf, idx) => {
        const cPf = { ...pf };
        delete cPf.meaning;
        delete cPf.meaningEn;
        corePf.push(cPf);
        if (typeof pf.meaning === "string" && pf.meaning !== "") elPf[String(idx)] = pf.meaning;
        if (typeof pf.meaningEn === "string" && pf.meaningEn !== "") enPf[String(idx)] = pf.meaningEn;
      });
      core.prefixFamily = corePf;
      if (Object.keys(elPf).length) elEntry.prefixFamilyMeanings = elPf;
      if (Object.keys(enPf).length) enEntry.prefixFamilyMeanings = enPf;
    }

    // Family (verbs, nouns, adjectives)
    if (raw.family !== undefined) {
      if (raw.family === null) {
        core.family = null;
      } else {
        const coreFam = {};
        const elFam = {};
        const enFam = {};
        for (const grp of Object.keys(raw.family)) {
          const items = raw.family[grp];
          if (!Array.isArray(items)) {
            coreFam[grp] = items;
            continue;
          }
          const cItems = [];
          const elGrp = {};
          const enGrp = {};
          items.forEach((it, idx) => {
            const cIt = { ...it };
            delete cIt.meaning;
            delete cIt.meaningEn;
            cItems.push(cIt);
            if (typeof it.meaning === "string" && it.meaning !== "") elGrp[String(idx)] = it.meaning;
            if (typeof it.meaningEn === "string" && it.meaningEn !== "") enGrp[String(idx)] = it.meaningEn;
          });
          coreFam[grp] = cItems;
          if (Object.keys(elGrp).length) elFam[grp] = elGrp;
          if (Object.keys(enGrp).length) enFam[grp] = enGrp;
        }
        core.family = coreFam;
        if (Object.keys(elFam).length) elEntry.familyMeanings = elFam;
        if (Object.keys(enFam).length) enEntry.familyMeanings = enFam;
      }
    }

    vocabCore.push(core);
    if (Object.keys(elEntry).length) vocabEl[id] = elEntry;
    if (Object.keys(enEntry).length) vocabEn[id] = enEntry;
  }

  // Sentences / Phrases
  const sentencesCore = [];
  const phrasesEl = {};
  const phrasesEn = {};
  for (const s of sentRaw) {
    const core = {
      id: s.id,
      sentence: s.sentence,
      type: s.type,
      cefr: s.cefr,
      context: s.context,
      grammar: s.grammar,
      structure: s.structure,
      examples: (s.examples || []).map((ex) => ({ de: ex.de })),
      alternatives: s.alternatives || [],
      synonyms: s.synonyms || [],
      tags: s.tags || [],
    };
    sentencesCore.push(core);

    const elP = {};
    const enP = {};
    if (typeof s.meaning?.el === "string" && s.meaning.el) elP.meaning = s.meaning.el;
    if (typeof s.meaning?.en === "string" && s.meaning.en) enP.meaning = s.meaning.en;
    if (typeof s.usage === "string" && s.usage) elP.usage = s.usage;
    if (typeof s.usageEn === "string" && s.usageEn) enP.usage = s.usageEn;
    if (typeof s.memoryHook === "string" && s.memoryHook) elP.memoryHook = s.memoryHook;
    if (typeof s.memoryHookEn === "string" && s.memoryHookEn) enP.memoryHook = s.memoryHookEn;
    const elEx = {};
    const enEx = {};
    (s.examples || []).forEach((ex, idx) => {
      if (typeof ex.el === "string" && ex.el !== "") elEx[String(idx)] = ex.el;
      if (typeof ex.en === "string" && ex.en !== "") enEx[String(idx)] = ex.en;
    });
    if (Object.keys(elEx).length) elP.exampleTranslations = elEx;
    if (Object.keys(enEx).length) enP.exampleTranslations = enEx;

    if (Object.keys(elP).length) phrasesEl[s.id] = elP;
    if (Object.keys(enP).length) phrasesEn[s.id] = enP;
  }

  // Prefixes
  const prefixesCore = Object.keys(PREFIX_MEANINGS);

  const elPack = {
    format: "wortwerk-language-pack",
    schemaVersion: 1,
    lang: "el",
    nativeName: "Ελληνικά",
    shortLabel: "ΕΛ",
    version: "1.0.0",
    wordTypes: WORD_TYPES_EL,
    phraseTypes: PHRASE_TYPES_EL,
    prefixes: PREFIX_MEANINGS,
    ui: UI_EL,
    vocab: vocabEl,
    phrases: phrasesEl,
  };

  const enPack = {
    format: "wortwerk-language-pack",
    schemaVersion: 1,
    lang: "en",
    nativeName: "English",
    shortLabel: "EN",
    version: "1.0.0",
    wordTypes: WORD_TYPES_EN,
    phraseTypes: PHRASE_TYPES_EN,
    prefixes: PREFIX_MEANINGS_EN,
    ui: UI_EN,
    vocab: vocabEn,
    phrases: phrasesEn,
  };

  fs.mkdirSync(path.join(ROOT, "src/data/core"), { recursive: true });
  fs.mkdirSync(path.join(ROOT, "src/data/packs"), { recursive: true });

  fs.writeFileSync(path.join(ROOT, "src/data/core/vocab-core.json"), JSON.stringify(vocabCore, null, 2) + "\n");
  fs.writeFileSync(path.join(ROOT, "src/data/core/sentences-core.json"), JSON.stringify(sentencesCore, null, 2) + "\n");
  fs.writeFileSync(path.join(ROOT, "src/data/core/prefixes-core.json"), JSON.stringify(prefixesCore, null, 2) + "\n");
  fs.writeFileSync(path.join(ROOT, "src/data/packs/el.pack.json"), JSON.stringify(elPack, null, 2) + "\n");
  fs.writeFileSync(path.join(ROOT, "src/data/packs/en.pack.json"), JSON.stringify(enPack, null, 2) + "\n");

  // Strict zero-data-loss verification against original baseline
  if (vocabCore.length !== vocabRaw.length) throw new Error("Vocab length mismatch!");
  if (sentencesCore.length !== sentRaw.length) throw new Error("Sentences length mismatch!");

  for (let i = 0; i < vocabCore.length; i++) {
    const core = vocabCore[i];
    const orig = vocabRaw[i];
    const elT = vocabEl[core.id] || {};
    const enT = vocabEn[core.id] || {};

    // Reconstruct exact object (excluding legacy `learning`)
    const reconstructed = {
      ...core,
      meaning: {
        greek: elT.meanings || [],
        english: enT.meanings || [],
      },
      usage: elT.usage ?? (orig.usage === "" ? "" : undefined),
      ...(enT.usage !== undefined ? { usageEn: enT.usage } : {}),
      memoryHook: elT.memoryHook ?? (orig.memoryHook === "" ? "" : undefined),
      ...(enT.memoryHook !== undefined ? { memoryHookEn: enT.memoryHook } : {}),
      etymology: elT.etymology ?? (orig.etymology === "" ? "" : undefined),
      ...(enT.etymology !== undefined ? { etymologyEn: enT.etymology } : {}),
      funFact: elT.funFact ?? (orig.funFact === "" ? "" : undefined),
      ...(enT.funFact !== undefined ? { funFactEn: enT.funFact } : {}),
    };
    if (reconstructed.usage === undefined) delete reconstructed.usage;
    if (reconstructed.memoryHook === undefined) delete reconstructed.memoryHook;
    if (reconstructed.etymology === undefined) delete reconstructed.etymology;
    if (reconstructed.funFact === undefined) delete reconstructed.funFact;
    delete reconstructed.id;

    if (Array.isArray(core.synonyms)) {
      reconstructed.synonyms = core.synonyms.map((s, idx) => s + (elT.synonymNotes?.[String(idx)] || ""));
    }
    if (Array.isArray(core.antonyms)) {
      reconstructed.antonyms = core.antonyms.map((a, idx) => a + (elT.antonymNotes?.[String(idx)] || ""));
    }
    if (Array.isArray(core.examples)) {
      reconstructed.examples = core.examples.map((ex, idx) => ({
        ...ex,
        ...(elT.exampleTranslations?.[String(idx)] !== undefined ? { el: elT.exampleTranslations[String(idx)] } : {}),
        ...(enT.exampleTranslations?.[String(idx)] !== undefined ? { en: enT.exampleTranslations[String(idx)] } : {}),
      }));
    }
    if (Array.isArray(core.prefixFamily)) {
      reconstructed.prefixFamily = core.prefixFamily.map((pf, idx) => ({
        ...pf,
        ...(elT.prefixFamilyMeanings?.[String(idx)] !== undefined ? { meaning: elT.prefixFamilyMeanings[String(idx)] } : {}),
        ...(enT.prefixFamilyMeanings?.[String(idx)] !== undefined ? { meaningEn: enT.prefixFamilyMeanings[String(idx)] } : {}),
      }));
    }
    if (core.family && typeof core.family === "object") {
      const rf = {};
      for (const grp of Object.keys(core.family)) {
        rf[grp] = core.family[grp].map((it, idx) => ({
          ...it,
          ...(elT.familyMeanings?.[grp]?.[String(idx)] !== undefined ? { meaning: elT.familyMeanings[grp][String(idx)] } : {}),
          ...(enT.familyMeanings?.[grp]?.[String(idx)] !== undefined ? { meaningEn: enT.familyMeanings[grp][String(idx)] } : {}),
        }));
      }
      reconstructed.family = rf;
    }

    const origMinusLearning = { ...orig };
    delete origMinusLearning.learning;

    // Sort keys deterministically to compare cleanly
    assert.deepStrictEqual(reconstructed.meaning, origMinusLearning.meaning);
    assert.strictEqual(reconstructed.usage, origMinusLearning.usage);
    assert.strictEqual(reconstructed.usageEn, origMinusLearning.usageEn);
    assert.strictEqual(reconstructed.memoryHook, origMinusLearning.memoryHook);
    assert.strictEqual(reconstructed.memoryHookEn, origMinusLearning.memoryHookEn);
    assert.strictEqual(reconstructed.etymology, origMinusLearning.etymology);
    assert.strictEqual(reconstructed.etymologyEn, origMinusLearning.etymologyEn);
    assert.strictEqual(reconstructed.funFact, origMinusLearning.funFact);
    assert.strictEqual(reconstructed.funFactEn, origMinusLearning.funFactEn);
    assert.deepStrictEqual(reconstructed.synonyms, origMinusLearning.synonyms);
    assert.deepStrictEqual(reconstructed.antonyms, origMinusLearning.antonyms);
    assert.deepStrictEqual(reconstructed.examples, origMinusLearning.examples);
    assert.deepStrictEqual(reconstructed.prefixFamily, origMinusLearning.prefixFamily);
    assert.deepStrictEqual(reconstructed.family, origMinusLearning.family);
    // Check zero Greek leakage in core
    if (GREEK_SCRIPT_RE.test(JSON.stringify(core))) {
      throw new Error(`Greek text leaked into German Core for ${orig.word}`);
    }
  }

  for (let i = 0; i < sentencesCore.length; i++) {
    const core = sentencesCore[i];
    const orig = sentRaw[i];
    if (GREEK_SCRIPT_RE.test(JSON.stringify(core))) {
      throw new Error(`Greek text leaked into Sentences Core for ${core.id}`);
    }
    const elT = phrasesEl[core.id] || {};
    const enT = phrasesEn[core.id] || {};
    if ((elT.meaning || "") !== (orig.meaning?.el || "")) throw new Error(`Sentence EL meaning mismatch ${core.id}`);
    if ((enT.meaning || "") !== (orig.meaning?.en || "")) throw new Error(`Sentence EN meaning mismatch ${core.id}`);
    if ((elT.usage || "") !== (orig.usage || "")) throw new Error(`Sentence EL usage mismatch ${core.id}`);
    if ((enT.usage || "") !== (orig.usageEn || "")) throw new Error(`Sentence EN usage mismatch ${core.id}`);
    if ((elT.memoryHook || "") !== (orig.memoryHook || "")) throw new Error(`Sentence EL hook mismatch ${core.id}`);
    if ((enT.memoryHook || "") !== (orig.memoryHookEn || "")) throw new Error(`Sentence EN hook mismatch ${core.id}`);
  }

  console.log(
    JSON.stringify(
      {
        status: "ok",
        vocabCoreCount: vocabCore.length,
        sentencesCoreCount: sentencesCore.length,
        prefixesCoreCount: prefixesCore.length,
        bytes: {
          vocabCore: fs.statSync(path.join(ROOT, "src/data/core/vocab-core.json")).size,
          sentencesCore: fs.statSync(path.join(ROOT, "src/data/core/sentences-core.json")).size,
          prefixesCore: fs.statSync(path.join(ROOT, "src/data/core/prefixes-core.json")).size,
          elPack: fs.statSync(path.join(ROOT, "src/data/packs/el.pack.json")).size,
          enPack: fs.statSync(path.join(ROOT, "src/data/packs/en.pack.json")).size,
        },
      },
      null,
      2,
    ),
  );
}

main();

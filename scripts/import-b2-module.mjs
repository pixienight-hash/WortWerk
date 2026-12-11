import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CORE_PATH = path.join(ROOT, "src/data/core/vocab-core.json");
const EL_PACK_PATH = path.join(ROOT, "src/data/packs/el.pack.json");
const EN_PACK_PATH = path.join(ROOT, "src/data/packs/en.pack.json");
const DATA_DIR = path.join(ROOT, "src/data");

const GREEK_SCRIPT_RE = /[\u0370-\u03FF\u1F00-\u1FFF]/;
const ARABIC_SCRIPT_RE = /[\u0600-\u06FF]/;
const SINGLE_ARTICLE_RE = /^(der|die|das)$/i;
const LEADING_COMPOUND_ART_RE = /^(?:der|die|das)\s*\/\s*(?:der|die|das)\s+/i;
const LEADING_REPEATED_ART_RE = /^((?:(?:der|die|das)\s+)+)/i;

const SEPARABLE_PREFIXES = new Set([
  "ab",
  "an",
  "auf",
  "aus",
  "auseinander",
  "bei",
  "dar",
  "ein",
  "entgegen",
  "fest",
  "fort",
  "gegenüber",
  "her",
  "heraus",
  "herein",
  "herum",
  "hervor",
  "hin",
  "hinauf",
  "los",
  "mit",
  "nach",
  "teil",
  "um",
  "vor",
  "voraus",
  "weg",
  "weiter",
  "wieder",
  "zu",
  "zurück",
  "zusammen",
]);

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
      adj: "Adjektiv",
    }[String(v || "").toLowerCase()] ||
    v ||
    "Sonstiges"
  );
}

function list(v) {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

function cleanElText(s) {
  const txt = String(s || "").trim().replace(/\u0430/g, "α");
  if (!txt || ARABIC_SCRIPT_RE.test(txt)) return "";
  return txt;
}

function cleanEnText(s) {
  const txt = String(s || "").trim().replace(/\*χ/g, "*x");
  if (!txt || ARABIC_SCRIPT_RE.test(txt)) return "";
  return txt;
}

function joinTextValue(val, cleaner) {
  if (val == null) return "";
  if (Array.isArray(val)) {
    return val.map((x) => cleaner(x)).filter(Boolean).join(", ");
  }
  if (typeof val === "string") return cleaner(val);
  return "";
}

function extractBilingualField(primary, enFallback, lang) {
  if (lang === "el") {
    if (primary && typeof primary === "object" && !Array.isArray(primary)) {
      return joinTextValue(primary.greek ?? primary.el, cleanElText);
    }
    return joinTextValue(primary, cleanElText);
  }
  if (lang === "en") {
    if (primary && typeof primary === "object" && !Array.isArray(primary)) {
      return joinTextValue(primary.english ?? primary.en, cleanEnText);
    }
    return joinTextValue(enFallback, cleanEnText);
  }
  return "";
}

function normalizeTags(rawTags) {
  if (!Array.isArray(rawTags)) return undefined;
  if (rawTags.length > 1 && rawTags.every((t) => typeof t === "string" && t.length === 1)) {
    const joined = rawTags.join("").trim();
    return joined ? [joined] : [];
  }
  const out = [];
  const seen = new Set();
  for (const tag of rawTags) {
    if (typeof tag !== "string") continue;
    for (const part of tag.split(",")) {
      const clean = part.trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function extractGreekMeanings(raw) {
  const candidates = [
    ...(Array.isArray(raw.meaning?.greek) ? raw.meaning.greek : []),
    ...(Array.isArray(raw.meaning?.el) ? raw.meaning.el : []),
    ...list(raw.meaning_el),
    ...list(raw.greek),
    ...(Array.isArray(raw.translations?.el?.meanings) ? raw.translations.el.meanings : []),
    ...(typeof raw.meaning === "string" && GREEK_SCRIPT_RE.test(raw.meaning) ? [raw.meaning] : []),
  ];
  return [...new Set(candidates.map(cleanElText).filter(Boolean))];
}

function extractEnglishMeanings(raw) {
  const candidates = [
    ...(Array.isArray(raw.meaning?.english) ? raw.meaning.english : []),
    ...(Array.isArray(raw.meaning?.en) ? raw.meaning.en : []),
    ...list(raw.meaning_en),
    ...list(raw.english),
    ...(Array.isArray(raw.translations?.en?.meanings) ? raw.translations.en.meanings : []),
    ...(typeof raw.meaning === "string" && !GREEK_SCRIPT_RE.test(raw.meaning) ? [raw.meaning] : []),
  ];
  return [...new Set(candidates.map(cleanEnText).filter(Boolean))];
}

function normalizeHeaderWordAndArticle(raw) {
  let word = String(raw.word || "").normalize("NFC").replace(/\|/g, "").trim().replace(/\s+/g, " ");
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
  return { word, article, type };
}

function computeCanonicalWordId(raw) {
  if (raw.id != null && String(raw.id).trim() !== "" && String(raw.id).startsWith("ww-")) {
    return String(raw.id).trim();
  }
  const { word, type } = normalizeHeaderWordAndArticle(raw);
  const greek = extractGreekMeanings(raw);
  const english = extractEnglishMeanings(raw);
  const senses = (greek.length ? greek : english).map(normalizedWord).sort();
  const idInput = JSON.stringify([normalizedWord(word), type, raw.senseId || senses]);
  return `ww-${hash(idInput)}`;
}

function splitInlineTermNote(raw) {
  const text = String(raw || "");
  if (!GREEK_SCRIPT_RE.test(text)) {
    return { base: text, elNote: null, enNote: null };
  }
  const parenMatch = text.match(/^(.+?)(\s+\([^)]+\))$/);
  if (parenMatch && parenMatch[1] && parenMatch[2]) {
    const base = parenMatch[1];
    const elNote = parenMatch[2];
    let enNote = null;
    if (elNote.includes("(ανάλογα με τα συμφραζόμενα)")) enNote = " (depending on context)";
    else if (elNote.includes("(σε αρνητικά συμφραζόμενα)")) enNote = " (in negative contexts)";
    return { base, elNote, enNote };
  }
  const dashMatch = text.match(/^(.+?)(\s+[–—-]\s+.+)$/);
  if (dashMatch && dashMatch[1] && dashMatch[2]) {
    return { base: dashMatch[1], elNote: dashMatch[2], enNote: null };
  }
  return { base: text, elNote: null, enNote: null };
}

function detectSplitSeparableTarget(wordStr, sentenceDe) {
  const clean = normalizedWord(wordStr).replace(/^sich\s+/, "");
  if (!clean || !sentenceDe) return undefined;
  let matchedPref = "";
  for (const p of [...SEPARABLE_PREFIXES].sort((a, b) => b.length - a.length)) {
    if (clean.startsWith(p) && clean.length > p.length + 2) {
      matchedPref = p;
      break;
    }
  }
  if (!matchedPref) return undefined;

  // Check if sentence ends with the detached prefix before punctuation (split separable verb)
  const sent = String(sentenceDe).trim();
  const endPrefRe = new RegExp(`\\b${matchedPref}[.!?…]*$`, "i");
  if (!endPrefRe.test(sent)) return undefined;

  const baseVerb = clean.slice(matchedPref.length);
  const stemRoot = baseVerb.replace(/(?:en|eln|ern|n)$/, "");
  if (stemRoot.length < 2) return undefined;

  const words = sent.replace(/[.!?…]+$/, "").split(/\s+/);
  const finiteMatch = words.find((tok) =>
    tok.toLowerCase().replace(/[^a-zäöüß]/gi, "").startsWith(stemRoot.slice(0, Math.min(3, stemRoot.length))),
  );
  if (!finiteMatch) return undefined;
  return `${finiteMatch.replace(/[,:;!?."„“]+$/g, "")} ... ${matchedPref}`;
}

function splitWordIntoLayers(raw, fallbackCefr, forceCefr = "") {
  const { word, article, type } = normalizeHeaderWordAndArticle(raw);
  const id = computeCanonicalWordId(raw);
  const cefr = forceCefr || raw.cefr || fallbackCefr || "B2";

  const core = { id, word, type, cefr };
  if (article) core.article = article;
  if (raw.plural !== undefined) core.plural = raw.plural;
  if (raw.exercise !== undefined) core.exercise = raw.exercise;
  const normalizedTags = normalizeTags(raw.tags);
  if (normalizedTags !== undefined) core.tags = normalizedTags;
  if (raw.stem !== undefined) core.stem = raw.stem;
  if (raw.dateAdded !== undefined) core.dateAdded = raw.dateAdded;

  const elEntry = {};
  const enEntry = {};
  const skippedArabicFields = [];

  const greekMeanings = extractGreekMeanings(raw);
  const enMeanings = extractEnglishMeanings(raw);
  if (greekMeanings.length > 0) elEntry.meanings = greekMeanings;
  else if (ARABIC_SCRIPT_RE.test(JSON.stringify(raw.meaning?.greek ?? raw.meaning?.el ?? ""))) {
    skippedArabicFields.push("meanings");
  }
  if (enMeanings.length > 0) enEntry.meanings = enMeanings;

  const usageEl = extractBilingualField(raw.usage, undefined, "el") || cleanElText(raw.translations?.el?.usage);
  const usageEn = extractBilingualField(raw.usage, raw.usageEn, "en") || cleanEnText(raw.translations?.en?.usage);
  if (usageEl) elEntry.usage = usageEl;
  if (usageEn) enEntry.usage = usageEn;

  const hookEl = extractBilingualField(raw.memoryHook, undefined, "el") || cleanElText(raw.translations?.el?.memoryHook);
  const hookEn = extractBilingualField(raw.memoryHook, raw.memoryHookEn, "en") || cleanEnText(raw.translations?.en?.memoryHook);
  if (hookEl) elEntry.memoryHook = hookEl;
  if (hookEn) enEntry.memoryHook = hookEn;

  const etymEl = extractBilingualField(raw.etymology, undefined, "el") || cleanElText(raw.translations?.el?.etymology);
  const etymEn = extractBilingualField(raw.etymology, raw.etymologyEn, "en") || cleanEnText(raw.translations?.en?.etymology);
  if (etymEl) elEntry.etymology = etymEl;
  else if (ARABIC_SCRIPT_RE.test(JSON.stringify(raw.etymology ?? ""))) {
    skippedArabicFields.push("etymology");
  }
  if (etymEn) enEntry.etymology = etymEn;

  const factEl = extractBilingualField(raw.funFact, undefined, "el") || cleanElText(raw.translations?.el?.funFact);
  const factEn = extractBilingualField(raw.funFact, raw.funFactEn, "en") || cleanEnText(raw.translations?.en?.funFact);
  if (factEl) elEntry.funFact = factEl;
  else if (ARABIC_SCRIPT_RE.test(JSON.stringify(raw.funFact ?? ""))) {
    skippedArabicFields.push("funFact");
  }
  if (factEn) enEntry.funFact = factEn;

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

  if (Array.isArray(raw.examples)) {
    const coreEx = [];
    const elEx = {};
    const enEx = {};
    raw.examples.forEach((ex, idx) => {
      if (!ex || typeof ex.de !== "string") return;
      const cEx = { de: ex.de };
      const autoTarget =
        ex.target !== undefined
          ? ex.target
          : type === "Verb"
            ? detectSplitSeparableTarget(word, ex.de)
            : undefined;
      if (autoTarget !== undefined) cEx.target = autoTarget;
      coreEx.push(cEx);
      if (typeof ex.el === "string") {
        const cleanedEl = cleanElText(ex.el);
        if (cleanedEl) elEx[String(idx)] = cleanedEl;
        else if (ARABIC_SCRIPT_RE.test(ex.el)) skippedArabicFields.push(`examples[${idx}]`);
      }
      if (typeof ex.en === "string") {
        const cleanedEn = cleanEnText(ex.en);
        if (cleanedEn) enEx[String(idx)] = cleanedEn;
      }
    });
    core.examples = coreEx;
    if (Object.keys(elEx).length) elEntry.exampleTranslations = elEx;
    if (Object.keys(enEx).length) enEntry.exampleTranslations = enEx;
  }

  if (Array.isArray(raw.prefixFamily)) {
    const corePf = [];
    const elPf = {};
    const enPf = {};
    raw.prefixFamily.forEach((pf, idx) => {
      const cPf = { ...pf };
      delete cPf.meaning;
      delete cPf.meaningEn;
      corePf.push(cPf);
      const pfEl = extractBilingualField(pf.meaning, undefined, "el");
      const pfEn = extractBilingualField(pf.meaning, pf.meaningEn, "en");
      if (pfEl) elPf[String(idx)] = pfEl;
      if (pfEn) enPf[String(idx)] = pfEn;
    });
    core.prefixFamily = corePf;
    if (Object.keys(elPf).length) elEntry.prefixFamilyMeanings = elPf;
    if (Object.keys(enPf).length) enEntry.prefixFamilyMeanings = enPf;
  }

  if (raw.family !== undefined) {
    if (raw.family === null) {
      core.family = null;
    } else if (typeof raw.family === "object") {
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
          const itEl = extractBilingualField(it.meaning, undefined, "el");
          const itEn = extractBilingualField(it.meaning, it.meaningEn, "en");
          if (itEl) elGrp[String(idx)] = itEl;
          if (itEn) enGrp[String(idx)] = itEn;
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

  const coreJson = JSON.stringify(core);
  if (GREEK_SCRIPT_RE.test(coreJson) || ARABIC_SCRIPT_RE.test(coreJson)) {
    throw new Error(`Non-German text leaked into German Core for word "${word}"`);
  }
  if (GREEK_SCRIPT_RE.test(JSON.stringify(enEntry))) {
    throw new Error(`Greek text leaked into EN Pack for word "${word}"`);
  }

  return { id, core, elEntry, enEntry, skippedArabicFields };
}

function mergePackEntry(existing, incoming) {
  if (!incoming || Object.keys(incoming).length === 0) return existing;
  if (!existing) return incoming;
  const merged = { ...existing };
  if (Array.isArray(incoming.meanings) && (!Array.isArray(merged.meanings) || merged.meanings.length === 0)) {
    merged.meanings = incoming.meanings;
  }
  for (const field of ["usage", "memoryHook", "etymology", "funFact"]) {
    if (incoming[field] && !merged[field]) merged[field] = incoming[field];
  }
  for (const mapField of ["exampleTranslations", "synonymNotes", "antonymNotes", "prefixFamilyMeanings"]) {
    if (incoming[mapField]) {
      merged[mapField] = { ...incoming[mapField], ...(merged[mapField] || {}) };
    }
  }
  if (incoming.familyMeanings) {
    const nextFam = { ...(merged.familyMeanings || {}) };
    for (const grp of Object.keys(incoming.familyMeanings)) {
      nextFam[grp] = { ...incoming.familyMeanings[grp], ...(nextFam[grp] || {}) };
    }
    merged.familyMeanings = nextFam;
  }
  return merged;
}

function extractEntriesFromFile(filePath) {
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    if (Array.isArray(raw.words)) return raw.words;
    if (Array.isArray(raw.entries)) return raw.entries;
    if (Array.isArray(raw.items)) return raw.items;
    if (typeof raw.word === "string") return [raw];
  }
  throw new Error(`Unsupported JSON shape in ${filePath}`);
}

function nextModuleNumber() {
  const files = fs.readdirSync(DATA_DIR);
  let maxNum = 0;
  for (const f of files) {
    const m = /^b2-module(\d+)-seed\.json$/i.exec(f);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return maxNum + 1;
}

function parseCliArgs(argv) {
  const flags = {
    dryRun: false,
    noModule: false,
    perFile: false,
    cefr: "B2",
    forceCefr: "",
    description: "",
  };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") flags.dryRun = true;
    else if (arg === "--no-module") flags.noModule = true;
    else if (arg === "--per-file") flags.perFile = true;
    else if (arg === "--cefr" && argv[i + 1]) flags.cefr = String(argv[++i]).toUpperCase();
    else if (arg === "--force-cefr" && argv[i + 1]) flags.forceCefr = String(argv[++i]).toUpperCase();
    else if (arg === "--description" && argv[i + 1]) flags.description = String(argv[++i]);
    else positional.push(arg);
  }
  return { flags, positional };
}

function main() {
  const { flags, positional } = parseCliArgs(process.argv.slice(2));
  if (positional.length === 0 || (!flags.noModule && !flags.perFile && positional.length < 2)) {
    console.error(
      'Usage:\n  npm run import:module -- "<Module Name>" <json1> [json2 ...] [--dry-run] [--no-module] [--cefr B1|B2] [--force-cefr B2] [--description "..."]\n  npm run import:module -- --per-file <json1> <json2> ... [--dry-run] [--cefr B2]',
    );
    process.exit(1);
  }

  const vocabCore = JSON.parse(fs.readFileSync(CORE_PATH, "utf8"));
  const elPack = JSON.parse(fs.readFileSync(EL_PACK_PATH, "utf8"));
  const enPack = JSON.parse(fs.readFileSync(EN_PACK_PATH, "utf8"));

  const byWordType = new Map();
  const byId = new Map();
  for (const w of vocabCore) {
    byId.set(String(w.id), w);
    byWordType.set(`${normalizedWord(w.word)}::${pos(w.type)}`, w);
  }

  const batches = flags.perFile
    ? positional.map((file) => ({
        moduleName: path.basename(file, path.extname(file)),
        files: [file],
      }))
    : flags.noModule
      ? [{ moduleName: null, files: positional }]
      : [{ moduleName: positional[0], files: positional.slice(1) }];

  const summary = {
    dryRun: flags.dryRun,
    addedToCore: 0,
    matchedExisting: 0,
    enrichedEl: 0,
    enrichedEn: 0,
    skippedArabicEl: [],
    modulesWritten: [],
  };

  let modSeq = nextModuleNumber();
  const nowBase = Date.now();

  for (const batch of batches) {
    const moduleEntries = [];
    const seenInBatch = new Set();

    for (const relFile of batch.files) {
      const abs = path.isAbsolute(relFile) ? relFile : path.resolve(ROOT, relFile);
      const rawEntries = extractEntriesFromFile(abs);
      for (const raw of rawEntries) {
        if (!raw || typeof raw.word !== "string" || !raw.word.trim()) continue;
        const { id, core, elEntry, enEntry, skippedArabicFields } = splitWordIntoLayers(
          raw,
          flags.cefr,
          flags.forceCefr,
        );
        if (skippedArabicFields.length > 0) {
          summary.skippedArabicEl.push({ word: core.word, fields: skippedArabicFields });
        }
        const normKey = `${normalizedWord(core.word)}::${pos(core.type)}`;
        const existing = byId.get(id) || byWordType.get(normKey);

        const targetId = existing ? String(existing.id) : id;
        if (!existing) {
          vocabCore.push(core);
          byId.set(targetId, core);
          byWordType.set(normKey, core);
          summary.addedToCore++;
        } else {
          summary.matchedExisting++;
        }

        if (Object.keys(elEntry).length > 0) {
          const prevEl = elPack.vocab[targetId];
          elPack.vocab[targetId] = mergePackEntry(prevEl, elEntry);
          if (!prevEl || JSON.stringify(prevEl) !== JSON.stringify(elPack.vocab[targetId])) {
            summary.enrichedEl++;
          }
        }
        if (Object.keys(enEntry).length > 0) {
          const prevEn = enPack.vocab[targetId];
          enPack.vocab[targetId] = mergePackEntry(prevEn, enEntry);
          if (!prevEn || JSON.stringify(prevEn) !== JSON.stringify(enPack.vocab[targetId])) {
            summary.enrichedEn++;
          }
        }

        const modWord = existing ? existing.word : core.word;
        const modType = existing ? existing.type : core.type;
        if (!seenInBatch.has(targetId)) {
          seenInBatch.add(targetId);
          moduleEntries.push({ word: modWord, type: modType });
        }
      }
    }

    if (!flags.noModule && batch.moduleName && moduleEntries.length > 0) {
      const modIndex = modSeq++;
      const modFileName = `b2-module${modIndex}-seed.json`;
      const modObj = {
        id: `b2cat-module-${modIndex}`,
        name: batch.moduleName,
        ...(flags.description ? { description: flags.description } : {}),
        createdAt: nowBase + modIndex * 1000,
        words: moduleEntries,
      };
      summary.modulesWritten.push({ file: modFileName, name: batch.moduleName, count: moduleEntries.length });
      if (!flags.dryRun) {
        fs.writeFileSync(path.join(DATA_DIR, modFileName), JSON.stringify(modObj, null, 2) + "\n");
      }
    }
  }

  if (!flags.dryRun) {
    fs.writeFileSync(CORE_PATH, JSON.stringify(vocabCore, null, 2) + "\n");
    fs.writeFileSync(EL_PACK_PATH, JSON.stringify(elPack, null, 2) + "\n");
    fs.writeFileSync(EN_PACK_PATH, JSON.stringify(enPack, null, 2) + "\n");
  }

  console.log(JSON.stringify(summary, null, 2));
}

main();

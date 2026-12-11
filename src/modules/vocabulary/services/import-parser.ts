import {
  GREEK_RE,
  LATIN_RE,
  MAX_JSON_BYTES,
  MAX_WORDS,
  clone,
  coreForm,
  hash,
  leadingArticleDe,
  wordExampleTranslation,
  wordPrimaryMeanings,
  type Word,
} from "@/core";
import { classify, normalizeEntry, safeMerge } from "@/modules/vocabulary/services/normalize";

export type WordCompletenessWarningCode =
  | "fewer_than_two_examples"
  | "missing_el_meaning"
  | "missing_en_meaning"
  | "missing_example_translation"
  | "missing_exercise";

export interface WordCompletenessWarning {
  code: WordCompletenessWarningCode;
  el: string;
  en: string;
}

export function assessWordCompleteness(entry: Word): WordCompletenessWarning[] {
  const warnings: WordCompletenessWarning[] = [];
  const exList = Array.isArray(entry?.examples) ? entry.examples.filter((x: { de?: string }) => String(x?.de || "").trim()) : [];
  if (exList.length < 2) {
    warnings.push({
      code: "fewer_than_two_examples",
      el: `Λιγότερα από 2 παραδείγματα (${exList.length}) — χρειάζεται έλεγχο.`,
      en: `Fewer than 2 examples (${exList.length}) — flagged for review.`,
    });
  }
  const elMeanings = wordPrimaryMeanings(entry, "el");
  if (elMeanings.length === 0) {
    warnings.push({
      code: "missing_el_meaning",
      el: "Λείπει η ελληνική σημασία.",
      en: "Missing Greek translation.",
    });
  }
  const enMeanings = wordPrimaryMeanings(entry, "en");
  if (enMeanings.length === 0) {
    warnings.push({
      code: "missing_en_meaning",
      el: "Λείπει η αγγλική σημασία.",
      en: "Missing English translation.",
    });
  }
  const missingExTrans = exList.some(
    (ex: { de?: string; el?: string; en?: string }, idx: number) =>
      !wordExampleTranslation(entry, idx, ex, "el") && !wordExampleTranslation(entry, idx, ex, "en"),
  );
  if (missingExTrans) {
    warnings.push({
      code: "missing_example_translation",
      el: "Λείπει μετάφραση σε παράδειγμα.",
      en: "Missing translation on an example sentence.",
    });
  }
  const exSent = String(entry?.exercise?.sentence || "").trim();
  const exAns = String(entry?.exercise?.answer || "").trim();
  if (!exSent || !exAns || !/_{3,}/.test(exSent)) {
    warnings.push({
      code: "missing_exercise",
      el: "Λείπει άσκηση συμπλήρωσης κενού.",
      en: "Missing cloze exercise.",
    });
  }
  return warnings;
}

export function reviewEntries(existing: Word[], incoming: Word[]) {
  const pool = [...existing];
  return incoming.map((raw) => {
    const entry = normalizeEntry(raw);
    const c = classify(entry, pool);
    pool.push(entry);
    const warnings = assessWordCompleteness(entry);
    return {
      entry,
      ...c,
      action: c.kind === "new" ? "add" : "skip",
      reason: "",
      warnings,
    };
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyImport(existing: Word[], rows: any[], restore = false) {
  const next = existing.map(normalizeEntry);
  const resolvedIds = new Set<string>();
  let added = 0;
  let upgraded = 0;
  let skipped = 0;
  for (const r of rows) {
    if (r.action === "skip") {
      skipped++;
      if (r.kind === "exact" || r.kind === "mergeable") {
        const matchId = r.match?.id != null ? String(r.match.id).trim() : "";
        if (matchId && next.some((w) => String(w.id) === matchId)) {
          resolvedIds.add(matchId);
        } else if (r.entry) {
          try {
            const cSkip = classify(normalizeEntry(r.entry), next);
            if ((cSkip.kind === "exact" || cSkip.kind === "mergeable") && cSkip.match?.id != null) {
              resolvedIds.add(String(cSkip.match.id));
            }
          } catch {
            // Ignore malformed skipped entry
          }
        }
      }
      continue;
    }
    const entry = normalizeEntry(r.entry);
    const c = classify(entry, next);
    if (r.action === "merge") {
      if (c.kind === "near" || !c.match) {
        throw new Error("Κοντινές λέξεις δεν συγχωνεύονται αυτόματα.");
      }
      const i = next.findIndex((w) => String(w.id) === String(c.match?.id));
      next[i] = safeMerge(next[i], entry, restore);
      resolvedIds.add(String(next[i].id));
      upgraded++;
      continue;
    }
    if (c.kind === "exact" || c.kind === "mergeable") {
      skipped++;
      if (c.match?.id != null) resolvedIds.add(String(c.match.id));
      continue;
    }
    if (c.kind !== "new" && !r.reason?.trim()) {
      throw new Error("Χρειάζεται αιτιολόγηση για ξεχωριστή εγγραφή.");
    }
    if (next.some((w) => String(w.id) === String(entry.id))) {
      entry.id = `${entry.id}-${hash(r.reason + JSON.stringify(entry))}`;
    }
    if (r.reason) entry.distinctReason = r.reason;
    next.push(entry);
    resolvedIds.add(String(entry.id));
    added++;
  }
  return {
    next,
    added,
    upgraded,
    updated: upgraded,
    skipped,
    resolvedWordIds: Array.from(resolvedIds),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mergeIncoming(prev: Word[], incoming: Word[], decisions?: any[]) {
  return applyImport(prev, decisions || reviewEntries(prev, incoming));
}

export function parseImport(text: string) {
  if (new TextEncoder().encode(text).byteLength > MAX_JSON_BYTES) {
    throw new Error("Το JSON υπερβαίνει το όριο 10 MiB.");
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let payload: any;
  try {
    payload = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("Μη έγκυρο JSON.");
  }
  if (payload?.schemaVersion > 2) {
    throw new Error("Νεότερη έκδοση backup· δεν μπορεί να αποκατασταθεί με ασφάλεια.");
  }
  const state = payload?.state || payload;
  const vocab = Array.isArray(payload)
    ? payload
    : state?.vocab || state?.vocabulary || state?.words || (state?.word ? [state] : null);
  if (!Array.isArray(vocab) || vocab.length > MAX_WORDS) {
    throw new Error("Αναμένονται έως 10.000 λέξεις.");
  }
  const extras =
    !Array.isArray(payload) && !payload.word
      ? Object.fromEntries(
          Object.entries(payload).filter(
            ([k]) =>
              ![
                "schemaVersion",
                "format",
                "exportedAt",
                "state",
                "vocab",
                "vocabulary",
                "words",
                "meta",
              ].includes(k),
          ),
        )
      : {};
  const stateExtras =
    state && !Array.isArray(state) && !state.word
      ? Object.fromEntries(
          Object.entries(state).filter(
            ([k]) =>
              ![
                "vocab",
                "vocabulary",
                "words",
                "meta",
                "schemaVersion",
                "format",
                "exportedAt",
                "state",
              ].includes(k),
          ),
        )
      : {};
  return { vocab: vocab.map(normalizeEntry), meta: clone(state?.meta || {}), extras, stateExtras };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isBackupImportPayload(payload: any): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || payload.word) {
    return false;
  }
  return (
    payload.format === "wortwerk-full-backup" ||
    payload.schemaVersion != null ||
    payload.state != null ||
    payload.meta != null
  );
}

export function stampImportedWordsDate(entries: Word[], today: string): Word[] {
  if (!Array.isArray(entries) || !today) return Array.isArray(entries) ? entries : [];
  return entries.map((entry) => {
    if (!entry || entry.queued) return entry;
    const existingDate = typeof entry.dateAdded === "string" ? entry.dateAdded.trim() : "";
    if (existingDate) return entry;
    return { ...entry, dateAdded: today };
  });
}

/* ==================== Text & Numbered Block Parsers ==================== */

const HEADING_RE =
  /^(μετάφραση|σημασία|σημασίες|ετυμολογία|μορφολογ|γραμματική|σύνταξη|παραδείγματα|παράδειγμα|ιστορικό|συγγενικ|οικογένεια|διάκριση|διαφορά|προσοχή|πρόσεξε|χρήσιμ|μνημονικό|συνώνυμ|αντίθετο|αντώνυμ|πληθυντικός|ρήμα|ουσιαστικό|επίθετο|επίρρημα|ανάλυση|εκφράσεις|σύνθετη|δομή)/i;
const STOP_RE =
  /^(επανάληψη|μικρό τεστ|μικρή εξάσκηση|έλεγχος γνώσεων|τα σημαντικότερα σημεία|τι να συγκρατήσεις|ολοκλήρωση της|σωστές απαντήσεις|ξανακάνω)/i;

export function splitMeanings(t: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  const s = String(t || "");
  for (let k = 0; k < s.length; k++) {
    const ch = s.charAt(k);
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (depth <= 0 && (ch === "," || ch === ";" || ch === "/" || ch === "·")) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out
    .map((x) => x.trim().replace(/[.]+$/, "").trim())
    .filter(Boolean)
    .slice(0, 5);
}

export function inferType(word: string, hint?: string): string {
  const w = String(word || "").trim();
  const art = leadingArticleDe(w);
  const toks = w.split(/\s+/);
  if (art) return /^[A-ZÄÖÜ]/.test(toks[toks.length - 1] || "") ? "Nomen" : "Sonstiges";
  if (/^sich\s+/i.test(w)) return "Verb";
  if (hint) {
    if (/ρήμα/i.test(hint)) return "Verb";
    if (/ουσιαστικ/i.test(hint)) return "Nomen";
    if (/επίθετο/i.test(hint)) return "Adjektiv";
  }
  if (toks.length === 1) {
    if (/^[a-zäöüß]+(?:en|ern|eln)$/.test(w)) return "Verb";
    if (/^[A-ZÄÖÜ][a-zäöüß]+$/.test(w)) return "Nomen";
  }
  return "Sonstiges";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildEntry(p: Record<string, any>): Word {
  const word = String(p["word"] || "").trim();
  const type = p["type"] || inferType(word);
  return {
    word,
    type,
    cefr: p["cefr"] || "",
    article: type === "Nomen" ? leadingArticleDe(word) : "",
    plural: p["plural"] || "",
    meaning: { greek: p["greek"] || [], english: p["english"] || [] },
    usage: p["usage"] || "",
    ...(p["usageEn"] ? { usageEn: p["usageEn"] } : {}),
    examples: p["examples"] || [],
    memoryHook: p["memoryHook"] || "",
    ...(p["memoryHookEn"] ? { memoryHookEn: p["memoryHookEn"] } : {}),
    etymology: p["etymology"] || "",
    ...(p["etymologyEn"] ? { etymologyEn: p["etymologyEn"] } : {}),
    funFact: p["funFact"] || "",
    ...(p["funFactEn"] ? { funFactEn: p["funFactEn"] } : {}),
    synonyms: p["synonyms"] || [],
    antonyms: p["antonyms"] || [],
    exercise: p["exercise"] || { sentence: "", answer: "" },
    tags: [],
    stem: "",
    prefixFamily: [],
    family: null,
    dateAdded: p["dateAdded"] || "",
    lite: !!p["lite"],
    queued: !!p["queued"],
    learning: { confidence: 0, timesSeen: 0, timesCorrect: 0, nextReview: 0 },
  };
}

export function parseListLine(line: string): Word | null {
  let l = String(line || "").trim();
  if (!l) return null;
  l = l.replace(/^(?:\d+[.)]\s+|[-*•]\s+)/, "");
  const m = l.match(/^(.*?)\s*(?:;|\t|=|\s[–—-]\s)\s*(.+)$/);
  if (!m || !m[1] || !m[2]) return null;
  const de = m[1].trim();
  let rest = m[2].trim();
  let cefr = "";
  const cm = rest.match(/^(.*?)\s*[;\t]\s*(A1|A2|B1|B2|C1|C2)\s*$/i);
  if (cm && cm[1] && cm[2]) {
    rest = cm[1].trim();
    cefr = cm[2].toUpperCase();
  }
  if (!de || !rest || !LATIN_RE.test(de)) return null;
  const meanings = splitMeanings(rest);
  if (!meanings.length) return null;
  const isGreek = GREEK_RE.test(rest);
  return buildEntry({
    word: de,
    cefr,
    lite: true,
    greek: isGreek ? meanings : [],
    english: isGreek ? [] : meanings,
  });
}

function stripBullet(s: string): string {
  return String(s || "")
    .replace(/\*\*/g, "")
    .replace(/^\s*(?:[*•▪]\s+|[-–]\s+|\d+[.)]\s+)/, "")
    .trim();
}

function isHeading(l: string): boolean {
  if (!HEADING_RE.test(l)) return false;
  const ci = l.indexOf(":");
  return l.length < 70 || (ci > -1 && ci < 45);
}

function getSection(L: string[], startRe: RegExp, maxLines = 8): string {
  const i = L.findIndex((l) => startRe.test(l));
  if (i < 0) return "";
  const parts: string[] = [];
  const first = L[i] || "";
  const ci = first.indexOf(":");
  if (ci > -1 && ci < 60 && first.slice(ci + 1).trim()) {
    parts.push(first.slice(ci + 1).trim());
  }
  for (let j = i + 1; j < L.length && parts.length < maxLines; j++) {
    const line = L[j] || "";
    if (isHeading(line)) break;
    parts.push(line);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function isMostlyGreek(s: string): boolean {
  const g = (String(s).match(/[\u0370-\u03ff\u1f00-\u1fff]/g) || []).length;
  const l = (String(s).match(/[A-Za-zÄÖÜäöüß]/g) || []).length;
  return g > 0 && g >= l * 2;
}

function isGermanSentence(s: string): boolean {
  const t = String(s || "").trim();
  if (!t || GREEK_RE.test(t)) return false;
  if (t.split(/\s+/).length < 3) return false;
  if (/^[A-Za-zÄÖÜäöüß]+:\s/.test(t)) return false;
  return /[.!?]["”»]?$/.test(t) && /^["„«]?[A-ZÄÖÜ]/.test(t);
}

function tidyGreek(el: string): string {
  const m = String(el).match(/^(.+?[.!?;·])(\s|$)/);
  return (m && m[1] ? m[1] : String(el)).replace(/\s+/g, " ").trim();
}

function extractExamples(L: string[]): { de: string; el: string }[] {
  const out: { de: string; el: string }[] = [];
  for (let k = 0; k < L.length && out.length < 2; k++) {
    const l = L[k] || "";
    if (isHeading(l) && l.indexOf(":") > -1 && l.indexOf(":") < 30) continue;
    const gi = l.search(GREEK_RE);
    if (gi > 0) {
      const de = l.slice(0, gi).replace(/\s*[—–→-]+\s*$/, "").trim();
      if (isGermanSentence(de)) {
        out.push({ de, el: tidyGreek(l.slice(gi)) });
        continue;
      }
    } else if (gi === -1 && isGermanSentence(l)) {
      const nxt = L[k + 1];
      if (nxt && isMostlyGreek(nxt) && !isHeading(nxt)) {
        out.push({ de: l, el: tidyGreek(nxt) });
        k++;
      }
    }
  }
  return out;
}

function extractLatinList(t: string): string[] {
  return String(t || "")
    .split(/[,;]/)
    .map((p) =>
      p
        .replace(/\(.*?\)/g, "")
        .split(/\s[—–-]\s/)[0]!
        .trim()
        .replace(/[.]+$/, ""),
    )
    .filter((p) => p && LATIN_RE.test(p) && !GREEK_RE.test(p) && p.split(/\s+/).length <= 3)
    .slice(0, 4);
}

function makeExercise(sentence: string, word: string, type: string) {
  const core = coreForm(word);
  if (!core || core.split(" ").length > 3) return null;
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const L = "A-Za-zÄÖÜäöüß";
  let re = new RegExp(`(^|[^${L}])(${esc(core)})(?![${L}])`, "i");
  let m = sentence.match(re);
  if (m && m[2]) return { sentence: sentence.replace(re, "$1______"), answer: m[2] };
  if (type !== "Nomen" && core.indexOf(" ") === -1 && core.length >= 5) {
    const stem = core.slice(0, Math.max(4, core.length - 3));
    re = new RegExp(`(^|[^${L}])(${esc(stem)}[${L}]*)(?![${L}])`, "i");
    m = sentence.match(re);
    if (m && m[2]) return { sentence: sentence.replace(re, "$1______"), answer: m[2] };
  }
  return null;
}

function parseBlock(head: string, body: string[]): Word {
  const h = String(head).replace(/\*\*/g, "").trim();
  let left = h;
  let right = "";
  const dm = h.match(/^(.*?)\s+[—–-]\s+(.*)$/);
  if (dm && dm[1] && dm[2]) {
    left = dm[1].trim();
    right = dm[2].trim();
  }
  left = left.replace(/[.:]+$/, "").trim();
  left = left.replace(
    /\s+(?:auf|um|von|für|an|mit|über|vor|nach|bei|zu|in|aus)\s*\+\s*(?:Akkusativ|Dativ|Genitiv)\s*$/i,
    "",
  );
  let plural = "";
  const pm = left.match(/^((?:der|die|das)\s+[^,]+?),\s*(die\s+[^,]+)$/i);
  let sentenceHead = false;
  if (pm && pm[1] && pm[2]) {
    left = pm[1].trim();
    plural = pm[2].trim();
  } else {
    const sm = left.match(/^((?:der|die|das)\s+[^/,]+?)\s*\/\s*(?:der|die|das)\s+/i);
    if (sm && sm[1]) left = sm[1].trim();
    else if (!/^(?:der|die|das)\s/i.test(left) && left.indexOf(",") > -1) {
      const before = (left.split(",")[0] || "").trim();
      if (before.split(/\s+/).length >= 3) {
        left = before;
        sentenceHead = true;
      }
    }
  }
  const Lb = body
    .map((raw) => ({ t: stripBullet(raw).trim(), b: /^\s*(?:[*•▪]|[-–])\s+/.test(raw) }))
    .filter((x) => x.t);
  const L = Lb.map((x) => x.t);
  const fromRight = right && GREEK_RE.test(right) ? splitMeanings(right) : [];
  const fromLabel = (() => {
    const i = L.findIndex((l) => /^(μετάφραση|σημασία|σημασίες)/i.test(l));
    if (i < 0) return [];
    const line = L[i] || "";
    const ci = line.indexOf(":");
    if (ci > -1 && ci < 60 && line.slice(ci + 1).trim()) return splitMeanings(line.slice(ci + 1));
    const items: string[] = [];
    for (let j = i + 1; j < Lb.length && items.length < 4; j++) {
      const entry = Lb[j]!;
      if (isHeading(entry.t)) break;
      if (entry.b) items.push((entry.t.split(/,|·|\sπ\.χ\./)[0] || "").trim());
      else {
        if (!items.length) items.push(entry.t);
        break;
      }
    }
    return items.map((x) => x.replace(/[.]+$/, "").trim()).filter(Boolean);
  })();
  const fromDef = (() => {
    const key = left.toLowerCase();
    for (let j = 0; j < L.length; j++) {
      const line = L[j] || "";
      const low = line.toLowerCase();
      if (low.indexOf(key) === 0) {
        const rest = line.slice(key.length);
        const dm2 = rest.match(/^\s*[—–-]\s+(.+)$/);
        if (dm2 && dm2[1] && GREEK_RE.test(dm2[1])) return splitMeanings(dm2[1]);
      }
    }
    return [];
  })();
  const greek = sentenceHead
    ? fromDef.length
      ? fromDef
      : fromLabel.length
        ? fromLabel
        : fromRight
    : fromRight.length
      ? fromRight
      : fromLabel.length
        ? fromLabel
        : fromDef;
  const type = inferType(left, L.slice(0, 3).join(" "));
  const examples = extractExamples(L);
  const plLine = L.find((l) => /^πληθυντικός/i.test(l));
  if (!plural && plLine) {
    const t = (plLine.replace(/^πληθυντικός\s*:?\s*/i, "").split(/[,·]/)[0] || "").trim();
    if (t && LATIN_RE.test(t)) plural = t;
  }
  const etym = getSection(L, /^ετυμολογία/i, 8).slice(0, 700);
  const gram = getSection(L, /^(γραμματική|σύνταξη)/i, 6);
  const extra = L.filter((l) => /^(χρήσιμο|προσοχή|πρόσεξε|διάκριση)/i.test(l))
    .slice(0, 2)
    .join(" ");
  const usage = `${gram} ${extra}`.replace(/\s+/g, " ").trim().slice(0, 450);
  const mnLine = L.find((l) => /^μνημονικό/i.test(l));
  const memoryHook = mnLine ? mnLine.replace(/^μνημονικό\s*:?\s*/i, "").trim() : "";
  const synLine = L.find((l) => /^(συνώνυμο|συνώνυμα)/i.test(l));
  const antLine = L.find((l) => /^(αντίθετο|αντώνυμο|αντώνυμα)/i.test(l));
  const synonyms = synLine ? extractLatinList(synLine.replace(/^[^:]*:\s*/, "")) : [];
  const antonyms = antLine ? extractLatinList(antLine.replace(/^[^:]*:\s*/, "")) : [];
  const exercise = examples[0] ? makeExercise(examples[0].de, left, type) : null;
  return buildEntry({
    word: left,
    type,
    plural,
    greek,
    usage,
    examples,
    etymology: etym,
    memoryHook,
    synonyms,
    antonyms,
    exercise: exercise || undefined,
  });
}

export function parseBlocks(text: string): Word[] {
  const lines = String(text)
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""));
  const numRe = /^\s*(\d+(?:\.\d+)?)[.)]\s+(.+)$/;
  let heads: { i: number; num: string; text: string }[] = [];
  lines.forEach((l, i) => {
    const m = l.match(numRe);
    if (m && m[1] && m[2]) heads.push({ i, num: m[1], text: m[2].trim() });
  });
  const hasDotted = heads.some((x) => x.num.indexOf(".") > -1);
  heads = heads.filter((x) => LATIN_RE.test(x.text) && (!hasDotted || x.num.indexOf(".") > -1));
  if (!heads.length) return [];
  let stopAt = lines.length;
  for (let i = heads[0]!.i; i < lines.length; i++) {
    if (STOP_RE.test(stripBullet(lines[i] || ""))) {
      stopAt = i;
      break;
    }
  }
  heads = heads.filter((x) => x.i < stopAt);
  const out: Word[] = [];
  heads.forEach((h, k) => {
    const end = k + 1 < heads.length ? heads[k + 1]!.i : stopAt;
    const e = parseBlock(h.text, lines.slice(h.i + 1, end));
    if (e.word) out.push(e);
  });
  return out;
}

export function detectFormat(text: string): "blocks" | "list" {
  const nonEmpty = String(text)
    .split(/\r?\n/)
    .filter((l) => l.trim());
  const numbered = nonEmpty.filter((l) => /^\s*\d+(?:\.\d+)?[.)]\s+\S/.test(l));
  if (!numbered.length) return "list";
  const prose = nonEmpty.filter((l) => !LATIN_RE.test(l) || isHeading(stripBullet(l))).length;
  return prose >= 2 ? "blocks" : "list";
}

export function parseTextEntries(text: string): { format: "blocks" | "list"; entries: Word[] } {
  const format = detectFormat(text);
  let entries: Word[] = [];
  if (format === "blocks") entries = parseBlocks(text);
  if (entries.length) return { format: "blocks", entries };
  entries = String(text)
    .split(/\r?\n/)
    .map(parseListLine)
    .filter((x): x is Word => Boolean(x));
  if (!entries.length && format === "list") {
    const b = parseBlocks(text);
    if (b.length) return { format: "blocks", entries: b };
  }
  return { format: "list", entries };
}

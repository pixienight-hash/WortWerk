import { DAY, type Word } from "@/core/types";
import { wordPrimaryMeanings } from "@/core/language-engine/resolvers";

export { DAY };

export const SINGLE_ARTICLE_RE = /^(der|die|das)$/i;
export const LEADING_COMPOUND_ART_RE = /^(?:der|die|das)\s*\/\s*(?:der|die|das)\s+/i;
export const LEADING_REPEATED_ART_RE = /^((?:(?:der|die|das)\s+)+)/i;
export const GREEK_RE = /[\u0370-\u03ff\u1f00-\u1fff]/;
export const LATIN_RE = /[A-Za-zÄÖÜäöüß]/;

export const now = (): number => Date.now();

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function list(v: any): any[] {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function unique(a: any[], b: any[]): any[] {
  return [...new Map([...a, ...b].map((x) => [JSON.stringify(x), x])).values()];
}

export function hash(s: string): string {
  let n = 2166136261;
  for (const c of s) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return (n >>> 0).toString(36);
}

export function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        (next[j - 1] ?? 0) + 1,
        (prev[j] ?? 0) + 1,
        (prev[j - 1] ?? 0) + Number(a[i - 1] !== b[j - 1]),
      );
    }
    prev = next;
  }
  return prev[b.length] ?? 0;
}

export function localDay(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function dateStr(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

export function calendarDayNumber(ts: number): number {
  const d = new Date(ts);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
}

export function calendarDayDiff(fromTs: number, toTs: number): number {
  return calendarDayNumber(toTs) - calendarDayNumber(fromTs);
}

export function daysSince(ts?: number | null): number {
  if (!ts) return Infinity;
  return (now() - ts) / DAY;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizedWord(s: any): string {
  return String(s || "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(?:(?:der|die|das)\s*\/\s*(?:der|die|das)\s+|(?:der|die|das)\s+)+/i, "")
    .replace(/[.,;:!?…]+$/u, "")
    .trim()
    .toLocaleLowerCase("de");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function leadingArticleDe(s: any): string {
  const m = String(s || "")
    .trim()
    .match(/^(der|die|das)\s+/i);
  return m?.[1]?.toLowerCase() || "";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function stripArticle(s: any): string {
  return String(s || "")
    .trim()
    .replace(/^(?:(?:der|die|das)\s*\/\s*(?:der|die|das)\s+|(?:der|die|das)\s+)+/i, "");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function wordKey(s: any): string {
  return stripArticle(String(s || "").trim().replace(/\s+/g, " ")).toLowerCase();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function coreForm(s: any): string {
  let t = String(s || "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.,;:!?]+$/g, "");
  t = t.replace(/^(?:(?:der|die|das)\s*\/\s*(?:der|die|das)\s+|(?:der|die|das)\s+)+/i, "");
  t = t.replace(/^sich\s+/i, "");
  return t;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function coreFormDe(s: any): string {
  let t = String(s || "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[.,;:!?]+$/g, "");
  t = t.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/\s*\/\s*/g, " ");
  t = t.replace(/^(?:(?:der|die|das)\s+)+/i, "");
  t = t.replace(/^sich\s+/i, "");
  return t;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function foldGerman(s: any): string {
  return String(s || "")
    .toLowerCase()
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ß/g, "ss")
    .replace(/ae/g, "a")
    .replace(/oe/g, "o")
    .replace(/ue/g, "u");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function foldGreek(s: any): string {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ς/g, "σ")
    .trim();
}

const LEADING_ARTICLE_ANY_RE = /^(?:(?:der|die|das)\s*\/\s*(?:der|die|das)\s+|(?:der|die|das)\s+)+/i;

function foldBaseSearch(s: unknown, expandGermanUmlauts: boolean): string {
  let text = String(s || "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("de");
  if (!text) return "";
  if (expandGermanUmlauts) {
    text = text
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue");
  }
  text = text
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/([a-z\u0370-\u03ff\u1f00-\u1fff])[\u0300-\u036f]+/gu, "$1")
    .normalize("NFC")
    .replace(/ς/g, "σ")
    .replace(/[.,;:!?…]+$/gu, "")
    .trim();
  return text;
}

export function searchFold(s: unknown): string {
  return foldBaseSearch(s, false);
}

export function matchesWordSearch(
  candidates: readonly (string | null | undefined)[],
  rawQuery: string,
): boolean {
  const trimmed = String(rawQuery || "").trim().replace(/\s+/g, " ");
  if (!trimmed) return true;

  const qFold = foldBaseSearch(trimmed, false);
  const qDi = foldBaseSearch(trimmed, true);

  if (!qFold && !qDi) {
    const qRaw = trimmed.toLocaleLowerCase("de");
    return candidates.some((c) => c != null && String(c).toLocaleLowerCase("de").includes(qRaw));
  }

  const qCore = qFold.replace(LEADING_ARTICLE_ANY_RE, "").trim();
  const qCoreDi = qDi.replace(LEADING_ARTICLE_ANY_RE, "").trim();

  for (const candidate of candidates) {
    if (!candidate) continue;
    const cFold = foldBaseSearch(candidate, false);
    const cDi = foldBaseSearch(candidate, true);
    if (cFold.includes(qFold) || cDi.includes(qDi)) return true;
    if (qCore) {
      const cCore = cFold.replace(LEADING_ARTICLE_ANY_RE, "").trim();
      const cCoreDi = cDi.replace(LEADING_ARTICLE_ANY_RE, "").trim();
      if (cCore.includes(qCore) || cCoreDi.includes(qCoreDi)) return true;
    }
  }
  return false;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function pos(v: any): string {
  return (
    (
      {
        noun: "Nomen",
        nomen: "Nomen",
        verb: "Verb",
        adjective: "Adjektiv",
        adjektiv: "Adjektiv",
      } as Record<string, string>
    )[String(v || "").toLowerCase()] ||
    v ||
    "Sonstiges"
  );
}

export function senses(w: Word): string[] {
  const inlineGreek = list(w?.meaning?.greek);
  if (inlineGreek.length) return inlineGreek.map(normalizedWord).sort();
  const packEl = wordPrimaryMeanings(w, "el");
  if (packEl.length) return packEl.map(normalizedWord).sort();
  const inlineEn = list(w?.meaning?.english);
  if (inlineEn.length) return inlineEn.map(normalizedWord).sort();
  const packEn = wordPrimaryMeanings(w, "en");
  return packEn.map(normalizedWord).sort();
}

export function secureRandom(): number {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = typeof globalThis !== "undefined" ? (globalThis as any).crypto : undefined;
  if (c && typeof c.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    c.getRandomValues(buf);
    return (buf[0] ?? 0) / 4294967296;
  }
  return Math.random();
}

export function trueShuffle<T>(arr: readonly T[], rng: () => number = secureRandom): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const raw = rng();
    const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999999) : 0;
    const j = Math.floor(clamped * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

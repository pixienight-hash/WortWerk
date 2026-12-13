import { STORAGE_KEYS, storeGet, storeSet } from "@/core/storage";
import { hash, normalizedWord, pos } from "@/core/utils";
import type { Word } from "@/core/types";
import type { B2Category, B2CategorySeedDefinition, B2CategoryStoreData } from "../model/types";
import { filterVocabByPracticeScope } from "./b2-analytics";

const MODULE_SEED_FILES = import.meta.glob<B2CategorySeedDefinition>(
  "../../../data/b2-module*-seed.json",
  { eager: true, import: "default" },
);

export const B2_DEFAULT_CATEGORY_SEEDS: B2CategorySeedDefinition[] = Object.values(
  MODULE_SEED_FILES,
)
  .filter((seed): seed is B2CategorySeedDefinition => Boolean(seed?.id && seed?.name))
  .sort((a, b) => {
    const ta = typeof a.createdAt === "number" ? a.createdAt : 0;
    const tb = typeof b.createdAt === "number" ? b.createdAt : 0;
    if (ta !== tb) return ta - tb;
    return a.id.localeCompare(b.id, "en");
  });

const SEEDED_CATEGORY_IDS = new Set(B2_DEFAULT_CATEGORY_SEEDS.map((s) => s.id));

export const EMPTY_B2_CATEGORY_STORE: B2CategoryStoreData = {
  version: 1,
  categories: [],
  memberships: {},
};

function normalizeId(raw: unknown): string {
  if (raw == null) return "";
  return String(raw).trim();
}

function normalizeName(raw: unknown): string {
  return String(raw ?? "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeDescription(raw: unknown): string | undefined {
  if (raw == null) return undefined;
  const trimmed = String(raw).normalize("NFC").trim().replace(/\s+/g, " ");
  return trimmed ? trimmed : undefined;
}

function nameKey(name: string): string {
  return normalizeName(name).toLocaleLowerCase("de-DE");
}

function uniqueStringIds(ids: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    const id = normalizeId(raw);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function normalizeB2CategoryStore(raw: unknown): B2CategoryStoreData {
  if (!raw || typeof raw !== "object") {
    return { version: 1, categories: [], memberships: {} };
  }
  const obj = raw as {
    categories?: unknown;
    memberships?: unknown;
    dismissedSeedIds?: unknown;
  };
  const rawCats = Array.isArray(obj.categories) ? obj.categories : [];
  const categories: B2Category[] = [];
  const validCatIds = new Set<string>();

  for (const item of rawCats) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = normalizeId(rec["id"]);
    const name = normalizeName(rec["name"]);
    if (!id || !name || validCatIds.has(id)) continue;
    const createdAtRaw = Number(rec["createdAt"]);
    const createdAt = Number.isFinite(createdAtRaw) && createdAtRaw > 0 ? createdAtRaw : Date.now();
    const description = normalizeDescription(rec["description"]);
    const cat: B2Category = {
      id,
      name,
      createdAt,
      ...(description ? { description } : {}),
    };
    validCatIds.add(id);
    categories.push(cat);
  }

  const rawMemberships =
    obj.memberships && typeof obj.memberships === "object" && !Array.isArray(obj.memberships)
      ? (obj.memberships as Record<string, unknown>)
      : {};
  const memberships: Record<string, string[]> = {};
  for (const cat of categories) {
    const list = rawMemberships[cat.id];
    memberships[cat.id] = Array.isArray(list) ? uniqueStringIds(list) : [];
  }

  const dismissedSeedIds = Array.isArray(obj.dismissedSeedIds)
    ? uniqueStringIds(obj.dismissedSeedIds)
    : [];

  return {
    version: 1,
    categories,
    memberships,
    ...(dismissedSeedIds.length > 0 ? { dismissedSeedIds } : {}),
  };
}

export function readB2CategoryStoreSync(): B2CategoryStoreData {
  try {
    if (typeof window === "undefined") {
      return { version: 1, categories: [], memberships: {} };
    }
    const raw = window.localStorage.getItem(STORAGE_KEYS.B2_CATEGORIES);
    if (!raw) return { version: 1, categories: [], memberships: {} };
    return normalizeB2CategoryStore(JSON.parse(raw));
  } catch {
    return { version: 1, categories: [], memberships: {} };
  }
}

export async function loadB2CategoryStore(): Promise<B2CategoryStoreData> {
  try {
    const raw = await storeGet(STORAGE_KEYS.B2_CATEGORIES);
    if (raw) return normalizeB2CategoryStore(JSON.parse(raw));
  } catch {
    // Fall back to synchronous localStorage read
  }
  return readB2CategoryStoreSync();
}

export async function saveB2CategoryStore(data: B2CategoryStoreData): Promise<void> {
  const clean = normalizeB2CategoryStore(data);
  const serialized = JSON.stringify(clean);
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEYS.B2_CATEGORIES, serialized);
    }
  } catch {
    // Ignore quota/privacy errors
  }
  await storeSet(STORAGE_KEYS.B2_CATEGORIES, serialized);
}

export function findB2CategoryByName(
  store: B2CategoryStoreData,
  name: string,
): B2Category | undefined {
  const target = nameKey(name);
  if (!target) return undefined;
  return store.categories.find((c) => nameKey(c.name) === target);
}

function generateCategoryId(
  store: B2CategoryStoreData,
  name: string,
  createdAt: number,
  explicitId?: string,
): string {
  const existing = new Set(store.categories.map((c) => c.id));
  const candidate = explicitId ? normalizeId(explicitId) : "";
  if (candidate && !existing.has(candidate)) return candidate;
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9äöüßα-ω]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  let attempt = 0;
  while (attempt < 100) {
    const suffix = hash(`${name}|${createdAt}|${attempt}|${store.categories.length}`);
    const id = `b2cat-${slug || "cat"}-${suffix}`;
    if (!existing.has(id)) return id;
    attempt++;
  }
  return `b2cat-${createdAt}-${store.categories.length + 1}`;
}

export function createB2Category(
  store: B2CategoryStoreData,
  input: {
    name: string;
    description?: string | undefined;
    createdAt?: number | undefined;
    id?: string | undefined;
  },
): { store: B2CategoryStoreData; category: B2Category } {
  const clean = normalizeB2CategoryStore(store);
  const name = normalizeName(input.name);
  if (!name) {
    throw new Error("Το όνομα της κατηγορίας είναι υποχρεωτικό.");
  }
  if (findB2CategoryByName(clean, name)) {
    throw new Error(`Υπάρχει ήδη κατηγορία με το όνομα «${name}».`);
  }
  const createdAt =
    typeof input.createdAt === "number" && Number.isFinite(input.createdAt)
      ? input.createdAt
      : Date.now();
  const description = normalizeDescription(input.description);
  const id = generateCategoryId(clean, name, createdAt, input.id);
  const category: B2Category = {
    id,
    name,
    createdAt,
    ...(description ? { description } : {}),
  };
  return {
    category,
    store: {
      version: 1,
      categories: [...clean.categories, category],
      memberships: {
        ...clean.memberships,
        [id]: [],
      },
    },
  };
}

export function renameB2Category(
  store: B2CategoryStoreData,
  categoryId: string,
  nextName: string,
  nextDescription?: string,
): B2CategoryStoreData {
  const clean = normalizeB2CategoryStore(store);
  const targetId = normalizeId(categoryId);
  const existing = clean.categories.find((c) => c.id === targetId);
  if (!existing) {
    throw new Error("Η κατηγορία δεν βρέθηκε.");
  }
  const name = normalizeName(nextName);
  if (!name) {
    throw new Error("Το όνομα της κατηγορίας είναι υποχρεωτικό.");
  }
  const duplicate = clean.categories.find(
    (c) => c.id !== targetId && nameKey(c.name) === nameKey(name),
  );
  if (duplicate) {
    throw new Error(`Υπάρχει ήδη κατηγορία με το όνομα «${name}».`);
  }
  const description =
    nextDescription !== undefined ? normalizeDescription(nextDescription) : existing.description;

  return {
    version: 1,
    categories: clean.categories.map((c) => {
      if (c.id !== targetId) return c;
      const updated: B2Category = {
        id: c.id,
        name,
        createdAt: c.createdAt,
        ...(description ? { description } : {}),
      };
      return updated;
    }),
    memberships: { ...clean.memberships },
  };
}

export function deleteB2Category(
  store: B2CategoryStoreData,
  categoryId: string,
): B2CategoryStoreData {
  const clean = normalizeB2CategoryStore(store);
  const targetId = normalizeId(categoryId);
  const removed = clean.categories.find((c) => c.id === targetId);
  const nextMemberships = { ...clean.memberships };
  delete nextMemberships[targetId];
  const matchedSeedId =
    SEEDED_CATEGORY_IDS.has(targetId)
      ? targetId
      : removed
        ? B2_DEFAULT_CATEGORY_SEEDS.find((s) => nameKey(s.name) === nameKey(removed.name))?.id
        : undefined;
  const nextDismissed = matchedSeedId
    ? uniqueStringIds([...(clean.dismissedSeedIds || []), matchedSeedId])
    : clean.dismissedSeedIds || [];
  return {
    version: 1,
    categories: clean.categories.filter((c) => c.id !== targetId),
    memberships: nextMemberships,
    ...(nextDismissed.length > 0 ? { dismissedSeedIds: nextDismissed } : {}),
  };
}

export function assignWordsToB2Category(
  store: B2CategoryStoreData,
  categoryId: string,
  wordIds: readonly (string | number)[],
): B2CategoryStoreData {
  const clean = normalizeB2CategoryStore(store);
  const targetId = normalizeId(categoryId);
  if (!clean.categories.some((c) => c.id === targetId)) {
    return clean;
  }
  const existingIds = clean.memberships[targetId] || [];
  const merged = uniqueStringIds([...existingIds, ...wordIds]);
  return {
    version: 1,
    categories: clean.categories,
    memberships: {
      ...clean.memberships,
      [targetId]: merged,
    },
  };
}

export function removeWordFromB2Category(
  store: B2CategoryStoreData,
  categoryId: string,
  wordId: string | number,
): B2CategoryStoreData {
  const clean = normalizeB2CategoryStore(store);
  const targetId = normalizeId(categoryId);
  const targetWordId = normalizeId(wordId);
  if (!clean.categories.some((c) => c.id === targetId) || !targetWordId) {
    return clean;
  }
  return {
    version: 1,
    categories: clean.categories,
    memberships: {
      ...clean.memberships,
      [targetId]: (clean.memberships[targetId] || []).filter((id) => id !== targetWordId),
    },
  };
}

export function setWordB2Categories(
  store: B2CategoryStoreData,
  wordId: string | number,
  categoryIds: readonly string[],
): B2CategoryStoreData {
  const clean = normalizeB2CategoryStore(store);
  const targetWordId = normalizeId(wordId);
  if (!targetWordId) return clean;
  const chosen = new Set(categoryIds.map(normalizeId).filter(Boolean));
  const nextMemberships: Record<string, string[]> = {};
  for (const cat of clean.categories) {
    const current = clean.memberships[cat.id] || [];
    if (chosen.has(cat.id)) {
      nextMemberships[cat.id] = uniqueStringIds([...current, targetWordId]);
    } else {
      nextMemberships[cat.id] = current.filter((id) => id !== targetWordId);
    }
  }
  return {
    version: 1,
    categories: clean.categories,
    memberships: nextMemberships,
  };
}

export function removeWordFromAllB2Categories(
  store: B2CategoryStoreData,
  wordId: string | number,
): B2CategoryStoreData {
  const clean = normalizeB2CategoryStore(store);
  const targetWordId = normalizeId(wordId);
  if (!targetWordId) return clean;
  const nextMemberships: Record<string, string[]> = {};
  for (const cat of clean.categories) {
    nextMemberships[cat.id] = (clean.memberships[cat.id] || []).filter((id) => id !== targetWordId);
  }
  return {
    version: 1,
    categories: clean.categories,
    memberships: nextMemberships,
  };
}

export function getCategoryWordIds(store: B2CategoryStoreData, categoryId: string): string[] {
  const targetId = normalizeId(categoryId);
  return [...(store.memberships[targetId] || [])];
}

export function getCategoriesForWord(
  store: B2CategoryStoreData,
  wordId: string | number,
): B2Category[] {
  const targetWordId = normalizeId(wordId);
  if (!targetWordId) return [];
  return store.categories.filter((c) => (store.memberships[c.id] || []).includes(targetWordId));
}

export function filterVocabByB2Category(
  vocab: Word[] = [],
  store: B2CategoryStoreData,
  categoryId: string | null | undefined,
): Word[] {
  const targetId = normalizeId(categoryId);
  if (!targetId) {
    return filterVocabByPracticeScope(vocab, "b2");
  }
  const memberIds = new Set(store.memberships[targetId] || []);
  if (memberIds.size === 0) return [];
  return (vocab || []).filter((w) => w && memberIds.has(normalizeId(w.id)));
}

export function countCategoryWordsInVocab(
  vocab: Word[] = [],
  store: B2CategoryStoreData,
  categoryId: string,
): number {
  return filterVocabByB2Category(vocab, store, categoryId).length;
}

/**
 * Pure, idempotent hydration of built-in B2 category seeds (e.g. Module 1).
 * - Reuses an existing category with matching ID or case-insensitive name without overwriting its metadata.
 * - Resolves every seeded word against the live vocabulary to reuse canonical word IDs.
 * - Never removes existing user memberships, never alters other categories, and respects explicit deletion.
 */
export function ensureSeededB2Categories(
  store: B2CategoryStoreData,
  vocab: Word[] = [],
  seeds: readonly B2CategorySeedDefinition[] = B2_DEFAULT_CATEGORY_SEEDS,
): { store: B2CategoryStoreData; changed: boolean } {
  let next = normalizeB2CategoryStore(store);
  if (!vocab.length || !seeds.length) return { store: next, changed: false };

  const dismissed = new Set(next.dismissedSeedIds || []);
  const byWordPos = new Map<string, string>();
  const byWordOnly = new Map<string, string[]>();

  for (const w of vocab) {
    if (!w || !w.word) continue;
    const id = normalizeId(w.id);
    if (!id) continue;
    const nw = normalizedWord(w.word);
    const wp = `${nw}|${pos(w.type)}`;
    if (!byWordPos.has(wp)) byWordPos.set(wp, id);
    const bucket = byWordOnly.get(nw) || [];
    bucket.push(id);
    byWordOnly.set(nw, bucket);
  }

  let changed = false;

  for (const seed of seeds) {
    if (!seed?.id || !seed?.name) continue;
    const existingById = next.categories.find((c) => c.id === seed.id);
    const existingByName = findB2CategoryByName(next, seed.name);
    const targetCategory = existingById || existingByName;

    if (!targetCategory && dismissed.has(seed.id)) {
      continue;
    }

    const resolvedIds: string[] = [];
    const seenResolved = new Set<string>();
    for (const ref of seed.words || []) {
      const nw = normalizedWord(ref.word);
      const wp = `${nw}|${pos(ref.type)}`;
      const exactId = byWordPos.get(wp);
      const fallbackList = byWordOnly.get(nw);
      const matchedId = exactId || (fallbackList && fallbackList.length === 1 ? fallbackList[0] : undefined);
      if (matchedId && !seenResolved.has(matchedId)) {
        seenResolved.add(matchedId);
        resolvedIds.push(matchedId);
      }
    }

    if (!resolvedIds.length) continue;

    let categoryId: string;
    if (targetCategory) {
      categoryId = targetCategory.id;
    } else {
      const created = createB2Category(next, {
        id: seed.id,
        name: seed.name,
        description: seed.description,
        createdAt: seed.createdAt,
      });
      next = created.store;
      categoryId = created.category.id;
      changed = true;
    }

    const beforeIds = next.memberships[categoryId] || [];
    const beforeSet = new Set(beforeIds);
    const missingIds = resolvedIds.filter((id) => !beforeSet.has(id));
    if (missingIds.length > 0) {
      next = assignWordsToB2Category(next, categoryId, missingIds);
      changed = true;
    }
  }

  // Retire legacy pre-merge Module 1 / Module 2 seed IDs cleanly on existing browsers
  // while preserving any custom user-assigned word IDs into Modul 1 / Modul 2.
  const activeSeedIds = new Set(seeds.map((s) => s.id));
  const retiredRedirects: readonly [string, string][] = [
    ["b2cat-module-1", "b2cat-module-3"],
    ["b2cat-module-2", "b2cat-module-4"],
  ];
  for (const [legacyId, targetId] of retiredRedirects) {
    if (activeSeedIds.has(legacyId) || !activeSeedIds.has(targetId)) continue;
    const hasLegacy = next.categories.some((c) => c.id === legacyId);
    if (!hasLegacy) continue;
    const legacyWords = next.memberships[legacyId] || [];
    if (legacyWords.length > 0 && next.categories.some((c) => c.id === targetId)) {
      const targetSet = new Set(next.memberships[targetId] || []);
      const extraIds = legacyWords.filter((id) => !targetSet.has(id));
      if (extraIds.length > 0) {
        next = assignWordsToB2Category(next, targetId, extraIds);
      }
    }
    const nextMemberships = { ...next.memberships };
    delete nextMemberships[legacyId];
    const nextDismissed = (next.dismissedSeedIds || []).filter((id) => id !== legacyId);
    next = {
      version: 1,
      categories: next.categories.filter((c) => c.id !== legacyId),
      memberships: nextMemberships,
      ...(nextDismissed.length > 0 ? { dismissedSeedIds: nextDismissed } : {}),
    };
    changed = true;
  }

  return { store: next, changed };
}

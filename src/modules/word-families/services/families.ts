import {
  familyItemMeaning,
  getUiString,
  matchesWordSearch,
  normalizedWord,
  wordFamilyMemberMeaning,
  wordPrimaryMeanings,
  type AppLang,
  type Word,
} from "@/core";

export type FamilyGroupKey = "verbs" | "nouns" | "adjectives" | "prefixFamily";

export interface FamilyIndexedItem {
  item: Word;
  group: FamilyGroupKey;
  index: number;
}

// Display-only family resolution: use explicit membership, never guess from spelling.
export function familyIndexedGroups(word: Word): {
  verbs: FamilyIndexedItem[];
  nouns: FamilyIndexedItem[];
  adjectives: FamilyIndexedItem[];
  prefixFamily: FamilyIndexedItem[];
} {
  const seen = new Set<string>();
  const cleanIndexed = (items: unknown, group: FamilyGroupKey): FamilyIndexedItem[] => {
    if (!Array.isArray(items)) return [];
    const out: FamilyIndexedItem[] = [];
    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      if (!item || typeof item.word !== "string") continue;
      const key = normalizedWord(item.word);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ item, group, index });
    }
    return out;
  };
  const verbs = cleanIndexed(word.family?.["verbs"], "verbs");
  const nouns = cleanIndexed(word.family?.["nouns"], "nouns");
  const adjectives = cleanIndexed(word.family?.["adjectives"], "adjectives");
  const hasStructured = verbs.length > 0 || nouns.length > 0 || adjectives.length > 0;
  const prefixFamily = hasStructured ? [] : cleanIndexed(word.prefixFamily, "prefixFamily");
  return { verbs, nouns, adjectives, prefixFamily };
}

export function familyGroups(word: Word): Record<string, Word[]> {
  const indexed = familyIndexedGroups(word);
  return {
    verbs: indexed.verbs.length > 0 ? indexed.verbs.map((x) => x.item) : indexed.prefixFamily.map((x) => x.item),
    nouns: indexed.nouns.map((x) => x.item),
    adjectives: indexed.adjectives.map((x) => x.item),
  };
}

export function familyMembers(word: Word): Word[] {
  return Object.values(familyGroups(word)).flat();
}

export function resolveWordFamily(word: Word, vocab: Word[]): Word | undefined {
  if (familyMembers(word).length > 1) return word;
  const key = normalizedWord(word.word);
  return vocab.find(
    (owner) =>
      familyMembers(owner).length > 1 &&
      familyMembers(owner).some((member) => normalizedWord(member.word) === key),
  );
}

export function resolveDisplayWordFamily(word: Word, vocab: Word[]): Word | undefined {
  const bidirectional = resolveWordFamily(word, vocab);
  if (bidirectional) return bidirectional;
  const members = familyMembers(word);
  const selfKey = normalizedWord(word.word);
  if (members.some((member) => {
    const key = normalizedWord(member.word);
    return Boolean(key) && key !== selfKey;
  })) {
    return word;
  }
  return undefined;
}

export function findLinkedVocabWord(vocab: Word[] | undefined, memberWord: string | undefined): Word | undefined {
  if (!vocab || !memberWord) return undefined;
  const key = normalizedWord(memberWord);
  if (!key) return undefined;
  return vocab.find((w) => normalizedWord(w.word) === key);
}

export function splitMeaningText(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/\s*·\s*|\s*,\s*(?![^()]*\))/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function resolveFamilyMemberMeanings(
  familyOwner: Word | undefined,
  item: Word,
  lang: AppLang,
  vocab?: Word[],
  group?: FamilyGroupKey,
  index?: number,
): { linkedWord: Word | undefined; meanings: string[] } {
  const linkedWord = findLinkedVocabWord(vocab, item?.word);
  const linkedMeanings = linkedWord ? wordPrimaryMeanings(linkedWord, lang) : [];
  const rawMeaning = familyOwner
    ? wordFamilyMemberMeaning(familyOwner, item, lang, group, index)
    : familyItemMeaning(item, lang);
  const packOrInline = splitMeaningText(rawMeaning);
  return {
    linkedWord,
    meanings: linkedMeanings.length > 0 ? linkedMeanings : packOrInline,
  };
}

export function familyCatalogue(vocab: Word[], query = "", sort = "az"): Word[] {
  const owners = new Map<string, Word>();
  for (const word of vocab) {
    const members = familyMembers(word);
    if (members.length < 2) continue;
    const key = normalizedWord(word.stem || word.word);
    const previous = owners.get(key);
    if (!previous || familyMembers(previous).length < members.length) {
      owners.set(key, word);
    }
  }
  const q = query.trim();
  const name = (w: Word) => w.stem || w.word;
  return [...owners.values()]
    .filter(
      (w) =>
        !q ||
        matchesWordSearch(
          [name(w), w.word, ...familyMembers(w).map((m) => m.word)],
          q,
        ),
    )
    .sort(
      (a, b) =>
        (sort === "size" ? familyMembers(b).length - familyMembers(a).length : 0) ||
        (sort === "za" ? -1 : 1) * name(a).localeCompare(name(b), "de"),
    );
}

export function linkHint(vocab: Word[] | undefined, word: Word, lang: AppLang = "el"): string {
  if (!vocab) return "";
  const all = familyMembers(word);
  const linked = all.filter((item) =>
    vocab.some((w) => normalizedWord(w.word) === normalizedWord(item.word)),
  ).length;
  return linked > 0
    ? getUiString(
        "families.linkedCards",
        lang,
        { count: linked },
        lang === "el" ? ` · ${linked} με δική τους καρτέλα` : ` · ${linked} with own card`,
      )
    : "";
}

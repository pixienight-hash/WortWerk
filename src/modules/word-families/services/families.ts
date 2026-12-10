import { getUiString, normalizedWord, type AppLang, type Word } from "@/core";

// Display-only family resolution: use explicit membership, never guess from spelling.
export function familyGroups(word: Word): Record<string, Word[]> {
  const seen = new Set<string>();
  const clean = (items: Word) =>
    (Array.isArray(items) ? items : []).filter((item) => {
      if (!item || typeof item.word !== "string") return false;
      const key = normalizedWord(item.word);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const groups = Object.fromEntries(
    ["verbs", "nouns", "adjectives"].map((k) => [k, clean(word.family?.[k])]),
  );
  if (!Object.values(groups).some((items) => items.length)) {
    groups["verbs"] = clean(word.prefixFamily);
  }
  return groups;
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
  const q = normalizedWord(query);
  const name = (w: Word) => w.stem || w.word;
  return [...owners.values()]
    .filter(
      (w) =>
        !q ||
        normalizedWord(name(w)).includes(q) ||
        familyMembers(w).some((m) => normalizedWord(m.word).includes(q)),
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
        lang === "en" ? ` · ${linked} with own card` : ` · ${linked} με δική τους καρτέλα`,
      )
    : "";
}

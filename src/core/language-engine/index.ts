export * from "./types";
export * from "./registry";
export * from "./loader";
export * from "./resolvers";
export * from "./audit";
export * from "./pack-io";

import {
  composePhraseWithPacks,
  composeWordWithPacks,
  type SentenceMeaningLike,
  type WordLike,
} from "./resolvers";
import type { LanguagePackV1 } from "./types";

export function composeLegacyVocab<T extends WordLike>(
  coreVocab: readonly T[],
  elPack?: Partial<LanguagePackV1> | null,
  enPack?: Partial<LanguagePackV1> | null,
): T[] {
  return coreVocab.map((w) => composeWordWithPacks(w, elPack, enPack));
}

export function composeLegacyPhrases<T extends SentenceMeaningLike>(
  corePhrases: readonly T[],
  elPack?: Partial<LanguagePackV1> | null,
  enPack?: Partial<LanguagePackV1> | null,
): T[] {
  return corePhrases.map((p) => composePhraseWithPacks(p, elPack, enPack));
}

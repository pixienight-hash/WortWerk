import VOCAB_CORE from "@/data/core/vocab-core.json";
import SENTENCES_CORE from "@/data/core/sentences-core.json";
import EL_PACK from "@/data/packs/el.pack.json";
import EN_PACK from "@/data/packs/en.pack.json";
import {
  composeLegacyPhrases,
  composeLegacyVocab,
  type LanguagePackV1,
  type SentenceMeaningLike,
  type WordLike,
} from "@/core/language-engine";

export const VOCAB_SEED = composeLegacyVocab(
  VOCAB_CORE as unknown as WordLike[],
  EL_PACK as unknown as LanguagePackV1,
  EN_PACK as unknown as LanguagePackV1,
);

export const SENTENCES_SEED = composeLegacyPhrases(
  SENTENCES_CORE as unknown as SentenceMeaningLike[],
  EL_PACK as unknown as LanguagePackV1,
  EN_PACK as unknown as LanguagePackV1,
);

import { useState } from "react";
import { useWordInspector, type Word } from "@/core";
import FamilyCatalogue from "@/modules/word-families/components/FamilyCatalogue";
import { WordFamilyModal } from "@/modules/word-families/components/WordFamilyModal";

export function FamiliesScreen({
  vocab,
  onInspectWord,
}: {
  vocab: Word[];
  onInspectWord?: (word: Word) => void;
}) {
  const inspector = useWordInspector();
  const [family, setFamily] = useState<Word | null>(null);

  const handleOpenWord = (word: Word) => {
    if (onInspectWord) {
      onInspectWord(word);
    } else {
      inspector.openWordDetail(word);
    }
  };

  return (
    <>
      <FamilyCatalogue vocab={vocab} onOpen={setFamily} />
      {family && (
        <WordFamilyModal
          word={family}
          vocab={vocab}
          onClose={() => setFamily(null)}
          onOpenWord={handleOpenWord}
        />
      )}
    </>
  );
}

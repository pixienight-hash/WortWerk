import { Info } from "lucide-react";
import { useAppLang } from "@/core/i18n";
import { useWordInspector } from "@/core/navigation";
import { FavStar } from "@/core/ui";
import type { Word } from "@/core/types";

export interface InfoButtonProps {
  word: Word;
  onHelp?: () => void;
}

export function InfoButton({ word, onHelp }: InfoButtonProps) {
  const { t } = useAppLang();
  const { openWordDetail } = useWordInspector();

  return (
    <>
      <FavStar
        word={word}
        style={{
          position: "absolute",
          top: 12,
          right: 48,
          width: 30,
          height: 30,
          borderRadius: "50%",
          background: "rgba(154,107,47,0.12)",
          border: "1px solid rgba(154,107,47,0.34)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 2,
        }}
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onHelp?.();
          openWordDetail(word);
        }}
        aria-label={t("Πληροφορίες λέξης", "Word details")}
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          width: 30,
          height: 30,
          borderRadius: "50%",
          background: "rgba(110,36,43,0.10)",
          border: "1px solid rgba(110,36,43,0.28)",
          color: "#6E242B",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 2,
        }}
      >
        <Info size={14} strokeWidth={2.1} aria-hidden="true" />
      </button>
    </>
  );
}

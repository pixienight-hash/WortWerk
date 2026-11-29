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
          top: 14,
          right: 50,
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: "rgba(203,145,70,0.10)",
          border: "1px solid #E8D6B0",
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
          top: 14,
          right: 14,
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: "rgba(139,123,199,0.14)",
          border: "1px solid #D9CFEF",
          color: "#8B7BC7",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 14,
          fontWeight: 700,
          zIndex: 2,
        }}
      >
        ⓘ
      </button>
    </>
  );
}

import React from "react";
import { Star } from "lucide-react";
import { type Word } from "@/core/types";
import { useAppLang } from "@/core/i18n";
import { useAppContext } from "@/core/navigation";

export function FavStar({
  word,
  size = 15,
  style,
}: {
  word: Word;
  size?: number;
  style?: React.CSSProperties;
}) {
  const ctx = useAppContext();
  const { t } = useAppLang();
  const live = (ctx.vocab || []).find((x) => x.id === word.id) || word;
  const on = !!live.fav;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        ctx.toggleFav(word.id);
      }}
      aria-label={t("Αγαπημένο", "Favorite")}
      style={{
        background: "none",
        border: "none",
        padding: 0,
        cursor: "pointer",
        ...(style || {}),
      }}
    >
      <Star size={size} fill={on ? "#CB9146" : "none"} color={on ? "#CB9146" : "#A79F8E"} />
    </button>
  );
}

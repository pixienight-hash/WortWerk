import { ChevronRight } from "lucide-react";
import {
  Pill,
  familyItemMeaning,
  normalizedWord,
  useAppLang,
  wordPrimaryMeanings,
  type Word,
} from "@/core";
import { PREFIX_MEANINGS, PREFIX_MEANINGS_EN } from "@/modules/word-families/data/prefixes";

export function FamilyMemberCard({
  item,
  accentColor,
  isBase,
  vocab,
  onNavigate,
}: {
  item: Word;
  accentColor: string;
  isBase: boolean;
  vocab?: Word[] | undefined;
  onNavigate: (word: Word) => void;
}) {
  const { lang, t } = useAppLang();
  const prefixTable = lang === "en" ? PREFIX_MEANINGS_EN : PREFIX_MEANINGS;
  const info = item.prefix ? prefixTable[item.prefix] || null : null;
  const linkedWord = vocab
    ? vocab.find((w) => normalizedWord(w.word) === normalizedWord(item.word))
    : null;
  const displayMeaning = linkedWord
    ? wordPrimaryMeanings(linkedWord, lang).join(", ")
    : familyItemMeaning(item, lang);
  const Wrapper = linkedWord ? "button" : "div";

  return (
    <Wrapper
      onClick={linkedWord ? () => onNavigate(linkedWord) : undefined}
      className="ww-tag-card"
      style={{
        padding: "14px 16px",
        border: `1px solid ${isBase ? "rgba(110, 36, 43, 0.28)" : "#DDD3C1"}`,
        textAlign: "left",
        width: "100%",
        cursor: linkedWord ? "pointer" : "default",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 10,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <span className="ww-display" style={{ fontSize: 17, fontWeight: 600, color: "#211B18" }}>
              {item.word}
            </span>
            {item.prefix && !isBase && (
              <Pill color={accentColor} bg="rgba(110, 36, 43, 0.10)">
                {item.prefix}
              </Pill>
            )}
            {item.separable && (
              <Pill color="#2A4B6C" bg="rgba(42, 75, 108, 0.11)">
                {t("trennbar", "separable")}
              </Pill>
            )}
          </div>
          <div style={{ fontSize: 13, color: "#3D3530", marginTop: 4 }}>{displayMeaning}</div>
        </div>
        {linkedWord && (
          <ChevronRight size={16} color="#84776D" style={{ flexShrink: 0, marginTop: 4 }} />
        )}
      </div>
      {info && (
        <div
          style={{
            marginTop: 10,
            fontSize: 12,
            color: "#5C5149",
            lineHeight: 1.5,
            borderTop: "1px solid #ECE4D5",
            paddingTop: 8,
          }}
        >
          <span style={{ color: accentColor, fontWeight: 700 }}>{info.label}: </span>
          {info.meaning}
        </div>
      )}
    </Wrapper>
  );
}

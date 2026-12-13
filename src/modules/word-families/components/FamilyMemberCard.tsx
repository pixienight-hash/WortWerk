import { ChevronRight } from "lucide-react";
import {
  GermanWordSplit,
  MeaningHierarchy,
  Pill,
  getUiString,
  prefixMeaning,
  useAppLang,
  type Word,
} from "@/core";
import {
  resolveFamilyMemberMeanings,
  type FamilyGroupKey,
} from "@/modules/word-families/services/families";

const UNIFORM_PREFIX_COLOR = "#6E242B";
const UNIFORM_PREFIX_BG = "rgba(110, 36, 43, 0.10)";

export function FamilyMemberCard({
  item,
  isBase,
  familyStem,
  familyOwner,
  group,
  index,
  vocab,
  onNavigate,
}: {
  item: Word;
  accentColor?: string;
  isBase: boolean;
  familyStem?: string | undefined;
  familyOwner?: Word | undefined;
  group?: FamilyGroupKey | undefined;
  index?: number | undefined;
  vocab?: Word[] | undefined;
  onNavigate: (word: Word) => void;
}) {
  const { lang } = useAppLang();
  const info = item.prefix ? prefixMeaning(item.prefix, lang) : null;
  const { linkedWord, meanings: meaningsList } = resolveFamilyMemberMeanings(
    familyOwner,
    item,
    lang,
    vocab,
    group,
    index,
  );
  const Wrapper = linkedWord ? "button" : "div";

  return (
    <Wrapper
      onClick={linkedWord ? () => onNavigate(linkedWord) : undefined}
      className="ww-tag-card"
      style={{
        padding: "14px 16px",
        border: `1px solid ${isBase ? "rgba(110, 36, 43, 0.30)" : "#DDD3C1"}`,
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
            <span className="ww-display" style={{ fontSize: 17.5, fontWeight: 600, color: "#211B18" }}>
              <GermanWordSplit
                word={item.word}
                prefix={item.prefix}
                stem={familyStem}
              />
            </span>
            {item.prefix && !isBase && (
              <Pill color={UNIFORM_PREFIX_COLOR} bg={UNIFORM_PREFIX_BG}>
                {item.prefix}
              </Pill>
            )}
            {item.separable && (
              <Pill color="#2A4B6C" bg="rgba(42, 75, 108, 0.11)">
                {getUiString("families.separable", lang, undefined, lang === "el" ? "trennbar" : "separable")}
              </Pill>
            )}
          </div>
          <div style={{ fontSize: 13.5, color: "#211B18", marginTop: 5 }}>
            <MeaningHierarchy
              meanings={meaningsList}
              primaryStyle={{ fontWeight: 600, fontSize: 13.5, color: "#211B18" }}
              secondaryStyle={{ fontSize: 12.5, color: "#5C5149" }}
            />
          </div>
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
          <span style={{ color: UNIFORM_PREFIX_COLOR, fontWeight: 700 }}>{info.label}: </span>
          {info.meaning}
        </div>
      )}
    </Wrapper>
  );
}

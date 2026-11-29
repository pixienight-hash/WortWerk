import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Pill, useAppLang, type Word } from "@/core";
import { familyGroups, familyMembers, linkHint } from "@/modules/word-families/services/families";
import { FamilyMemberCard } from "@/modules/word-families/components/FamilyMemberCard";

export function WordFamilyModal({
  word,
  onClose,
  vocab,
  onOpenWord,
}: {
  word: Word;
  onClose: () => void;
  vocab?: Word[];
  onOpenWord?: (word: Word) => void;
}) {
  const { lang, t } = useAppLang();
  const groups = familyGroups(word);
  const verbs = groups["verbs"] || [];
  const nouns = groups["nouns"] || [];
  const adjectives = groups["adjectives"] || [];
  const totalCount = familyMembers(word).length;
  const hasGrouped = totalCount > 0;

  function navigate(w: Word) {
    onClose();
    if (onOpenWord) onOpenWord(w);
  }

  const modal = (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(10,12,16,0.75)",
        zIndex: 110,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        textAlign: "left",
        fontFamily: "'Inter', -apple-system, sans-serif",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ww-pop"
        style={{
          width: "100%",
          maxHeight: "86vh",
          overflowY: "auto",
          background: "#FFFFFF",
          color: "#211F1C",
          borderRadius: "20px 20px 0 0",
          padding: "22px 22px 34px",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <Pill color="#5A4999" bg="rgba(90,73,153,0.13)">
              {t("Wortfamilie", "Word Family")}
            </Pill>
            <div className="ww-display" style={{ fontSize: 22, fontWeight: 600, marginTop: 8 }}>
              {t("Stamm:", "Stem:")} {word.stem || word.word}
            </div>
            <div style={{ fontSize: 12.5, color: "#57524A", marginTop: 2 }}>
              {totalCount} {t("verwandte Wörter", "related words")}
              {linkHint(vocab, word, lang)}
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            style={{
              background: "#ECE4D3",
              border: "none",
              borderRadius: "50%",
              width: 30,
              height: 30,
              color: "#4A453D",
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <X size={16} />
          </button>
        </div>

        {hasGrouped ? (
          <>
            {verbs.length > 0 && (
              <>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "#5E584F",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                    marginTop: 20,
                    marginBottom: 8,
                  }}
                >
                  🔹 {t("Ρήματα", "Verbs")}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {verbs.map((item, i) => (
                    <FamilyMemberCard
                      key={i}
                      item={item}
                      accentColor="#5A4999"
                      isBase={item.prefix === "-"}
                      vocab={vocab}
                      onNavigate={navigate}
                    />
                  ))}
                </div>
              </>
            )}
            {nouns.length > 0 && (
              <>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "#5E584F",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                    marginTop: 20,
                    marginBottom: 8,
                  }}
                >
                  🔸 {t("Ουσιαστικά", "Nouns")}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {nouns.map((item, i) => (
                    <FamilyMemberCard
                      key={i}
                      item={item}
                      accentColor="#8A5B1A"
                      isBase={false}
                      vocab={vocab}
                      onNavigate={navigate}
                    />
                  ))}
                </div>
              </>
            )}
            {adjectives.length > 0 && (
              <>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "#5E584F",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                    marginTop: 20,
                    marginBottom: 8,
                  }}
                >
                  🔺 {t("Επίθετα", "Adjectives")}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {adjectives.map((item, i) => (
                    <FamilyMemberCard
                      key={i}
                      item={item}
                      accentColor="#246E62"
                      isBase={false}
                      vocab={vocab}
                      onNavigate={navigate}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 18 }}>
            {familyMembers(word).map((pf, i) => (
              <FamilyMemberCard
                key={i}
                item={pf}
                accentColor="#5A4999"
                isBase={pf.prefix === "-"}
                vocab={vocab}
                onNavigate={navigate}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}

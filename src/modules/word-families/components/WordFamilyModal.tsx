import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Pill, useAppLang, type Word } from "@/core";
import {
  familyIndexedGroups,
  familyMembers,
  linkHint,
} from "@/modules/word-families/services/families";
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
  const indexedGroups = familyIndexedGroups(word);
  const verbs = indexedGroups.verbs.length > 0 ? indexedGroups.verbs : indexedGroups.prefixFamily;
  const nouns = indexedGroups.nouns;
  const adjectives = indexedGroups.adjectives;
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
        background: "rgba(20, 15, 13, 0.72)",
        zIndex: 110,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        textAlign: "left",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ww-pop"
        style={{
          width: "100%",
          maxHeight: "86vh",
          overflowY: "auto",
          background: "#FCF9F2",
          color: "#211B18",
          borderTop: "2px solid rgba(110, 36, 43, 0.78)",
          borderRadius: "20px 20px 0 0",
          padding: "22px 22px 34px",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <Pill color="#6E242B" bg="rgba(110, 36, 43, 0.11)">
              {t("Wortfamilie", "Word Family")}
            </Pill>
            <div className="ww-display" style={{ fontSize: 22, fontWeight: 600, marginTop: 8, color: "#211B18" }}>
              {t("Stamm:", "Stem:")} {word.stem || word.word}
            </div>
            <div style={{ fontSize: 12.5, color: "#5C5149", marginTop: 2 }}>
              {totalCount} {t("verwandte Wörter", "related words")}
              {linkHint(vocab, word, lang)}
            </div>
          </div>
          <button
            type="button"
            aria-label={t("Κλείσιμο", "Close")}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="ww-icon-btn h-[34px] w-[34px] shrink-0"
          >
            <X size={16} strokeWidth={2} />
          </button>
        </div>

        {hasGrouped ? (
          <>
            {verbs.length > 0 && (
              <>
                <div
                  className="ww-mono"
                  style={{
                    fontSize: 11,
                    color: "#6E242B",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: 0.7,
                    marginTop: 20,
                    marginBottom: 8,
                  }}
                >
                  {t("Ρήματα", "Verbs")}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {verbs.map(({ item, group, index }, i) => (
                    <FamilyMemberCard
                      key={i}
                      item={item}
                      familyStem={word.stem || word.word}
                      familyOwner={word}
                      group={group}
                      index={index}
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
                  className="ww-mono"
                  style={{
                    fontSize: 11,
                    color: "#9A6B2F",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: 0.7,
                    marginTop: 20,
                    marginBottom: 8,
                  }}
                >
                  {t("Ουσιαστικά", "Nouns")}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {nouns.map(({ item, group, index }, i) => (
                    <FamilyMemberCard
                      key={i}
                      item={item}
                      familyStem={word.stem || word.word}
                      familyOwner={word}
                      group={group}
                      index={index}
                      isBase={item.prefix === "-"}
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
                  className="ww-mono"
                  style={{
                    fontSize: 11,
                    color: "#2F5E45",
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: 0.7,
                    marginTop: 20,
                    marginBottom: 8,
                  }}
                >
                  {t("Επίθετα", "Adjectives")}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {adjectives.map(({ item, group, index }, i) => (
                    <FamilyMemberCard
                      key={i}
                      item={item}
                      familyStem={word.stem || word.word}
                      familyOwner={word}
                      group={group}
                      index={index}
                      isBase={item.prefix === "-"}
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
                familyStem={word.stem || word.word}
                familyOwner={word}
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

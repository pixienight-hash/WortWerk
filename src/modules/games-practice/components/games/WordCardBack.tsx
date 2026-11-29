import {
  auditWordEnglishLocalization,
  exampleTranslation,
  familyItemMeaning,
  localizeInlineNote,
  typeLabel,
  useAppLang,
  wordEtymology,
  wordFunFact,
  wordMemoryHook,
  wordPrimaryMeanings,
  wordSecondaryMeanings,
  wordUsage,
} from "@/core/i18n";
import { Pill } from "@/core/ui";
import type { Word } from "@/core/types";

export interface WordCardBackProps {
  word: Word;
  flipHint?: string;
}

export function WordCardBack({ word, flipHint }: WordCardBackProps) {
  const { lang, t } = useAppLang();
  const primaryMeaning = wordPrimaryMeanings(word, lang).join(" · ");
  const secondaryMeaning = wordSecondaryMeanings(word, lang).join(", ");
  const articleText = typeof word.article === "string" ? word.article.trim() : "";
  const pluralText = typeof word.plural === "string" ? word.plural.trim() : "";
  const examples = Array.isArray(word.examples)
    ? word.examples.filter((ex: { de?: string } | null | undefined) => ex && ex.de).slice(0, 2)
    : [];
  const usageText = wordUsage(word, lang);
  const hook = wordMemoryHook(word, lang);
  const etym = wordEtymology(word, lang);
  const fact = wordFunFact(word, lang);
  const synonyms = Array.isArray(word.synonyms) ? (word.synonyms as string[]).filter(Boolean) : [];
  const antonyms = Array.isArray(word.antonyms) ? (word.antonyms as string[]).filter(Boolean) : [];

  const rawRelated: Array<{ word?: string; meaning?: string; meaningEn?: string }> = [];
  if (word.family && typeof word.family === "object") {
    for (const grp of ["verbs", "nouns", "adjectives"] as const) {
      const items = word.family[grp];
      if (Array.isArray(items)) rawRelated.push(...items);
    }
  }
  if (rawRelated.length === 0 && Array.isArray(word.prefixFamily)) {
    rawRelated.push(...word.prefixFamily);
  }
  const seenRelated = new Set<string>();
  const relatedWords = rawRelated
    .filter((item) => {
      const wText = typeof item?.word === "string" ? item.word.trim() : "";
      if (!wText) return false;
      const key = wText.toLowerCase();
      if (seenRelated.has(key)) return false;
      seenRelated.add(key);
      return true;
    })
    .slice(0, 4);

  const enAudit = lang === "en" ? auditWordEnglishLocalization(word) : null;

  return (
    <div key="back" className="ww-flip" style={{ width: "100%", textAlign: "center" }}>
      <div style={{ display: "flex", justifyContent: "center", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        <Pill color="#F7DF9E" bg="rgba(247,223,158,0.16)">
          {word.cefr ? `${word.cefr} · ` : ""}
          {typeLabel(word.type, lang)}
        </Pill>
        {articleText && (
          <Pill color="#9CE0CE" bg="rgba(156,224,206,0.18)">
            {t(`Άρθρο: ${articleText}`, `Article: ${articleText}`)}
          </Pill>
        )}
      </div>

      <div className="ww-display" style={{ fontSize: 22, fontWeight: 700, color: "#FFFFFF" }}>
        {word.word}
      </div>

      {pluralText && (
        <div style={{ fontSize: 12.5, color: "#DFD7C4", marginTop: 4 }}>
          <span style={{ fontWeight: 600, color: "#F7DF9E" }}>{t("Πληθυντικός:", "Plural:")}</span>{" "}
          {pluralText}
        </div>
      )}

      {primaryMeaning && (
        <div style={{ fontSize: 17, fontWeight: 700, color: "#F7DF9E", marginTop: 10 }}>
          {primaryMeaning}
        </div>
      )}
      {secondaryMeaning && (
        <div style={{ fontSize: 13.5, color: "#E4DFD2", marginTop: 4 }}>{secondaryMeaning}</div>
      )}

      {usageText && (
        <div
          style={{
            fontSize: 13,
            marginTop: 12,
            borderTop: "1px solid rgba(255,255,255,0.18)",
            paddingTop: 10,
            color: "#EAE4D8",
            lineHeight: 1.5,
            textAlign: "left",
          }}
        >
          {usageText}
        </div>
      )}

      {examples.length > 0 && (
        <div
          style={{
            fontSize: 13.5,
            marginTop: 12,
            borderTop: "1px solid rgba(255,255,255,0.20)",
            paddingTop: 10,
            lineHeight: 1.55,
            color: "#FFFFFF",
            textAlign: "left",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {examples.map((ex: { de?: string; el?: string; en?: string }, idx: number) => {
            const tr = exampleTranslation(ex, lang);
            return (
              <div key={idx}>
                <div>„{ex.de}“</div>
                {tr && <div style={{ color: "#DFD7C4", fontSize: 12.5, marginTop: 2 }}>{tr}</div>}
              </div>
            );
          })}
        </div>
      )}

      {(synonyms.length > 0 || antonyms.length > 0) && (
        <div
          style={{
            fontSize: 13,
            marginTop: 12,
            borderTop: "1px solid rgba(255,255,255,0.20)",
            paddingTop: 10,
            display: "flex",
            gap: 14,
            flexWrap: "wrap",
            justifyContent: "center",
            color: "#F5F0E6",
          }}
        >
          {synonyms.length > 0 && (
            <div>
              <span style={{ fontWeight: 700, color: "#9CE0CE" }}>≈</span>{" "}
              {synonyms.map((s) => localizeInlineNote(s, lang)).join(", ")}
            </div>
          )}
          {antonyms.length > 0 && (
            <div>
              <span style={{ fontWeight: 700, color: "#F7B5A8" }}>↔</span>{" "}
              {antonyms.map((a) => localizeInlineNote(a, lang)).join(", ")}
            </div>
          )}
        </div>
      )}

      {relatedWords.length > 0 && (
        <div
          style={{
            fontSize: 12.5,
            marginTop: 10,
            color: "#EAE4D8",
            borderTop: "1px solid rgba(255,255,255,0.20)",
            paddingTop: 10,
            lineHeight: 1.5,
            textAlign: "left",
          }}
        >
          <div style={{ fontWeight: 700, color: "#9CE0CE", marginBottom: 4 }}>
            {t("Οικογένεια λέξεων:", "Word Family:")}
            {word.stem ? ` ${word.stem}` : ""}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {relatedWords.map((item, idx) => {
              const relMeaning = familyItemMeaning(item, lang);
              return (
                <div key={idx}>
                  <span style={{ fontWeight: 600, color: "#FFFFFF" }}>{item.word}</span>
                  {relMeaning ? <span style={{ color: "#DFD7C4" }}> — {relMeaning}</span> : null}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hook && (
        <div style={{ fontSize: 13, marginTop: 10, color: "#F7DF9E", fontStyle: "italic", lineHeight: 1.5 }}>
          💡 {hook}
        </div>
      )}

      {etym && (
        <div
          style={{
            fontSize: 13,
            marginTop: 10,
            color: "#F0EAE0",
            borderTop: "1px solid rgba(255,255,255,0.20)",
            paddingTop: 10,
            lineHeight: 1.55,
            textAlign: "left",
          }}
        >
          <span style={{ fontWeight: 700, color: "#FFFFFF" }}>
            {t("📜 Ετυμολογία:", "📜 Etymology:")}
          </span>{" "}
          {etym}
        </div>
      )}

      {fact && (
        <div
          style={{
            fontSize: 13,
            marginTop: 10,
            color: "#F7DF9E",
            borderTop: "1px solid rgba(255,255,255,0.20)",
            paddingTop: 10,
            lineHeight: 1.55,
            textAlign: "left",
          }}
        >
          <span style={{ fontWeight: 700, color: "#FFD28C" }}>
            🌟 {t("Wissenswert:", "Good to know:")}
          </span>{" "}
          {fact}
        </div>
      )}

      {enAudit?.hasMissingTranslations && (
        <div
          data-testid="missing-en-translation-notice"
          style={{
            fontSize: 11.5,
            marginTop: 10,
            color: "#C8C0B0",
            borderTop: "1px solid rgba(255,255,255,0.14)",
            paddingTop: 8,
            fontStyle: "italic",
          }}
        >
          English translation unavailable for some fields ({enAudit.missingFields.length}).
        </div>
      )}

      {flipHint && (
        <div style={{ fontSize: 11.5, color: "#C8C0B0", marginTop: 12 }}>
          {flipHint}
        </div>
      )}
    </div>
  );
}

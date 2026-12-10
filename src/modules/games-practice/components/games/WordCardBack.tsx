import {
  auditWordEnglishLocalization,
  typeLabel,
  useAppLang,
  wordEtymology,
  wordExampleTranslation,
  wordFamilyMemberMeaning,
  wordFunFact,
  wordMemoryHook,
  wordPrimaryMeanings,
  wordSecondaryMeanings,
  wordSynonymOrAntonymText,
  wordUsage,
} from "@/core/i18n";
import { EtymologyText, GermanWordSplit, MeaningHierarchy, Pill } from "@/core/ui";
import type { Word } from "@/core/types";

export interface WordCardBackProps {
  word: Word;
  flipHint?: string;
}

export function WordCardBack({ word, flipHint }: WordCardBackProps) {
  const { lang, t } = useAppLang();
  const primaryMeanings = wordPrimaryMeanings(word, lang);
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

  const rawRelated: Array<{ word?: string; prefix?: string; meaning?: string; meaningEn?: string }> = [];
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
        <Pill color="#6E242B" bg="rgba(110,36,43,0.10)">
          {word.cefr ? `${word.cefr} · ` : ""}
          {typeLabel(word.type, lang)}
        </Pill>
        {articleText && (
          <Pill color="#2F5E45" bg="rgba(47,94,69,0.12)">
            {t(`Άρθρο: ${articleText}`, `Article: ${articleText}`)}
          </Pill>
        )}
      </div>

      <div className="ww-display" style={{ fontSize: 22, fontWeight: 700, color: "#211B18" }}>
        <GermanWordSplit word={word.word} stem={word.stem} />
      </div>

      {pluralText && (
        <div style={{ fontSize: 12.5, color: "#5C5149", marginTop: 4 }}>
          <span style={{ fontWeight: 600, color: "#784A10" }}>{t("Πληθυντικός:", "Plural:")}</span>{" "}
          {pluralText}
        </div>
      )}

      {primaryMeanings.length > 0 && (
        <div style={{ fontSize: 18, fontWeight: 700, color: "#6E242B", marginTop: 10, lineHeight: 1.35 }}>
          <MeaningHierarchy
            meanings={primaryMeanings}
            primaryStyle={{ fontWeight: 700, fontSize: 18, color: "#6E242B" }}
            secondaryStyle={{ fontSize: 13, fontWeight: 400, color: "#5C5149" }}
          />
        </div>
      )}
      {secondaryMeaning && (
        <div style={{ fontSize: 13.5, color: "#5C5149", marginTop: 4 }}>{secondaryMeaning}</div>
      )}

      {usageText && (
        <div
          style={{
            fontSize: 13,
            marginTop: 12,
            borderTop: "1px solid rgba(110,36,43,0.15)",
            paddingTop: 10,
            color: "#3D3530",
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
            borderTop: "1px solid rgba(110,36,43,0.15)",
            paddingTop: 10,
            lineHeight: 1.55,
            color: "#211B18",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {examples.map((ex: { de?: string; el?: string; en?: string }, idx: number) => {
            const tr = wordExampleTranslation(word, idx, ex, lang);
            return (
              <div key={idx}>
                <div style={{ fontWeight: 500 }}>„{ex.de}“</div>
                {tr && <div style={{ color: "#5C5149", fontSize: 12.5, marginTop: 2 }}>{tr}</div>}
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
            borderTop: "1px solid rgba(110,36,43,0.15)",
            paddingTop: 10,
            display: "flex",
            gap: 14,
            flexWrap: "wrap",
            justifyContent: "center",
            color: "#211B18",
          }}
        >
          {synonyms.length > 0 && (
            <div>
              <span style={{ fontWeight: 700, color: "#2F5E45" }}>≈</span>{" "}
              {synonyms
                .map((s, idx) => wordSynonymOrAntonymText(word, s, idx, "synonyms", lang))
                .join(", ")}
            </div>
          )}
          {antonyms.length > 0 && (
            <div>
              <span style={{ fontWeight: 700, color: "#A63428" }}>↔</span>{" "}
              {antonyms
                .map((a, idx) => wordSynonymOrAntonymText(word, a, idx, "antonyms", lang))
                .join(", ")}
            </div>
          )}
        </div>
      )}

      {relatedWords.length > 0 && (
        <div
          style={{
            fontSize: 12.5,
            marginTop: 10,
            color: "#3D3530",
            borderTop: "1px solid rgba(110,36,43,0.15)",
            paddingTop: 10,
            lineHeight: 1.5,
            textAlign: "left",
          }}
        >
          <div style={{ fontWeight: 700, color: "#784A10", marginBottom: 4 }}>
            {t("Οικογένεια λέξεων:", "Word Family:")}
            {word.stem ? ` ${word.stem}` : ""}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {relatedWords.map((item, idx) => {
              const relMeaning = wordFamilyMemberMeaning(word, item, lang);
              const relParts = relMeaning
                ? relMeaning
                    .split(/\s*[·,]\s*/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                : [];
              return (
                <div key={idx}>
                  <span style={{ fontWeight: 600, color: "#211B18" }}>
                    <GermanWordSplit word={item.word || ""} prefix={item.prefix} stem={word.stem} />
                  </span>
                  {relParts.length > 0 ? (
                    <span style={{ color: "#5C5149" }}>
                      {" — "}
                      <MeaningHierarchy
                        meanings={relParts}
                        primaryStyle={{ fontWeight: 600, color: "#3D3530" }}
                        secondaryStyle={{ fontSize: 11.5, fontWeight: 400, color: "#5C5149" }}
                        maxSecondary={2}
                      />
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hook && (
        <div style={{ fontSize: 13, marginTop: 10, color: "#784A10", fontStyle: "italic", lineHeight: 1.5 }}>
          {hook}
        </div>
      )}

      {etym && (
        <div
          style={{
            fontSize: 13,
            marginTop: 10,
            color: "#3D3530",
            borderTop: "1px solid rgba(110,36,43,0.15)",
            paddingTop: 10,
            lineHeight: 1.55,
            textAlign: "left",
          }}
        >
          <span style={{ fontWeight: 700, color: "#211B18" }}>
            {t("Ετυμολογία:", "Etymology:")}
          </span>{" "}
          <EtymologyText text={etym} tone="light" />
        </div>
      )}

      {fact && (
        <div
          style={{
            fontSize: 13,
            marginTop: 10,
            color: "#784A10",
            borderTop: "1px solid rgba(110,36,43,0.15)",
            paddingTop: 10,
            lineHeight: 1.55,
            textAlign: "left",
          }}
        >
          <span style={{ fontWeight: 700, color: "#6E242B" }}>
            {t("Wissenswert:", "Good to know:")}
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
            color: "#786A5E",
            borderTop: "1px solid rgba(110,36,43,0.12)",
            paddingTop: 8,
            fontStyle: "italic",
          }}
        >
          English translation unavailable for some fields ({enAudit.missingFields.length}).
        </div>
      )}

      {flipHint && (
        <div style={{ fontSize: 11.5, color: "#84776D", marginTop: 12 }}>
          {flipHint}
        </div>
      )}
    </div>
  );
}

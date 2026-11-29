import React, { useEffect, useState } from "react";
import { ChevronRight, ListChecks, Plus, Search, Star } from "lucide-react";
import {
  ConfidenceBar,
  TopBar,
  useAppContext,
  useAppLang,
  useWordInspector,
  wordPrimaryMeanings,
  wordTypeLabel,
  type PracticeScope,
  type Word,
} from "@/core";
import {
  applyPreviouslyKnownSelection,
  wordAcquisitionStatus,
} from "@/modules/mastery-engine";
import { AddWordModal } from "@/modules/vocabulary/components/AddWordModal";
import PreviouslyKnownModal from "@/modules/vocabulary/components/PreviouslyKnownModal";

export function VocabScreen({
  vocab,
  updateVocab,
  onStartToday,
}: {
  vocab: Word[];
  updateVocab: (updater: Word[] | ((prev: Word[]) => Word[])) => void;
  onStartToday?: (scope: PracticeScope) => void;
}) {
  const ctx = useAppContext();
  const inspector = useWordInspector();
  const { lang, t } = useAppLang();
  const [query, setQuery] = useState("");
  const [filterType, setFilterType] = useState("Alle");
  const [filterLevel, setFilterLevel] = useState("Alle");
  const [addMode, setAddMode] = useState<"text" | "form" | "json" | null>(null);
  const [showPreviouslyKnown, setShowPreviouslyKnown] = useState(false);
  const [weakFirst, setWeakFirst] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [queuedView, setQueuedView] = useState(false);
  const [limit, setLimit] = useState(80);

  useEffect(() => {
    setLimit(80);
  }, [query, filterType, filterLevel, weakFirst, favOnly, queuedView]);

  const activeCount = vocab.filter((w) => !w.queued).length;
  const queuedCount = vocab.length - activeCount;
  const favCount = vocab.filter((w) => w.fav).length;
  const types = ["Alle", ...Array.from(new Set(vocab.map((w) => String(w.type || "Sonstiges"))))];
  const CEFR_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const levels = ["Alle", ...CEFR_ORDER.filter((lvl) => vocab.some((w) => w.cefr === lvl))];
  const q = query.trim().toLowerCase();

  const filtered = vocab
    .filter((w) => {
      if (!q && (queuedView ? !w.queued : w.queued)) return false;
      const matchesQuery =
        !q ||
        String(w.word || "")
          .toLowerCase()
          .indexOf(q) > -1 ||
        ((w.meaning && w.meaning.greek) || []).some(
          (g: string) => g.toLowerCase().indexOf(q) > -1,
        ) ||
        ((w.meaning && w.meaning.english) || []).some(
          (e: string) => e.toLowerCase().indexOf(q) > -1,
        );
      const matchesType = filterType === "Alle" || w.type === filterType;
      const matchesLevel = filterLevel === "Alle" || w.cefr === filterLevel;
      const matchesFav = !favOnly || w.fav;
      return matchesQuery && matchesType && matchesLevel && matchesFav;
    })
    .sort((a, b) =>
      weakFirst
        ? ((a.learning && a.learning.confidence) || 0) -
          ((b.learning && b.learning.confidence) || 0)
        : 0,
    );

  const chip = (active: boolean, color: string, bg: string): React.CSSProperties => ({
    padding: "6px 12px",
    borderRadius: 999,
    whiteSpace: "nowrap",
    fontSize: 12,
    fontWeight: 500,
    border: `1px solid ${active ? color : "#D9D0BE"}`,
    background: active ? bg : "transparent",
    color: active ? color : "#57524A",
  });

  return (
    <div style={{ padding: "4px 20px 24px" }}>
      <TopBar
        title="Wörter"
        subtitle={`${activeCount} ${t("λέξεις", "words")}${queuedCount ? ` · ${queuedCount} ${t("σε αναμονή", "queued")}` : ""}`}
        right={
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button
              type="button"
              onClick={() => setShowPreviouslyKnown(true)}
              aria-label={t("Γνωρίζω ήδη", "Already know")}
              style={{
                height: 44,
                padding: "0 12px",
                borderRadius: 22,
                background: "rgba(36,110,98,0.14)",
                border: "1px solid #B6DAD3",
                color: "#1E5C52",
                fontSize: 12.5,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
              }}
            >
              <ListChecks size={16} />
              <span>{t("Γνωρίζω ήδη", "Already know")}</span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode("form")}
              aria-label={t("Νέα λέξη", "New word")}
              style={{
                width: 44,
                height: 44,
                borderRadius: "50%",
                background: "#CB9146",
                border: "none",
                color: "#211F1C",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Plus size={18} />
            </button>
          </div>
        }
      />

      <div style={{ position: "relative", marginTop: 6 }}>
        <Search size={16} color="#5E584F" style={{ position: "absolute", left: 12, top: 12 }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Αναζήτηση (Deutsch / Ελληνικά)…", "Search (German / English)…")}
          style={{
            width: "100%",
            padding: "11px 12px 11px 36px",
            borderRadius: 12,
            border: "1px solid #D9D0BE",
            background: "#FFFFFF",
            color: "#211F1C",
            fontSize: 14,
            outline: "none",
          }}
        />
      </div>

      <div
        style={{ display: "flex", gap: 6, marginTop: 10, overflowX: "auto" }}
        className="ww-scrollbar-none"
      >
        {types.map((tp) => (
          <button
            type="button"
            key={tp}
            onClick={() => setFilterType(tp)}
            style={chip(filterType === tp, "#8A5B1A", "rgba(203,145,70,0.18)")}
          >
            {tp === "Alle" ? t("Alle", "All") : lang === "en" ? wordTypeLabel(tp, lang) : tp}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setWeakFirst((v) => !v)}
          style={chip(weakFirst, "#B83B2E", "rgba(184,59,46,0.12)")}
        >
          🔴 {t("Αδύναμες πρώτα", "Weakest first")}
        </button>
        <button
          type="button"
          onClick={() => setFavOnly((v) => !v)}
          style={chip(favOnly, "#8A5B1A", "rgba(203,145,70,0.18)")}
        >
          ★ {t("Αγαπημένα", "Favorites")} ({favCount})
        </button>
        {queuedCount > 0 && (
          <button
            type="button"
            onClick={() => setQueuedView((v) => !v)}
            style={chip(queuedView, "#5A4999", "rgba(90,73,153,0.13)")}
          >
            📥 {t("Σε αναμονή", "Queued")} ({queuedCount})
          </button>
        )}
      </div>

      {levels.length > 2 && (
        <div
          style={{ display: "flex", gap: 6, marginTop: 8, overflowX: "auto" }}
          className="ww-scrollbar-none"
        >
          {levels.map((lvl) => (
            <button
              type="button"
              key={lvl}
              onClick={() => setFilterLevel(lvl)}
              style={{
                ...chip(filterLevel === lvl, "#246E62", "rgba(36,110,98,0.14)"),
                fontWeight: 600,
              }}
            >
              {lvl === "Alle" ? t("Alle", "All") : lvl}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
        {filtered.length === 0 && (
          <div
            style={{ textAlign: "center", color: "#5E584F", fontSize: 13, padding: "30px 0" }}
          >
            {t("Δεν βρέθηκαν λέξεις.", "No words found.")}
          </div>
        )}
        {filtered.slice(0, limit).map((w) => (
          <button
            type="button"
            key={w.id}
            onClick={() =>
              inspector.openWordDetail(w, {
                onDelete: (target) => {
                  ctx.deleteWord(target.id);
                  inspector.closeAll();
                },
              })
            }
            className="ww-tag-card"
            style={{
              padding: "13px 14px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              textAlign: "left",
              width: "100%",
              color: "#211F1C",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14.5, color: "#211F1C" }}>
                {w.word}
                {w.queued && (
                  <span
                    style={{ marginLeft: 6, fontSize: 10.5, color: "#5A4999", fontWeight: 600 }}
                  >
                    {t("αναμονή", "queued")}
                  </span>
                )}
                {(() => {
                  const st = wordAcquisitionStatus(w);
                  if (st === "previously_known") {
                    return (
                      <span
                        style={{ marginLeft: 6, fontSize: 10.5, color: "#5A4999", fontWeight: 600 }}
                      >
                        {t("γνωστή", "known")}
                      </span>
                    );
                  }
                  if (st === "acquired") {
                    return (
                      <span
                        style={{ marginLeft: 6, fontSize: 10.5, color: "#246E62", fontWeight: 600 }}
                      >
                        Acquired
                      </span>
                    );
                  }
                  if (st === "mastered" || st === "retained") {
                    return (
                      <span
                        style={{ marginLeft: 6, fontSize: 10.5, color: "#2B6E47", fontWeight: 600 }}
                      >
                        Mastered
                      </span>
                    );
                  }
                  return null;
                })()}
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  color: "#57524A",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {wordPrimaryMeanings(w, lang).join(", ")}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
              <span
                role="button"
                aria-label={t("Αγαπημένο", "Favorite")}
                onClick={(e) => {
                  e.stopPropagation();
                  ctx.toggleFav(w.id);
                }}
                style={{ display: "flex", padding: 2 }}
              >
                <Star
                  size={16}
                  fill={w.fav ? "#CB9146" : "none"}
                  color={w.fav ? "#CB9146" : "#8B8273"}
                />
              </span>
              <ConfidenceBar confidence={(w.learning && w.learning.confidence) || 0} />
              <ChevronRight size={16} color="#5E584F" />
            </div>
          </button>
        ))}
        {filtered.length > limit && (
          <button
            type="button"
            onClick={() => setLimit((l) => l + 80)}
            style={{
              padding: "12px 0",
              borderRadius: 12,
              background: "#FFFFFF",
              border: "1px solid #D9D0BE",
              color: "#4A453D",
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {t(
              `Φόρτωσε +80 (${filtered.length - limit} ακόμα)`,
              `Load +80 (${filtered.length - limit} more)`,
            )}
          </button>
        )}
      </div>

      {addMode && (
        <AddWordModal
          onClose={() => setAddMode(null)}
          initialMode={addMode}
          onStartToday={onStartToday}
        />
      )}
      {showPreviouslyKnown && (
        <PreviouslyKnownModal
          vocab={vocab}
          onClose={() => setShowPreviouslyKnown(false)}
          onSave={(ids) => {
            updateVocab((prev) => applyPreviouslyKnownSelection(prev, ids));
            setShowPreviouslyKnown(false);
          }}
        />
      )}
    </div>
  );
}

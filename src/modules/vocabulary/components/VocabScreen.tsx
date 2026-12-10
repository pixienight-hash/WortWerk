import React, { useEffect, useState } from "react";
import { ChevronRight, ListChecks, Plus, Search, Star } from "lucide-react";
import {
  ConfidenceBar,
  GermanWordSplit,
  MeaningHierarchy,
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
  isKnownOrAcquired,
  isRecognizedWord,
  mastery,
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
      const searchableMeanings = [
        ...wordPrimaryMeanings(w, lang),
        ...wordPrimaryMeanings(w, "el"),
        ...wordPrimaryMeanings(w, "en"),
        ...((w.meaning && w.meaning.greek) || []),
        ...((w.meaning && w.meaning.english) || []),
      ];
      const matchesQuery =
        !q ||
        String(w.word || "")
          .toLowerCase()
          .indexOf(q) > -1 ||
        searchableMeanings.some((m: string) => m.toLowerCase().indexOf(q) > -1);
      const matchesType = filterType === "Alle" || w.type === filterType;
      const matchesLevel = filterLevel === "Alle" || w.cefr === filterLevel;
      const matchesFav = !favOnly || w.fav;
      return matchesQuery && matchesType && matchesLevel && matchesFav;
    })
    .sort((a, b) => {
      if (!weakFirst) return 0;
      const tierRank = (w: Word): number => {
        if (isKnownOrAcquired(w)) return 3;
        const m = mastery(w);
        if (m.mastered) return 3;
        if (isRecognizedWord(w)) return 2;
        if (m.triad.weakened || m.failed) return 0;
        return 1;
      };
      const ra = tierRank(a);
      const rb = tierRank(b);
      if (ra !== rb) return ra - rb;
      return ((a.learning && a.learning.confidence) || 0) - ((b.learning && b.learning.confidence) || 0);
    });

  const chip = (active: boolean, color: string, bg: string): React.CSSProperties => ({
    padding: "6px 12px",
    borderRadius: 10,
    whiteSpace: "nowrap",
    fontSize: 12,
    fontWeight: active ? 600 : 500,
    border: `1px solid ${active ? color : "#DDD3C1"}`,
    background: active ? bg : "#FCF9F2",
    color: active ? color : "#5C5149",
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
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
              className="ww-btn-secondary inline-flex h-[42px] items-center gap-1.5 whitespace-nowrap px-3.5 text-[12.5px] font-semibold"
            >
              <ListChecks size={15} strokeWidth={1.9} className="text-[#6E242B]" aria-hidden="true" />
              <span>{t("Γνωρίζω ήδη", "Already know")}</span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode("form")}
              aria-label={t("Νέα λέξη", "New word")}
              className="ww-btn-primary flex h-[42px] w-[42px] shrink-0 items-center justify-center"
            >
              <Plus size={18} strokeWidth={2.1} aria-hidden="true" />
            </button>
          </div>
        }
      />

      <div style={{ position: "relative", marginTop: 6 }}>
        <Search size={16} color="#84776D" style={{ position: "absolute", left: 12, top: 12 }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Αναζήτηση (Deutsch / Ελληνικά)…", "Search (German / English)…")}
          style={{
            width: "100%",
            padding: "11px 12px 11px 36px",
            borderRadius: 12,
            border: "1px solid #DDD3C1",
            background: "#FCF9F2",
            color: "#211B18",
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
            style={chip(filterType === tp, "#6E242B", "rgba(110, 36, 43, 0.11)")}
          >
            {tp === "Alle" ? t("Alle", "All") : wordTypeLabel(tp, lang)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setWeakFirst((v) => !v)}
          style={chip(weakFirst, "#A63428", "rgba(166, 52, 40, 0.11)")}
        >
          {t("Αδύναμες πρώτα", "Weakest first")}
        </button>
        <button
          type="button"
          onClick={() => setFavOnly((v) => !v)}
          style={chip(favOnly, "#9A6B2F", "rgba(154, 107, 47, 0.13)")}
        >
          <Star size={12} fill={favOnly ? "#9A6B2F" : "none"} color={favOnly ? "#9A6B2F" : "#84776D"} />
          <span>
            {t("Αγαπημένα", "Favorites")} ({favCount})
          </span>
        </button>
        {queuedCount > 0 && (
          <button
            type="button"
            onClick={() => setQueuedView((v) => !v)}
            style={chip(queuedView, "#2A4B6C", "rgba(42, 75, 108, 0.11)")}
          >
            {t("Σε αναμονή", "Queued")} ({queuedCount})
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
                ...chip(filterLevel === lvl, "#2F5E45", "rgba(47, 94, 69, 0.12)"),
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
            style={{ textAlign: "center", color: "#84776D", fontSize: 13, padding: "30px 0" }}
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
              color: "#211B18",
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14.5, color: "#211B18" }}>
                <GermanWordSplit word={w.word} stem={w.stem} />
                {w.queued && (
                  <span
                    style={{ marginLeft: 6, fontSize: 10.5, color: "#2A4B6C", fontWeight: 600 }}
                  >
                    {t("αναμονή", "queued")}
                  </span>
                )}
                {(() => {
                  const st = wordAcquisitionStatus(w);
                  if (st === "previously_known" || st === "acquired") {
                    return (
                      <span
                        style={{ marginLeft: 6, fontSize: 10.5, color: "#6E242B", fontWeight: 600 }}
                      >
                        Master
                      </span>
                    );
                  }
                  if (st === "recognized") {
                    return (
                      <span
                        style={{ marginLeft: 6, fontSize: 10.5, color: "#784A10", fontWeight: 600 }}
                      >
                        {t("αναγνωρίσιμη", "recognizable")}
                      </span>
                    );
                  }
                  if (st === "mastered" || st === "retained") {
                    return (
                      <span
                        style={{ marginLeft: 6, fontSize: 10.5, color: "#2F5E45", fontWeight: 600 }}
                      >
                        Master
                      </span>
                    );
                  }
                  return null;
                })()}
              </div>
              <div
                style={{
                  fontSize: 13,
                  color: "#211B18",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  marginTop: 2,
                }}
              >
                <MeaningHierarchy
                  meanings={wordPrimaryMeanings(w, lang)}
                  primaryStyle={{ fontWeight: 600, fontSize: 13, color: "#211B18" }}
                  secondaryStyle={{ fontSize: 12, fontWeight: 400, color: "#5C5149" }}
                  maxSecondary={3}
                />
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
                  fill={w.fav ? "#9A6B2F" : "none"}
                  color={w.fav ? "#9A6B2F" : "#9A8D80"}
                />
              </span>
              <ConfidenceBar confidence={(w.learning && w.learning.confidence) || 0} />
              <ChevronRight size={16} color="#84776D" />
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
              background: "#FCF9F2",
              border: "1px solid #DDD3C1",
              color: "#211B18",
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

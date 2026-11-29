import { useState } from "react";
import { BookOpen, Loader2, MessageSquareQuote, Sparkles } from "lucide-react";
import {
  BottomNav,
  GlobalStyle,
  useAppLang,
  type AppTab,
  type PracticeScope,
} from "@/core";
import { isDue } from "@/modules/mastery-engine";
import { VocabScreen } from "@/modules/vocabulary";
import { FamiliesScreen } from "@/modules/word-families";
import { LearnScreen, applyDailyBonus } from "@/modules/games-practice";
import {
  B2CategoriesPanel,
  B2GoalTracker,
  B2ProgressPanel,
  filterVocabByB2Category,
  filterVocabByPracticeScope,
  useB2Categories,
} from "@/modules/b2-practice";
import { HomeScreen, StatsScreen } from "@/modules/statistics";
import { SentencesModule } from "@/modules/sentences";
import { ExpressionsModule } from "@/modules/expressions";
import { AppProvider, useAppRuntime } from "./AppProvider";

type TopModule = "woerter" | "saetze" | "ausdruecke";

function AppShellContent() {
  const { lang, setLang, t } = useAppLang();
  const { vocab, activeVocab, meta, loading, updateVocab, updateMeta } = useAppRuntime();
  const b2Cats = useB2Categories();

  const [activeModule, setActiveModule] = useState<TopModule>("woerter");
  const [tab, setTab] = useState<AppTab>("home");
  const [autoStartDaily, setAutoStartDaily] = useState(false);
  const [practiceScope, setPracticeScope] = useState<PracticeScope>("all");

  const activeB2Category =
    b2Cats.categories.find((c) => c.id === b2Cats.selectedCategoryId) || null;
  const allActiveB2Vocab = filterVocabByPracticeScope(activeVocab, "b2");
  const scopedB2Vocab = activeB2Category
    ? filterVocabByB2Category(activeVocab, b2Cats.store, activeB2Category.id)
    : allActiveB2Vocab;

  if (loading || vocab === null || meta === null) {
    return (
      <div
        className="ww-root"
        style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        <GlobalStyle />
        <Loader2 size={26} color="#CB9146" style={{ animation: "ww-spin 1s linear infinite" }} />
        <style>{`@keyframes ww-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  const dueCount = activeVocab.filter((w) => isDue(w)).length;

  return (
    <div className="ww-root">
      <GlobalStyle />
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 25,
          background: "rgba(253,250,243,0.94)",
          backdropFilter: "blur(10px)",
          borderBottom: "1px solid #ECE4D3",
          padding: "8px 12px",
        }}
      >
        <div
          style={{
            maxWidth: 768,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <nav
            aria-label={t("Ενότητες WortWerk", "WortWerk modules")}
            style={{
              flex: 1,
              minWidth: 0,
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: 4,
              background: "#ECE4D3",
              padding: 3,
              borderRadius: 999,
            }}
          >
            <button
              type="button"
              aria-pressed={activeModule === "woerter"}
              onClick={() => setActiveModule("woerter")}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                padding: "8px 8px",
                borderRadius: 999,
                border: "none",
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: "nowrap",
                background: activeModule === "woerter" ? "#211F1C" : "transparent",
                color: activeModule === "woerter" ? "#F5F0E6" : "#5E584F",
                transition: "background 150ms ease, color 150ms ease",
              }}
            >
              <BookOpen size={13} />
              <span>Wörter</span>
            </button>
            <button
              type="button"
              aria-pressed={activeModule === "saetze"}
              onClick={() => setActiveModule("saetze")}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                padding: "8px 8px",
                borderRadius: 999,
                border: "none",
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: "nowrap",
                background: activeModule === "saetze" ? "#211F1C" : "transparent",
                color: activeModule === "saetze" ? "#F5F0E6" : "#5E584F",
                transition: "background 150ms ease, color 150ms ease",
              }}
            >
              <MessageSquareQuote size={13} />
              <span>Sätze</span>
            </button>
            <button
              type="button"
              aria-pressed={activeModule === "ausdruecke"}
              onClick={() => setActiveModule("ausdruecke")}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                padding: "8px 8px",
                borderRadius: 999,
                border: "none",
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: "nowrap",
                background: activeModule === "ausdruecke" ? "#211F1C" : "transparent",
                color: activeModule === "ausdruecke" ? "#F5F0E6" : "#5E584F",
                transition: "background 150ms ease, color 150ms ease",
              }}
            >
              <Sparkles size={13} />
              <span>Ausdrücke</span>
            </button>
          </nav>

          <div
            role="group"
            aria-label={t("Γλώσσα εφαρμογής", "App language")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              flexShrink: 0,
              background: "#ECE4D3",
              padding: 3,
              borderRadius: 999,
              gap: 2,
            }}
          >
            <button
              type="button"
              aria-pressed={lang === "el"}
              onClick={() => setLang("el")}
              className="ww-mono"
              style={{
                padding: "6px 9px",
                borderRadius: 999,
                border: "none",
                fontSize: 11,
                fontWeight: 700,
                background: lang === "el" ? "#211F1C" : "transparent",
                color: lang === "el" ? "#F5F0E6" : "#5E584F",
                transition: "background 150ms ease, color 150ms ease",
              }}
            >
              ΕΛ
            </button>
            <button
              type="button"
              aria-pressed={lang === "en"}
              onClick={() => setLang("en")}
              className="ww-mono"
              style={{
                padding: "6px 9px",
                borderRadius: 999,
                border: "none",
                fontSize: 11,
                fontWeight: 700,
                background: lang === "en" ? "#211F1C" : "transparent",
                color: lang === "en" ? "#F5F0E6" : "#5E584F",
                transition: "background 150ms ease, color 150ms ease",
              }}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {activeModule === "saetze" ? (
        <SentencesModule />
      ) : activeModule === "ausdruecke" ? (
        <ExpressionsModule />
      ) : (
        <>
          <div style={{ flex: 1, overflowY: "auto", paddingBottom: 6 }}>
            {tab === "home" && (
              <HomeScreen
                vocab={activeVocab}
                meta={meta}
                goTo={setTab}
                onStartDaily={() => {
                  setPracticeScope("all");
                  setAutoStartDaily(true);
                  setTab("learn");
                }}
                onOpenB2Practice={() => {
                  setPracticeScope("b2");
                  setAutoStartDaily(false);
                  setTab("learn");
                }}
                onSetDailyGoal={(goal) => updateMeta({ ...meta, dailyWordGoal: goal })}
                onAddDailyBonus={() => {
                  updateMeta(applyDailyBonus(meta));
                  setPracticeScope("all");
                  setAutoStartDaily(true);
                  setTab("learn");
                }}
              />
            )}
            {tab === "vocab" && (
              <VocabScreen
                vocab={vocab}
                updateVocab={updateVocab}
                onStartToday={(scope) => {
                  setPracticeScope(scope || "all");
                  setAutoStartDaily(true);
                  setTab("learn");
                }}
              />
            )}
            {tab === "families" && <FamiliesScreen vocab={vocab} />}
            {tab === "learn" && (
              <LearnScreen
                vocab={activeVocab}
                updateVocab={updateVocab}
                meta={meta}
                updateMeta={updateMeta}
                autoStartDaily={autoStartDaily}
                onAutoStartConsumed={() => setAutoStartDaily(false)}
                practiceScope={practiceScope}
                setPracticeScope={setPracticeScope}
                b2VocabOverride={scopedB2Vocab}
                b2CategoryLabel={activeB2Category?.name || null}
                renderB2Categories={({ onPracticeCategory }) => (
                  <B2CategoriesPanel
                    allVocab={activeVocab}
                    b2Vocab={allActiveB2Vocab}
                    onPracticeCategory={onPracticeCategory}
                  />
                )}
                renderB2Tracker={({ onPracticeModule }) => (
                  <B2GoalTracker
                    vocab={scopedB2Vocab}
                    categoryName={activeB2Category?.name || null}
                    skipCefrFilter={Boolean(activeB2Category)}
                    onPracticeModule={onPracticeModule}
                  />
                )}
              />
            )}
            {tab === "stats" && (
              <StatsScreen
                vocab={activeVocab}
                meta={meta}
                allVocab={vocab}
                b2VocabOverride={scopedB2Vocab}
                b2CategoryLabel={activeB2Category?.name || null}
                onOpenB2Practice={() => {
                  setPracticeScope("b2");
                  setAutoStartDaily(false);
                  setTab("learn");
                }}
                renderB2Panel={({ vocab: v, testLogs, onStartB2Practice }) => (
                  <B2ProgressPanel
                    vocab={v}
                    testLogs={testLogs}
                    {...(onStartB2Practice ? { onStartB2Practice } : {})}
                  />
                )}
              />
            )}
          </div>
          <BottomNav tab={tab} setTab={setTab} dueCount={dueCount} />
        </>
      )}
    </div>
  );
}

export function AppShell() {
  return (
    <AppProvider>
      <AppShellContent />
    </AppProvider>
  );
}

export default AppShell;

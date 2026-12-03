import { useMemo, useState } from "react";
import { BookOpen, Loader2, MessageSquareQuote, Sparkles } from "lucide-react";
import {
  BottomNav,
  GlobalStyle,
  now,
  useAppLang,
  type AppTab,
  type DailyPlanStepId,
  type PracticeScope,
} from "@/core";
import { isDue, isKnownOrAcquired, mastery } from "@/modules/mastery-engine";
import { VocabScreen } from "@/modules/vocabulary";
import { FamiliesScreen } from "@/modules/word-families";
import {
  LearnScreen,
  applyDailyBonus,
  buildDailyStudyPlan,
} from "@/modules/games-practice";
import type { PendingPlanLaunch } from "@/modules/games-practice/components/LearnScreen";
import {
  B2CategoriesPanel,
  B2GoalTracker,
  B2ProgressPanel,
  filterVocabByB2Category,
  filterVocabByPracticeScope,
  useB2Categories,
} from "@/modules/b2-practice";
import { HomeScreen, StatsScreen } from "@/modules/statistics";
import type { HomeFocusOption } from "@/modules/statistics/components/HomeScreen";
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
  const [pendingPlanLaunch, setPendingPlanLaunch] = useState<PendingPlanLaunch | null>(null);
  const [practiceScope, setPracticeScope] = useState<PracticeScope>("all");

  const activeB2Category =
    b2Cats.categories.find((c) => c.id === b2Cats.selectedCategoryId) || null;
  const allActiveB2Vocab = useMemo(
    () => filterVocabByPracticeScope(activeVocab, "b2"),
    [activeVocab],
  );
  const scopedB2Vocab = useMemo(
    () =>
      activeB2Category
        ? filterVocabByB2Category(activeVocab, b2Cats.store, activeB2Category.id)
        : allActiveB2Vocab,
    [activeVocab, activeB2Category, b2Cats.store, allActiveB2Vocab],
  );

  // Build up to 3 clean focus choices for Home's Daily Study Plan (e.g. Module 1, Module 2, Όλο το B2)
  const focusOptions: HomeFocusOption[] = useMemo(() => {
    const remainingOf = (list: typeof activeVocab) =>
      list.filter((w) => w && !w.queued && !isKnownOrAcquired(w) && !mastery(w).mastered).length;
    const moduleOpts: HomeFocusOption[] = [];
    for (const cat of b2Cats.categories) {
      const words = filterVocabByB2Category(activeVocab, b2Cats.store, cat.id);
      if (words.length === 0) continue;
      moduleOpts.push({
        id: `b2:${cat.id}`,
        scope: "b2",
        categoryId: cat.id,
        label: cat.name,
        remainingCount: remainingOf(words),
      });
    }
    const opts: HomeFocusOption[] = [...moduleOpts.slice(0, 2)];
    if (allActiveB2Vocab.length > 0) {
      opts.push({
        id: "b2:all",
        scope: "b2",
        categoryId: null,
        label: t("Όλο το B2", "All B2"),
        remainingCount: remainingOf(allActiveB2Vocab),
      });
    }
    if (opts.length < 3) {
      opts.push({
        id: "all",
        scope: "all",
        categoryId: null,
        label: t("Όλες οι λέξεις", "All words"),
        remainingCount: remainingOf(activeVocab),
      });
    }
    return opts.slice(0, 3);
  }, [b2Cats.categories, b2Cats.store, activeVocab, allActiveB2Vocab, t]);

  // Resolve active focus: persisted user choice > smart default (B2 Module with most remaining work) > B2 > All
  const resolvedFocus: HomeFocusOption = useMemo(() => {
    const saved = meta?.activeFocus;
    if (saved) {
      const savedId =
        saved.scope === "b2"
          ? saved.categoryId
            ? `b2:${saved.categoryId}`
            : "b2:all"
          : "all";
      const match = focusOptions.find((o) => o.id === savedId);
      if (match) return match;
    }
    const moduleOpts = focusOptions.filter((o) => o.scope === "b2" && o.categoryId !== null && o.remainingCount > 0);
    if (moduleOpts.length > 0) {
      // Suggest the B2 module with the most remaining unmastered words (e.g. freshly imported Module 2)
      return [...moduleOpts].sort((a, b) => b.remainingCount - a.remainingCount)[0]!;
    }
    const b2Opt = focusOptions.find((o) => o.id === "b2:all" && o.remainingCount > 0);
    if (b2Opt) return b2Opt;
    return focusOptions[focusOptions.length - 1] ?? {
      id: "all",
      scope: "all",
      categoryId: null,
      label: t("Όλες οι λέξεις", "All words"),
      remainingCount: 0,
    };
  }, [meta?.activeFocus, focusOptions, t]);

  const focusVocab = useMemo(() => {
    if (resolvedFocus.scope === "b2") {
      return resolvedFocus.categoryId
        ? filterVocabByB2Category(activeVocab, b2Cats.store, resolvedFocus.categoryId)
        : allActiveB2Vocab;
    }
    return activeVocab;
  }, [resolvedFocus, activeVocab, b2Cats.store, allActiveB2Vocab]);

  const dailyStudyPlan = useMemo(() => {
    if (!meta) return null;
    return buildDailyStudyPlan({
      allVocab: activeVocab,
      b2Vocab: allActiveB2Vocab,
      focusVocab,
      focusScope: resolvedFocus.scope,
      focusCategoryId: resolvedFocus.categoryId,
      focusLabel: resolvedFocus.label.replace(/^B2 · /, ""),
      meta,
      nowTs: now(),
    });
  }, [activeVocab, allActiveB2Vocab, focusVocab, resolvedFocus, meta]);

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
                focusOptions={focusOptions}
                activeFocusId={resolvedFocus.id}
                {...(dailyStudyPlan ? { studyPlan: dailyStudyPlan } : {})}
                onSelectFocus={(scope, categoryId) => {
                  updateMeta({ ...meta, activeFocus: { scope, categoryId } });
                  setPracticeScope(scope);
                  b2Cats.selectCategory(scope === "b2" ? categoryId : null);
                }}
                onStartPlanStep={(stepId: DailyPlanStepId) => {
                  if (!dailyStudyPlan) {
                    setPracticeScope(resolvedFocus.scope);
                    b2Cats.selectCategory(resolvedFocus.scope === "b2" ? resolvedFocus.categoryId : null);
                    setAutoStartDaily(true);
                    setTab("learn");
                    return;
                  }
                  if (stepId === "reviews") {
                    setPracticeScope(resolvedFocus.scope);
                    setPendingPlanLaunch({
                      step: "reviews",
                      words: dailyStudyPlan.reviews.remaining,
                      label:
                        resolvedFocus.scope === "b2"
                          ? t("Επαναλήψεις B2", "B2 Reviews")
                          : t("Επαναλήψεις", "Reviews"),
                      nonce: Date.now(),
                    });
                    setTab("learn");
                    return;
                  }
                  if (stepId === "newWords") {
                    setPracticeScope(resolvedFocus.scope);
                    b2Cats.selectCategory(resolvedFocus.scope === "b2" ? resolvedFocus.categoryId : null);
                    setPendingPlanLaunch({
                      step: "newWords",
                      words: dailyStudyPlan.newWords.words,
                      label: resolvedFocus.label,
                      nonce: Date.now(),
                    });
                    setTab("learn");
                    return;
                  }
                  setPracticeScope(resolvedFocus.scope);
                  setPendingPlanLaunch({
                    step: "masteryBoost",
                    words: dailyStudyPlan.masteryBoost.words,
                    label: t("Κλείδωμα Κατάκτησης", "Mastery Lock-in"),
                    nonce: Date.now(),
                  });
                  setTab("learn");
                }}
                onStartDaily={() => {
                  setPracticeScope(resolvedFocus.scope);
                  b2Cats.selectCategory(resolvedFocus.scope === "b2" ? resolvedFocus.categoryId : null);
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
                  setPracticeScope(resolvedFocus.scope);
                  b2Cats.selectCategory(resolvedFocus.scope === "b2" ? resolvedFocus.categoryId : null);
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
                pendingPlanLaunch={pendingPlanLaunch}
                onPlanLaunchConsumed={() => setPendingPlanLaunch(null)}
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

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  BottomNav,
  CodexLexiconIcon,
  GlobalStyle,
  MorphologySettingsContext,
  QuillCrestIcon,
  ScrollQuoteIcon,
  localDay,
  now,
  useAppLang,
  wordPrimaryMeanings,
  type AppTab,
  type PracticeScope,
  type Word,
} from "@/core";
import {
  applyAnswer,
  applyWordFamiliarity,
  getWordFamiliarity,
  isDue,
} from "@/modules/mastery-engine";
import { VocabScreen } from "@/modules/vocabulary";
import { FamiliesScreen } from "@/modules/word-families";
import { LearnScreen } from "@/modules/games-practice";
import { buildModuleLearningPlan } from "@/modules/games-practice/services/study-planner";
import type { PendingPracticeLaunch, PendingTestLaunch } from "@/modules/games-practice/components/LearnScreen";
import {
  B2CategoriesPanel,
  B2ProgressPanel,
  filterVocabByB2Category,
  filterVocabByPracticeScope,
  useB2Categories,
} from "@/modules/b2-practice";
import { HomeScreen, LevelWelcomeScreen, StatsScreen } from "@/modules/statistics";
import type { HomeModuleOption } from "@/modules/statistics/components/HomeScreen";
import { evaluateQuickGermanGuess } from "@/modules/statistics/components/HomeScopeWordList";
import { SentencesModule } from "@/modules/sentences";
import { ExpressionsModule } from "@/modules/expressions";
import { AppProvider, useAppRuntime } from "./AppProvider";

type TopModule = "woerter" | "saetze" | "ausdruecke";

function AppShellContent() {
  const { lang, setLang, t, availableLanguages } = useAppLang();
  const { vocab, activeVocab, meta, loading, updateVocab, updateMeta } = useAppRuntime();
  const b2Cats = useB2Categories();

  const [activeModule, setActiveModule] = useState<TopModule>("woerter");
  const [enteredLevel, setEnteredLevel] = useState<"b1" | "b2" | null>(null);
  const [tab, setTab] = useState<AppTab>("home");
  const [autoStartDaily, setAutoStartDaily] = useState(false);
  const [pendingTestLaunch, setPendingTestLaunch] = useState<PendingTestLaunch | null>(null);
  const [testOriginHome, setTestOriginHome] = useState(false);
  const [pendingPracticeLaunch, setPendingPracticeLaunch] = useState<PendingPracticeLaunch | null>(null);
  const [practiceOriginHome, setPracticeOriginHome] = useState(false);
  const [practiceScope, setPracticeScope] = useState<PracticeScope>("b2");
  const [, setSelectedWeekId] = useState<string | null>(null);

  const allActiveB1Vocab = useMemo(
    () => filterVocabByPracticeScope(activeVocab, "b1"),
    [activeVocab],
  );
  const allActiveB2Vocab = useMemo(
    () => filterVocabByPracticeScope(activeVocab, "b2"),
    [activeVocab],
  );

  // Build uniform B2 module buttons (Module 1, Module 2, Όλο το B2)
  const b2ModuleOptions: HomeModuleOption[] = useMemo(() => {
    const opts: HomeModuleOption[] = [];
    for (const cat of b2Cats.categories) {
      const words = filterVocabByB2Category(activeVocab, b2Cats.store, cat.id);
      if (words.length === 0) continue;
      opts.push({
        id: cat.id,
        label: cat.name,
        words,
      });
    }
    if (allActiveB2Vocab.length > 0) {
      opts.push({
        id: null,
        label: t("Όλο το B2", "All B2"),
        words: allActiveB2Vocab,
      });
    }
    return opts;
  }, [b2Cats.categories, b2Cats.store, activeVocab, allActiveB2Vocab, t]);

  // Resolve active level (B1 | B2) from the explicit Level Welcome choice
  const resolvedLevel: "b1" | "b2" = enteredLevel ?? "b2";

  const levelScopedVocab = useMemo(() => {
    if (!vocab || !enteredLevel) return [];
    return filterVocabByPracticeScope(vocab, enteredLevel);
  }, [vocab, enteredLevel]);

  const levelScopedActiveVocab = useMemo(() => {
    if (!enteredLevel) return [];
    return enteredLevel === "b1" ? allActiveB1Vocab : allActiveB2Vocab;
  }, [enteredLevel, allActiveB1Vocab, allActiveB2Vocab]);

  const resolvedB2CategoryId: string | null = useMemo(() => {
    if (b2Cats.selectedCategoryId && b2ModuleOptions.some((m) => m.id === b2Cats.selectedCategoryId)) {
      return b2Cats.selectedCategoryId;
    }
    if (meta?.activeFocus && meta.activeFocus.scope === "b2") {
      if (meta.activeFocus.categoryId === null) return null;
      if (
        meta.activeFocus.categoryId &&
        b2ModuleOptions.some((m) => m.id === meta.activeFocus?.categoryId)
      ) {
        return meta.activeFocus.categoryId;
      }
    }
    return b2ModuleOptions[0]?.id ?? null;
  }, [meta?.activeFocus, b2Cats.selectedCategoryId, b2ModuleOptions]);

  const resolvedWeekId: string | null = null;

  const activeB2Category =
    b2Cats.categories.find((c) => c.id === resolvedB2CategoryId) || null;

  const scopedB2Vocab = useMemo(
    () =>
      activeB2Category
        ? filterVocabByB2Category(activeVocab, b2Cats.store, activeB2Category.id)
        : allActiveB2Vocab,
    [activeVocab, activeB2Category, b2Cats.store, allActiveB2Vocab],
  );

  // Derive active slice for LearnScreen when a B2 module is selected
  const activeLearnSlice = useMemo(() => {
    if (practiceScope === "all") {
      return { words: null as Word[] | null, label: null as string | null };
    }
    if (practiceScope === "b2" && activeB2Category) {
      return { words: scopedB2Vocab, label: `B2 · ${activeB2Category.name}` };
    }
    return { words: null as Word[] | null, label: null as string | null };
  }, [practiceScope, scopedB2Vocab, activeB2Category]);

  if (loading || vocab === null || meta === null) {
    return (
      <div
        className="ww-root"
        style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        <GlobalStyle />
        <Loader2 size={26} color="#6E242B" style={{ animation: "ww-spin 1s linear infinite" }} />
        <style>{`@keyframes ww-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  const dueCount = levelScopedActiveVocab.filter((w) => isDue(w)).length;

  function persistFocus(nextScope: PracticeScope, nextCategoryId: string | null, nextWeekId: string | null) {
    setPracticeScope(nextScope);
    setSelectedWeekId(nextWeekId);
    b2Cats.setSelectedCategoryId(nextScope === "b2" ? nextCategoryId : null);
    updateMeta({
      ...meta!,
      activeFocus: {
        scope: nextScope,
        categoryId: nextScope === "b2" ? nextCategoryId : null,
        weekId: nextWeekId,
      },
    });
  }

  const morphologyEnabled = meta.morphologyColors !== false;

  return (
    <MorphologySettingsContext.Provider
      value={{
        enabled: morphologyEnabled,
        setEnabled: (enabled) => updateMeta({ ...meta, morphologyColors: enabled }),
        toggle: () => updateMeta({ ...meta, morphologyColors: !morphologyEnabled }),
      }}
    >
    <div className="ww-root">
      <GlobalStyle />
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 25,
          background: "linear-gradient(180deg, rgba(247, 241, 230, 0.96) 0%, rgba(242, 233, 217, 0.95) 100%)",
          backdropFilter: "blur(14px)",
          borderBottom: "1px solid rgba(154, 107, 47, 0.24)",
          boxShadow: "0 2px 12px rgba(33, 27, 24, 0.04)",
          padding: "8px 14px",
        }}
      >
        <div
          style={{
            maxWidth: 740,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <nav
            aria-label={t("Ενότητες WortWerk", "WortWerk modules")}
            className="ww-tray"
            style={{
              flex: 1,
              minWidth: 0,
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: 3,
              padding: 3,
            }}
          >
            <button
              type="button"
              aria-pressed={activeModule === "woerter"}
              onClick={() => setActiveModule("woerter")}
              className={activeModule === "woerter" ? "ww-tray-tab-active" : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                padding: "7px 8px",
                borderRadius: 9,
                border: activeModule === "woerter" ? undefined : "1px solid transparent",
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: "nowrap",
                background: activeModule === "woerter" ? undefined : "transparent",
                color: activeModule === "woerter" ? "#6E242B" : "#5C5149",
                transition: "background 150ms ease, color 150ms ease, box-shadow 150ms ease",
              }}
            >
              <CodexLexiconIcon size={14} strokeWidth={1.65} />
              <span>Wörter</span>
            </button>
            <button
              type="button"
              aria-pressed={activeModule === "saetze"}
              onClick={() => setActiveModule("saetze")}
              className={activeModule === "saetze" ? "ww-tray-tab-active" : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                padding: "7px 8px",
                borderRadius: 9,
                border: activeModule === "saetze" ? undefined : "1px solid transparent",
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: "nowrap",
                background: activeModule === "saetze" ? undefined : "transparent",
                color: activeModule === "saetze" ? "#6E242B" : "#5C5149",
                transition: "background 150ms ease, color 150ms ease, box-shadow 150ms ease",
              }}
            >
              <ScrollQuoteIcon size={14} strokeWidth={1.65} />
              <span>Sätze</span>
            </button>
            <button
              type="button"
              aria-pressed={activeModule === "ausdruecke"}
              onClick={() => setActiveModule("ausdruecke")}
              className={activeModule === "ausdruecke" ? "ww-tray-tab-active" : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                padding: "7px 8px",
                borderRadius: 9,
                border: activeModule === "ausdruecke" ? undefined : "1px solid transparent",
                fontSize: 12,
                fontWeight: 600,
                whiteSpace: "nowrap",
                background: activeModule === "ausdruecke" ? undefined : "transparent",
                color: activeModule === "ausdruecke" ? "#6E242B" : "#5C5149",
                transition: "background 150ms ease, color 150ms ease, box-shadow 150ms ease",
              }}
            >
              <QuillCrestIcon size={14} strokeWidth={1.65} />
              <span>Ausdrücke</span>
            </button>
          </nav>

          <div
            role="group"
            aria-label={t("Γλώσσα εφαρμογής", "App language")}
            className="ww-tray"
            style={{
              display: "inline-flex",
              alignItems: "center",
              flexShrink: 0,
              padding: 3,
              borderRadius: 11,
              gap: 2,
            }}
          >
            {availableLanguages.map((desc) => {
              const active = lang === desc.code;
              return (
                <button
                  key={desc.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLang(desc.code)}
                  title={desc.nativeName}
                  className={`ww-mono ${active ? "ww-tray-tab-active" : ""}`}
                  style={{
                    padding: "5px 8px",
                    borderRadius: 8,
                    border: active ? undefined : "1px solid transparent",
                    fontSize: 11,
                    fontWeight: 700,
                    background: active ? undefined : "transparent",
                    color: active ? "#6E242B" : "#6B5F57",
                    transition: "background 150ms ease, color 150ms ease",
                  }}
                >
                  {desc.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {activeModule === "saetze" ? (
        <SentencesModule />
      ) : activeModule === "ausdruecke" ? (
        <ExpressionsModule />
      ) : enteredLevel === null ? (
        <LevelWelcomeScreen
          b1Vocab={allActiveB1Vocab}
          b2Vocab={allActiveB2Vocab}
          b2ModuleCount={b2ModuleOptions.filter((m) => m.id !== null).length}
          meta={meta}
          onSelectLevel={(lvl) => {
            setEnteredLevel(lvl);
            setPracticeScope(lvl);
            setSelectedWeekId(null);
            setTab("home");
            if (lvl === "b1") {
              b2Cats.setSelectedCategoryId(null);
              updateMeta({
                ...meta!,
                activeFocus: { scope: "b1", categoryId: null, weekId: null },
              });
            } else {
              const hasRealModules = b2ModuleOptions.some((m) => m.id !== null);
              const existingB2Cat =
                b2Cats.selectedCategoryId &&
                b2ModuleOptions.some((m) => m.id === b2Cats.selectedCategoryId)
                  ? b2Cats.selectedCategoryId
                  : meta?.activeFocus?.scope === "b2" &&
                      meta.activeFocus.categoryId &&
                      b2ModuleOptions.some((m) => m.id === meta.activeFocus?.categoryId)
                    ? meta.activeFocus.categoryId
                    : meta?.activeFocus?.scope === "b2" &&
                        meta.activeFocus.categoryId === null &&
                        hasRealModules
                      ? null
                      : undefined;
              const defaultCat = b2ModuleOptions.find((m) => m.id !== null)?.id;
              const targetCat = existingB2Cat !== undefined ? existingB2Cat : defaultCat;
              if (targetCat !== undefined) {
                b2Cats.setSelectedCategoryId(targetCat);
                updateMeta({
                  ...meta!,
                  activeFocus: { scope: "b2", categoryId: targetCat, weekId: null },
                });
              }
            }
          }}
        />
      ) : (
        <>
          <div style={{ flex: 1, overflowY: "auto", paddingBottom: 6 }}>
            {tab === "home" && (
              <HomeScreen
                vocab={levelScopedActiveVocab}
                meta={meta}
                goTo={setTab}
                selectedLevel={resolvedLevel}
                selectedB2CategoryId={resolvedB2CategoryId}
                selectedWeekId={resolvedWeekId}
                b2ModuleOptions={b2ModuleOptions}
                b1Vocab={allActiveB1Vocab}
                b2Vocab={allActiveB2Vocab}
                onSelectLevel={(lvl) => {
                  const defaultCat =
                    lvl === "b2"
                      ? (b2ModuleOptions.find((m) => m.id !== null)?.id ?? null)
                      : null;
                  setEnteredLevel(lvl);
                  persistFocus(lvl, defaultCat, null);
                }}
                onSwitchLevel={() => {
                  setEnteredLevel(null);
                  setTab("home");
                }}
                onSelectB2Module={(catId) => {
                  persistFocus("b2", catId, null);
                }}
                onSelectWeek={(weekId) => {
                  persistFocus(resolvedLevel, resolvedLevel === "b2" ? resolvedB2CategoryId : null, weekId);
                }}
                onStartTest={(words, label, count) => {
                  setPracticeScope(resolvedLevel);
                  b2Cats.setSelectedCategoryId(resolvedLevel === "b2" ? resolvedB2CategoryId : null);
                  setPracticeOriginHome(false);
                  setTestOriginHome(true);
                  setPendingTestLaunch({
                    words,
                    label,
                    count,
                    nonce: Date.now(),
                  });
                  setTab("learn");
                }}
                onStartModuleMastery={(modWords, modLabel) => {
                  if (!modWords.length) return;
                  const plan = buildModuleLearningPlan(modWords, levelScopedActiveVocab, now());
                  const fallbackReviewPool = modWords.filter((w) => getWordFamiliarity(w) !== "perfect");
                  const waveWords =
                    plan.nextWaveWords.length > 0
                      ? plan.nextWaveWords
                      : (fallbackReviewPool.length > 0 ? fallbackReviewPool : modWords).slice(0, 10);
                  setPracticeScope(resolvedLevel);
                  b2Cats.setSelectedCategoryId(resolvedLevel === "b2" ? resolvedB2CategoryId : null);
                  setTestOriginHome(false);
                  setPracticeOriginHome(true);
                  setPendingPracticeLaunch({
                    words: waveWords,
                    label: modLabel,
                    mode: "intensive",
                    modulePool: modWords,
                    waveCurrent: plan.currentWave,
                    waveTotal: plan.totalWavesToday,
                    nonce: Date.now(),
                  });
                  setTab("learn");
                }}
                onStartPractice={(words, label, practiceMode = "mix", opts) => {
                  if (!words.length) return;
                  setPracticeScope(resolvedLevel);
                  b2Cats.setSelectedCategoryId(resolvedLevel === "b2" ? resolvedB2CategoryId : null);
                  setTestOriginHome(false);
                  setPracticeOriginHome(true);
                  setPendingPracticeLaunch({
                    words,
                    label,
                    mode: practiceMode,
                    modulePool: opts?.modulePool ?? null,
                    waveCurrent: opts?.waveCurrent,
                    waveTotal: opts?.waveTotal,
                    nonce: Date.now(),
                  });
                  setTab("learn");
                }}
                onOpenLearn={() => {
                  setTestOriginHome(false);
                  setPracticeOriginHome(false);
                  setPracticeScope(resolvedLevel);
                  b2Cats.setSelectedCategoryId(resolvedLevel === "b2" ? resolvedB2CategoryId : null);
                  setTab("learn");
                }}
                onChangeWordFamiliarity={(wordId, level) => {
                  updateVocab((prev) => applyWordFamiliarity(prev, wordId, level));
                }}
                onQuickEvaluateWord={(word, typed) => {
                  const outcome = evaluateQuickGermanGuess(word, typed);
                  const ts = now();
                  const promptText = wordPrimaryMeanings(word, lang)[0] || word.word;
                  const exact = outcome.status === "exact";
                  const ok = exact || outcome.status === "near" || outcome.status === "article";
                  updateVocab((prev) => {
                    const nextWithEvidence = prev.map((entry) => {
                      if (String(entry.id) !== String(word.id)) return entry;
                      return applyAnswer(entry, ok, exact ? 1 : 0, {
                        id: `quick-eval:${word.id}:${ts}`,
                        timestamp: ts,
                        mode: "recall",
                        typed: true,
                        exact,
                        status: outcome.status,
                        articleCorrect: outcome.status !== "article",
                        prompt: promptText,
                        context: promptText,
                        contextId: `quick-eval:${word.id}`,
                        answer: outcome.answer,
                        sessionId: `quick-eval-${localDay(ts)}`,
                      });
                    });
                    return applyWordFamiliarity(nextWithEvidence, word.id, outcome.level);
                  });
                  return outcome;
                }}
              />
            )}
            {tab === "vocab" && (
              <VocabScreen
                vocab={vocab}
                updateVocab={updateVocab}
                onStartToday={(scope) => {
                  setPracticeScope(scope || resolvedLevel);
                  setSelectedWeekId(null);
                  setAutoStartDaily(true);
                  setTab("learn");
                }}
              />
            )}
            {tab === "families" && <FamiliesScreen vocab={vocab} />}
            {tab === "learn" && (
              <LearnScreen
                vocab={levelScopedActiveVocab}
                updateVocab={updateVocab}
                meta={meta}
                updateMeta={updateMeta}
                autoStartDaily={autoStartDaily}
                onAutoStartConsumed={() => setAutoStartDaily(false)}
                pendingTestLaunch={pendingTestLaunch}
                onTestLaunchConsumed={() => setPendingTestLaunch(null)}
                onTestSessionComplete={() => {
                  if (testOriginHome) {
                    setTestOriginHome(false);
                    setTab("home");
                  }
                }}
                pendingPracticeLaunch={pendingPracticeLaunch}
                onPracticeLaunchConsumed={() => setPendingPracticeLaunch(null)}
                onPracticeSessionComplete={() => {
                  if (practiceOriginHome) {
                    setPracticeOriginHome(false);
                    setTab("home");
                  }
                }}
                practiceScope={practiceScope}
                setPracticeScope={(nextScope) => {
                  setPracticeScope(nextScope);
                  setSelectedWeekId(null);
                  if (nextScope !== "b2") {
                    b2Cats.setSelectedCategoryId(null);
                  }
                }}
                scopedWordsOverride={activeLearnSlice.words}
                activeSliceLabel={activeLearnSlice.label}
                onClearSliceFilter={() => {
                  setSelectedWeekId(null);
                  b2Cats.setSelectedCategoryId(null);
                  if (meta?.activeFocus) {
                    updateMeta({
                      ...meta,
                      activeFocus: { ...meta.activeFocus, categoryId: null, weekId: null },
                    });
                  }
                }}
                renderB2Categories={() => (
                  <B2CategoriesPanel
                    allVocab={vocab}
                    b2Vocab={allActiveB2Vocab}
                    onPracticeCategory={(catWords) => {
                      if (!catWords.length) return;
                      setPendingTestLaunch({
                        words: catWords,
                        label: activeB2Category ? `B2 · ${activeB2Category.name}` : "B2",
                        count: Math.min(20, catWords.length),
                        nonce: Date.now(),
                      });
                    }}
                  />
                )}
              />
            )}
            {tab === "stats" && (
              <StatsScreen
                vocab={levelScopedActiveVocab}
                meta={meta}
                allVocab={levelScopedVocab}
                b2VocabOverride={enteredLevel === "b2" ? scopedB2Vocab : []}
                b2CategoryLabel={enteredLevel === "b2" ? (activeB2Category?.name || null) : null}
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
    </MorphologySettingsContext.Provider>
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

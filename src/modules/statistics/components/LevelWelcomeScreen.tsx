import { useMemo, useState } from "react";
import { BookMarked, BookOpen } from "lucide-react";
import welcomeB1Art from "@/assets/images/welcome_level_b1_1796715172270.jpg";
import welcomeB2Art from "@/assets/images/welcome_level_b2_1796715172826.jpg";
import levelWelcomeBackdrop from "@/assets/images/level_welcome_backdrop_1796766255598.jpg";
import { ArchivalDivider, BrassFleuronArrow, OrnateCorners, useAppLang, type ProgressMeta, type Word } from "@/core";
import { computeOverallVocabProgress } from "@/modules/mastery-engine";

export interface LevelWelcomeScreenProps {
  b1Vocab: Word[];
  b2Vocab: Word[];
  b2ModuleCount: number;
  meta: ProgressMeta;
  onSelectLevel: (level: "b1" | "b2") => void;
}

export function LevelWelcomeScreen({
  b1Vocab,
  b2Vocab,
  b2ModuleCount,
  meta,
  onSelectLevel,
}: LevelWelcomeScreenProps) {
  const { t } = useAppLang();
  const [imgError, setImgError] = useState<Record<"b1" | "b2" | "bg", boolean>>({
    b1: false,
    b2: false,
    bg: false,
  });

  const b1Progress = useMemo(() => computeOverallVocabProgress(b1Vocab), [b1Vocab]);
  const b2Progress = useMemo(() => computeOverallVocabProgress(b2Vocab), [b2Vocab]);

  const levels = [
    {
      id: "b1" as const,
      roman: "I",
      title: "B1",
      description: t(
        "Βασικό και καθημερινό λεξιλόγιο για σίγουρη έκφραση.",
        "Essential everyday and structured vocabulary for confident expression.",
      ),
      artwork: welcomeB1Art,
      alt: t(
        "Κλασικό ξύλινο γραφείο βιβλιοθήκης με ανοιχτό βιβλίο μελέτης B1",
        "Classical wooden library desk with an open B1 vocabulary volume",
      ),
      fallbackBg: "linear-gradient(145deg, #4F3A26 0%, #6D5136 100%)",
      FallbackIcon: BookOpen,
      total: b1Vocab.length,
      covered: b1Progress.covered,
      pct: b1Progress.pct,
      accentLine: t(`${b1Vocab.length} λέξεις μελέτης`, `${b1Vocab.length} study words`),
      cta: t("Είσοδος στο B1", "Enter B1"),
      isFeatured: false,
    },
    {
      id: "b2" as const,
      roman: "II",
      title: "B2",
      description: t(
        "Προχωρημένο λεξιλόγιο οργανωμένο σε θεματικούς τόμους.",
        "Upper-level vocabulary organized into focused thematic volumes.",
      ),
      artwork: welcomeB2Art,
      alt: t(
        "Δερματόδετοι τόμοι B2 σε κλασική βιβλιοθήκη με ζεστό φωτισμό",
        "Leather-bound B2 volumes in a classical library with warm lamp light",
      ),
      fallbackBg: "linear-gradient(145deg, #4B1D23 0%, #6A2830 100%)",
      FallbackIcon: BookMarked,
      total: b2Vocab.length,
      covered: b2Progress.covered,
      pct: b2Progress.pct,
      accentLine:
        b2ModuleCount > 0
          ? t(`${b2Vocab.length} λέξεις · ${b2ModuleCount} ενότητες`, `${b2Vocab.length} words · ${b2ModuleCount} modules`)
          : t(`${b2Vocab.length} λέξεις μελέτης`, `${b2Vocab.length} study words`),
      cta: t("Είσοδος στο B2", "Enter B2"),
      isFeatured: true,
    },
  ];

  return (
    <div className="relative isolate flex w-full flex-1 flex-col justify-center overflow-hidden">
      {/* Atmospheric Classical Library Backdrop */}
      {!imgError.bg ? (
        <img
          src={levelWelcomeBackdrop}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setImgError((prev) => ({ ...prev, bg: true }))}
          className="pointer-events-none absolute inset-0 -z-20 h-full w-full scale-[1.03] object-cover object-center blur-[1.5px]"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-20"
          style={{
            background:
              "radial-gradient(ellipse 85% 60% at 50% 20%, rgba(201, 168, 106, 0.34), transparent 72%), linear-gradient(160deg, #E8DAC0 0%, #DFCCA9 52%, #D4BC96 100%)",
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse 88% 72% at 50% 44%, rgba(246, 239, 224, 0.56) 0%, rgba(242, 231, 210, 0.74) 68%, rgba(235, 220, 195, 0.88) 100%)",
        }}
      />

      <main
        aria-label={t("Επιλογή επιπέδου μελέτης", "Study level selection")}
        className="mx-auto flex w-full max-w-[780px] flex-1 flex-col justify-center px-4 pb-12 pt-5 sm:px-6 sm:pt-8"
      >
        {/* Classical Library Frontispiece Header */}
        <section className="ww-folio-card relative overflow-hidden border-[#C9B38C]/90 px-6 py-7 text-center shadow-[0_20px_48px_rgba(45,24,18,0.16)] sm:px-10 sm:py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-[13px] border border-[#C9A86A]/30"
        />
        <OrnateCorners tone="brass" />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-center gap-2.5 text-[10.5px] tabular-nums text-[#7A5D3A]">
            <span className="ww-mono font-semibold uppercase tracking-[0.2em]">
              BIBLIOTHEK · DEUTSCH
            </span>
            {(meta.streak || 0) > 0 && (
              <>
                <span aria-hidden="true" className="text-[#B89352]">·</span>
                <span className="ww-mono font-semibold text-[#6E242B]">
                  {meta.streak} {t("ημ. σερί", "day streak")}
                </span>
              </>
            )}
          </div>

          <h1
            className="ww-display mt-3 text-[40px] font-semibold leading-[1.02] text-[#211B18] sm:text-[48px]"
            style={{ textWrap: "balance" }}
          >
            WortWerk
          </h1>

          <ArchivalDivider className="mx-auto my-3.5 max-w-[260px]" />

          <h2 className="ww-display text-[20px] font-semibold text-[#4B1D23] sm:text-[22px]">
            {t("Επιλέξτε το επίπεδο μελέτης σας", "Choose your study level")}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[48ch] text-[13.5px] leading-relaxed text-[#5C5149]">
            {t(
              "Κάθε επιλογή ανοίγει αποκλειστικά το δικό της λεξιλόγιο, για ήρεμη και στοχευμένη πρόοδο.",
              "Each choice opens exclusively its own vocabulary for calm, focused progress.",
            )}
          </p>
        </div>
      </section>

      {/* B1 & B2 Illustrated Folio Cards */}
      <div
        role="group"
        aria-label={t("Επιλογή επιπέδου B1 ή B2", "Select B1 or B2 level")}
        className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        {levels.map((lvl) => {
          const FallbackIcon = lvl.FallbackIcon;
          const broken = imgError[lvl.id];
          return (
            <button
              key={lvl.id}
              type="button"
              onClick={() => onSelectLevel(lvl.id)}
              className={`group ww-folio-card relative flex flex-col overflow-hidden p-0 text-left transition-all duration-200 hover:-translate-y-[2px] hover:border-[#B89352] hover:shadow-[0_18px_36px_rgba(75,29,35,0.16)] active:translate-y-0 active:scale-[0.99] ${
                lvl.isFeatured ? "border-[#CBB58D]" : ""
              }`}
            >
              {/* Framed Library Artwork Plate */}
              <div className="relative h-44 w-full overflow-hidden border-b border-[#D8CBB4] bg-[#2D1D1A] sm:h-48">
                {!broken ? (
                  <img
                    src={lvl.artwork}
                    alt={lvl.alt}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError((prev) => ({ ...prev, [lvl.id]: true }))}
                    className="h-full w-full scale-[1.03] object-cover transition-transform duration-300 group-hover:scale-[1.08]"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-full w-full items-center justify-center"
                    style={{ background: lvl.fallbackBg }}
                  >
                    <FallbackIcon size={36} className="text-[#E8CB97]/85" />
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1A0E0C]/88 via-[#1A0E0C]/22 to-[#1A0E0C]/15"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-2 rounded-[10px] border border-[#FAF5EB]/28"
                />

                <span className="ww-display absolute top-3.5 left-4 text-[12px] font-semibold tracking-[0.16em] text-[#F5E4BE]/92 drop-shadow">
                  TOMUS {lvl.roman}
                </span>

                <div className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-2 text-[#FAF5EB]">
                  <span className="ww-display text-[34px] font-semibold leading-none tracking-[-0.02em] drop-shadow">
                    {lvl.title}
                  </span>
                  <span className="ww-mono text-[11.5px] font-semibold tabular-nums text-[#F5E4BE] drop-shadow">
                    {lvl.covered}/{lvl.total} Master · {lvl.pct}%
                  </span>
                </div>
              </div>

              {/* Vellum Folio Body & Action Button Plaque */}
              <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                <div>
                  <div className="ww-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A5D3A]">
                    {lvl.accentLine}
                  </div>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#4E433B]">
                    {lvl.description}
                  </p>
                </div>

                <div className="space-y-3 border-t border-[#EAE0CE] pt-3.5">
                  <div
                    aria-hidden="true"
                    className="h-1.5 w-full overflow-hidden rounded-full bg-[#E6DDD0]"
                  >
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        lvl.isFeatured
                          ? "bg-gradient-to-r from-[#6E242B] to-[#9A6B2F]"
                          : "bg-[#9A6B2F]"
                      }`}
                      style={{ width: `${Math.max(lvl.pct, 4)}%` }}
                    />
                  </div>

                  <span
                    className={`flex w-full items-center justify-between gap-2 rounded-[12px] border px-4 py-2.5 text-[13px] font-semibold tracking-[0.02em] transition-all duration-150 ${
                      lvl.isFeatured
                        ? "border-[#D8B780]/70 bg-gradient-to-b from-[#792A32] to-[#5B1C23] text-[#FAF5EB] shadow-[inset_0_1px_0_rgba(248,228,188,0.25),0_4px_12px_rgba(91,28,35,0.20)] group-hover:from-[#832F38] group-hover:to-[#632028]"
                        : "border-[#CBB58D]/85 bg-gradient-to-b from-[#FFFDF7] to-[#EFE2CA] text-[#4B1D23] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_4px_rgba(33,27,24,0.07)] group-hover:border-[#6E242B] group-hover:from-[#792A32] group-hover:to-[#5B1C23] group-hover:text-[#FAF5EB]"
                    }`}
                  >
                    <span>{lvl.cta}</span>
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full border transition-transform duration-150 group-hover:translate-x-0.5 ${
                        lvl.isFeatured
                          ? "border-[#E8CB97]/50 bg-[#46161C] text-[#F5E4BE]"
                          : "border-[#6E242B]/25 bg-[#6E242B] text-[#F5E4BE] group-hover:border-[#E8CB97]/55 group-hover:bg-[#46161C]"
                      }`}
                    >
                      <BrassFleuronArrow size={12} />
                    </span>
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </main>
    </div>
  );
}

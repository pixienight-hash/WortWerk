import React from "react";
import { Button } from "@/components/ui/button";
import { CONFIDENCE_COLORS, type AppTab } from "@/core/types";
import { clamp } from "@/core/utils";
import { useAppLang } from "@/core/i18n";
import {
  BotanicalBranchIcon,
  CodexLexiconIcon,
  LedgerAstrolabeIcon,
  LibraryArchIcon,
  QuillCrestIcon,
} from "@/core/ui/library-icons";
export { FavStar } from "@/core/ui/fav-star";
export { EtymologyText } from "@/core/ui/etymology-text";
export {
  MorphologySettingsContext,
  useMorphologyColors,
  type MorphologySettingsContextValue,
} from "@/core/ui/morphology-context";
export {
  GermanWordSplit,
  PREFIX_HIGHLIGHT_STYLE,
  STEM_HIGHLIGHT_STYLE,
  STANDALONE_STEM_HIGHLIGHT_STYLE,
  SUFFIX_HIGHLIGHT_STYLE,
  splitGermanWordPrefixStem,
  type GermanWordSplitProps,
} from "@/core/ui/german-word-split";
export { MeaningHierarchy, type MeaningHierarchyProps } from "@/core/ui/meaning-hierarchy";
export {
  LibraryArchIcon,
  CodexLexiconIcon,
  QuillCrestIcon,
  BotanicalBranchIcon,
  LedgerAstrolabeIcon,
  ScrollQuoteIcon,
  WeakeningEmberIcon,
  ReturningHourglassIcon,
  LitLanternIcon,
  BrassFleuronArrow,
  ArchivalDivider,
  CompletionWaxSeal,
  GoalLockSealIcon,
  GoalClaspMedallion,
  type LibraryIconProps,
} from "@/core/ui/library-icons";

export function GlobalStyle() {
  const reliefSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="84" viewBox="0 0 84 84">
      <g fill="none" stroke="#9A6B2F" stroke-opacity="0.11" stroke-width="0.8">
        <path d="M42 7 L77 42 L42 77 L7 42 Z"/>
        <circle cx="42" cy="42" r="13"/>
        <circle cx="42" cy="42" r="3.2" stroke-opacity="0.09"/>
        <circle cx="0" cy="0" r="11"/><circle cx="84" cy="0" r="11"/>
        <circle cx="0" cy="84" r="11"/><circle cx="84" cy="84" r="11"/>
        <path d="M42 0 V15 M42 69 V84 M0 42 H15 M69 42 H84"/>
      </g>
    </svg>`,
  );
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');
      * { box-sizing: border-box; }
      .ww-root {
        font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        background-color: #F5EFE2;
        background-image:
          radial-gradient(ellipse 92% 48% at 50% 0%, rgba(196, 158, 98, 0.17), transparent 70%),
          radial-gradient(ellipse 75% 44% at 88% 100%, rgba(110, 36, 43, 0.065), transparent 72%),
          url("data:image/svg+xml,${reliefSvg}");
        background-size: auto, auto, 84px 84px;
        min-height: 100vh;
        color: #211B18;
        display: flex;
        flex-direction: column;
        position: relative;
        -webkit-font-smoothing: antialiased;
      }
      @media (min-width: 780px) {
        .ww-root::before {
          content: "";
          position: fixed;
          inset: 10px;
          border-radius: 22px;
          border: 1px solid rgba(154, 107, 47, 0.24);
          box-shadow:
            inset 0 0 0 4px rgba(245, 239, 226, 0.52),
            inset 0 0 0 5px rgba(110, 36, 43, 0.09);
          pointer-events: none;
          z-index: 15;
        }
      }
      .ww-display { font-family: 'Fraunces', Georgia, serif; letter-spacing: -0.02em; }
      .ww-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; font-variant-numeric: tabular-nums; }
      .ww-root ::-webkit-scrollbar { width: 6px; height: 6px; }
      .ww-root ::-webkit-scrollbar-thumb { background: #CFC5B4; border-radius: 999px; }
      button { font-family: inherit; cursor: pointer; }
      button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
        outline: 2px solid #6E242B;
        outline-offset: 2px;
      }
      input, select, textarea { font-family: inherit; }
      .ww-tag-card {
        position: relative;
        border-radius: 16px;
        background: #FCF9F2;
        color: #211B18;
        border: 1px solid #DFD4C0;
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.85),
          inset 0 -1px 0 rgba(154, 107, 47, 0.08),
          0 1px 3px rgba(33, 27, 24, 0.03),
          0 8px 22px rgba(33, 27, 24, 0.045);
      }
      .ww-tag-hole { display: none; }
      .ww-hero-card {
        border-radius: 18px;
        background: linear-gradient(142deg, #4B1D23 0%, #64252D 54%, #3D191E 100%);
        border: 1px solid rgba(216, 183, 128, 0.34);
        box-shadow:
          inset 0 1px 0 rgba(232, 203, 151, 0.16),
          0 12px 28px rgba(75, 29, 35, 0.20);
      }
      .ww-folio-card {
        border-radius: 18px;
        background: linear-gradient(180deg, #FCF9F2 0%, #F7F1E3 100%);
        color: #211B18;
        border: 1px solid #D8CBB4;
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.9),
          inset 0 -1px 0 rgba(154, 107, 47, 0.12),
          0 2px 6px rgba(33, 27, 24, 0.04),
          0 14px 30px rgba(33, 27, 24, 0.05);
      }
      .ww-vellum-back {
        background: linear-gradient(160deg, #FCF8EE 0%, #F3E9D6 100%);
        color: #211B18;
        border: 1px solid #D5C5AA;
        border-top: 2px solid #6E242B;
        box-shadow: 0 6px 18px rgba(33, 27, 24, 0.06);
      }
      .ww-btn-primary {
        border-radius: 13px;
        background: linear-gradient(180deg, #7D2C35 0%, #5B1C23 100%);
        color: #FAF5EB;
        border: 1px solid rgba(226, 193, 134, 0.52);
        box-shadow:
          inset 0 1px 0 rgba(250, 234, 200, 0.26),
          inset 0 -1px 0 rgba(33, 14, 16, 0.38),
          0 4px 12px rgba(91, 28, 35, 0.22);
        transition: background 160ms cubic-bezier(0.16, 1, 0.3, 1), transform 160ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 160ms cubic-bezier(0.16, 1, 0.3, 1), border-color 160ms ease;
      }
      .ww-btn-primary:hover:not(:disabled) {
        background: linear-gradient(180deg, #88323B 0%, #632028 100%);
        border-color: rgba(236, 209, 158, 0.78);
        transform: translateY(-1px);
        box-shadow:
          inset 0 1px 0 rgba(250, 234, 200, 0.34),
          0 8px 18px rgba(91, 28, 35, 0.28);
      }
      .ww-btn-primary:active:not(:disabled) { transform: translateY(0) scale(0.985); }
      .ww-btn-primary:disabled { background: #D7CCBA; color: #5C5149; border-color: transparent; box-shadow: none; transform: none; }
      .ww-btn-ivory {
        border-radius: 13px;
        background: linear-gradient(180deg, #FFFDF8 0%, #F2E6CE 100%);
        color: #211B18;
        border: 1px solid rgba(232, 200, 144, 0.88);
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.98),
          inset 0 0 0 1px rgba(154, 107, 47, 0.16),
          0 8px 22px rgba(24, 10, 12, 0.32);
        transition: background 160ms cubic-bezier(0.16, 1, 0.3, 1), transform 160ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 160ms cubic-bezier(0.16, 1, 0.3, 1), border-color 160ms ease;
      }
      .ww-btn-ivory:hover:not(:disabled) {
        background: linear-gradient(180deg, #FFFFFF 0%, #F6ECD7 100%);
        border-color: #F0D6A4;
        transform: translateY(-1px);
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 1),
          inset 0 0 0 1px rgba(154, 107, 47, 0.24),
          0 12px 26px rgba(24, 10, 12, 0.38);
      }
      .ww-btn-ivory:active:not(:disabled) { transform: translateY(0) scale(0.985); }
      .ww-btn-ivory:disabled {
        background: #5E3A3E;
        color: #C5B3A9;
        border-color: transparent;
        box-shadow: none;
        transform: none;
      }
      .ww-btn-ghost-dark {
        border-radius: 13px;
        background: linear-gradient(180deg, rgba(44, 14, 18, 0.48) 0%, rgba(30, 9, 12, 0.56) 100%);
        color: #F5E9D6;
        border: 1px solid rgba(232, 203, 151, 0.38);
        box-shadow:
          inset 0 1px 0 rgba(250, 245, 235, 0.12),
          0 3px 10px rgba(18, 6, 8, 0.22);
        transition: background 160ms cubic-bezier(0.16, 1, 0.3, 1), transform 160ms cubic-bezier(0.16, 1, 0.3, 1), border-color 160ms ease, box-shadow 160ms ease, color 160ms ease;
      }
      .ww-btn-ghost-dark:hover:not(:disabled) {
        background: linear-gradient(180deg, rgba(58, 19, 25, 0.72) 0%, rgba(40, 12, 16, 0.78) 100%);
        border-color: rgba(236, 209, 158, 0.72);
        color: #FFFDF8;
        transform: translateY(-1px);
        box-shadow:
          inset 0 1px 0 rgba(250, 245, 235, 0.18),
          0 6px 16px rgba(18, 6, 8, 0.30);
      }
      .ww-btn-ghost-dark:active:not(:disabled) { transform: translateY(0) scale(0.985); }
      .ww-btn-secondary {
        border-radius: 12px;
        background: linear-gradient(180deg, #FCF8EE 0%, #EFE3CD 100%);
        color: #211B18;
        border: 1px solid #D0BF9F;
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.92),
          inset 0 -1px 0 rgba(154, 107, 47, 0.08),
          0 1px 3px rgba(33, 27, 24, 0.06);
        transition: background 160ms cubic-bezier(0.16, 1, 0.3, 1), transform 160ms cubic-bezier(0.16, 1, 0.3, 1), border-color 160ms ease, box-shadow 160ms ease;
      }
      .ww-btn-secondary:hover:not(:disabled) {
        background: linear-gradient(180deg, #FFFFFF 0%, #E9DBC1 100%);
        border-color: #B89352;
        transform: translateY(-1px);
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.96),
          0 4px 10px rgba(154, 107, 47, 0.15);
      }
      .ww-btn-secondary:active:not(:disabled) { transform: translateY(0) scale(0.985); }
      .ww-seal-medallion {
        border-radius: 999px;
        background: linear-gradient(180deg, #FCF8EE 0%, #EDE1CA 100%);
        border: 1px solid #CBB690;
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.92),
          inset 0 0 0 2px rgba(154, 107, 47, 0.09),
          0 1px 3px rgba(33, 27, 24, 0.08);
      }
      .ww-tray {
        border-radius: 13px;
        background: linear-gradient(180deg, #E5DAC4 0%, #EEE5D3 100%);
        border: 1px solid #D1C1A3;
        box-shadow: inset 0 1px 3px rgba(33, 27, 24, 0.09);
      }
      .ww-tray-tab-active {
        background: linear-gradient(180deg, #FFFDF8 0%, #F4EBD7 100%);
        color: #211B18;
        border: 1px solid rgba(184, 147, 82, 0.62);
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.96),
          0 2px 6px rgba(33, 27, 24, 0.10),
          0 1px 2px rgba(110, 36, 43, 0.07);
      }
      .ww-icon-btn {
        border-radius: 999px;
        background: linear-gradient(180deg, #FCF8EE 0%, #EDE1CA 100%);
        color: #5C5149;
        border: 1px solid #D0BF9F;
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.9),
          0 1px 3px rgba(33, 27, 24, 0.06);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform 150ms ease;
      }
      .ww-icon-btn:hover:not(:disabled) { background: #E7D9C0; color: #211B18; border-color: #B89352; transform: translateY(-1px); }
      .ww-icon-btn:active:not(:disabled) { transform: translateY(0) scale(0.97); }
      @keyframes ww-pop {
        0% { transform: scale(0.975); opacity: 0.72; }
        100% { transform: scale(1); opacity: 1; }
      }
      .ww-pop { animation: ww-pop 0.16s cubic-bezier(0.16, 1, 0.3, 1) backwards; }
      @keyframes ww-flip-in {
        0% { transform: scale(0.975); opacity: 0.78; }
        100% { transform: scale(1); opacity: 1; }
      }
      .ww-flip { animation: ww-flip-in 0.18s cubic-bezier(0.16, 1, 0.3, 1) backwards; }
      @keyframes ww-seal-enter {
        0% { transform: scale(0.84) rotate(-6deg); opacity: 0; }
        100% { transform: scale(1) rotate(0deg); opacity: 1; }
      }
      .ww-seal-enter { animation: ww-seal-enter 0.34s cubic-bezier(0.16, 1, 0.3, 1) backwards; }
      @media (prefers-reduced-motion: reduce) {
        .ww-pop, .ww-flip, .ww-seal-enter { animation: none; }
        .ww-btn-primary, .ww-btn-ivory, .ww-btn-ghost-dark, .ww-btn-secondary, .ww-icon-btn { transition: none; transform: none !important; }
      }
      .ww-scrollbar-none::-webkit-scrollbar { display: none; }
    `}</style>
  );
}

export function OrnateCorners({
  tone = "brass",
}: {
  tone?: "brass" | "gold-light";
}) {
  const stroke = tone === "gold-light" ? "rgba(232, 203, 151, 0.48)" : "rgba(154, 107, 47, 0.42)";
  const cornerCls = "pointer-events-none absolute h-5 w-5";
  const path = (
    <svg viewBox="0 0 24 24" fill="none" className="h-full w-full" aria-hidden="true">
      <path d="M2 16 V4 C2 2.9 2.9 2 4 2 H16" stroke={stroke} strokeWidth="1.2" />
      <path d="M5 12 V6 C5 5.45 5.45 5 6 5 H12" stroke={stroke} strokeWidth="0.9" />
      <circle cx="5.5" cy="5.5" r="1.1" fill={stroke} />
    </svg>
  );
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <span className={`${cornerCls} top-2 left-2`}>{path}</span>
      <span className={`${cornerCls} top-2 right-2 scale-x-[-1]`}>{path}</span>
      <span className={`${cornerCls} bottom-2 left-2 scale-y-[-1]`}>{path}</span>
      <span className={`${cornerCls} right-2 bottom-2 scale-[-1]`}>{path}</span>
    </div>
  );
}

export function ConfidenceDots({ confidence = 1 }: { confidence?: number }) {
  return (
    <div style={{ display: "flex", gap: 3 }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={i}
          style={{
            width: 5,
            height: 5,
            borderRadius: "50%",
            background: i < confidence ? "#9A6B2F" : "#DDD3C1",
          }}
        />
      ))}
    </div>
  );
}

export function ConfidenceBar({
  confidence = 0,
  width = 56,
}: {
  confidence?: number;
  width?: number;
}) {
  const { t } = useAppLang();
  const c = clamp(confidence, 0, 5);
  const pct = Math.max(10, (c / 5) * 100);
  return (
    <div
      title={t(`Πρόγραμμα επανάληψης (στάδιο ${c}/5)`, `Review schedule (stage ${c}/5)`)}
      aria-label={t(`Στάδιο επανάληψης ${c} από 5`, `Review stage ${c} of 5`)}
      style={{
        width,
        height: 5,
        background: "#EAE2D3",
        borderRadius: 999,
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${pct}%`,
          background: CONFIDENCE_COLORS[c],
          borderRadius: 999,
          transition: "width 0.3s",
        }}
      />
    </div>
  );
}

export function Pill({
  children,
  color = "#5C5149",
  bg = "rgba(92,81,73,0.12)",
  outline = false,
}: {
  children: React.ReactNode;
  color?: string;
  bg?: string;
  outline?: boolean;
}) {
  return (
    <span
      className="ww-mono"
      style={{
        fontSize: 10,
        letterSpacing: 0.4,
        color: outline ? "#211B18" : color,
        background: outline ? "transparent" : bg,
        border: outline ? "1.5px solid #211B18" : "none",
        padding: "3px 7px",
        borderRadius: 999,
        textTransform: "uppercase",
        whiteSpace: "nowrap",
        fontWeight: 600,
      }}
    >
      {children}
    </span>
  );
}

export function TopBar({
  title,
  subtitle,
  right,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div
      style={{
        padding: "18px 20px 14px",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "space-between",
      }}
    >
      <div>
        <div className="ww-display" style={{ fontSize: 26, fontWeight: 600, lineHeight: 1.1 }}>
          {title}
        </div>
        {subtitle && <div style={{ fontSize: 13, color: "#5C5149", marginTop: 3 }}>{subtitle}</div>}
      </div>
      {right}
    </div>
  );
}

export function PctBar({ pct, width = 120 }: { pct: number; width?: number }) {
  const idx = pct >= 85 ? 5 : pct >= 70 ? 4 : pct >= 50 ? 3 : pct >= 30 ? 2 : pct >= 10 ? 1 : 0;
  return (
    <div
      style={{
        width,
        height: 5,
        background: "#EAE2D3",
        borderRadius: 999,
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${Math.max(pct, 6)}%`,
          background: CONFIDENCE_COLORS[idx],
          borderRadius: 999,
        }}
      />
    </div>
  );
}

export function BottomNav({
  tab,
  setTab,
  dueCount,
}: {
  tab: AppTab;
  setTab: (next: AppTab) => void;
  dueCount: number;
}) {
  const { t } = useAppLang();
  const items: {
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
    isCenter?: boolean;
  }[] = [
    { id: "home", label: "Home", icon: LibraryArchIcon },
    { id: "vocab", label: "Wörter", icon: CodexLexiconIcon },
    { id: "learn", label: "Lernen", icon: QuillCrestIcon, isCenter: true },
    { id: "families", label: t("Οικογένειες", "Families"), icon: BotanicalBranchIcon },
    { id: "stats", label: "Fortschritt", icon: LedgerAstrolabeIcon },
  ];
  return (
    <nav
      aria-label={t("Κύρια πλοήγηση", "Main navigation")}
      style={{
        position: "sticky",
        bottom: 0,
        left: 0,
        right: 0,
        background: "linear-gradient(180deg, rgba(248, 242, 231, 0.96) 0%, rgba(241, 232, 215, 0.98) 100%)",
        backdropFilter: "blur(14px)",
        borderTop: "1px solid rgba(154, 107, 47, 0.28)",
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.7), 0 -6px 20px rgba(33, 27, 24, 0.05)",
        display: "grid",
        gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
        alignItems: "end",
        padding: "6px 8px calc(8px + env(safe-area-inset-bottom))",
        zIndex: 20,
      }}
    >
      {items.map((it) => {
        const Icon = it.icon;
        const active = tab === it.id;
        return (
          <Button
            variant="ghost"
            aria-current={active ? "page" : undefined}
            key={it.id}
            onClick={() => setTab(it.id)}
            style={{
              background: "none",
              border: "none",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 3,
              padding: "4px 2px",
              position: "relative",
              minWidth: 0,
              minHeight: 48,
              height: "auto",
              color: active ? "#6E242B" : "#6B5F57",
              transition: "color 150ms ease",
            }}
          >
            {it.isCenter ? (
              <span
                style={{
                  position: "relative",
                  width: 40,
                  height: 40,
                  borderRadius: 999,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: active
                    ? "linear-gradient(160deg, #792A32 0%, #561A20 100%)"
                    : "linear-gradient(180deg, #FCF8EE 0%, #EDE1CA 100%)",
                  color: active ? "#FAF5EB" : "#5D252C",
                  border: active
                    ? "1.5px solid rgba(232, 203, 151, 0.72)"
                    : "1px solid #CBB690",
                  boxShadow: active
                    ? "inset 0 1px 0 rgba(248, 228, 188, 0.25), 0 4px 12px rgba(91, 28, 35, 0.28)"
                    : "inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 2px 6px rgba(33, 27, 24, 0.08)",
                  transition: "background 160ms ease, color 160ms ease, box-shadow 160ms ease, border-color 160ms ease",
                }}
              >
                <Icon size={18} strokeWidth={active ? 1.85 : 1.65} />
                {dueCount > 0 && (
                  <span
                    className="ww-mono"
                    style={{
                      position: "absolute",
                      top: -4,
                      right: -6,
                      background: "#211B18",
                      color: "#F3E5C8",
                      fontSize: 9,
                      fontWeight: 700,
                      borderRadius: 999,
                      minWidth: 16,
                      height: 16,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "0 4px",
                      border: "1.5px solid #FCF9F2",
                    }}
                  >
                    {dueCount}
                  </span>
                )}
              </span>
            ) : (
              <span
                style={{
                  width: 30,
                  height: 26,
                  borderRadius: 8,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: active ? "rgba(154, 107, 47, 0.13)" : "transparent",
                  border: active ? "1px solid rgba(154, 107, 47, 0.30)" : "1px solid transparent",
                  transition: "background 150ms ease, border-color 150ms ease",
                }}
              >
                <Icon size={18} strokeWidth={active ? 1.85 : 1.55} />
              </span>
            )}
            <span
              style={{
                fontSize: 10.5,
                fontWeight: active || it.isCenter ? 600 : 500,
                letterSpacing: active ? "0.01em" : undefined,
                whiteSpace: "nowrap",
              }}
            >
              {it.label}
            </span>
          </Button>
        );
      })}
    </nav>
  );
}

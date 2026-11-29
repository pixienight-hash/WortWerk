import React from "react";
import { Home, BookOpen, Sparkles, Layers, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CONFIDENCE_COLORS, type AppTab } from "@/core/types";
import { clamp } from "@/core/utils";
import { useAppLang } from "@/core/i18n";
export { FavStar } from "@/core/ui/fav-star";

export function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=Inter:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap');
      * { box-sizing: border-box; }
      .ww-root {
        font-family: 'Inter', -apple-system, sans-serif;
        background: #F5F0E6;
        background-image:
          linear-gradient(rgba(203,145,70,0.05) 1px, transparent 1px),
          linear-gradient(90deg, rgba(203,145,70,0.05) 1px, transparent 1px);
        background-size: 28px 28px;
        min-height: 100vh;
        color: #211F1C;
        display: flex;
        flex-direction: column;
      }
      .ww-display { font-family: 'Fraunces', serif; }
      .ww-mono { font-family: 'Space Mono', monospace; }
      .ww-root ::-webkit-scrollbar { width: 6px; height: 6px; }
      .ww-root ::-webkit-scrollbar-thumb { background: #D9D2C0; border-radius: 4px; }
      button { font-family: inherit; cursor: pointer; }
      input, select, textarea { font-family: inherit; }
      .ww-tag-card {
        position: relative;
        border-radius: 20px;
        background: #FFFFFF;
        color: #211F1C;
        border: 1px solid rgba(0,0,0,0.06);
        box-shadow: 0 1px 2px rgba(60,50,30,0.05), 0 6px 16px rgba(60,50,30,0.06);
      }
      .ww-tag-hole { display: none; }
      .ww-hero-card {
        border-radius: 24px;
        background: linear-gradient(160deg, #211F1C, #2A2824);
        box-shadow: 0 10px 28px rgba(33,31,28,0.25);
      }
      @keyframes ww-pop {
        0% { transform: scale(0.96); opacity: 0.7; }
        100% { transform: scale(1); opacity: 1; }
      }
      .ww-pop { animation: ww-pop 0.18s ease-out backwards; }
      @keyframes ww-flip-in {
        0% { transform: scale(0.97); opacity: 0.75; }
        100% { transform: scale(1); opacity: 1; }
      }
      .ww-flip { animation: ww-flip-in 0.2s ease-out backwards; }
      @media (prefers-reduced-motion: reduce) {
        .ww-pop, .ww-flip { animation: none; }
      }
      .ww-scrollbar-none::-webkit-scrollbar { display: none; }
    `}</style>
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
            background: i < confidence ? "#CB9146" : "#D9D2C0",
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
        background: "#ECE4D3",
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
  color = "#57524A",
  bg = "rgba(87,82,74,0.12)",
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
        color: outline ? "#211F1C" : color,
        background: outline ? "transparent" : bg,
        border: outline ? "1.5px solid #211F1C" : "none",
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
        {subtitle && <div style={{ fontSize: 13, color: "#57524A", marginTop: 3 }}>{subtitle}</div>}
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
        background: "#ECE4D3",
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
    { id: "home", label: "Home", icon: Home },
    { id: "vocab", label: "Wörter", icon: BookOpen },
    { id: "learn", label: "Lernen", icon: Sparkles, isCenter: true },
    { id: "families", label: t("Οικογένειες", "Families"), icon: Layers },
    { id: "stats", label: "Fortschritt", icon: BarChart3 },
  ];
  return (
    <nav
      aria-label={t("Κύρια πλοήγηση", "Main navigation")}
      style={{
        position: "sticky",
        bottom: 0,
        left: 0,
        right: 0,
        background: "rgba(253,250,243,0.94)",
        backdropFilter: "blur(10px)",
        borderTop: "1px solid #ECE4D3",
        display: "grid",
        gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
        alignItems: "end",
        padding: "6px 6px calc(8px + env(safe-area-inset-bottom))",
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
              color: active ? "#B5542E" : "#8B8680",
            }}
          >
            {it.isCenter ? (
              <span
                style={{
                  position: "relative",
                  width: 36,
                  height: 36,
                  borderRadius: 999,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: active ? "#211F1C" : "#ECE4D3",
                  color: active ? "#F5F0E6" : "#211F1C",
                  transition: "background 160ms ease, color 160ms ease",
                }}
              >
                <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                {dueCount > 0 && (
                  <span
                    className="ww-mono"
                    style={{
                      position: "absolute",
                      top: -4,
                      right: -6,
                      background: "#C1543C",
                      color: "#FFFFFF",
                      fontSize: 9,
                      borderRadius: 999,
                      minWidth: 16,
                      height: 16,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "0 4px",
                    }}
                  >
                    {dueCount}
                  </span>
                )}
              </span>
            ) : (
              <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
            )}
            <span
              style={{
                fontSize: 10,
                fontWeight: active || it.isCenter ? 600 : 400,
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

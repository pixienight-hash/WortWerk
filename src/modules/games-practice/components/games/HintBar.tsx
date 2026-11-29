import { useAppLang } from "@/core/i18n";

export interface HintBarProps {
  show: boolean;
  text: string;
  onShow: () => void;
}

export function HintBar({ show, text, onShow }: HintBarProps) {
  const { t } = useAppLang();
  if (show) {
    return (
      <div className="ww-mono" style={{ fontSize: 14, color: "#8B7BC7", letterSpacing: 1, textAlign: "center" }}>
        💡 {text}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onShow}
      style={{
        background: "none",
        border: "1px dashed #D9CFEF",
        color: "#8B7BC7",
        borderRadius: 999,
        padding: "6px 14px",
        fontSize: 12.5,
      }}
    >
      {t("💡 Υπόδειξη (πρώτο γράμμα)", "💡 Hint (first letter)")}
    </button>
  );
}

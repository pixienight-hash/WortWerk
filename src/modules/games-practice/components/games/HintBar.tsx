import { Lightbulb } from "lucide-react";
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
      <div className="ww-mono" style={{ fontSize: 14, color: "#784A10", letterSpacing: 1, textAlign: "center" }}>
        {text}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onShow}
      className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[#9A6B2F]/45 bg-[#FCF9F2] px-3.5 py-2 text-[12.5px] font-semibold text-[#784A10] transition-colors hover:border-[#9A6B2F] hover:bg-[#F5EDDD]"
    >
      <Lightbulb size={13} strokeWidth={2} aria-hidden="true" />
      <span>{t("Υπόδειξη (πρώτο γράμμα)", "Hint (first letter)")}</span>
    </button>
  );
}

import React from "react";

export interface LibraryIconProps {
  size?: number;
  className?: string;
  strokeWidth?: number;
}

/** Classical library portico arch with lantern pediment (Home) */
export function LibraryArchIcon({ size = 19, className, strokeWidth = 1.55 }: LibraryIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3.5 9.5 L12 3.5 L20.5 9.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M5 9.5 H19" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" />
      <path
        d="M6.5 9.5 V19.5 M17.5 9.5 V19.5 M4.5 19.5 H19.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M9.75 19.5 V14.25 C9.75 13 10.75 12 12 12 C13.25 12 14.25 13 14.25 14.25 V19.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <circle cx="12" cy="7.2" r="0.9" fill="currentColor" />
    </svg>
  );
}

/** Stitched open folio volume with bookmark ribbon (Wörter) */
export function CodexLexiconIcon({ size = 19, className, strokeWidth = 1.55 }: LibraryIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 6.5 C9.8 5 6.8 4.8 4 5.5 V18.5 C6.8 17.8 9.8 18 12 19.5 C14.2 18 17.2 17.8 20 18.5 V5.5 C17.2 4.8 14.2 5 12 6.5 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path d="M12 6.5 V19.5" stroke="currentColor" strokeWidth={strokeWidth} />
      <path d="M6.5 9 H9.7 M6.5 12 H9.7 M14.3 9 H17.5" stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" />
      <path
        d="M15.2 5.3 V11.5 L16.4 10.5 L17.6 11.5 V5.2"
        stroke="currentColor"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Fountain nib & illuminated crest star (Lernen / Practice) */
export function QuillCrestIcon({ size = 19, className, strokeWidth = 1.55 }: LibraryIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M18.8 4.2 C14.2 4.4 9.6 7.4 7.4 12.2 L5.2 18.8 L11.8 16.6 C16.6 14.4 19.6 9.8 19.8 5.2 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path d="M5.4 18.6 L11.8 12.2" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" />
      <circle cx="12.6" cy="11.4" r="1.15" fill="currentColor" />
      <path
        d="M5.5 6 V8.6 M4.2 7.3 H6.8"
        stroke="currentColor"
        strokeWidth={1.3}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Botanical root-family heraldic emblem (Οικογένειες) */
export function BotanicalBranchIcon({ size = 19, className, strokeWidth = 1.55 }: LibraryIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 20 V6" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" />
      <path
        d="M12 14 C8.8 14 6.5 11.8 6.5 9.2 C9.2 9.2 11.5 11.2 12 14 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path
        d="M12 11.5 C15.2 11.5 17.5 9.3 17.5 6.7 C14.8 6.7 12.5 8.7 12 11.5 Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path d="M8.5 20 H15.5" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" />
      <circle cx="12" cy="4.3" r="1.2" stroke="currentColor" strokeWidth={1.3} />
    </svg>
  );
}

/** Classical ledger chart with brass arch frame (Fortschritt) */
export function LedgerAstrolabeIcon({ size = 19, className, strokeWidth = 1.55 }: LibraryIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4.5"
        width="16"
        height="15"
        rx="2.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M8.5 15.5 V12 M12 15.5 V9 M15.5 15.5 V10.5"
        stroke="currentColor"
        strokeWidth={1.85}
        strokeLinecap="round"
      />
      <path d="M7 7.5 H17" stroke="currentColor" strokeWidth={1.1} strokeOpacity="0.65" strokeLinecap="round" />
    </svg>
  );
}

/** Engraved scroll quote mark (Sätze top module tab) */
export function ScrollQuoteIcon({ size = 14, className, strokeWidth = 1.6 }: LibraryIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 6.5 H19 M5 11.5 H19 M5 16.5 H14"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <circle cx="18.2" cy="16.5" r="1.5" fill="currentColor" />
    </svg>
  );
}

/** Wax seal & emblem for weak/fading words */
export function WeakeningEmberIcon({ size = 17, className }: LibraryIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="6" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 2" />
      <path d="M12 8.2 V13.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="15.8" r="1" fill="currentColor" />
    </svg>
  );
}

/** Archival hourglass / returning orbit seal for returning spaced reviews */
export function ReturningHourglassIcon({ size = 17, className }: LibraryIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M7 4.5 H17 M7 19.5 H17"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M8.5 4.5 C8.5 9.2 12 10.5 12 12 C12 13.5 8.5 14.8 8.5 19.5 M15.5 4.5 C15.5 9.2 12 10.5 12 12 C12 13.5 15.5 14.8 15.5 19.5"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <circle cx="12" cy="16.8" r="1" fill="currentColor" />
    </svg>
  );
}

/** Illuminated brass compass star for today's fresh study queue */
export function LitLanternIcon({ size = 17, className }: LibraryIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3.5 L14.1 9.9 L20.5 12 L14.1 14.1 L12 20.5 L9.9 14.1 L3.5 12 L9.9 9.9 Z"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </svg>
  );
}

/** Ornamental bookplate fleuron / seal arrow for Hero & action seals */
export function BrassFleuronArrow({ size = 15, className }: LibraryIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4.5 12 H18.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <path
        d="M13.5 6.8 L19 12 L13.5 17.2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="5.5" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}

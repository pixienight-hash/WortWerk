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

/** Classical Leipzig bookplate fleuron divider rule */
export function ArchivalDivider({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`flex items-center justify-center gap-3 ${className}`}>
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#B89352]/45 to-[#9A6B2F]/60" />
      <svg width="28" height="14" viewBox="0 0 28 14" fill="none" className="shrink-0 text-[#9A6B2F]/80">
        <path d="M1 7 H9 M19 7 H27" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
        <path d="M14 2 L18.5 7 L14 12 L9.5 7 Z" stroke="currentColor" strokeWidth="1.1" />
        <circle cx="14" cy="7" r="1.35" fill="currentColor" />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#B89352]/45 to-[#9A6B2F]/60" />
    </div>
  );
}

/** Gilded antique brass folio clasp emblem for locked/finished daily goals */
export function GoalLockSealIcon({ size = 12, className = "" }: { size?: number; className?: string }) {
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
        d="M7.5 10.5 V7.8 C7.5 5.1 9.5 3.2 12 3.2 C14.5 3.2 16.5 5.1 16.5 7.8 V10.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M5.2 10.5 H18.8 L19.8 12.2 V19.2 C19.8 20.1 19.1 20.8 18.2 20.8 H5.8 C4.9 20.8 4.2 20.1 4.2 19.2 V12.2 Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <circle cx="12" cy="14.7" r="1.45" fill="currentColor" />
      <path d="M12 16 V18.2" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" />
    </svg>
  );
}

/** Miniature gilded brass octagonal completion medallion replacing plain checkbox ticks */
export function GoalClaspMedallion({ size = 24, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="wwGoalGoldRim" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF4CC" />
          <stop offset="45%" stopColor="#DFB35C" />
          <stop offset="100%" stopColor="#8F6121" />
        </linearGradient>
        <radialGradient id="wwGoalMedalCore" cx="38%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#3C7354" />
          <stop offset="65%" stopColor="#264C37" />
          <stop offset="100%" stopColor="#173223" />
        </radialGradient>
      </defs>
      {/* Faceted brass medallion ring */}
      <polygon
        points="16,1.8 22.4,3.8 27.6,8.8 29.8,16 27.6,23.2 22.4,28.2 16,30.2 9.6,28.2 4.4,23.2 2.2,16 4.4,8.8 9.6,3.8"
        fill="url(#wwGoalGoldRim)"
      />
      <circle cx="16" cy="16" r="10.8" fill="url(#wwGoalMedalCore)" stroke="#F7E4B6" strokeOpacity="0.7" strokeWidth="0.9" />
      {/* Tiny gold heraldic clasp lock inside the medallion */}
      <path
        d="M12.8 14.2 V12.3 C12.8 10.5 14.2 9.2 16 9.2 C17.8 9.2 19.2 10.5 19.2 12.3 V14.2"
        stroke="#F9E7BA"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <rect x="11.2" y="14.2" width="9.6" height="7.4" rx="2" fill="#F4D48B" stroke="#8C5F20" strokeWidth="0.7" />
      <circle cx="16" cy="17.2" r="1.05" fill="#46161C" />
      <path d="M16 18 V19.8" stroke="#46161C" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** Ornate 24k gilded wax seal with scalloped gold-leaf lip, beaded bezel, ruby-oxblood wax bed, sculpted laurel wreath & codex crest */
export function CompletionWaxSeal({ size = 80, className = "" }: { size?: number; className?: string }) {
  const beadAngles = Array.from({ length: 24 }, (_, i) => (i * 360) / 24);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        {/* Outer burnished gold-leaf scalloped wax halo */}
        <linearGradient id="wwGoldWaxOuter" x1="12" y1="8" x2="84" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF7D6" />
          <stop offset="28%" stopColor="#EDC66F" />
          <stop offset="65%" stopColor="#C18A36" />
          <stop offset="100%" stopColor="#7B4E15" />
        </linearGradient>
        {/* Inner deep jewel ruby-oxblood wax well */}
        <radialGradient id="wwWaxSealGrad" cx="38%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#A63440" />
          <stop offset="48%" stopColor="#6D1E27" />
          <stop offset="86%" stopColor="#431016" />
          <stop offset="100%" stopColor="#2C080C" />
        </radialGradient>
        <linearGradient id="wwBrassRim" x1="16" y1="14" x2="80" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF4CE" />
          <stop offset="42%" stopColor="#E6BC68" />
          <stop offset="78%" stopColor="#B8802E" />
          <stop offset="100%" stopColor="#7C5016" />
        </linearGradient>
        <radialGradient id="wwGoldGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E8BE67" stopOpacity="0.34" />
          <stop offset="70%" stopColor="#C89B48" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#C89B48" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft ambient gilded radiance behind the wax seal */}
      <circle cx="48" cy="48" r="46" fill="url(#wwGoldGlow)" />

      {/* Ornate sculpted gold-leaf laurel wreath framing left & right */}
      <g fill="url(#wwBrassRim)" opacity="0.92">
        <path d="M16 66 C10 56 9 41 16 28" fill="none" stroke="url(#wwBrassRim)" strokeWidth="1.4" strokeLinecap="round" />
        <ellipse cx="11.2" cy="54" rx="3.4" ry="1.6" transform="rotate(-38 11.2 54)" />
        <ellipse cx="9.8" cy="46" rx="3.5" ry="1.6" transform="rotate(-18 9.8 46)" />
        <ellipse cx="10.6" cy="38" rx="3.4" ry="1.6" transform="rotate(8 10.6 38)" />
        <ellipse cx="13.8" cy="31" rx="3.1" ry="1.5" transform="rotate(32 13.8 31)" />
        <ellipse cx="15.2" cy="61" rx="3.1" ry="1.5" transform="rotate(-56 15.2 61)" />

        <path d="M80 66 C86 56 87 41 80 28" fill="none" stroke="url(#wwBrassRim)" strokeWidth="1.4" strokeLinecap="round" />
        <ellipse cx="84.8" cy="54" rx="3.4" ry="1.6" transform="rotate(38 84.8 54)" />
        <ellipse cx="86.2" cy="46" rx="3.5" ry="1.6" transform="rotate(18 86.2 46)" />
        <ellipse cx="85.4" cy="38" rx="3.4" ry="1.6" transform="rotate(-8 85.4 38)" />
        <ellipse cx="82.2" cy="31" rx="3.1" ry="1.5" transform="rotate(-32 82.2 31)" />
        <ellipse cx="80.8" cy="61" rx="3.1" ry="1.5" transform="rotate(56 80.8 61)" />
      </g>

      {/* Organic scalloped wax seal silhouette in burnished gold-leaf wax */}
      <path
        d="M48 11 C53 11 56.2 13.8 60.2 14.7 C64.5 15.7 69 14.8 72 18 C75 21.2 74.5 25.8 76.4 29.6 C78.4 33.4 82.6 36.2 83.4 40.7 C84.2 45.2 81.6 49.2 81.6 53.6 C81.6 58 84 62.2 82.3 66.2 C80.6 70.2 76.2 71.7 73.3 74.8 C70.4 77.9 69.2 82.4 65.1 83.9 C61 85.4 56.8 83 52.3 83.7 C47.8 84.4 43.4 85.9 39.3 84.1 C35.2 82.3 33.5 77.9 30.2 75.1 C26.9 72.3 22.5 71.1 20.7 67.2 C18.9 63.3 20.8 59 20.2 54.5 C19.6 50 16.7 46 17.6 41.6 C18.5 37.2 22.5 34.5 24.4 30.6 C26.3 26.7 25.8 22 28.8 18.8 C31.8 15.6 36.5 16.2 40.6 14.9 C44.7 13.6 45 11 48 11 Z"
        fill="url(#wwGoldWaxOuter)"
        stroke="#6B4310"
        strokeOpacity="0.45"
        strokeWidth="1.1"
      />

      {/* Deep oxblood-ruby wax inner depression with gold coin bezel */}
      <circle
        cx="48"
        cy="48"
        r="27.2"
        fill="url(#wwWaxSealGrad)"
        stroke="url(#wwBrassRim)"
        strokeWidth="2.2"
      />

      {/* 24 milled antique gold beads around the inner bezel */}
      {beadAngles.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const cx = 48 + Math.cos(rad) * 24.1;
        const cy = 48 + Math.sin(rad) * 24.1;
        return <circle key={deg} cx={cx} cy={cy} r="0.95" fill="#F8E3AA" opacity="0.88" />;
      })}

      {/* Embossed inner gilt filigree rings */}
      <circle cx="48" cy="48" r="21.2" stroke="url(#wwBrassRim)" strokeOpacity="0.85" strokeWidth="1" />
      <circle
        cx="48"
        cy="48"
        r="18.6"
        stroke="#FFF0C4"
        strokeOpacity="0.42"
        strokeWidth="0.7"
        strokeDasharray="1.8 2.2"
      />

      {/* Subtle glass/wax specular reflection arc on upper left */}
      <path
        d="M31 37 C34.5 30.5 41 27 48.5 27"
        stroke="#FFF7DA"
        strokeOpacity="0.32"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Embossed 24k gold star crest & open codex emblem */}
      <path
        d="M48 29.8 L49.4 33.6 L53.2 35 L49.4 36.4 L48 40.2 L46.6 36.4 L42.8 35 L46.6 33.6 Z"
        fill="url(#wwBrassRim)"
      />
      <path
        d="M48 45.2 C44.2 43 39.2 42.6 35 43.8 V59.2 C39.2 58.2 44.2 58.6 48 60.8 C51.8 58.6 56.8 58.2 61 59.2 V43.8 C56.8 42.6 51.8 43 48 45.2 Z"
        stroke="url(#wwBrassRim)"
        strokeWidth="1.65"
        strokeLinejoin="round"
        fill="rgba(248, 224, 158, 0.18)"
      />
      <path d="M48 45.2 V60.8" stroke="url(#wwBrassRim)" strokeWidth="1.4" />
      <path
        d="M38.8 48.6 H44.2 M38.8 52.4 H44.2 M51.8 48.6 H57.2 M51.8 52.4 H57.2"
        stroke="#F9E5AF"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}



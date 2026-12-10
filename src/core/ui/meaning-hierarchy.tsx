import type { CSSProperties } from "react";

export interface MeaningHierarchyProps {
  meanings: string[];
  primaryStyle?: CSSProperties | undefined;
  secondaryStyle?: CSSProperties | undefined;
  primaryClassName?: string | undefined;
  secondaryClassName?: string | undefined;
  separator?: string | undefined;
  maxSecondary?: number | undefined;
  inline?: boolean | undefined;
}

/**
 * Renders the dominant 1st meaning clearly while displaying any additional
 * meanings in a calm, consistent complementary typography instead of a chaotic run-on block.
 */
export function MeaningHierarchy({
  meanings,
  primaryStyle,
  secondaryStyle,
  primaryClassName,
  secondaryClassName,
  separator = " · ",
  maxSecondary,
  inline = true,
}: MeaningHierarchyProps) {
  const clean = meanings.map((m) => String(m || "").trim()).filter(Boolean);
  if (clean.length === 0) return null;

  const primary = clean[0]!;
  const restAll = clean.slice(1);
  const restVisible =
    typeof maxSecondary === "number" && maxSecondary >= 0
      ? restAll.slice(0, maxSecondary)
      : restAll;
  const hiddenCount = restAll.length - restVisible.length;

  if (restVisible.length === 0 && hiddenCount <= 0) {
    return (
      <span className={primaryClassName} style={{ fontWeight: 700, ...primaryStyle }}>
        {primary}
      </span>
    );
  }

  return (
    <span
      style={{
        display: inline ? "inline" : "flex",
        flexWrap: inline ? undefined : "wrap",
        alignItems: inline ? undefined : "baseline",
        gap: inline ? undefined : "2px 8px",
      }}
    >
      <span className={primaryClassName} style={{ fontWeight: 700, ...primaryStyle }}>
        {primary}
      </span>
      <span
        className={secondaryClassName}
        style={{
          fontWeight: 400,
          fontSize: "0.8em",
          color: "#5C5149",
          ...secondaryStyle,
        }}
      >
        {inline ? " · " : separator === " · " ? "" : separator}
        {restVisible.join(separator)}
        {hiddenCount > 0 ? ` (+${hiddenCount})` : ""}
      </span>
    </span>
  );
}

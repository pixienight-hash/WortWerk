import type { Word } from "@/core/types";
import { clone } from "@/core/utils";
import { composeWordWithPacks } from "@/core/language-engine";
import { applyImport, mergeFields, reviewEntries } from "@/modules/vocabulary";

export function fullBackup(
  vocab: Word[],
  meta: Word,
  extras: Word = {},
  stateExtras: Word = {},
  timestamp = new Date().toISOString(),
) {
  return clone({
    ...extras,
    format: "wortwerk-full-backup",
    schemaVersion: 2,
    exportedAt: timestamp,
    state: { ...stateExtras, vocab: vocab.map((w) => composeWordWithPacks(w)), meta },
  });
}

export function vocabularyBackup(vocab: Word[]) {
  return fullBackup(
    vocab.map((w: any) =>
      Object.fromEntries(Object.entries(w).filter(([k]) => !["learning", "evidence", "fav"].includes(k))),
    ),
    {},
    {},
    {},
    new Date().toISOString(),
  );
}

export function restoreState(current: any, parsed: any, decisions?: any[]) {
  if (!current.vocab.length) {
    return {
      vocab: clone(parsed.vocab),
      meta: clone(parsed.meta),
      extras: clone(parsed.extras),
      stateExtras: clone(parsed.stateExtras),
      added: parsed.vocab.length,
      updated: 0,
    };
  }
  const rows =
    decisions ||
    reviewEntries(current.vocab, parsed.vocab).map((r) => ({
      ...r,
      action: ["exact", "mergeable"].includes(r.kind) ? "merge" : r.kind === "new" ? "add" : "skip",
    }));
  const res = applyImport(current.vocab, rows, true);
  const meta = mergeFields(current.meta, parsed.meta);
  for (const k of ["xp", "streak", "totalStudyTimeMs"]) {
    if (k in current.meta || k in parsed.meta) {
      meta[k] = Math.max(current.meta[k] || 0, parsed.meta[k] || 0);
    }
  }
  return {
    ...res,
    vocab: res.next,
    meta,
    extras: mergeFields(current.extras || {}, parsed.extras),
    stateExtras: mergeFields(current.stateExtras || {}, parsed.stateExtras),
  };
}

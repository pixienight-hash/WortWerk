/**
 * Future-ready extension contracts for B2 Practice.
 *
 * Designed to support:
 * 1. Personal per-day B2 collections imported via JSON with custom title,
 *    collection-scoped study, and collection-scoped games.
 * 2. A dedicated central `b2-vocabulary.json` dataset hosted on GitHub.
 *
 * NOTE: These are structural interfaces only; UI and remote fetching are
 * intentionally deferred to a future iteration.
 */

export type B2VocabularySourceKind = "local-seed" | "github-remote" | "user-json";

export interface B2VocabularySource {
  id: string;
  kind: B2VocabularySourceKind;
  label: string;
  /** Optional raw URL (e.g. GitHub raw URL for `b2-vocabulary.json`). */
  url?: string;
  version?: string;
  lastSyncedAt?: number;
}

export interface B2DailyCollection {
  id: string;
  /** User-facing title for the day's collection (e.g. "Tag 12 — Wirtschaft & Arbeit"). */
  title: string;
  /** Local ISO date string (`YYYY-MM-DD`). */
  date: string;
  /** Word IDs belonging to this personal B2 collection. */
  wordIds: string[];
  /** Optional reference to the source (`B2VocabularySource.id`). */
  sourceId?: string;
  createdAt: number;
  notes?: string;
}

export interface B2CollectionFilter {
  scope: "all-b2" | "collection";
  collectionId?: string | null;
}

export interface B2CollectionSummary {
  collectionId: string;
  title: string;
  date: string;
  totalWords: number;
  completedToday: number;
  mastered: number;
  due: number;
  readinessPct: number;
}

export interface B2Category {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
}

export interface B2CategorySeedWordRef {
  word: string;
  type: string;
}

export interface B2CategorySeedDefinition {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  words: B2CategorySeedWordRef[];
}

export interface B2CategoryStoreData {
  version: 1;
  categories: B2Category[];
  /**
   * Many-to-many mapping from categoryId to canonical word IDs.
   * Stored independently of vocabulary objects so categorizing or deleting a category
   * never modifies word fields, repetition history, or Mastery state.
   */
  memberships: Record<string, string[]>;
  /**
   * Optional list of seeded category IDs explicitly deleted by the user
   * so they are not automatically re-created on reload.
   */
  dismissedSeedIds?: string[];
}


import { useMemo, useState } from "react";
import { ChevronRight, Search, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppLang, type Word } from "@/core";
import { familyCatalogue, familyMembers } from "@/modules/word-families/services/families";

export default function FamilyCatalogue({
  vocab,
  onOpen,
}: {
  vocab: Word[];
  onOpen: (word: Word) => void;
}) {
  const { t } = useAppLang();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("az");
  const families = useMemo(() => familyCatalogue(vocab, query, sort), [vocab, query, sort]);
  return (
    <section className="px-5 pb-6 pt-6 text-foreground">
      <h1 className="ww-display text-[26px] font-semibold">
        {t("Οικογένειες", "Word Families")}
      </h1>
      <p className="mb-5 mt-1 text-sm text-[#57524A]">
        {families.length} {t("οικογένειες λέξεων", "word families")}
      </p>
      <div className="relative mb-3">
        <Search size={16} className="absolute left-3 top-3 text-[#5E584F]" />
        <input
          aria-label={t("Αναζήτηση οικογένειας", "Search word family")}
          placeholder={t("Αναζήτηση ρίζας ή μέλους…", "Search stem or member…")}
          className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-[#211F1C] placeholder:text-[#5E584F]"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <select
        aria-label={t("Ταξινόμηση οικογενειών", "Sort word families")}
        className="mb-4 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-[#211F1C]"
        value={sort}
        onChange={(e) => setSort(e.target.value)}
      >
        <option value="az">{t("Αλφαβητικά A–Z", "Alphabetical A–Z")}</option>
        <option value="za">{t("Αλφαβητικά Z–A", "Alphabetical Z–A")}</option>
        <option value="size">{t("Περισσότερα μέλη πρώτα", "Most members first")}</option>
      </select>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {families.map((w) => (
          <Button
            key={w.id || w.word}
            variant="outline"
            aria-label={t(`Οικογένεια ${w.stem || w.word}`, `Family ${w.stem || w.word}`)}
            onClick={() => onOpen(w)}
            className="h-auto min-h-24 w-full justify-start gap-3 whitespace-normal bg-card p-4 text-left text-[#211F1C]"
          >
            <Layers size={20} className="shrink-0 text-[#57524A]" />
            <span className="min-w-0 flex-1">
              <span className="ww-display block break-words text-lg font-semibold text-[#211F1C]">
                {w.stem || w.word}
              </span>
              <span className="mt-1 block text-xs font-medium text-[#57524A]">
                {familyMembers(w).length} {t("μέλη", "members")}
              </span>
              <span className="mt-2 block break-words text-xs font-normal text-[#4A453D]">
                {familyMembers(w)
                  .slice(0, 3)
                  .map((m) => m.word)
                  .join(" · ")}
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-[#57524A]" />
          </Button>
        ))}
      </div>
      {!families.length && (
        <p className="py-10 text-center text-sm text-[#57524A]">
          {t("Δεν βρέθηκαν οικογένειες.", "No word families found.")}
        </p>
      )}
    </section>
  );
}

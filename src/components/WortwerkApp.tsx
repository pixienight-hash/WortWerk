import { LanguageProvider, installWindowStorageFallback } from "@/core";
import { AppShell } from "@/app";

installWindowStorageFallback();

export default function WortwerkApp() {
  return (
    <LanguageProvider>
      <AppShell />
    </LanguageProvider>
  );
}

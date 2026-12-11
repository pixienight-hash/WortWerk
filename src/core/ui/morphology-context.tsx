import { createContext, useContext } from "react";

export interface MorphologySettingsContextValue {
  enabled: boolean;
  setEnabled?: (enabled: boolean) => void;
  toggle?: () => void;
}

export const MorphologySettingsContext = createContext<MorphologySettingsContextValue>({
  enabled: true,
});

export function useMorphologyColors(): MorphologySettingsContextValue {
  return useContext(MorphologySettingsContext);
}

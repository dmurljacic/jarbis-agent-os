"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

type FocusModeContextValue = {
  focusMode: boolean;
  focusModeReady: boolean;
  setFocusMode: (value: boolean) => void;
  toggleFocusMode: () => void;
};

const focusModeStorageKey = "jarbis.focus_mode";

const FocusModeContext = createContext<FocusModeContextValue | null>(null);

export function FocusModeProvider({ children }: { children: React.ReactNode }) {
  const [focusMode, setFocusModeState] = useState(false);
  const [focusModeReady, setFocusModeReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      const saved = window.localStorage.getItem(focusModeStorageKey);
      if (saved === "on" || saved === "off") {
        setFocusModeState(saved === "on");
        setFocusModeReady(true);
        return;
      }

      const prefersMobileDefault = window.matchMedia("(max-width: 768px)").matches;
      setFocusModeState(prefersMobileDefault);
      setFocusModeReady(true);
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !focusModeReady) {
      return;
    }

    window.localStorage.setItem(focusModeStorageKey, focusMode ? "on" : "off");
  }, [focusMode, focusModeReady]);

  const value = useMemo<FocusModeContextValue>(
    () => ({
      focusMode,
      focusModeReady,
      setFocusMode: setFocusModeState,
      toggleFocusMode: () => setFocusModeState((current) => !current),
    }),
    [focusMode, focusModeReady],
  );

  return <FocusModeContext.Provider value={value}>{children}</FocusModeContext.Provider>;
}

export function useFocusMode() {
  const context = useContext(FocusModeContext);
  if (!context) {
    throw new Error("useFocusMode must be used within a FocusModeProvider.");
  }

  return context;
}

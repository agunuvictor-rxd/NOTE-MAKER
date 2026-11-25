"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  DEFAULT_PREFERENCES,
  type EditorPreferences,
} from "@/lib/editor-preferences";

const STORAGE_KEY = "notescan-editor-prefs";

interface EditorPreferencesContextValue {
  prefs: EditorPreferences;
  update: <K extends keyof EditorPreferences>(
    key: K,
    value: EditorPreferences[K]
  ) => void;
  reset: () => void;
}

const EditorPreferencesContext = createContext<EditorPreferencesContextValue>({
  prefs: DEFAULT_PREFERENCES,
  update: () => {},
  reset: () => {},
});

function loadPreferences(): EditorPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<EditorPreferences>;
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function savePreferences(prefs: EditorPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage full or blocked — silent fail.
  }
}

export function EditorPreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [prefs, setPrefs] = useState<EditorPreferences>(DEFAULT_PREFERENCES);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setPrefs(loadPreferences());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    savePreferences(prefs);
  }, [prefs, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    const p = prefs;

    root.style.setProperty("--editor-font-size", `${p.fontSize}px`);
    root.style.setProperty("--editor-line-height", String(p.lineHeight));
    root.style.setProperty("--editor-text-align", p.textAlign);
    root.classList.toggle("editor-mono", p.monospaceFont);
    root.classList.toggle("editor-show-nonprintable", p.showNonPrintable);
    root.classList.toggle("editor-highlight-low", p.highlightLowConfidence);
    root.setAttribute("data-highlight-color", p.highlightColor);
    root.setAttribute("data-layout-mode", p.layoutMode);

    root.classList.remove("theme-light", "theme-dark", "theme-high-contrast");
    if (p.theme === "light") {
      root.classList.add("theme-light");
    } else if (p.theme === "dark") {
      root.classList.add("theme-dark");
    } else if (p.theme === "high-contrast") {
      root.classList.add("theme-high-contrast");
    }
  }, [prefs, hydrated]);

  const update = useCallback(
    <K extends keyof EditorPreferences>(key: K, value: EditorPreferences[K]) => {
      setPrefs((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const reset = useCallback(() => {
    setPrefs(DEFAULT_PREFERENCES);
  }, []);

  const value = useMemo(() => ({ prefs, update, reset }), [prefs, update, reset]);

  return (
    <EditorPreferencesContext.Provider value={value}>
      {children}
    </EditorPreferencesContext.Provider>
  );
}

export function useEditorPreferences(): EditorPreferencesContextValue {
  return useContext(EditorPreferencesContext);
}

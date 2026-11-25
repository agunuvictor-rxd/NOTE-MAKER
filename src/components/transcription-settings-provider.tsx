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
  DEFAULT_TRANSCRIPTION_SETTINGS,
  type TranscriptionSettings,
} from "@/lib/transcription-settings";

const STORAGE_KEY = "notescan-transcription-prefs";

interface TranscriptionSettingsContextValue {
  settings: TranscriptionSettings;
  update: <K extends keyof TranscriptionSettings>(
    key: K,
    value: TranscriptionSettings[K]
  ) => void;
  reset: () => void;
}

const TranscriptionSettingsContext = createContext<TranscriptionSettingsContextValue>({
  settings: DEFAULT_TRANSCRIPTION_SETTINGS,
  update: () => {},
  reset: () => {},
});

function loadSettings(): TranscriptionSettings {
  if (typeof window === "undefined") return DEFAULT_TRANSCRIPTION_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_TRANSCRIPTION_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<TranscriptionSettings>;
    return { ...DEFAULT_TRANSCRIPTION_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_TRANSCRIPTION_SETTINGS;
  }
}

function saveSettings(settings: TranscriptionSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked — silent fail.
  }
}

export function TranscriptionSettingsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState<TranscriptionSettings>(DEFAULT_TRANSCRIPTION_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setSettings(loadSettings());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveSettings(settings);
  }, [settings, hydrated]);

  const update = useCallback(
    <K extends keyof TranscriptionSettings>(key: K, value: TranscriptionSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const reset = useCallback(() => {
    setSettings(DEFAULT_TRANSCRIPTION_SETTINGS);
  }, []);

  const value = useMemo(() => ({ settings, update, reset }), [settings, update, reset]);

  return (
    <TranscriptionSettingsContext.Provider value={value}>
      {children}
    </TranscriptionSettingsContext.Provider>
  );
}

export function useTranscriptionSettings(): TranscriptionSettingsContextValue {
  return useContext(TranscriptionSettingsContext);
}

export type HighlightColor = "yellow" | "red";
export type LayoutMode = "side-by-side" | "top-bottom";
export type ThemePreference = "system" | "light" | "dark" | "high-contrast";
export type FontSize = 14 | 16 | 18 | 20;
export type LineHeight = 1.5 | 1.75 | 2.0;
export type TextAlignment = "left" | "center" | "right" | "justify";

export interface EditorPreferences {
  monospaceFont: boolean;
  fontSize: FontSize;
  lineHeight: LineHeight;
  highlightLowConfidence: boolean;
  highlightColor: HighlightColor;
  showNonPrintable: boolean;
  layoutMode: LayoutMode;
  theme: ThemePreference;
  textAlign: TextAlignment;
}

export const DEFAULT_PREFERENCES: EditorPreferences = {
  monospaceFont: false,
  fontSize: 16,
  lineHeight: 1.75,
  highlightLowConfidence: true,
  highlightColor: "yellow",
  showNonPrintable: false,
  layoutMode: "side-by-side",
  theme: "system",
  textAlign: "left",
};

export const FONT_SIZE_OPTIONS: { value: FontSize; label: string }[] = [
  { value: 14, label: "Small" },
  { value: 16, label: "Medium" },
  { value: 18, label: "Large" },
  { value: 20, label: "X-Large" },
];

export const LINE_HEIGHT_OPTIONS: { value: LineHeight; label: string }[] = [
  { value: 1.5, label: "Compact" },
  { value: 1.75, label: "Normal" },
  { value: 2.0, label: "Relaxed" },
];

export const THEME_OPTIONS: { value: ThemePreference; label: string; icon: string }[] = [
  { value: "system", label: "System", icon: "◐" },
  { value: "light", label: "Light", icon: "☀" },
  { value: "dark", label: "Dark", icon: "☾" },
  { value: "high-contrast", label: "High Contrast", icon: "◆" },
];

export const TEXT_ALIGN_OPTIONS: {
  value: TextAlignment;
  label: string;
  shortcut: string;
}[] = [
  { value: "left", label: "Left Align", shortcut: "Ctrl+L" },
  { value: "center", label: "Center Align", shortcut: "Ctrl+E" },
  { value: "right", label: "Right Align", shortcut: "Ctrl+R" },
  { value: "justify", label: "Justify", shortcut: "Ctrl+J" },
];

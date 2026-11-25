"use client";

import { useEditorPreferences } from "@/components/editor-preferences-provider";
import { useTranscriptionSettings } from "@/components/transcription-settings-provider";
import {
  FONT_SIZE_OPTIONS,
  LINE_HEIGHT_OPTIONS,
  THEME_OPTIONS,
  TEXT_ALIGN_OPTIONS,
  type HighlightColor,
  type LayoutMode,
  type TextAlignment,
} from "@/lib/editor-preferences";
import {
  PREPROCESS_PROFILES,
  AI_MODEL_TIERS,
  LANGUAGES,
  EXTRACTION_FILTERS,
  type LayoutPreservation,
  type ExtractionFilter,
} from "@/lib/transcription-settings";

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-on-surface">{title}</h2>
      {description && (
        <p className="mt-1 text-sm text-on-surface-variant">{description}</p>
      )}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-on-surface">{label}</p>
        {description && (
          <p className="mt-0.5 text-xs text-on-surface-variant">
            {description}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          checked ? "bg-primary" : "bg-outline-variant"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

function OptionGroup<T extends string | number>({
  label,
  description,
  options,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  options: { value: T; label: string; icon?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div>
      <p className="text-sm font-medium text-on-surface">{label}</p>
      {description && (
        <p className="mt-0.5 text-xs text-on-surface-variant">{description}</p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition-all ${
              value === opt.value
                ? "border-primary bg-primary-container text-on-primary-container shadow-sm"
                : "border-outline-variant bg-surface text-on-surface-variant hover:border-primary/40 hover:bg-surface-dim"
            }`}
          >
            {opt.icon && <span className="text-base">{opt.icon}</span>}
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SliderControl({
  label,
  description,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  description?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-on-surface">{label}</p>
          {description && (
            <p className="mt-0.5 text-xs text-on-surface-variant">
              {description}
            </p>
          )}
        </div>
        <span className="text-sm font-semibold tabular-nums text-primary">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-outline-variant accent-primary"
      />
    </div>
  );
}

function LayoutPreview({ mode }: { mode: LayoutMode }) {
  if (mode === "side-by-side") {
    return (
      <div className="flex gap-2 rounded-xl border border-outline-variant bg-surface-dim p-3">
        <div className="flex h-16 flex-1 items-center justify-center rounded-lg border border-dashed border-primary/40 bg-primary-container/30 text-[10px] font-medium text-on-primary-container">
          Image
        </div>
        <div className="flex h-16 flex-1 items-center justify-center rounded-lg border border-dashed border-outline bg-surface text-[10px] font-medium text-on-surface-variant">
          Text
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-outline-variant bg-surface-dim p-3">
      <div className="flex h-8 items-center justify-center rounded-lg border border-dashed border-primary/40 bg-primary-container/30 text-[10px] font-medium text-on-primary-container">
        Image
      </div>
      <div className="flex h-8 items-center justify-center rounded-lg border border-dashed border-outline bg-surface text-[10px] font-medium text-on-surface-variant">
        Text
      </div>
    </div>
  );
}

function HighlightPreview({ color }: { color: HighlightColor }) {
  const bg = color === "yellow" ? "bg-yellow-200/60" : "bg-red-200/60";
  const border =
    color === "yellow" ? "border-yellow-500/50" : "border-red-500/50";
  return (
    <div className="flex items-center gap-3 rounded-xl border border-outline-variant bg-surface-dim p-4">
      <div className="flex-1 space-y-2">
        <div className="h-2.5 w-full rounded bg-on-surface/10" />
        <div
          className={`rounded border-l-2 ${border} px-2 py-1.5 ${bg}`}
        >
          <div className="h-2 w-4/5 rounded bg-on-surface/20" />
        </div>
        <div className="h-2.5 w-3/4 rounded bg-on-surface/10" />
      </div>
      <div className="text-[10px] font-medium text-on-surface-variant">
        {color === "yellow" ? "Yellow" : "Red"} highlight
      </div>
    </div>
  );
}

function FontPreview({
  mono,
  size,
  lh,
}: {
  mono: boolean;
  size: number;
  lh: number;
}) {
  return (
    <div
      className="rounded-xl border border-outline-variant bg-surface-dim p-4"
      style={{
        fontFamily: mono
          ? '"JetBrains Mono", "Fira Code", monospace'
          : '"DM Sans", sans-serif',
        fontSize: `${size}px`,
        lineHeight: lh,
      }}
    >
      <p className="font-semibold text-on-surface">The quick brown fox</p>
      <p className="text-on-surface-variant">
        jumps over the lazy dog. 0123456789
      </p>
    </div>
  );
}

function NonPrintablePreview({ show }: { show: boolean }) {
  if (!show) {
    return (
      <div className="rounded-xl border border-outline-variant bg-surface-dim p-4">
        <p className="text-sm text-on-surface-variant">
          Hello world. Second line.
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-dim p-4 font-mono text-sm">
      <p className="text-on-surface">
        <span className="text-primary/60">Hello</span>
        <span className="text-on-surface-variant">·</span>
        <span className="text-primary/60">world</span>
        <span className="text-on-surface-variant">¶</span>
        <br />
        <span className="text-primary/60">Second</span>
        <span className="text-on-surface-variant">·</span>
        <span className="text-primary/60">line</span>
        <span className="text-on-surface-variant">¶</span>
      </p>
    </div>
  );
}

export default function SettingsPage() {
  const { prefs, update, reset } = useEditorPreferences();
  const transc = useTranscriptionSettings();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1
            className="text-on-surface"
            style={{
              fontSize: "1.5rem",
              fontWeight: 600,
              letterSpacing: "-0.015rem",
              lineHeight: "2.25rem",
            }}
          >
            Settings
          </h1>
          <p className="mt-0.5 text-sm text-on-surface-variant">
            Configure reading preferences and how NoteScan processes your notes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            reset();
            transc.reset();
          }}
          className="rounded-xl border border-outline-variant px-4 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-dim hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Reset defaults
        </button>
      </div>

      {/* ── Image Pre-Processing ─────────────────────────────────────── */}
      <Section
        title="Image Pre-Processing"
        description="How NoteScan prepares your photos before AI reads them. These settings apply at transcription time — they don't alter your uploaded files."
      >
        <OptionGroup
          label="Preprocessing Profile"
          description="Presets optimized for the type of document you're scanning."
          options={PREPROCESS_PROFILES}
          value={transc.settings.preprocessProfile}
          onChange={(v) => transc.update("preprocessProfile", v)}
        />

        <Toggle
          label="Auto-enhance"
          description="Apply automatic contrast, binarization, and sharpening based on the selected profile."
          checked={transc.settings.autoEnhance}
          onChange={(v) => transc.update("autoEnhance", v)}
        />
        {transc.settings.autoEnhance && (
          <>
            <Toggle
              label="Auto-contrast"
              description="Normalize lighting and contrast to make faint ink more readable."
              checked={transc.settings.autoContrast}
              onChange={(v) => transc.update("autoContrast", v)}
            />
            <Toggle
              label="Binarize (black & white)"
              description="Convert to pure black and white for high-contrast text."
              checked={transc.settings.binarize}
              onChange={(v) => transc.update("binarize", v)}
            />
            <Toggle
              label="Sharpen"
              description="Enhance edges to improve legibility of blurry images."
              checked={transc.settings.sharpen}
              onChange={(v) => transc.update("sharpen", v)}
            />
          </>
        )}

        <Toggle
          label="Auto-deskew"
          description="Automatically straighten tilted or rotated pages."
          checked={transc.settings.autoDeskew}
          onChange={(v) => transc.update("autoDeskew", v)}
        />
      </Section>

      {/* ── AI & Extraction ──────────────────────────────────────────── */}
      <Section
        title="AI & Extraction"
        description="Control which AI model is used and how the document is extracted."
      >
        <OptionGroup
          label="Model"
          description="Choose the AI tier for this transcription."
          options={AI_MODEL_TIERS}
          value={transc.settings.modelTier}
          onChange={(v) => transc.update("modelTier", v)}
        />

        <Toggle
          label="Auto-detect language"
          description="Let the AI figure out what language the notes are in."
          checked={transc.settings.autoDetectLanguage}
          onChange={(v) => transc.update("autoDetectLanguage", v)}
        />
        {!transc.settings.autoDetectLanguage && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <p className="text-sm font-medium text-on-surface">Primary language</p>
              <select
                value={transc.settings.primaryLanguage}
                onChange={(e) => transc.update("primaryLanguage", e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <p className="text-sm font-medium text-on-surface">Secondary language</p>
              <select
                value={transc.settings.secondaryLanguage}
                onChange={(e) => transc.update("secondaryLanguage", e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="">None</option>
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </label>
          </div>
        )}

        <OptionGroup
          label="Layout"
          description="Preserve the original document layout or collapse into a simple text flow."
          options={[
            { value: "preserve", label: "Preserve Layout" },
            { value: "plain-text", label: "Plain Text Flow" },
          ]}
          value={transc.settings.layoutPreservation}
          onChange={(v) => transc.update("layoutPreservation", v as LayoutPreservation)}
        />

        <OptionGroup
          label="Extract"
          description="Use targeted extraction to parse only specific entities from the document."
          options={EXTRACTION_FILTERS}
          value={transc.settings.extractionFilter}
          onChange={(v) => transc.update("extractionFilter", v as ExtractionFilter)}
        />
        {transc.settings.extractionFilter === "custom" && (
          <label className="block">
            <p className="text-sm font-medium text-on-surface">Custom extraction prompt</p>
            <textarea
              value={transc.settings.customExtractionPrompt}
              onChange={(e) => transc.update("customExtractionPrompt", e.target.value)}
              placeholder="e.g. Extract only student names, grades, and final GPA"
              rows={3}
              className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </label>
        )}

        <Toggle
          label="Translate on-the-fly"
          description="Extract and translate the document simultaneously."
          checked={transc.settings.translateEnabled}
          onChange={(v) => transc.update("translateEnabled", v)}
        />
        {transc.settings.translateEnabled && (
          <label className="block">
            <p className="text-sm font-medium text-on-surface">Target language</p>
            <select
              value={transc.settings.targetLanguage}
              onChange={(e) => transc.update("targetLanguage", e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Select a language…</option>
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>{l.label}</option>
              ))}
            </select>
          </label>
        )}
      </Section>

      {/* ── Post-Processing ──────────────────────────────────────────── */}
      <Section
        title="Post-Processing & Refinement"
        description="Clean up and secure the transcription results."
      >
        <SliderControl
          label="Confidence Threshold"
          description="Words below this confidence are flagged for your review."
          value={Math.round(transc.settings.confidenceThreshold * 100)}
          min={50}
          max={99}
          step={1}
          unit="%"
          onChange={(v) => transc.update("confidenceThreshold", v / 100)}
        />

        <Toggle
          label="AI Error Correction"
          description="Fix common OCR misreads (e.g., confusing O with 0, l with 1) using an LLM."
          checked={transc.settings.aiErrorCorrection}
          onChange={(v) => transc.update("aiErrorCorrection", v)}
        />

        <Toggle
          label="Anonymization / Privacy Filter"
          description="Auto-redact PII like names, credit cards, and ID numbers before export."
          checked={transc.settings.piiRedaction}
          onChange={(v) => transc.update("piiRedaction", v)}
        />
      </Section>

      <Section
        title="Text Display"
        description="Control how transcribed text appears in the document viewer."
      >
        <OptionGroup
          label="Font"
          description="Choose between proportional and monospaced font."
          options={[
            { value: "proportional", label: "Proportional" },
            { value: "monospace", label: "Monospace" },
          ]}
          value={prefs.monospaceFont ? "monospace" : "proportional"}
          onChange={(v) => update("monospaceFont", v === "monospace")}
        />

        <OptionGroup
          label="Font Size"
          options={FONT_SIZE_OPTIONS}
          value={prefs.fontSize}
          onChange={(v) => update("fontSize", v)}
        />

        <SliderControl
          label="Line Height"
          description="Space between lines of text."
          value={prefs.lineHeight}
          min={1.5}
          max={2.0}
          step={0.25}
          unit=""
          onChange={(v) => update("lineHeight", v as 1.5 | 1.75 | 2.0)}
        />

        <FontPreview
          mono={prefs.monospaceFont}
          size={prefs.fontSize}
          lh={prefs.lineHeight}
        />
      </Section>

      <Section
        title="Confidence Highlighting"
        description="Visually flag text the AI is uncertain about so you can review it quickly."
      >
        <Toggle
          label="Highlight low-confidence text"
          description="Mark uncertain transcription results with a colored highlight."
          checked={prefs.highlightLowConfidence}
          onChange={(v) => update("highlightLowConfidence", v)}
        />
        {prefs.highlightLowConfidence && (
          <>
            <OptionGroup
              label="Highlight Color"
              options={[
                { value: "yellow", label: "Yellow", icon: "🟡" },
                { value: "red", label: "Red", icon: "🔴" },
              ]}
              value={prefs.highlightColor}
              onChange={(v) => update("highlightColor", v)}
            />
            <HighlightPreview color={prefs.highlightColor} />
          </>
        )}
      </Section>

      <Section
        title="Non-Printable Characters"
        description="Show hidden formatting characters in the text."
      >
        <Toggle
          label="Show non-printable characters"
          description="Display spaces (·), line breaks (↵), and paragraph markers (¶)."
          checked={prefs.showNonPrintable}
          onChange={(v) => update("showNonPrintable", v)}
        />
        <NonPrintablePreview show={prefs.showNonPrintable} />
      </Section>

      <Section
        title="Layout Mode"
        description="Choose how the original image and transcribed text are arranged."
      >
        <OptionGroup
          label="Page Layout"
          options={[
            { value: "side-by-side", label: "Side by Side" },
            { value: "top-bottom", label: "Top & Bottom" },
          ]}
          value={prefs.layoutMode}
          onChange={(v) => update("layoutMode", v as LayoutMode)}
        />
        <LayoutPreview mode={prefs.layoutMode} />
      </Section>

      <Section
        title="Text Alignment"
        description="Align the transcribed text within the editor (Ctrl+L / Ctrl+E / Ctrl+R / Ctrl+J)."
      >
        <OptionGroup
          label="Alignment"
          options={TEXT_ALIGN_OPTIONS}
          value={prefs.textAlign}
          onChange={(v) => update("textAlign", v as TextAlignment)}
        />
        <div className="mt-3 rounded-xl border border-outline-variant bg-surface px-4 py-3">
          <p
            className="text-sm leading-relaxed text-on-surface"
            style={{ textAlign: prefs.textAlign }}
          >
            This is how your transcribed text will be aligned inside the editor.
            Adjust it to left, right, center, or justify until it looks the way
            you want.
          </p>
        </div>
      </Section>

      <Section
        title="Theme"
        description="Switch between light, dark, and high-contrast reading modes."
      >
        <OptionGroup
          label="Color Theme"
          options={THEME_OPTIONS}
          value={prefs.theme}
          onChange={(v) => update("theme", v)}
        />
      </Section>

      <div className="pb-8" />
    </div>
  );
}

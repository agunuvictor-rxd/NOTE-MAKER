"use client";

import Image from "next/image";
import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useEditorPreferences } from "@/components/editor-preferences-provider";
import {
  PAGE_STATUS_LABELS,
  PAGE_STATUS_PILL_STYLES,
} from "@/lib/page-status";
import { RetryPageButton } from "@/components/document-detail-actions";
import { DownloadPreviewModal } from "@/components/download-preview-modal";
import { SummaryModal } from "@/components/summary-modal";
import { useUndoRedo } from "@/components/use-undo-redo";
import { useTranscriptionSettings } from "@/components/transcription-settings-provider";
import type { PageStatus } from "@prisma/client";
import type { LayoutPreservation } from "@/lib/transcription-settings";
import { TEXT_ALIGN_OPTIONS, type TextAlignment } from "@/lib/editor-preferences";

type Block = {
  id: string;
  order: number;
  type: string;
  content: string;
  isLowConfidence: boolean;
};

type Asset = {
  id: string;
  imageKey: string;
  isFullPageFallback: boolean;
};

type PageData = {
  id: string;
  order: number;
  status: string;
  errorMessage?: string | null;
  blocks: Block[];
  assets: Asset[];
};

type PageImage = {
  mainUrl: string;
  assetUrls: string[];
};

type EditableBlock = {
  id: string;
  pageId: string;
  order: number;
  type: string;
  content: string;
};

function HighlightText({
  text,
  color,
}: {
  text: string;
  color: "yellow" | "red";
}) {
  const cls =
    color === "yellow"
      ? "bg-yellow-300/40 ring-1 ring-yellow-500/30 rounded-sm px-0.5"
      : "bg-red-300/40 ring-1 ring-red-500/30 rounded-sm px-0.5";
  return <span className={cls}>{text}</span>;
}

function TextBlock({
  block,
  prefs,
}: {
  block: Block;
  prefs: {
    highlightLowConfidence: boolean;
    highlightColor: "yellow" | "red";
    monospaceFont: boolean;
    fontSize: number;
    lineHeight: number;
  };
}) {
  const fontStyle = {
    fontFamily: prefs.monospaceFont
      ? '"JetBrains Mono", "Fira Code", monospace'
      : '"DM Sans", sans-serif',
    fontSize: `${prefs.fontSize}px`,
    lineHeight: prefs.lineHeight,
  };

  const confidenceCls =
    prefs.highlightLowConfidence && block.isLowConfidence
      ? "border-l-[3px] border-error pl-3"
      : "border-l-[3px] border-primary/40 pl-3";

  const content =
    prefs.highlightLowConfidence && block.isLowConfidence ? (
      <HighlightText text={block.content} color={prefs.highlightColor} />
    ) : (
      block.content
    );

  if (block.type === "HEADING") {
    return (
      <div className={confidenceCls}>
        <h3 className="font-semibold text-on-surface" style={fontStyle}>
          {content}
        </h3>
        {prefs.highlightLowConfidence && block.isLowConfidence && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-error-container px-2 py-0.5 text-[10px] font-semibold text-on-error-container">
            Low confidence
          </span>
        )}
      </div>
    );
  }

  if (block.type === "LIST_ITEM") {
    return (
      <div className={confidenceCls}>
        <p
          className="flex gap-2.5 text-on-surface"
          style={{ fontSize: `${prefs.fontSize}px`, lineHeight: prefs.lineHeight }}
        >
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          <span style={fontStyle}>{content}</span>
        </p>
        {prefs.highlightLowConfidence && block.isLowConfidence && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-error-container px-2 py-0.5 text-[10px] font-semibold text-on-error-container">
            Low confidence
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={confidenceCls}>
      <p className="text-on-surface-variant" style={fontStyle}>
        {content}
      </p>
      {prefs.highlightLowConfidence && block.isLowConfidence && (
        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-error-container px-2 py-0.5 text-[10px] font-semibold text-on-error-container">
          Low confidence
        </span>
      )}
    </div>
  );
}

function buildEditableBlocks(pages: PageData[]): EditableBlock[] {
  const out: EditableBlock[] = [];
  for (const page of pages) {
    for (const block of page.blocks) {
      out.push({
        id: block.id,
        pageId: page.id,
        order: block.order,
        type: block.type,
        content: block.content,
      });
    }
  }
  return out;
}

function PageCard({
  page,
  image,
  prefs,
  blocks,
  onEditBlock,
  viewMode,
}: {
  page: PageData;
  image: PageImage;
  prefs: ReturnType<typeof useEditorPreferences>["prefs"];
  blocks: EditableBlock[];
  onEditBlock: (pageId: string, blockId: string, content: string) => void;
  viewMode: LayoutPreservation;
}) {
  const isFailed = page.status === "FAILED";
  const isDone = page.status === "COMPLETED";
  const isTranscribing = page.status === "PROCESSING";
  const isSideBySide = prefs.layoutMode === "side-by-side";
  const statusKey = page.status as PageStatus;
  const pageBlocks = blocks.filter((b) => b.pageId === page.id);
  const isFlow = viewMode === "plain-text";

  return (
    <div className="group overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm transition-all hover:border-primary/40 hover:shadow-md">
      <div className="flex flex-col gap-3 border-b border-outline-variant bg-surface px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-container text-sm font-bold text-on-primary-container">
            {page.order}
          </span>
          <div>
            <h2 className="font-semibold leading-tight text-on-surface">
              Page {page.order}
            </h2>
            <p className="text-xs text-on-surface-variant">
              {PAGE_STATUS_LABELS[statusKey]}
              {isTranscribing && " — this may take a minute"}
            </p>
          </div>
          {isTranscribing && (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 animate-spin text-primary" aria-hidden="true">
              <circle cx="12" cy="12" r="10" stroke="currentColor" className="opacity-25" />
              <path d="M22 12a10 10 0 0 0-10-10" strokeLinecap="round" />
            </svg>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              PAGE_STATUS_PILL_STYLES[statusKey]
            }`}
          >
            {PAGE_STATUS_LABELS[statusKey]}
          </span>
          {isFailed && <RetryPageButton pageId={page.id} />}
        </div>
      </div>

      {isSideBySide ? (
        <div className="grid gap-6 p-6 lg:grid-cols-[13.75rem_1fr]">
          <ImagePanel image={image} order={page.order} />
          <TextPanel
            page={page}
            image={image}
            blocks={pageBlocks}
            isFailed={isFailed}
            isTranscribing={isTranscribing}
            isDone={isDone}
            isFlow={isFlow}
            prefs={prefs}
            onEditBlock={onEditBlock}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-6 p-6">
          <ImagePanel image={image} order={page.order} />
          <TextPanel
            page={page}
            image={image}
            blocks={pageBlocks}
            isFailed={isFailed}
            isTranscribing={isTranscribing}
            isDone={isDone}
            isFlow={isFlow}
            prefs={prefs}
            onEditBlock={onEditBlock}
          />
        </div>
      )}
    </div>
  );
}

function ImagePanel({ image, order }: { image: PageImage; order: number }) {
  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-outline-variant bg-surface-dim shadow-sm sm:aspect-auto sm:h-full sm:min-h-[20rem]">
      {image.mainUrl ? (
        <Image
          src={image.mainUrl}
          alt={`Page ${order} original`}
          fill
          sizes="(max-width: 1024px) 100vw, 220px"
          unoptimized
          className="object-contain"
        />
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-on-surface-variant">
          Preview unavailable
        </div>
      )}
    </div>
  );
}

function TextPanel({
  page,
  image,
  blocks,
  isFailed,
  isTranscribing,
  isDone,
  isFlow,
  prefs,
  onEditBlock,
}: {
  page: PageData;
  image: PageImage;
  blocks: EditableBlock[];
  isFailed: boolean;
  isTranscribing: boolean;
  isDone: boolean;
  isFlow: boolean;
  prefs: ReturnType<typeof useEditorPreferences>["prefs"];
  onEditBlock: (pageId: string, blockId: string, content: string) => void;
}) {
  return (
    <div className="min-w-0 space-y-4">
      {isFailed && (
        <p className="flex items-start gap-2.5 rounded-xl border border-error bg-error-container px-4 py-3 text-sm text-on-error-container">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true">
            <path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            {page.errorMessage || "Transcription failed for this page. You can retry it below (up to 3 times per 24 hours), or remove and re-upload the image."}
          </span>
        </p>
      )}

      {isTranscribing && blocks.length === 0 && (
        <div className="flex items-center gap-3 text-sm text-on-surface-variant">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5 animate-spin text-primary" aria-hidden="true">
            <circle cx="12" cy="12" r="10" stroke="currentColor" className="opacity-25" />
            <path d="M22 12a10 10 0 0 0-10-10" strokeLinecap="round" />
          </svg>
          Transcribing this page…
        </div>
      )}

      {!isFailed && !isTranscribing && blocks.length === 0 && (
        <p className="text-sm text-on-surface-variant">
          No text has been transcribed for this page yet.
        </p>
      )}

      {blocks.length > 0 && (
        <div className={isFlow ? "space-y-0.5" : "space-y-3"}>
          {blocks.map((block) => (
            <EditableBlockRow
              key={block.id}
              block={block}
              prefs={prefs}
              isDone={isDone}
              isFlow={isFlow}
              onEdit={(content) => onEditBlock(page.id, block.id, content)}
            />
          ))}
        </div>
      )}

      {isDone && page.assets.length > 0 && (
        <div className="space-y-3 rounded-xl border border-outline-variant bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Embedded diagrams &amp; tables
          </p>
          <div className="flex flex-wrap gap-3">
            {page.assets.map((asset, assetIndex) =>
              image.assetUrls[assetIndex] ? (
                <div
                  key={asset.id}
                  className="group/asset relative aspect-square w-32 overflow-hidden rounded-lg border border-outline-variant bg-surface-dim shadow-sm transition-all hover:scale-[1.03] hover:border-primary/50 sm:w-40"
                >
                  <Image
                    src={image.assetUrls[assetIndex]}
                    alt={`Embedded image from page ${page.order}`}
                    fill
                    sizes="160px"
                    unoptimized
                    className="object-contain"
                  />
                </div>
              ) : null
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function EditableBlockRow({
  block,
  prefs,
  isDone,
  isFlow,
  onEdit,
}: {
  block: EditableBlock;
  prefs: ReturnType<typeof useEditorPreferences>["prefs"];
  isDone: boolean;
  isFlow: boolean;
  onEdit: (content: string) => void;
}) {
  const fontStyle = {
    fontFamily: prefs.monospaceFont
      ? '"JetBrains Mono", "Fira Code", monospace'
      : '"DM Sans", sans-serif',
    fontSize: `${prefs.fontSize}px`,
    lineHeight: prefs.lineHeight,
    textAlign: prefs.textAlign,
  } as CSSProperties;

  const headingWeight = block.type === "HEADING" ? "font-semibold" : "";
  const listPrefix = block.type === "LIST_ITEM" ? (isFlow ? "• " : "") : "";

  if (isDone) {
    return (
      <textarea
        value={block.content}
        onChange={(e) => onEdit(e.target.value)}
        rows={Math.max(1, block.content.split("\n").length)}
        style={fontStyle}
        spellCheck
        className={
          isFlow
            ? `w-full resize-none bg-transparent px-1 py-0.5 text-on-surface outline-none transition-colors focus:bg-surface focus:ring-1 focus:ring-primary/50 ${headingWeight}`
            : "w-full resize-y rounded-xl border border-transparent bg-transparent px-3 py-2 text-on-surface outline-none transition-colors hover:border-outline-variant focus:border-primary focus:bg-surface focus:ring-1 focus:ring-primary"
        }
        aria-label="Editable transcription text"
      />
    );
  }

  if (isFlow) {
    return (
      <p className={`text-on-surface-variant ${headingWeight}`} style={fontStyle}>
        {listPrefix}
        {block.content}
      </p>
    );
  }

  return (
    <div>
      <p className="text-on-surface-variant" style={fontStyle}>
        {block.content}
      </p>
    </div>
  );
}

function QuickActionsBar({
  onCopy,
  onDownload,
  onClear,
  onRerun,
  copied,
}: {
  onCopy: () => void;
  onDownload: () => void;
  onClear: () => void;
  onRerun: () => void;
  copied: boolean;
}) {
  return (
    <div className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2">
      <div className="flex items-center gap-1 rounded-2xl border border-outline-variant bg-surface-container-high p-1.5 shadow-xl">
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V5a2 2 0 0 1 2-2h10" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {copied ? "Copied!" : "Copy"}
        </button>
        <button
          type="button"
          onClick={onDownload}
          className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
            <path d="M12 3v12m0 0 4-4m-4 4-4-4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
          </svg>
          Download
        </button>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
            <path d="M12 8v8m4-8v8M8 8v8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Clear
        </button>
        <button
          type="button"
          onClick={onRerun}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-3.5 py-2.5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-light"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Re-run
        </button>
      </div>
    </div>
  );
}

function AlignmentToolbar({
  value,
  onChange,
}: {
  value: TextAlignment;
  onChange: (align: TextAlignment) => void;
}) {
  const icons: Record<TextAlignment, ReactNode> = {
    left: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
        <path d="M4 6h16M4 10h16M4 14h12M4 18h16" strokeLinecap="round" />
      </svg>
    ),
    center: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
        <path d="M5 6h14M7 10h10M7 14h10M5 18h14" strokeLinecap="round" />
      </svg>
    ),
    right: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
        <path d="M4 6h16M4 10h16M8 14h12M4 18h16" strokeLinecap="round" />
      </svg>
    ),
    justify: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
        <path d="M4 6h16M4 10h16M4 14h16M4 18h16" strokeLinecap="round" />
      </svg>
    ),
  };

  return (
    <div
      className="inline-flex items-center gap-1 rounded-2xl border border-outline-variant bg-surface-container-high p-1.5 shadow-sm"
      role="group"
      aria-label="Text alignment"
    >
      {TEXT_ALIGN_OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={active}
            title={`${opt.label} (${opt.shortcut})`}
            className={`flex h-8 w-9 items-center justify-center rounded-xl transition-colors ${
              active
                ? "bg-primary text-on-primary shadow-sm"
                : "text-on-surface-variant hover:bg-surface-dim hover:text-on-surface"
            }`}
          >
            {icons[opt.value]}
          </button>
        );
      })}
    </div>
  );
}

function LayoutToggle({
  value,
  onChange,
}: {
  value: LayoutPreservation;
  onChange: (mode: LayoutPreservation) => void;
}) {
  const modes: { key: LayoutPreservation; label: string; hint: string }[] = [
    { key: "preserve", label: "Preserve Layout", hint: "Keep headings, lists, and spacing" },
    { key: "plain-text", label: "Plain Text Flow", hint: "Collapse into a simple text flow" },
  ];

  return (
    <div className="inline-flex items-center gap-1 rounded-2xl border border-outline-variant bg-surface-container-high p-1.5 shadow-sm">
      {modes.map((m) => {
        const active = value === m.key;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => onChange(m.key)}
            aria-pressed={active}
            title={m.hint}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
              active
                ? "bg-primary text-on-primary shadow-sm"
                : "text-on-surface-variant hover:bg-surface-dim hover:text-on-surface"
            }`}
          >
            {m.key === "preserve" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5" aria-hidden="true">
                <path d="M4 6h16M7 10h10M7 14h10M7 18h6" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h10" strokeLinecap="round" />
              </svg>
            )}
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

function UndoRedoToolbar({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onUndo}
        disabled={!canUndo}
        aria-label="Undo"
        className="flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-dim hover:text-on-surface disabled:opacity-40"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="M9 14 4 9l5-5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 9h10a6 6 0 0 1 0 12h-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        onClick={onRedo}
        disabled={!canRedo}
        aria-label="Redo"
        className="flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-dim hover:text-on-surface disabled:opacity-40"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="m15 14 5-5-5-5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 9H10a6 6 0 0 0 0 12h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

export function DocumentPageViewer({
  pages,
  pageImages,
  docStatus,
  title,
  documentId,
  canDocx,
}: {
  pages: PageData[];
  pageImages: PageImage[];
  docStatus?: string;
  title?: string;
  documentId?: string;
  canDocx?: boolean;
}) {
  const { prefs, update: updatePrefs } = useEditorPreferences();
  const { settings, update } = useTranscriptionSettings();
  const isFailed = docStatus === "FAILED";
  const isReady = docStatus === "READY_FOR_REVIEW";

  // Local override that wins until the next mount. Falls back to the saved
  // transcription preference (hydrated from localStorage), so no sync effect
  // is needed.
  const [viewModeOverride, setViewModeOverride] = useState<LayoutPreservation | null>(null);
  const viewMode = viewModeOverride ?? settings.layoutPreservation;

  function handleViewModeChange(mode: LayoutPreservation) {
    setViewModeOverride(mode);
    update("layoutPreservation", mode);
  }

  // Alignment keyboard shortcuts: Ctrl+L / Ctrl+E / Ctrl+R / Ctrl+J.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      const shortcuts: Record<string, TextAlignment> = {
        l: "left",
        e: "center",
        r: "right",
        j: "justify",
      };
      if (key in shortcuts) {
        // preventDefault stops the browser's own Ctrl+L/Ctrl+E/Ctrl+R/Ctrl+J
        // actions (address bar, search, reload, downloads) from firing.
        event.preventDefault();
        updatePrefs("textAlign", shortcuts[key]);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [updatePrefs]);

  const initialBlocks = useMemo(() => buildEditableBlocks(pages), [pages]);
  const {
    present: blocks,
    set,
    replace,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useUndoRedo<EditableBlock[]>(initialBlocks);

  // Re-seed editor state if server data changes after mount (e.g. a re-run or
  // a PROCESSING→READY transition), using replace() so it does not record
  // history. Compare against the mount-time snapshot rather than live state so
  // the user's in-progress edits are never treated as stale.
  const initialServerBlocks = useMemo(
    () => buildEditableBlocks(pages),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => {
    const newBlocks = buildEditableBlocks(pages);
    const same =
      newBlocks.length === initialServerBlocks.length &&
      newBlocks.every(
        (b, i) =>
          b.content === initialServerBlocks[i]?.content &&
          b.id === initialServerBlocks[i]?.id
      );
    if (!same) {
      replace(newBlocks);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages]);

  const [showPreview, setShowPreview] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [copied, setCopied] = useState(false);

  function handleEdit(pageId: string, blockId: string, content: string) {
    set((prev) =>
      prev.map((b) => (b.id === blockId ? { ...b, content } : b))
    );
  }

  function handleClear() {
    set((prev) => prev.map((b) => ({ ...b, content: "" })));
  }

  async function handleCopy() {
    const text = blocks
      .map((b) => (b.type === "LIST_ITEM" ? `• ${b.content}` : b.content))
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — ignore.
    }
  }

  function handleRerun() {
    // Re-run extraction: re-trigger transcription for all pages from scratch
    // (force), then refresh to show new results. Reset the working text to the
    // current server values first so the user sees the latest extraction even
    // before the background job finishes.
    replace(buildEditableBlocks(pages));
    if (documentId) {
      fetch(`/api/documents/${documentId}/transcribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      })
        .catch(() => {})
        .finally(() => window.location.reload());
    } else {
      window.location.reload();
    }
  }

  const hasContent = blocks.some((b) => b.content.trim().length > 0);
  const hasText = blocks.length > 0;

  return (
    <div className="space-y-6 pb-24">
      {isFailed && (
        <div className="flex items-start gap-3 rounded-2xl border border-error bg-error-container px-6 py-4">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="mt-0.5 h-5 w-5 shrink-0 text-on-error-container"
            aria-hidden="true"
          >
            <path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <p className="text-sm font-semibold text-on-error-container">
              Transcription failed
            </p>
            <p className="text-xs text-on-error-container/80">
              Some pages could not be transcribed. You can retry failed pages individually below.
            </p>
          </div>
        </div>
      )}

      {/* Layout & alignment toolbars — let the user switch layout mode and text alignment */}
      {isReady && hasText && (
        <div className="flex flex-wrap items-center gap-3">
          <LayoutToggle value={viewMode} onChange={handleViewModeChange} />
          <AlignmentToolbar value={prefs.textAlign} onChange={(align) => updatePrefs("textAlign", align)} />
          <p className="text-xs text-on-surface-variant">
            {viewMode === "plain-text"
              ? "Plain text flow — structure collapsed into a simple text flow."
              : "Preserve layout — headings, lists, and spacing are kept."}
          </p>
        </div>
      )}

      {pages.map((page, index) => (
        <PageCard
          key={page.id}
          page={page}
          image={pageImages[index]}
          prefs={prefs}
          blocks={blocks}
          viewMode={viewMode}
          onEditBlock={handleEdit}
        />
      ))}

      {/* Undo/Redo history toolbar — per document, shown when there is text */}
      {hasText && (
        <div className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-2xl border border-outline-variant bg-surface-container-high px-2 py-1.5 shadow-lg">
            <UndoRedoToolbar
              canUndo={canUndo}
              canRedo={canRedo}
              onUndo={undo}
              onRedo={redo}
            />
            <span className="px-1 text-xs text-on-surface-variant">
              Undo / Redo
            </span>
          </div>
        </div>
      )}

      {/* One-Click Quick Actions floating bar */}
      {isReady && hasText && (
        <QuickActionsBar
          onCopy={handleCopy}
          onDownload={() => setShowPreview(true)}
          onClear={handleClear}
          onRerun={handleRerun}
          copied={copied}
        />
      )}

      {/* Summarize floating button — bottom-right corner */}
      {isReady && hasText && (
        <div className="fixed bottom-5 right-5 z-40">
          <button
            type="button"
            onClick={() => setShowSummary(true)}
            className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary shadow-xl transition-all hover:bg-primary-light hover:shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
              <path d="M12 3l1.9 5.7L20 10l-6.1 1.3L12 17l-1.9-5.7L4 10l6.1-1.3z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Summarize
          </button>
        </div>
      )}

      {showPreview && documentId && (
        <DownloadPreviewModal
          documentId={documentId}
          title={title ?? "Document"}
          blocks={blocks.map((b) => ({
            pageId: b.pageId,
            order: b.order,
            type: b.type,
            content: b.content,
          }))}
          canDocx={canDocx ?? false}
          onClose={() => setShowPreview(false)}
        />
      )}

      {showSummary && documentId && (
        <SummaryModal
          documentId={documentId}
          blocks={blocks.map((b) => ({
            pageId: b.pageId,
            order: b.order,
            type: b.type,
            content: b.content,
          }))}
          onClose={() => setShowSummary(false)}
        />
      )}
    </div>
  );
}

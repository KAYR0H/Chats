import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Columns2,
  Eye,
  EyeOff,
  FileText,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Header } from './components/Header';
import { UploadScreen } from './components/UploadScreen';
import { ThumbnailSidebar } from './components/ThumbnailSidebar';
import { A4CanvasEditor } from './components/A4CanvasEditor';
import { ComparisonView } from './components/ComparisonView';
import { ToolsSidebar } from './components/ToolsSidebar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { mmToPt, parseSourceFiles } from './lib/pdfAnalyzer';
import {
  computeSmartLayout,
  countClippedBlocks,
  detectBlockOverlaps,
  getA4Dimensions,
} from './lib/layoutEngine';
import {
  exportSinglePagePdf,
  renderCompositePrintCanvas,
} from './lib/pdfExporter';
import type {
  LayoutResult,
  LayoutSettings,
  MergeMode,
  Orientation,
  PlacedBlock,
  SourceDocumentData,
  SourcePageData,
} from './types/invoice';

type WorkspaceView = 'editor' | 'compare' | 'originals';
type MobileTab = 'pages' | 'canvas' | 'tools';

interface HistorySnapshot {
  blocks: PlacedBlock[];
  settings: LayoutSettings;
}

const DEFAULT_SETTINGS: LayoutSettings = {
  mode: 'auto',
  orientation: 'portrait',
  marginMm: 8,
  globalScale: 1.0,
  compactGaps: true,
  proportionalShrink: true,
  blockGapPt: 8,
};

function deriveOutputFilename(sourceName: string): string {
  const base = sourceName.replace(/\.[^/.]+$/, '').trim() || 'fatura';
  return `${base}-tek-sayfa-a4.pdf`;
}

export default function App() {
  const [documents, setDocuments] = useState<SourceDocumentData[]>([]);
  const [pages, setPages] = useState<SourcePageData[]>([]);
  const [settings, setSettings] = useState<LayoutSettings>(DEFAULT_SETTINGS);
  const [blocks, setBlocks] = useState<PlacedBlock[]>([]);
  const [historyPast, setHistoryPast] = useState<HistorySnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<HistorySnapshot[]>([]);

  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [hoveredPageIndex, setHoveredPageIndex] = useState<number | null>(null);
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>('editor');
  const [mobileTab, setMobileTab] = useState<MobileTab>('canvas');
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1.0);

  const [isLoading, setIsLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [outputFilename, setOutputFilename] = useState('fatura-tek-sayfa-a4.pdf');

  const [isAiAnalyzing, setIsAiAnalyzing] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [printDataUrl, setPrintDataUrl] = useState<string | null>(null);

  // Base computed layout metadata (for warnings & summary)
  const autoLayoutMeta: LayoutResult = useMemo(() => {
    if (pages.length === 0) {
      const dims = getA4Dimensions(settings.orientation);
      return {
        blocks: [],
        effectiveScale: 1,
        pageWidthPt: dims.pageWidthPt,
        pageHeightPt: dims.pageHeightPt,
        warning: null,
        hasOverlap: false,
        clippedCount: 0,
        spaceSavedPt: 0,
        strategySummary: '',
      };
    }
    const base = computeSmartLayout(pages, settings);
    const hasOverlap = detectBlockOverlaps(blocks);
    const clippedCount = countClippedBlocks(
      blocks,
      base.pageWidthPt,
      base.pageHeightPt,
    );
    const avgScale =
      blocks.length > 0
        ? blocks.reduce((s, b) => s + b.scale, 0) / blocks.length
        : base.effectiveScale;

    let warning = base.warning;
    if (hasOverlap) {
      warning = {
        severity: 'error',
        message: 'Bazı fatura bölümleri birbiriyle çakışıyor.',
        suggestion:
          'Otomatik Birleştir butonuna tıklayarak çakışmasız yerleşimi geri yükleyebilirsiniz.',
      };
    } else if (clippedCount > 0) {
      warning = {
        severity: 'warning',
        message: `${clippedCount} bölüm A4 sayfa sınırının dışına taşıyor.`,
        suggestion:
          'Kenar boşluklarını daraltın veya "Otomatik Birleştir" ile yeniden hizalayın.',
      };
    }

    return {
      ...base,
      blocks,
      effectiveScale: avgScale,
      warning,
      hasOverlap,
      clippedCount,
    };
  }, [pages, settings, blocks]);

  const pushHistory = useCallback(
    (prevBlocks: PlacedBlock[], prevSettings: LayoutSettings) => {
      setHistoryPast((prev) => [
        ...prev.slice(-29),
        {
          blocks: prevBlocks.map((b) => ({ ...b })),
          settings: { ...prevSettings },
        },
      ]);
      setHistoryFuture([]);
    },
    [],
  );

  const applyNewSettings = useCallback(
    (nextSettings: LayoutSettings, recordHistory = true) => {
      if (pages.length === 0) return;
      if (recordHistory) {
        pushHistory(blocks, settings);
      }
      const computed = computeSmartLayout(pages, nextSettings);
      setSettings(nextSettings);
      setBlocks(computed.blocks);
      setExportError(null);
    },
    [pages, blocks, settings, pushHistory],
  );

  const loadFiles = useCallback(
    async (files: File[], append = false) => {
      setIsLoading(true);
      setUploadError(null);
      setExportError(null);
      setAiSummary(null);
      setAiError(null);

      try {
        const parsed = await parseSourceFiles(files);
        let mergedDocs = parsed.documents;
        let mergedPages = parsed.pages;

        if (append && documents.length > 0) {
          const offset = pages.length;
          const reindexedPages = parsed.pages.map((p, idx) => ({
            ...p,
            pageIndex: offset + idx,
            bands: p.bands.map((b, bIdx) => ({
              ...b,
              id: `p${offset + idx}-b${bIdx}`,
              sourcePageIndex: offset + idx,
            })),
          }));
          mergedDocs = [...documents, ...parsed.documents];
          mergedPages = [...pages, ...reindexedPages];
        } else {
          setOutputFilename(deriveOutputFilename(files[0].name));
        }

        const initialSettings: LayoutSettings = { ...DEFAULT_SETTINGS };
        const computed = computeSmartLayout(mergedPages, initialSettings);

        setDocuments(mergedDocs);
        setPages(mergedPages);
        setSettings(initialSettings);
        setBlocks(computed.blocks);
        setHistoryPast([]);
        setHistoryFuture([]);
        setSelectedBlockId(null);
        setWorkspaceView('editor');
        setMobileTab('canvas');
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Dosya okunurken beklenmeyen bir hata oluştu.';
        setUploadError(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [documents, pages],
  );

  const handleLoadSampleAmazon = useCallback(async () => {
    setIsLoading(true);
    setUploadError(null);
    try {
      const res = await fetch('./assets/sample-e-arsiv-fatura.pdf');
      if (!res.ok) {
        throw new Error('Örnek e-Arşiv faturası yüklenemedi.');
      }
      const blob = await res.blob();
      const sampleFile = new File([blob], 'ornek-e-arsiv-fatura.pdf', {
        type: 'application/pdf',
      });
      await loadFiles([sampleFile], false);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : 'Örnek dosya yüklenemedi.',
      );
      setIsLoading(false);
    }
  }, [loadFiles]);

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryFuture((f) => [
      { blocks: blocks.map((b) => ({ ...b })), settings: { ...settings } },
      ...f.slice(0, 29),
    ]);
    setHistoryPast((p) => p.slice(0, -1));
    setBlocks(previous.blocks);
    setSettings(previous.settings);
  }, [historyPast, blocks, settings]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryPast((p) => [
      ...p.slice(-29),
      { blocks: blocks.map((b) => ({ ...b })), settings: { ...settings } },
    ]);
    setHistoryFuture((f) => f.slice(1));
    setBlocks(next.blocks);
    setSettings(next.settings);
  }, [historyFuture, blocks, settings]);

  // Keyboard shortcuts (Ctrl+Z, Ctrl+Y, arrow nudging)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pages.length === 0) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (selectedBlockId && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        pushHistory(blocks, settings);
        setBlocks((prev) =>
          prev.map((b) =>
            b.id === selectedBlockId
              ? { ...b, xPt: Math.max(0, b.xPt + dx), yTopPt: Math.max(0, b.yTopPt + dy) }
              : b,
          ),
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pages.length, selectedBlockId, blocks, settings, handleUndo, handleRedo, pushHistory]);

  const handleAutoMerge = useCallback(() => {
    const next: LayoutSettings = {
      ...settings,
      mode: 'auto',
      globalScale: 1.0,
      compactGaps: true,
      proportionalShrink: true,
    };
    applyNewSettings(next, true);
  }, [settings, applyNewSettings]);

  const handleChangeMode = (mode: MergeMode) => {
    const next: LayoutSettings = {
      ...settings,
      mode,
      compactGaps: mode === 'optimize_gaps' ? true : settings.compactGaps,
    };
    applyNewSettings(next, true);
  };

  const handleChangeOrientation = (orientation: Orientation) => {
    applyNewSettings({ ...settings, orientation }, true);
  };

  const handleChangeMarginMm = (marginMm: number) => {
    applyNewSettings({ ...settings, marginMm }, true);
  };

  const handleChangeGlobalScale = (globalScale: number) => {
    applyNewSettings({ ...settings, globalScale }, true);
  };

  const handleToggleCompactGaps = (compactGaps: boolean) => {
    applyNewSettings({ ...settings, compactGaps }, true);
  };

  const handleToggleProportionalShrink = (proportionalShrink: boolean) => {
    applyNewSettings({ ...settings, proportionalShrink }, true);
  };

  const handlePreviewUpdateBlock = useCallback(
    (id: string, patch: Partial<PlacedBlock>) => {
      setBlocks((prev) =>
        prev.map((b) => (b.id === id ? { ...b, ...patch } : b)),
      );
    },
    [],
  );

  const handleCommitBlockChange = useCallback(
    (beforeBlocks: PlacedBlock[], afterBlocks: PlacedBlock[]) => {
      const changed = beforeBlocks.some((b, i) => {
        const a = afterBlocks[i];
        return (
          !a ||
          Math.abs(b.xPt - a.xPt) > 0.05 ||
          Math.abs(b.yTopPt - a.yTopPt) > 0.05 ||
          Math.abs(b.scale - a.scale) > 0.001
        );
      });
      if (!changed) return;
      pushHistory(beforeBlocks, settings);
      setBlocks(afterBlocks);
    },
    [pushHistory, settings],
  );

  const handleUpdateSelectedBlock = (patch: Partial<PlacedBlock>) => {
    if (!selectedBlockId) return;
    pushHistory(blocks, settings);
    setBlocks((prev) =>
      prev.map((b) => (b.id === selectedBlockId ? { ...b, ...patch } : b)),
    );
  };

  const handleResetSelectedBlock = () => {
    if (!selectedBlockId) return;
    const recomputed = computeSmartLayout(pages, settings);
    const orig = recomputed.blocks.find((b) => b.id === selectedBlockId);
    if (!orig) return;
    pushHistory(blocks, settings);
    setBlocks((prev) =>
      prev.map((b) => (b.id === selectedBlockId ? { ...orig } : b)),
    );
  };

  const handleSelectPageBlocks = (pageIdx: number) => {
    const match = blocks.find((b) => b.sourcePageIndex === pageIdx);
    if (match) {
      setSelectedBlockId(match.id);
    }
    if (window.innerWidth < 1024) {
      setMobileTab('canvas');
    }
  };

  const handleDownloadPdf = async () => {
    if (pages.length === 0) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const pdfBytes = await exportSinglePagePdf(
        documents,
        pages,
        blocks,
        autoLayoutMeta.pageWidthPt,
        autoLayoutMeta.pageHeightPt,
      );
      const safeName = outputFilename.trim().endsWith('.pdf')
        ? outputFilename.trim()
        : `${outputFilename.trim() || 'fatura-tek-sayfa-a4'}.pdf`;

      const blob = new Blob([new Uint8Array(pdfBytes)], {
        type: 'application/pdf',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error
          ? err.message
          : 'PDF oluşturulurken bir hata meydana geldi.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    if (pages.length === 0) return;
    const canvas = renderCompositePrintCanvas(
      pages,
      blocks,
      autoLayoutMeta.pageWidthPt,
      autoLayoutMeta.pageHeightPt,
      2.8,
    );
    const url = canvas.toDataURL('image/png');
    setPrintDataUrl(url);
    // Allow React to flush image into hidden print-only sheet before browser print dialog
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const handleRunAiLabeling = async () => {
    if (pages.length === 0) return;
    setIsAiAnalyzing(true);
    setAiError(null);
    try {
      const pageImages = pages.slice(0, 4).map((p) => {
        const previewCanvas = document.createElement('canvas');
        const targetW = Math.min(900, p.canvas.width);
        const targetH = Math.round((p.canvas.height / p.canvas.width) * targetW);
        previewCanvas.width = targetW;
        previewCanvas.height = targetH;
        const ctx = previewCanvas.getContext('2d');
        ctx?.drawImage(p.canvas, 0, 0, targetW, targetH);
        return {
          pageIndex: p.pageIndex,
          base64Png: previewCanvas.toDataURL('image/png'),
        };
      });

      const res = await fetch('/api/analyze-layout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageImages,
          blocks: blocks.map((b) => ({
            id: b.id,
            sourcePageIndex: b.sourcePageIndex,
            currentLabel: b.label,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Yapay zekâ yanıtı alınamadı.');
      }

      if (typeof data.summary === 'string') {
        setAiSummary(data.summary);
      }

      if (Array.isArray(data.annotations)) {
        const map = new Map<string, string>();
        for (const item of data.annotations) {
          if (item?.blockId && item?.semanticLabel) {
            map.set(item.blockId, item.semanticLabel);
          }
        }
        if (map.size > 0) {
          setBlocks((prev) =>
            prev.map((b) => ({
              ...b,
              label: map.get(b.id) ?? b.label,
            })),
          );
        }
      }
    } catch (err: unknown) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Yapay zekâ alan analizi başarısız oldu.',
      );
    } finally {
      setIsAiAnalyzing(false);
    }
  };

  const handleResetDocument = () => {
    setDocuments([]);
    setPages([]);
    setBlocks([]);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedBlockId(null);
    setUploadError(null);
    setExportError(null);
    setAiSummary(null);
    setAiError(null);
    setPrintDataUrl(null);
  };

  const hasDocument = pages.length > 0;
  const selectedBlock = blocks.find((b) => b.id === selectedBlockId) ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0F17] text-[#E6EAF2] relative overflow-x-hidden">
      {/* Ambient studio background glows */}
      <div className="no-print pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -top-40 -left-32 h-[420px] w-[420px] rounded-full bg-blue-500/[0.08] blur-[140px]" />
        <div className="absolute -bottom-44 -right-32 h-[420px] w-[420px] rounded-full bg-indigo-500/[0.07] blur-[140px]" />
      </div>

      {/* Dynamic A4 print orientation rule */}
      <style>{`@media print { @page { size: A4 ${settings.orientation}; margin: 0; } }`}</style>

      <Header
        hasDocument={hasDocument}
        canUndo={historyPast.length > 0}
        canRedo={historyFuture.length > 0}
        isExporting={isExporting}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onResetDocument={handleResetDocument}
        onPrint={handlePrint}
        onDownloadPdf={handleDownloadPdf}
      />

      {!hasDocument ? (
        <div className="no-print flex-1 relative z-10">
          <UploadScreen
            isLoading={isLoading}
            error={uploadError}
            onFilesSelected={(files) => loadFiles(files, false)}
            onLoadSampleAmazon={handleLoadSampleAmazon}
          />
        </div>
      ) : (
        <div className="no-print relative z-10 flex-1 flex flex-col lg:grid lg:grid-cols-[240px_1fr_320px] lg:h-[calc(100vh-3.5rem)] lg:overflow-hidden">
          {/* Mobile View Tabs */}
          <div className="lg:hidden sticky top-14 z-20 flex items-center gap-1 border-b border-white/[0.08] bg-[#0F1624]/90 backdrop-blur-xl px-3 py-2">
            <button
              type="button"
              onClick={() => setMobileTab('pages')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium cursor-pointer ${
                mobileTab === 'pages'
                  ? 'bg-blue-500/20 border border-blue-400/45 text-white'
                  : 'bg-white/[0.04] border border-white/[0.08] text-slate-300'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Sayfalar ({pages.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('canvas')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium cursor-pointer ${
                mobileTab === 'canvas'
                  ? 'bg-blue-500/20 border border-blue-400/45 text-white'
                  : 'bg-white/[0.04] border border-white/[0.08] text-slate-300'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>A4 Önizleme</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('tools')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium cursor-pointer ${
                mobileTab === 'tools'
                  ? 'bg-blue-500/20 border border-blue-400/45 text-white'
                  : 'bg-white/[0.04] border border-white/[0.08] text-slate-300'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Araçlar</span>
            </button>
          </div>

          {/* Left: Thumbnails */}
          <div className={mobileTab === 'pages' ? 'block' : 'hidden lg:block lg:h-full lg:overflow-hidden'}>
            <ThumbnailSidebar
              documents={documents}
              pages={pages}
              placedBlocks={blocks}
              selectedBlockId={selectedBlockId}
              hoveredPageIndex={hoveredPageIndex}
              onHoverPage={setHoveredPageIndex}
              onSelectPageBlocks={handleSelectPageBlocks}
              onAddFiles={(files) => loadFiles(files, true)}
            />
          </div>

          {/* Center: Workspace Toolbar + A4 Paper Preview */}
          <main
            className={`flex-col bg-[#080C14]/80 lg:h-full lg:overflow-hidden ${
              mobileTab === 'canvas' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {/* Workspace Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0F1624]/80 backdrop-blur-xl px-4 py-2.5">
              <div className="flex items-center gap-1 rounded-xl bg-white/[0.04] border border-white/[0.06] p-1">
                <button
                  type="button"
                  onClick={() => setWorkspaceView('editor')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    workspaceView === 'editor'
                      ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Düzenlenmiş Tek A4
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceView('compare')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    workspaceView === 'compare'
                      ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  <span>Karşılaştır</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceView('originals')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    workspaceView === 'originals'
                      ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Orijinal Sayfalar
                </button>
              </div>

              {workspaceView === 'editor' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGuides((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      showGuides
                        ? 'border-blue-400/45 bg-blue-500/15 text-blue-200'
                        : 'border-white/[0.1] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    {showGuides ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                    <span>Bölüm Sınırları</span>
                  </button>

                  <div className="flex items-center rounded-lg border border-white/[0.1] bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))
                      }
                      title="Uzaklaştır"
                      className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoom(1.0)}
                      title="Varsayılan görünüm"
                      className="px-2 text-xs font-mono text-slate-200 tabular-nums border-x border-white/[0.08] cursor-pointer"
                    >
                      %{Math.round(zoom * 100)}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))
                      }
                      title="Yakınlaştır"
                      className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Quiet Unboxed Status Line + Warnings */}
            <div className="border-b border-white/[0.06] bg-[#0B0F17]/60 px-4 py-2 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <div>
                <span className="text-slate-300">
                  A4 {settings.orientation === 'portrait' ? 'Dikey (210 × 297 mm)' : 'Yatay (297 × 210 mm)'}
                </span>
                <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                <span>Ölçek: %{Math.round(autoLayoutMeta.effectiveScale * 100)}</span>
                {pages.length > 1 && (
                  <>
                    <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                    <span className="text-blue-300">
                      {blocks.filter((b) => b.movedFromOverflow && b.visible).length} taşan bölüm 1. sayfaya yerleştirildi
                    </span>
                  </>
                )}
              </div>
              <span className="text-slate-500 hidden sm:inline">
                Bölümleri sürükleyerek taşıyabilir, köşeden boyutlandırabilirsiniz
              </span>
            </div>

            {autoLayoutMeta.warning && (
              <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-amber-500/15 backdrop-blur-md px-4 py-2.5 text-xs text-amber-200">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
                  <div>
                    <p className="font-semibold text-white">{autoLayoutMeta.warning.message}</p>
                    {autoLayoutMeta.warning.suggestion && (
                      <p className="mt-0.5 text-amber-200/90">
                        {autoLayoutMeta.warning.suggestion}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {autoLayoutMeta.warning.suggestedOrientation && (
                    <button
                      type="button"
                      onClick={() =>
                        handleChangeOrientation(
                          autoLayoutMeta.warning!.suggestedOrientation!,
                        )
                      }
                      className="rounded-lg border border-amber-400/40 bg-white/[0.08] px-3 py-1.5 font-semibold text-amber-100 hover:bg-white/[0.14] cursor-pointer"
                    >
                      Yatay A4 Dene
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAutoMerge}
                    className="rounded-lg bg-amber-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
                  >
                    Otomatik Düzenle
                  </button>
                </div>
              </div>
            )}

            {exportError && (
              <div className="mx-4 mt-3 rounded-xl border border-red-400/35 bg-red-500/15 backdrop-blur-md px-4 py-2.5 text-xs text-red-200">
                {exportError}
              </div>
            )}

            <div className="flex-1 overflow-auto">
              {workspaceView === 'editor' ? (
                <A4CanvasEditor
                  pages={pages}
                  blocks={blocks}
                  pageWidthPt={autoLayoutMeta.pageWidthPt}
                  pageHeightPt={autoLayoutMeta.pageHeightPt}
                  marginPt={mmToPt(settings.marginMm)}
                  zoom={zoom}
                  showGuides={showGuides}
                  selectedBlockId={selectedBlockId}
                  hoveredPageIndex={hoveredPageIndex}
                  onSelectBlock={setSelectedBlockId}
                  onPreviewUpdateBlock={handlePreviewUpdateBlock}
                  onCommitBlockChange={handleCommitBlockChange}
                />
              ) : (
                <ComparisonView
                  mode={workspaceView}
                  pages={pages}
                  blocks={blocks}
                  pageWidthPt={autoLayoutMeta.pageWidthPt}
                  pageHeightPt={autoLayoutMeta.pageHeightPt}
                />
              )}
            </div>
          </main>

          {/* Right: Tools Panel */}
          <div className={mobileTab === 'tools' ? 'block' : 'hidden lg:block lg:h-full lg:overflow-hidden'}>
            <ToolsSidebar
              settings={settings}
              layoutResult={autoLayoutMeta}
              selectedBlock={selectedBlock}
              outputFilename={outputFilename}
              isExporting={isExporting}
              isAiAnalyzing={isAiAnalyzing}
              aiSummary={aiSummary}
              aiError={aiError}
              onAutoMerge={handleAutoMerge}
              onChangeMode={handleChangeMode}
              onChangeOrientation={handleChangeOrientation}
              onChangeMarginMm={handleChangeMarginMm}
              onChangeGlobalScale={handleChangeGlobalScale}
              onToggleCompactGaps={handleToggleCompactGaps}
              onToggleProportionalShrink={handleToggleProportionalShrink}
              onUpdateSelectedBlock={handleUpdateSelectedBlock}
              onResetSelectedBlock={handleResetSelectedBlock}
              onRunAiLabeling={handleRunAiLabeling}
              onChangeFilename={setOutputFilename}
              onDownloadPdf={handleDownloadPdf}
              onPrint={handlePrint}
            />
          </div>
        </div>
      )}

      {/* High-DPI Print-Only A4 Sheet */}
      {printDataUrl && (
        <div className="print-only-sheet">
          <img
            src={printDataUrl}
            alt="Yazdırılacak tek sayfa A4 fatura"
            className="w-full h-full object-contain block"
          />
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

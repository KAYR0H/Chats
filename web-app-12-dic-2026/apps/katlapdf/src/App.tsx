/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { BookOpenCheck, Download, Home, Printer, Upload } from 'lucide-react';
import { ControlSidebar } from './components/ControlSidebar';
import { DropzoneHero } from './components/DropzoneHero';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrintModal, PrintPreferences } from './components/PrintModal';
import { SheetPreviewGrid } from './components/SheetPreviewGrid';
import {
  BookletSettings,
  PrintBatchPart,
  PrintOrderOptions,
  buildBookletPdf,
  computeBookletPlan,
  generateSamplePdfBytes,
  parsePageRange,
} from './lib/booklet';
import {
  inspectPdfProxy,
  loadPdfDocumentProxy,
  renderPageThumbnail,
} from './lib/pdfThumbnails';

interface LoadedPdfState {
  fileName: string;
  fileSizeBytes: number;
  bytes: Uint8Array;
  totalPages: number;
}

const DEFAULT_SETTINGS: BookletSettings = {
  outerMarginMm: 0,
  gutterMm: 0,
  showFoldMarks: false,
  scalePercent: 100,
  position: 'center',
};

const PRINT_PREFS_STORAGE_KEY = 'katlapdf_print_prefs_v1';

const DEFAULT_PRINT_PREFS: PrintPreferences = {
  mode: 'duplex-manual',
  reverseFront: false,
  reverseBack: false,
  reverseAll: false,
};

function loadSavedPrintPrefs(): PrintPreferences {
  try {
    const raw = localStorage.getItem(PRINT_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PRINT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PrintPreferences>;
    return {
      mode: parsed.mode === 'all' ? 'all' : 'duplex-manual',
      reverseFront: Boolean(parsed.reverseFront),
      reverseBack: Boolean(parsed.reverseBack),
      reverseAll: Boolean(parsed.reverseAll),
    };
  } catch {
    return DEFAULT_PRINT_PREFS;
  }
}

export default function App() {
  const [pdfDoc, setPdfDoc] = useState<LoadedPdfState | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [rangeMode, setRangeMode] = useState<'all' | 'custom'>('all');
  const [rangeInput, setRangeInput] = useState('');
  const [settings, setSettings] = useState<BookletSettings>(DEFAULT_SETTINGS);

  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [renderedCount, setRenderedCount] = useState(0);

  const [isExporting, setIsExporting] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printPrefs, setPrintPrefs] = useState<PrintPreferences>(loadSavedPrintPrefs);
  const [printBusyAction, setPrintBusyAction] = useState<{
    part: PrintBatchPart;
    action: 'print' | 'share' | 'download';
  } | null>(null);
  const [printModalFeedback, setPrintModalFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [printSheetUrls, setPrintSheetUrls] = useState<string[]>([]);
  const [exportProgress, setExportProgress] = useState<{
    completed: number;
    total: number;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [isGlobalDragging, setIsGlobalDragging] = useState(false);
  const globalFileInputRef = useRef<HTMLInputElement>(null);
  const printContainerRef = useRef<HTMLDivElement>(null);
  const activeProxyRef = useRef<PDFDocumentProxy | null>(null);
  const renderRunIdRef = useRef(0);

  const cleanupProxy = useCallback(() => {
    renderRunIdRef.current += 1;
    if (activeProxyRef.current) {
      activeProxyRef.current.cleanup().catch(() => {});
      activeProxyRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupProxy();
    };
  }, [cleanupProxy]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintSheetUrls([]);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const loadBytesIntoStudio = useCallback(
    async (bytes: Uint8Array, fileName: string, fileSizeBytes: number) => {
      setIsLoadingFile(true);
      setLoadError(null);
      setStatusMessage(null);
      cleanupProxy();

      try {
        const proxy = await loadPdfDocumentProxy(bytes);
        const info = await inspectPdfProxy(proxy);

        activeProxyRef.current = proxy;
        setPdfDoc({
          fileName,
          fileSizeBytes,
          bytes,
          totalPages: info.numPages,
        });
        setRangeMode('all');
        setRangeInput(`1-${info.numPages}`);
        setThumbnails({});
        setRenderedCount(0);

        const currentRunId = ++renderRunIdRef.current;

        // Progressive client-side thumbnail rendering without blocking UI
        (async () => {
          for (let pageNum = 1; pageNum <= info.numPages; pageNum++) {
            if (renderRunIdRef.current !== currentRunId) return;
            try {
              const thumbUrl = await renderPageThumbnail(proxy, pageNum, 420);
              if (renderRunIdRef.current !== currentRunId) return;
              setThumbnails((prev) => ({ ...prev, [pageNum]: thumbUrl }));
              setRenderedCount(pageNum);
            } catch {
              if (renderRunIdRef.current !== currentRunId) return;
              setRenderedCount(pageNum);
            }
          }
        })();
      } catch (err) {
        const message =
          err instanceof Error && /password/i.test(err.message)
            ? 'Bu PDF dosyası şifre korumalı olduğu için açılamadı. Lütfen şifresiz bir PDF yükleyin.'
            : 'PDF dosyası okunamadı. Dosyanın geçerli ve bozulmamış bir PDF olduğundan emin olun.';
        setLoadError(message);
      } finally {
        setIsLoadingFile(false);
      }
    },
    [cleanupProxy]
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      const isPdf =
        file.type === 'application/pdf' ||
        file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        setLoadError('Lütfen yalnızca .pdf uzantılı bir dosya seçin.');
        return;
      }

      try {
        const arrayBuffer = await file.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        await loadBytesIntoStudio(bytes, file.name, file.size);
      } catch {
        setLoadError('Dosya tarayıcıda okunurken beklenmeyen bir hata oluştu.');
      }
    },
    [loadBytesIntoStudio]
  );

  const handleGenerateSample = useCallback(async () => {
    setIsLoadingFile(true);
    setLoadError(null);
    try {
      const bytes = await generateSamplePdfBytes(10);
      await loadBytesIntoStudio(bytes, 'ornek_dokuman_10_sayfa.pdf', bytes.byteLength);
    } catch {
      setLoadError('Örnek PDF oluşturulurken bir hata oluştu.');
      setIsLoadingFile(false);
    }
  }, [loadBytesIntoStudio]);

  const parsedRange = useMemo(() => {
    if (!pdfDoc) {
      return { pages: [], error: null };
    }
    if (rangeMode === 'all') {
      return parsePageRange('', pdfDoc.totalPages);
    }
    return parsePageRange(rangeInput, pdfDoc.totalPages);
  }, [pdfDoc, rangeMode, rangeInput]);

  const plan = useMemo(
    () => computeBookletPlan(parsedRange.pages),
    [parsedRange.pages]
  );

  const handleExportPdf = useCallback(async () => {
    if (!pdfDoc || parsedRange.error || plan.selectedCount === 0) return;

    setIsExporting(true);
    setStatusMessage(null);
    setExportProgress({ completed: 0, total: plan.sheetCount * 2 });

    try {
      const outputBytes = await buildBookletPdf(
        pdfDoc.bytes,
        plan,
        settings,
        (completed, total) => setExportProgress({ completed, total })
      );

      const blob = new Blob([outputBytes.slice().buffer], {
        type: 'application/pdf',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const baseName = pdfDoc.fileName.replace(/\.pdf$/i, '');
      link.href = url;
      link.download = `${baseName}_kitapcik.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      setStatusMessage({
        type: 'success',
        text: `${baseName}_kitapcik.pdf (${plan.sheetCount} A4 yaprak) indirildi.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error && /encrypt/i.test(err.message)
          ? 'Şifreli PDF dosyaları yeniden düzenlenemez.'
          : 'Kitapçık PDF oluşturulurken bir hata oluştu.';
      setStatusMessage({ type: 'error', text: msg });
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  }, [pdfDoc, parsedRange.error, plan, settings]);

  const handlePrintPrefsChange = useCallback((next: PrintPreferences) => {
    setPrintPrefs(next);
    try {
      localStorage.setItem(PRINT_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / privacy mode restrictions
    }
  }, []);

  const getOrderOptionsForPart = useCallback(
    (part: PrintBatchPart): PrintOrderOptions => ({
      part,
      reverseFront: printPrefs.reverseFront,
      reverseBack: printPrefs.reverseBack,
      reverseAll: printPrefs.reverseAll,
    }),
    [printPrefs]
  );

  const buildPartFilename = useCallback(
    (baseName: string, part: PrintBatchPart): string => {
      if (part === 'front') {
        return `${baseName}_on_yuzler${printPrefs.reverseFront ? '_ters' : ''}.pdf`;
      }
      if (part === 'back') {
        return `${baseName}_arka_yuzler${printPrefs.reverseBack ? '_ters' : ''}.pdf`;
      }
      return `${baseName}_kitapcik${printPrefs.reverseAll ? '_ters' : ''}.pdf`;
    },
    [printPrefs]
  );

  const triggerBlobDownload = useCallback((bytes: Uint8Array, fileName: string) => {
    const blob = new Blob([bytes.slice().buffer], {
      type: 'application/pdf',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, []);

  const handleOpenPrintModal = useCallback(() => {
    if (!pdfDoc || parsedRange.error || plan.selectedCount === 0) return;
    setPrintModalFeedback(null);
    setIsPrintModalOpen(true);
  }, [pdfDoc, parsedRange.error, plan.selectedCount]);

  const handlePrintPart = useCallback(
    async (part: PrintBatchPart) => {
      if (!pdfDoc || parsedRange.error || plan.selectedCount === 0) return;

      setIsPrinting(true);
      setPrintBusyAction({ part, action: 'print' });
      setPrintModalFeedback(null);
      setStatusMessage(null);
      let printProxy: PDFDocumentProxy | null = null;

      try {
        const orderOptions = getOrderOptionsForPart(part);
        const outputBytes = await buildBookletPdf(
          pdfDoc.bytes,
          plan,
          settings,
          undefined,
          orderOptions
        );
        printProxy = await loadPdfDocumentProxy(outputBytes);

        const renderedPages: string[] = [];
        for (let i = 1; i <= printProxy.numPages; i++) {
          const imgUrl = await renderPageThumbnail(printProxy, i, 2000, 0.94);
          renderedPages.push(imgUrl);
        }

        setPrintSheetUrls(renderedPages);

        // Wait for React render + image decode before opening native print spooler
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );

        if (printContainerRef.current) {
          const imgs = Array.from(printContainerRef.current.querySelectorAll('img'));
          await Promise.all(
            imgs.map((img) =>
              typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve()
            )
          );
        }

        window.print();
      } catch {
        setPrintModalFeedback({
          type: 'error',
          text: 'Yazdırma önizlemesi hazırlanırken bir hata oluştu.',
        });
        setPrintSheetUrls([]);
      } finally {
        if (printProxy) {
          printProxy.cleanup().catch(() => {});
        }
        setIsPrinting(false);
        setPrintBusyAction(null);
      }
    },
    [pdfDoc, parsedRange.error, plan, settings, getOrderOptionsForPart]
  );

  const handleDownloadPart = useCallback(
    async (part: PrintBatchPart) => {
      if (!pdfDoc || parsedRange.error || plan.selectedCount === 0) return;

      setPrintBusyAction({ part, action: 'download' });
      setPrintModalFeedback(null);

      try {
        const orderOptions = getOrderOptionsForPart(part);
        const outputBytes = await buildBookletPdf(
          pdfDoc.bytes,
          plan,
          settings,
          undefined,
          orderOptions
        );
        const baseName = pdfDoc.fileName.replace(/\.pdf$/i, '');
        const fileName = buildPartFilename(baseName, part);
        triggerBlobDownload(outputBytes, fileName);

        setPrintModalFeedback({
          type: 'success',
          text: `${fileName} indirildi.`,
        });
      } catch {
        setPrintModalFeedback({
          type: 'error',
          text: 'PDF dosyası hazırlanırken bir hata oluştu.',
        });
      } finally {
        setPrintBusyAction(null);
      }
    },
    [
      pdfDoc,
      parsedRange.error,
      plan,
      settings,
      getOrderOptionsForPart,
      buildPartFilename,
      triggerBlobDownload,
    ]
  );

  const handleSharePart = useCallback(
    async (part: PrintBatchPart) => {
      if (!pdfDoc || parsedRange.error || plan.selectedCount === 0) return;

      setPrintBusyAction({ part, action: 'share' });
      setPrintModalFeedback(null);

      try {
        const orderOptions = getOrderOptionsForPart(part);
        const outputBytes = await buildBookletPdf(
          pdfDoc.bytes,
          plan,
          settings,
          undefined,
          orderOptions
        );
        const baseName = pdfDoc.fileName.replace(/\.pdf$/i, '');
        const fileName = buildPartFilename(baseName, part);
        const pdfFile = new File([outputBytes.slice().buffer], fileName, {
          type: 'application/pdf',
        });

        const canNativeShare =
          typeof navigator !== 'undefined' &&
          typeof navigator.share === 'function' &&
          (!navigator.canShare || navigator.canShare({ files: [pdfFile] }));

        if (canNativeShare) {
          await navigator.share({
            files: [pdfFile],
            title: fileName,
            text: 'Katla PDF A4 Yatay Kitapçık',
          });
          setPrintModalFeedback({
            type: 'success',
            text: `${fileName} yazdırma uygulamasına aktarıldı.`,
          });
        } else {
          triggerBlobDownload(outputBytes, fileName);
          setPrintModalFeedback({
            type: 'info',
            text: `Tarayıcınız doğrudan PDF paylaşımını desteklemiyor; ${fileName} cihazınıza indirildi.`,
          });
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
        // Fallback to download if Web Share API is blocked in an embedded preview
        try {
          const orderOptions = getOrderOptionsForPart(part);
          const outputBytes = await buildBookletPdf(
            pdfDoc.bytes,
            plan,
            settings,
            undefined,
            orderOptions
          );
          const baseName = pdfDoc.fileName.replace(/\.pdf$/i, '');
          const fileName = buildPartFilename(baseName, part);
          triggerBlobDownload(outputBytes, fileName);
          setPrintModalFeedback({
            type: 'info',
            text: `Doğrudan paylaşım açılamadığı için ${fileName} cihazınıza indirildi.`,
          });
        } catch {
          setPrintModalFeedback({
            type: 'error',
            text: 'Paylaşım için PDF hazırlanırken bir hata oluştu.',
          });
        }
      } finally {
        setPrintBusyAction(null);
      }
    },
    [
      pdfDoc,
      parsedRange.error,
      plan,
      settings,
      getOrderOptionsForPart,
      buildPartFilename,
      triggerBlobDownload,
    ]
  );

  // Global drag-and-drop handler when a PDF is already loaded
  const handleAppDragOver = (e: React.DragEvent) => {
    if (!pdfDoc) return;
    e.preventDefault();
    if (!isGlobalDragging) setIsGlobalDragging(true);
  };

  const handleAppDragLeave = (e: React.DragEvent) => {
    if (!pdfDoc) return;
    if (e.currentTarget === e.target) {
      setIsGlobalDragging(false);
    }
  };

  const handleAppDrop = (e: React.DragEvent) => {
    if (!pdfDoc) return;
    e.preventDefault();
    setIsGlobalDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileSelected(file);
    }
  };

  const actionsDisabled =
    isExporting || isPrinting || Boolean(parsedRange.error) || plan.selectedCount === 0;

  return (
    <>
      <div
        onDragOver={handleAppDragOver}
        onDragLeave={handleAppDragLeave}
        onDrop={handleAppDrop}
        className="relative min-h-screen overflow-x-clip bg-[#0B0F17] text-[#E6EAF2] print:hidden"
      >
        {/* Subtle ambient background depth */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden"
        >
          <div className="absolute -top-40 left-1/4 h-[460px] w-[460px] rounded-full bg-[#3B82F6]/[0.07] blur-[140px]" />
          <div className="absolute right-1/5 bottom-0 h-[380px] w-[380px] rounded-full bg-[#6366F1]/[0.05] blur-[140px]" />
        </div>

        {/* Hidden file picker for header / sidebar trigger */}
        <input
          ref={globalFileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileSelected(file);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-[#0B0F17]/85 backdrop-blur-xl">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5">
            {/* Brand wordmark + Studio Home */}
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="/"
                title="Baskı Stüdyosu Ana Sayfa"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.1] transition-colors shrink-0"
              >
                <Home className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={() => {
                  cleanupProxy();
                  setPdfDoc(null);
                  setThumbnails({});
                  setPrintSheetUrls([]);
                  setLoadError(null);
                  setStatusMessage(null);
                }}
                className="flex items-center gap-2 text-left font-display text-lg font-bold tracking-tight text-[#F1F5FB] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8] rounded-lg"
              >
                <BookOpenCheck className="h-5 w-5 text-[#8AB4F8]" />
                <span>Katla PDF</span>
              </button>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {pdfDoc ? (
                <>
                  <button
                    type="button"
                    disabled={actionsDisabled}
                    onClick={handleOpenPrintModal}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-[#E6EAF2] transition-colors hover:bg-white/[0.1] disabled:opacity-45 whitespace-nowrap shrink-0 sm:px-4"
                  >
                    <Printer className="h-3.5 w-3.5 text-[#8AB4F8]" />
                    <span>{isPrinting ? 'Hazırlanıyor...' : 'Yazdır'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={actionsDisabled}
                    onClick={handleExportPdf}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#8AB4F8] px-3.5 py-2 text-xs font-semibold text-[#061326] transition-colors hover:bg-[#AECBFA] disabled:opacity-45 whitespace-nowrap shrink-0 sm:px-5"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden min-[410px]:inline">Kitapçık PDF İndir</span>
                    <span className="min-[410px]:hidden">PDF İndir</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={isLoadingFile}
                  onClick={() => globalFileInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-[#8AB4F8] px-5 py-2 text-xs font-semibold text-[#061326] transition-colors hover:bg-[#AECBFA] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  PDF Yükle
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="relative z-10">
          {!pdfDoc ? (
            <DropzoneHero
              onFileSelected={handleFileSelected}
              onGenerateSample={handleGenerateSample}
              isLoading={isLoadingFile}
              error={loadError}
            />
          ) : (
            <div className="mx-auto max-w-[1440px] px-3.5 py-4 sm:px-6 sm:py-6 lg:py-8">
              {(loadError || statusMessage) && (
                <div
                  role={statusMessage?.type === 'error' || loadError ? 'alert' : 'status'}
                  className={`mb-4 flex items-center justify-between gap-4 rounded-2xl border px-4 py-2.5 text-sm ${
                    loadError || statusMessage?.type === 'error'
                      ? 'border-red-400/25 bg-red-500/10 text-red-200'
                      : 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
                  }`}
                >
                  <span>{loadError ?? statusMessage?.text}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setLoadError(null);
                      setStatusMessage(null);
                    }}
                    className="text-xs font-medium underline underline-offset-2 opacity-80 hover:opacity-100 whitespace-nowrap"
                  >
                    Kapat
                  </button>
                </div>
              )}

              <div className="flex w-full min-w-0 flex-col items-start gap-4 sm:gap-6 lg:flex-row">
                <ControlSidebar
                  fileName={pdfDoc.fileName}
                  fileSizeBytes={pdfDoc.fileSizeBytes}
                  totalSourcePages={pdfDoc.totalPages}
                  rangeMode={rangeMode}
                  onRangeModeChange={(mode) => {
                    setRangeMode(mode);
                    if (mode === 'custom' && !rangeInput.trim()) {
                      setRangeInput(`1-${pdfDoc.totalPages}`);
                    }
                  }}
                  rangeInput={rangeInput}
                  onRangeInputChange={setRangeInput}
                  rangeError={rangeMode === 'custom' ? parsedRange.error : null}
                  settings={settings}
                  onSettingsChange={setSettings}
                  plan={plan}
                  isExporting={isExporting}
                  isPrinting={isPrinting}
                  exportProgress={exportProgress}
                  onExportPdf={handleExportPdf}
                  onPrintPdf={handleOpenPrintModal}
                  onPickNewFile={() => globalFileInputRef.current?.click()}
                  onResetSettings={() => setSettings(DEFAULT_SETTINGS)}
                />

                <SheetPreviewGrid
                  plan={plan}
                  settings={settings}
                  thumbnails={thumbnails}
                  renderedCount={renderedCount}
                  totalSourcePages={pdfDoc.totalPages}
                />
              </div>
            </div>
          )}
        </main>

        {/* Global Drag Overlay */}
        {isGlobalDragging && pdfDoc && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F17]/85 backdrop-blur-md">
            <div className="m3-glass rounded-3xl border border-[#8AB4F8]/50 px-10 py-8 text-center">
              <Upload className="mx-auto mb-3 h-10 w-10 text-[#8AB4F8]" />
              <p className="font-display text-lg font-semibold text-[#F1F5FB]">
                Yeni PDF dosyasını buraya bırakın
              </p>
              <p className="mt-1 text-sm text-[#9AA6BD]">
                Mevcut çalışma alanı yeni belge ile güncellenecek
              </p>
            </div>
          </div>
        )}
        <PrintModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          plan={plan}
          prefs={printPrefs}
          onPrefsChange={handlePrintPrefsChange}
          busyAction={printBusyAction}
          feedback={printModalFeedback}
          onPrintPart={handlePrintPart}
          onSharePart={handleSharePart}
          onDownloadPart={handleDownloadPart}
        />
        <OfflineIndicator />
      </div>

      {/* Direct Print Container (Visible only when printing) */}
      <div ref={printContainerRef} className="hidden print:block">
        {printSheetUrls.map((url, idx) => (
          <div key={idx} className="print-sheet-page">
            <img
              src={url}
              alt={`Kitapçık Yaprak Yüzü ${idx + 1}`}
              className="h-full w-full object-contain"
            />
          </div>
        ))}
      </div>
    </>
  );
}

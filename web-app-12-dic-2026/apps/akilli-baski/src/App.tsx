/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Image as ImageIcon,
  FileText,
  Printer,
  Sparkles,
  HelpCircle,
  FileCheck,
  CheckCircle,
  Info,
  Layers,
  ArrowRight
} from 'lucide-react';
import {
  TabType,
  PhotoItem,
  PhotoSettings,
  PrintSettings,
  PdfDocumentSource,
  SplitResult,
  ProgressState
} from './types';
import { Header } from './components/Header';
import { PhotoSelector } from './components/PhotoSelector';
import { PdfSelector } from './components/PdfSelector';
import { PrintOptionsModal } from './components/PrintOptionsModal';
import { PrintingGuideModal } from './components/PrintingGuideModal';
import { ProcessingProgressModal } from './components/ProcessingProgressModal';
import { SettingsPanel } from './components/SettingsPanel';
import { SavedOutputsPanel } from './components/SavedOutputsPanel';
import { ConnectivityToast } from './components/ConnectivityToast';
import { splitEditedPdf, splitEditedPhotoPages } from './utils/pdfGenerator';
import {
  StoredOutputRecord,
  saveSplitResultOffline,
  getSavedOfflineOutputs,
  hydrateStoredOutputToSplitResult,
  deleteSavedOfflineOutput,
  clearAllSavedOfflineOutputs
} from './utils/offlineStorage';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('photos');
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showSettingsAccordion, setShowSettingsAccordion] = useState(false);

  // Photos state
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [photoSettings, setPhotoSettings] = useState<PhotoSettings>({
    paperSize: 'A4',
    fitMode: 'fit',
    orientation: 'auto',
    marginMm: 0,
  });

  // PDF state
  const [pdfSource, setPdfSource] = useState<PdfDocumentSource | null>(null);

  // Print settings (Canon G3030 reverse odd & even by default)
  const [printSettings, setPrintSettings] = useState<PrintSettings>({
    reverseOdd: true,
    reverseEven: true,
    addBlankIfOdd: true,
  });

  // Processing state
  const [progress, setProgress] = useState<ProgressState>({
    isProcessing: false,
    stepMessage: '',
    percent: 0,
    current: 0,
    total: 0,
  });

  // Output result for Print Options Modal
  const [splitResult, setSplitResult] = useState<SplitResult | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [savedOutputs, setSavedOutputs] = useState<StoredOutputRecord[]>([]);

  const refreshSavedOutputs = async () => {
    const records = await getSavedOfflineOutputs();
    setSavedOutputs(records);
  };

  useEffect(() => {
    void refreshSavedOutputs();
  }, []);

  // Process Photos
  const handleProcessPhotos = async () => {
    if (photos.length === 0) return;
    setGeneralError(null);
    setProgress({
      isProcessing: true,
      stepMessage: 'Fotoğraflar hazırlanıyor...',
      percent: 5,
      current: 0,
      total: photos.length,
    });

    try {
      // Map photos to editable pages
      const photoPages = photos.map((p, idx) => ({
        id: p.id,
        sourceType: 'photo' as const,
        originalPageNumber: idx + 1,
        sourceIndex: idx,
        rotation: p.rotation || 0,
        thumbnailUrl: p.previewUrl,
        width: p.width,
        height: p.height,
        photoFile: p.file,
        name: p.name,
      }));

      const result = await splitEditedPhotoPages(
        photoPages,
        photoSettings,
        printSettings,
        (percent, stepMessage) => {
          setProgress((prev) => ({
            ...prev,
            percent,
            stepMessage,
          }));
        }
      );

      setSplitResult(result);
      setShowPrintModal(true); // Open the popup modal matching Screenshot 2!
      try {
        await saveSplitResultOffline(result, `Fotoğraflar (${photos.length} Sayfa)`);
        await refreshSavedOutputs();
      } catch (storageErr) {
        console.warn('Çevrimdışı kaydetme uyarısı:', storageErr);
      }
    } catch (err: any) {
      console.error(err);
      setGeneralError(err.message || 'Fotoğraflar işlenirken bir hata oluştu.');
    } finally {
      setProgress((prev) => ({ ...prev, isProcessing: false }));
    }
  };

  // Process PDF
  const handleProcessPdf = async () => {
    if (!pdfSource || pdfSource.editablePages.length === 0) return;
    const activePages = pdfSource.editablePages.filter((p) => p.selected !== false);
    if (activePages.length === 0) {
      setGeneralError('Lütfen yazdırmak için en az 1 sayfa seçin.');
      return;
    }

    setGeneralError(null);
    setProgress({
      isProcessing: true,
      stepMessage: 'PDF belgesi ayrıştırılıyor...',
      percent: 5,
      current: 0,
      total: activePages.length,
    });

    try {
      // Re-read fresh buffer if file is available to guarantee buffer is never detached
      let bytesToProcess: Uint8Array = pdfSource.rawBytes;
      if (pdfSource.file) {
        try {
          const freshBuffer = await pdfSource.file.arrayBuffer();
          if (freshBuffer && freshBuffer.byteLength > 0) {
            bytesToProcess = new Uint8Array(freshBuffer);
          }
        } catch (e) {
          console.warn('Re-reading file buffer notice:', e);
        }
      }

      const result = await splitEditedPdf(
        bytesToProcess,
        activePages,
        pdfSource.name,
        printSettings,
        (percent, stepMessage) => {
          setProgress((prev) => ({
            ...prev,
            percent,
            stepMessage,
          }));
        }
      );

      setSplitResult(result);
      setShowPrintModal(true); // Open the popup modal matching Screenshot 2!
      try {
        await saveSplitResultOffline(result, pdfSource.name);
        await refreshSavedOutputs();
      } catch (storageErr) {
        console.warn('Çevrimdışı kaydetme uyarısı:', storageErr);
      }
    } catch (err: any) {
      console.error(err);
      setGeneralError(err.message || 'PDF dosyası işlenirken bir hata oluştu.');
    } finally {
      setProgress((prev) => ({ ...prev, isProcessing: false }));
    }
  };

  const handleResetPdfOrder = () => {
    if (!pdfSource) return;
    setPdfSource({
      ...pdfSource,
      editablePages: [...pdfSource.initialPages],
      pageCount: pdfSource.initialPages.length,
    });
    // Re-run split with original pages if modal is open
    setTimeout(() => {
      handleProcessPdf();
    }, 100);
  };

  return (
    <div className="relative min-h-screen w-full max-w-full overflow-x-clip bg-[#0B0F17] text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-[420px] w-[420px] rounded-full bg-blue-500/[0.06] blur-[140px]" />
        <div className="absolute right-1/5 bottom-0 h-[360px] w-[360px] rounded-full bg-emerald-500/[0.04] blur-[140px]" />
      </div>

      {/* Top Header */}
      <Header
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setSplitResult(null);
        }}
        onOpenGuide={() => setShowGuideModal(true)}
      />

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5 min-w-0">
        <div className="space-y-5 min-w-0">
          {/* Hero / Intro Title */}
          <div className="text-center max-w-2xl mx-auto space-y-2 px-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-100">
              Akıllı Tek Taraflı Baskı Hazırlayıcı
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Canon G3030 ve tüm tek taraflı yazıcılarda kusursuz çift taraflı baskı için belgelerinizi canlı önizleyin, düzenleyin ve ters sıralı Tek/Çift bölümlere ayırın.
            </p>
          </div>

          {/* Error banner if any */}
          {generalError && (
            <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-800 text-red-300 text-xs flex items-center justify-between gap-2">
              <span className="min-w-0 break-words">{generalError}</span>
              <button
                onClick={() => setGeneralError(null)}
                className="font-bold ml-2 text-red-400 hover:text-white shrink-0"
              >
                ✕
              </button>
            </div>
          )}

          {/* Main Selection Cards (Always Side-by-Side) */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 w-full min-w-0">
            {/* Option 1: Fotoğraf Seç */}
            <div
              onClick={() => setActiveTab('photos')}
              className={`relative p-3.5 sm:p-5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between min-w-0 backdrop-blur-md ${
                activeTab === 'photos'
                  ? 'bg-slate-900/90 border-blue-500 shadow-lg shadow-blue-500/10 ring-1 ring-blue-500/30'
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700 hover:bg-slate-900/75'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-1.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4" />
                  </div>
                  {photos.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30 shrink-0">
                      {photos.length} Foto
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-1">
                  <h3 className="font-bold text-xs sm:text-sm text-slate-100 flex items-center gap-1">
                    <span>1. Fotoğraf Seç</span>
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed line-clamp-3">
                    Galeriden veya dosyalardan çoklu fotoğraf seçin, canlı önizleyin ve sıralayın.
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center text-[11px] font-semibold text-blue-400">
                <span>{activeTab === 'photos' ? 'Seçildi' : 'Fotoğrafla Başla'}</span>
                <ArrowRight className="w-3 h-3 ml-1" />
              </div>
            </div>

            {/* Option 2: PDF Seç */}
            <div
              onClick={() => setActiveTab('pdf')}
              className={`relative p-3.5 sm:p-5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between min-w-0 backdrop-blur-md ${
                activeTab === 'pdf'
                  ? 'bg-slate-900/90 border-blue-500 shadow-lg shadow-blue-500/10 ring-1 ring-blue-500/30'
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700 hover:bg-slate-900/75'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-1.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  {pdfSource && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                      {pdfSource.editablePages.length} Sayfa
                    </span>
                  )}
                </div>

                <div className="mt-3 space-y-1">
                  <h3 className="font-bold text-xs sm:text-sm text-slate-100 flex items-center gap-1">
                    <span>2. PDF Seç</span>
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed line-clamp-3">
                    PDF yükleyin, canlı görün, taşıyın, çevirin, çoğaltın veya silin.
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center text-[11px] font-semibold text-emerald-400">
                <span>{activeTab === 'pdf' ? 'Seçildi' : 'PDF ile Başla'}</span>
                <ArrowRight className="w-3 h-3 ml-1" />
              </div>
            </div>
          </div>

          {/* Settings Panel (Accordion) */}
          <SettingsPanel
            settings={printSettings}
            onUpdateSettings={setPrintSettings}
            isOpen={showSettingsAccordion}
            onToggle={() => setShowSettingsAccordion(!showSettingsAccordion)}
          />

          {/* Active Mode Workspace */}
          {activeTab === 'photos' ? (
            <PhotoSelector
              photos={photos}
              photoSettings={photoSettings}
              onUpdatePhotos={setPhotos}
              onUpdateSettings={setPhotoSettings}
              onProcess={handleProcessPhotos}
            />
          ) : (
            <PdfSelector
              pdfSource={pdfSource}
              onUpdatePdf={setPdfSource}
              onProcess={handleProcessPdf}
            />
          )}

          {/* Offline Saved PDF Outputs Archive */}
          <SavedOutputsPanel
            records={savedOutputs}
            onOpenRecord={(record) => {
              const hydrated = hydrateStoredOutputToSplitResult(record);
              setSplitResult(hydrated);
              setShowPrintModal(true);
            }}
            onDeleteRecord={async (id) => {
              await deleteSavedOfflineOutput(id);
              await refreshSavedOutputs();
            }}
            onClearAll={async () => {
              await clearAllSavedOfflineOutputs();
              setSavedOutputs([]);
            }}
          />
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full max-w-full overflow-x-hidden border-t border-white/[0.08] bg-[#0B0F17]/90 py-5 mt-auto">
        <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 flex flex-col sm:flex-row items-center justify-between text-center sm:text-left gap-2 text-[11px] text-slate-400">
          <div className="leading-relaxed">
            <span>Baskı Matik — Akıllı Baskı Hazırlayıcı</span>
            <span className="mx-1.5">·</span>
            <span>Canon G3030 Uyumlu</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setShowGuideModal(true)}
              className="hover:text-slate-300 transition-colors"
            >
              Baskı Kılavuzu & Test Sayfası
            </button>
          </div>
        </div>
      </footer>

      {/* Progress Overlay */}
      <ProcessingProgressModal progress={progress} />

      {/* Modals */}
      {/* 1. Print Options Modal (Matching Screenshot 2 exactly!) */}
      <PrintOptionsModal
        isOpen={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        result={splitResult}
        onResetOrder={pdfSource ? handleResetPdfOrder : undefined}
      />

      {/* 2. Step-by-Step Printing Guide & Test Page */}
      <PrintingGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />

      {/* 3. Offline Indicator & Back-Online Animated Toast */}
      <ConnectivityToast />
    </div>
  );
}

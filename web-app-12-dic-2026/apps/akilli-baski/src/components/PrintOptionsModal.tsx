import React, { useState } from 'react';
import {
  X,
  Printer,
  Download,
  AlertTriangle,
  RotateCcw,
  Package,
  Layers,
  ArrowRight,
  Check,
  Info,
  Loader2,
  Share2
} from 'lucide-react';
import { SplitResult } from '../types';
import { printPdfBlob, downloadBlob, sharePdfBlob } from '../utils/pdfGenerator';

interface PrintOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: SplitResult | null;
  onResetOrder?: () => void;
}

export const PrintOptionsModal: React.FC<PrintOptionsModalProps> = ({
  isOpen,
  onClose,
  result,
  onResetOrder,
}) => {
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadedSeparate, setDownloadedSeparate] = useState(false);
  const [printingTarget, setPrintingTarget] = useState<'part1' | 'part2' | 'full' | null>(null);
  const [printProgress, setPrintProgress] = useState<{ current: number; total: number } | null>(null);

  if (!isOpen || !result) return null;

  const oddSeq = result.oddPdf.pageSequence;
  const evenSeq = result.evenPdf.pageSequence;
  const totalPages = result.totalOriginalPages;

  // Handle direct printing via System Print Spooler
  const triggerDirectPrint = async (target: 'part1' | 'part2' | 'full', blob: Blob) => {
    if (printingTarget) return;
    setPrintingTarget(target);
    setPrintProgress(null);
    try {
      await printPdfBlob(blob, (current, total) => {
        setPrintProgress({ current, total });
      });
    } catch (err) {
      console.error('Doğrudan yazdırma hatası:', err);
    } finally {
      setPrintingTarget(null);
      setPrintProgress(null);
    }
  };

  // Handle direct printing of Part 1 (Tek Sayfalar)
  const handlePrintPart1 = () => triggerDirectPrint('part1', result.oddPdf.blob);

  // Handle direct printing of Part 2 (Çift Sayfalar)
  const handlePrintPart2 = () => triggerDirectPrint('part2', result.evenPdf.blob);

  // Handle direct printing of Full Document
  const handlePrintNormal = () => triggerDirectPrint('full', result.fullPdf.blob);

  // Share Part 1 PDF directly with Android Share / Print apps (e.g. Canon PRINT)
  const handleSharePart1 = () => {
    void sharePdfBlob(result.oddPdf.blob, result.oddPdf.filename);
  };

  // Share Part 2 PDF directly with Android Share / Print apps (e.g. Canon PRINT)
  const handleSharePart2 = () => {
    void sharePdfBlob(result.evenPdf.blob, result.evenPdf.filename);
  };

  // Download ZIP
  const handleDownloadZip = () => {
    if (result.zipBlob && result.zipFilename) {
      downloadBlob(result.zipBlob, result.zipFilename);
    } else {
      // Fallback: download both files
      handleDownloadBothSeparate();
    }
  };

  // Download both PDFs separately with a small delay
  const handleDownloadBothSeparate = () => {
    setDownloadedSeparate(true);
    downloadBlob(result.oddPdf.blob, result.oddPdf.filename);
    setTimeout(() => {
      downloadBlob(result.evenPdf.blob, result.evenPdf.filename);
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Top Header */}
        <div className="flex items-start justify-between gap-2 px-4 py-3.5 border-b border-slate-800/80 bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl overflow-hidden shadow-sm border border-slate-700/80 bg-slate-800 shrink-0">
              <img src="./app-logo.png" alt="BaskıMatik Logo" className="w-full h-full object-cover" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-bold text-slate-100 text-sm">
                  Yazdırma Seçenekleri
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  {totalPages} Sayfa
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                Canon G3030 & Manuel Çift Taraflı Ters Baskı
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-3.5 overflow-y-auto space-y-3.5 text-xs">
          {/* Top Info Box: Canon G3030 Arkadan Beslemeli Akıllı Sıralama */}
          <div className="p-3.5 rounded-xl bg-blue-950/20 border border-blue-900/35 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-blue-300 text-xs">
                <Info className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Canon G3030 Arkadan Beslemeli Sıralama</span>
              </div>
              {onResetOrder && (
                <button
                  type="button"
                  onClick={onResetOrder}
                  className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Durumu Sıfırla</span>
                </button>
              )}
            </div>

            <p className="text-slate-400 leading-relaxed text-[11px]">
              Yazıcınız arkadan beslemeli olduğu için kağıtları <strong>sondan başa doğru</strong> basar. Uygulamamız sayfaları otomatik olarak ikiye böler ve doğru sırada basmanız için ters dizer.
            </p>

            {/* Two Sub-Boxes for Part 1 and Part 2 page numbers */}
            <div className="grid grid-cols-1 gap-2 pt-1">
              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800/80 space-y-1">
                <div className="font-semibold text-blue-400 text-[11px]">
                  1. Bölüm (Tek Sayfalar):
                </div>
                <div className="font-mono text-slate-200 text-xs tracking-tight break-words">
                  [{oddSeq.join(', ')}]
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  Toplam: {oddSeq.length} sayfa
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800/80 space-y-1">
                <div className="font-semibold text-purple-400 text-[11px]">
                  2. Bölüm (Çift Sayfalar):
                </div>
                <div className="font-mono text-slate-200 text-xs tracking-tight break-words">
                  [{evenSeq.map((p) => (p === 0 ? 'Boş' : p)).join(', ')}]
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  Toplam: {evenSeq.length} sayfa
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: 1. BÖLÜM – TEK SAYFALAR */}
          <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
                  1
                </span>
                <span className="font-bold text-slate-100 text-xs">
                  1. BÖLÜM – TEK SAYFALAR
                </span>
              </div>
              <span className="bg-amber-950/70 text-amber-300 border border-amber-800/60 text-[10px] font-semibold px-2 py-0.5 rounded-md">
                Önce Bunu Basın
              </span>
            </div>

            <p className="text-slate-400 text-[11px] leading-relaxed break-words">
              Ters sıralı tek sayfalar: <strong className="text-slate-300 font-mono">[{oddSeq.join(', ')}]</strong>. Yazıcıya gönderdiğinizde ilk önce bu sayfalar basılır.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handlePrintPart1}
                disabled={Boolean(printingTarget)}
                className="flex-1 min-w-[140px] py-2.5 px-3 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-60 text-white font-semibold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                {printingTarget === 'part1' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span className="truncate">
                      {printProgress
                        ? `Yazıcıya (${printProgress.current}/${printProgress.total})...`
                        : 'Hazırlanıyor...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>1. BÖLÜMÜ YAZDIR</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSharePart1}
                className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 active:bg-slate-750 text-blue-300 hover:text-blue-200 rounded-xl border border-blue-500/35 transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0 whitespace-nowrap"
                title="1. Bölüm PDF'ini Canon PRINT veya başka bir uygulama ile aç/paylaş"
              >
                <Share2 className="w-4 h-4" />
                <span>Paylaş</span>
              </button>

              <button
                type="button"
                onClick={() => downloadBlob(result.oddPdf.blob, result.oddPdf.filename)}
                className="p-2.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-750 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition-colors shrink-0"
                title="1. Bölüm PDF dosyasını indir"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Middle Warning Alert Banner */}
          <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-800/40 text-amber-200/90 text-[11px] flex items-start gap-2.5 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              1. Bölüm çıktıktan sonra kağıt destesini yönünü bozmadan ters çevirerek yazıcı tepsisine koyun ve 2. Bölümü başlatın.
            </span>
          </div>

          {/* Section 2: 2. BÖLÜM – ÇİFT SAYFALAR */}
          <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-purple-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
                  2
                </span>
                <span className="font-bold text-slate-100 text-xs">
                  2. BÖLÜM – ÇİFT SAYFALAR
                </span>
              </div>
              <span className="bg-purple-950/70 text-purple-300 border border-purple-800/60 text-[10px] font-semibold px-2 py-0.5 rounded-md">
                2. Adım
              </span>
            </div>

            <p className="text-slate-400 text-[11px] leading-relaxed break-words">
              Ters sıralı çift sayfalar: <strong className="text-slate-300 font-mono">[{evenSeq.map((p) => (p === 0 ? 'Boş' : p)).join(', ')}]</strong>. Kağıtların arkasını tam denk gelecek şekilde basar.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handlePrintPart2}
                disabled={Boolean(printingTarget)}
                className="flex-1 min-w-[140px] py-2.5 px-3 bg-purple-600 hover:bg-purple-500 active:bg-purple-700 disabled:opacity-60 text-white font-semibold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                {printingTarget === 'part2' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span className="truncate">
                      {printProgress
                        ? `Yazıcıya (${printProgress.current}/${printProgress.total})...`
                        : 'Hazırlanıyor...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>2. BÖLÜMÜ YAZDIR</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSharePart2}
                className="py-2.5 px-3 bg-slate-800 hover:bg-slate-700 active:bg-slate-750 text-purple-300 hover:text-purple-200 rounded-xl border border-purple-500/35 transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0 whitespace-nowrap"
                title="2. Bölüm PDF'ini Canon PRINT veya başka bir uygulama ile aç/paylaş"
              >
                <Share2 className="w-4 h-4" />
                <span>Paylaş</span>
              </button>

              <button
                type="button"
                onClick={() => downloadBlob(result.evenPdf.blob, result.evenPdf.filename)}
                className="p-2.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-750 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition-colors shrink-0"
                title="2. Bölüm PDF dosyasını indir"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Section 3: Tüm Sayfaları ve Bölümleri İndirme Seçenekleri */}
          <div className="space-y-2.5 pt-1">
            <h4 className="text-[11px] font-medium text-slate-400">
              Tüm Sayfaları ve Bölümleri İndirme Seçenekleri:
            </h4>

            {/* Row 1: Bölümleri İndir (ZIP Paketi) */}
            <div
              onClick={handleDownloadZip}
              className="p-3.5 rounded-xl bg-purple-950/20 hover:bg-purple-950/35 border border-purple-900/40 flex items-center justify-between cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-purple-600/20 text-purple-400 flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-slate-200 text-xs">
                    Bölümleri İndir (ZIP Paketi)
                  </div>
                  <div className="text-[10px] text-slate-400">
                    1. ve 2. Bölüm PDF'leri tek pakette
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="p-2 text-slate-400 hover:text-purple-300 transition-colors"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>

            {/* Row 2: 2 Dosyayı Ayrı İndir */}
            <div
              onClick={handleDownloadBothSeparate}
              className="p-3.5 rounded-xl bg-cyan-950/20 hover:bg-cyan-950/35 border border-cyan-900/40 flex items-center justify-between cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-cyan-600/20 text-cyan-400 flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-slate-200 text-xs">
                    2 Dosyayı Ayrı İndir
                  </div>
                  <div className="text-[10px] text-slate-400">
                    1. ve 2. PDF dosyaları sırayla
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="p-2 text-slate-400 hover:text-cyan-300 transition-colors"
              >
                {downloadedSeparate ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Row 3: Normal Yazdır & Tam PDF Kaydet */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handlePrintNormal}
                disabled={Boolean(printingTarget)}
                className="py-2.5 px-3 bg-slate-800 hover:bg-slate-750 disabled:opacity-60 text-slate-200 rounded-xl text-xs font-medium border border-slate-700 transition-colors flex items-center justify-center gap-2"
              >
                {printingTarget === 'full' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
                    <span>
                      {printProgress
                        ? `Hazırlanıyor (${printProgress.current}/${printProgress.total})`
                        : 'Hazırlanıyor...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Printer className="w-3.5 h-3.5 text-blue-400" />
                    <span>Normal Yazdır</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => downloadBlob(result.fullPdf.blob, result.fullPdf.filename)}
                className="py-2.5 px-3 bg-slate-800 hover:bg-slate-750 text-slate-200 rounded-xl text-xs font-medium border border-slate-700 transition-colors flex items-center justify-center gap-2"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Tam PDF Kaydet</span>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Bottom Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-800 bg-slate-900/90 text-xs">
          <span className="text-slate-400 text-[11px]">
            Tüm işlemler cihazınızda yerel olarak gerçekleşir.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition-colors"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};

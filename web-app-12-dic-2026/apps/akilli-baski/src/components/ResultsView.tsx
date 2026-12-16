import React, { useState } from 'react';
import {
  Download,
  CheckCircle2,
  FileText,
  Printer,
  ArrowRight,
  RefreshCw,
  HelpCircle,
  FileCheck,
  Layers,
  Eye,
  Check,
  AlertCircle
} from 'lucide-react';
import { SplitResult } from '../types';

interface ResultsViewProps {
  result: SplitResult;
  onReset: () => void;
  onOpenGuide: () => void;
  onOpenTestPage: () => void;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  result,
  onReset,
  onOpenGuide,
  onOpenTestPage,
}) => {
  const [downloadedOdd, setDownloadedOdd] = useState(false);
  const [downloadedEven, setDownloadedEven] = useState(false);
  const [downloadedFull, setDownloadedFull] = useState(false);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const downloadFile = (url: string, filename: string, type: 'odd' | 'even' | 'full') => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    if (type === 'odd') setDownloadedOdd(true);
    if (type === 'even') setDownloadedEven(true);
    if (type === 'full') setDownloadedFull(true);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Success banner */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-slate-900 to-blue-950/40 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-slate-100 text-base sm:text-lg">
              Baskı Dosyalarınız Başarıyla Hazırlandı!
            </h3>
            <p className="text-xs text-slate-400">
              Toplam {result.totalOriginalPages} sayfa, Canon G3030 için ters sıralı Tek ve Çift PDF'lere ayrıldı.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-medium border border-slate-700 transition-colors shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Yeni Belge İşle</span>
        </button>
      </div>

      {/* Main Two Download Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* CARD 1: TEK SAYFALAR PDF */}
        <div className="relative bg-slate-900 border border-blue-500/30 rounded-2xl p-6 flex flex-col justify-between space-y-5 shadow-xl hover:border-blue-500/50 transition-all">
          <div className="space-y-4">
            {/* Header tag */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2.5 py-1 rounded-md">
                1. ADIMDA YAZDIRILACAK
              </span>
              <span className="text-xs font-mono text-slate-400">
                {result.oddPdf.pageCount} Yaprak
              </span>
            </div>

            {/* Title & info */}
            <div>
              <h4 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <span>TEK SAYFALAR PDF</span>
                {downloadedOdd && (
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
              </h4>
              <p className="text-xs text-slate-400 mt-1 font-mono">
                {result.oddPdf.filename}
              </p>
            </div>

            {/* Thumbnail and sequence preview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="sm:col-span-1 aspect-3/4 rounded-lg bg-slate-900 overflow-hidden flex items-center justify-center border border-slate-800">
                {result.oddPdf.thumbnailUrl ? (
                  <img
                    src={result.oddPdf.thumbnailUrl}
                    alt="Tek sayfalar ilk sayfa"
                    className="w-full h-full object-contain bg-white"
                  />
                ) : (
                  <FileText className="w-8 h-8 text-slate-600" />
                )}
              </div>

              <div className="sm:col-span-2 flex flex-col justify-between text-xs space-y-2">
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider">
                    Yazdırılacak Sayfa Sırası (Ters):
                  </span>
                  <div className="font-mono text-[11px] text-blue-300 bg-slate-900 p-2 rounded-lg border border-slate-800 max-h-20 overflow-y-auto leading-relaxed">
                    {result.oddPdf.pageSequence.join(' → ')}
                  </div>
                </div>
                <div className="flex justify-between items-center text-[11px] text-slate-400 font-mono pt-1">
                  <span>Boyut: {formatFileSize(result.oddPdf.sizeBytes)}</span>
                  <span>{result.oddPdf.pageCount} Sayfa</span>
                </div>
              </div>
            </div>

            {/* Explanation */}
            <p className="text-xs text-slate-400 leading-relaxed">
              Yazıcınız bu dosyayı sondan ilk sayfaya doğru basar. Çıktı tepsisinde en üstte <strong>1. Sayfa</strong> kalacaktır.
            </p>
          </div>

          {/* Download button */}
          <button
            type="button"
            onClick={() =>
              downloadFile(result.oddPdf.url, result.oddPdf.filename, 'odd')
            }
            className={`w-full py-3.5 px-4 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-md ${
              downloadedOdd
                ? 'bg-slate-800 hover:bg-slate-750 text-emerald-400 border border-emerald-500/40'
                : 'bg-blue-600 hover:bg-blue-500 text-white'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>
              {downloadedOdd ? 'Tekrar İndir: TEK SAYFALAR' : 'İndir: TEK SAYFALAR PDF'}
            </span>
          </button>
        </div>

        {/* CARD 2: ÇİFT SAYFALAR PDF */}
        <div className="relative bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 flex flex-col justify-between space-y-5 shadow-xl hover:border-emerald-500/50 transition-all">
          <div className="space-y-4">
            {/* Header tag */}
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-md">
                2. ADIMDA YAZDIRILACAK
              </span>
              <span className="text-xs font-mono text-slate-400">
                {result.evenPdf.pageCount} Yaprak
              </span>
            </div>

            {/* Title & info */}
            <div>
              <h4 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                <span>ÇİFT SAYFALAR PDF</span>
                {downloadedEven && (
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
              </h4>
              <p className="text-xs text-slate-400 mt-1 font-mono">
                {result.evenPdf.filename}
              </p>
            </div>

            {/* Thumbnail and sequence preview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="sm:col-span-1 aspect-3/4 rounded-lg bg-slate-900 overflow-hidden flex items-center justify-center border border-slate-800">
                {result.evenPdf.thumbnailUrl ? (
                  <img
                    src={result.evenPdf.thumbnailUrl}
                    alt="Çift sayfalar ilk sayfa"
                    className="w-full h-full object-contain bg-white"
                  />
                ) : (
                  <FileText className="w-8 h-8 text-slate-600" />
                )}
              </div>

              <div className="sm:col-span-2 flex flex-col justify-between text-xs space-y-2">
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase text-slate-400 tracking-wider">
                    Yazdırılacak Sayfa Sırası (Ters):
                  </span>
                  <div className="font-mono text-[11px] text-emerald-300 bg-slate-900 p-2 rounded-lg border border-slate-800 max-h-20 overflow-y-auto leading-relaxed">
                    {result.evenPdf.pageSequence
                      .map((p) => (p === 0 ? '[Boş]' : p))
                      .join(' → ')}
                  </div>
                </div>
                <div className="flex justify-between items-center text-[11px] text-slate-400 font-mono pt-1">
                  <span>Boyut: {formatFileSize(result.evenPdf.sizeBytes)}</span>
                  <span>{result.evenPdf.pageCount} Sayfa</span>
                </div>
              </div>
            </div>

            {/* Explanation */}
            <p className="text-xs text-slate-400 leading-relaxed">
              1. adımı yazdırdıktan sonra kağıt destesini tepsiye koyup bu dosyayı basın. 1. sayfanın arkasına tam olarak <strong>2. Sayfa</strong> gelecektir!
            </p>
          </div>

          {/* Download button */}
          <button
            type="button"
            onClick={() =>
              downloadFile(result.evenPdf.url, result.evenPdf.filename, 'even')
            }
            className={`w-full py-3.5 px-4 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-md ${
              downloadedEven
                ? 'bg-slate-800 hover:bg-slate-750 text-emerald-400 border border-emerald-500/40'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>
              {downloadedEven ? 'Tekrar İndir: ÇİFT SAYFALAR' : 'İndir: ÇİFT SAYFALAR PDF'}
            </span>
          </button>
        </div>
      </div>

      {/* CARD 3: Normal Combined PDF option */}
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h5 className="font-semibold text-sm text-slate-200">
              Orijinal Sıralı Tam PDF (1, 2, 3... {result.totalOriginalPages})
            </h5>
            <p className="text-xs text-slate-400 font-mono">
              {result.fullPdf.filename} · {result.totalOriginalPages} Sayfa · {formatFileSize(result.fullPdf.sizeBytes)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            downloadFile(result.fullPdf.url, result.fullPdf.filename, 'full')
          }
          className="w-full sm:w-auto px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium border border-slate-700 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          <span>{downloadedFull ? 'Tekrar İndir' : 'Tam PDF İndir'}</span>
        </button>
      </div>

      {/* Step-by-step Printing Instructions Banner */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-blue-400" />
            <h4 className="font-bold text-slate-100 text-sm sm:text-base">
              Yazıcıda Çift Taraflı Baskı Talimatları
            </h4>
          </div>
          <button
            type="button"
            onClick={onOpenGuide}
            className="flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 font-medium"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Detaylı Kılavuzu Aç</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
            <span className="font-bold text-blue-400 font-mono">1. ADIM</span>
            <div className="font-semibold text-slate-200">Tek Sayfaları Basın</div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              İndirdiğiniz <strong>TEK SAYFALAR</strong> PDF dosyasını yazıcıdan yazdırın.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
            <span className="font-bold text-blue-400 font-mono">2. ADIM</span>
            <div className="font-semibold text-slate-200">Desteyi Tepsiye Koyun</div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              Çıkan kağıt destesini sırasını bozmadan, arka yüzü yazdırılacak şekilde kağıt tepsisine yerleştirin.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
            <span className="font-bold text-emerald-400 font-mono">3. ADIM</span>
            <div className="font-semibold text-slate-200">Çift Sayfaları Basın</div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              İndirdiğiniz <strong>ÇİFT SAYFALAR</strong> PDF dosyasını yazdırın.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-1.5">
            <span className="font-bold text-emerald-400 font-mono">4. ADIM</span>
            <div className="font-semibold text-slate-200">Baskıyı Tamamlayın</div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              Çıkan sayfaları alın. 1. sayfanın arkasında 2, 3'ün arkasında 4 olacak şekilde kusursuz hazırdır!
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-800/80 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Kağıtların yeniden yerleştirilme yönü yazıcı modeline göre değişebilir.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenTestPage}
            className="text-blue-400 hover:text-blue-300 font-medium underline underline-offset-2 whitespace-nowrap"
          >
            Yönü doğrulamak için Test Sayfası Bas →
          </button>
        </div>
      </div>
    </div>
  );
};

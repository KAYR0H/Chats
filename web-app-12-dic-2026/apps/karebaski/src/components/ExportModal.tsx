import React, { useState } from 'react';
import { Download, Printer, X, CheckCircle2, Layers } from 'lucide-react';
import { LayoutConfig, PhotoAsset, SheetPage } from '../types/print';
import { calculateSheetGeometry, formatCm } from '../utils/geometry';
import { renderSheetToBlob, triggerBlobDownload } from '../utils/exportSheet';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  pages: SheetPage[];
  activePageIndex: number;
  layout: LayoutConfig;
  photos: PhotoAsset[];
  onPrint: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  pages,
  activePageIndex,
  layout,
  photos,
  onPrint,
}) => {
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [dpi, setDpi] = useState<150 | 300 | 600>(300);
  const [quality, setQuality] = useState(0.95);
  const [isExporting, setIsExporting] = useState(false);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const geom = calculateSheetGeometry(layout);
  const pxPerMm = dpi / 25.4;
  const outW = Math.round(geom.paperWidthMm * pxPerMm);
  const outH = Math.round(geom.paperHeightMm * pxPerMm);

  const handleDownloadActive = async () => {
    setIsExporting(true);
    setErrorMessage(null);
    setDoneMessage(null);
    try {
      const page = pages[activePageIndex];
      const { blob } = await renderSheetToBlob(page, layout, photos, {
        dpi,
        format,
        quality,
      });
      const ext = format === 'png' ? 'png' : 'jpg';
      triggerBlobDownload(blob, `karebaski-sayfa-${activePageIndex + 1}-${dpi}dpi.${ext}`);
      setDoneMessage(`Sayfa ${activePageIndex + 1} (${outW}×${outH} px) indirildi.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Dışa aktarma başarısız oldu.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadAll = async () => {
    setIsExporting(true);
    setErrorMessage(null);
    setDoneMessage(null);
    try {
      const ext = format === 'png' ? 'png' : 'jpg';
      for (let i = 0; i < pages.length; i++) {
        const { blob } = await renderSheetToBlob(pages[i], layout, photos, {
          dpi,
          format,
          quality,
        });
        triggerBlobDownload(blob, `karebaski-sayfa-${i + 1}-${dpi}dpi.${ext}`);
      }
      setDoneMessage(`${pages.length} sayfanın tamamı indirildi.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Dışa aktarma başarısız oldu.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#101829]/95 backdrop-blur-2xl rounded-2xl border border-white/[0.12] shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden text-[#E6EAF2]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Baskı Çıktısı Dışa Aktar</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {formatCm(geom.paperWidthMm)} × {formatCm(geom.paperHeightMm)} cm · {layout.cols}×{layout.rows} düzen
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Resolution */}
          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              Çözünürlük (DPI)
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-white/[0.04] border border-white/[0.06] rounded-xl">
              {([150, 300, 600] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDpi(val)}
                  className={`py-2 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    dpi === val
                      ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {val} DPI
                  <span className="block text-[10px] text-slate-400 font-normal">
                    {val === 150 ? 'Hızlı Ön İzleme' : val === 300 ? 'Standart Baskı' : 'Ultra Net'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Format */}
          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              Dosya Biçimi
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white/[0.04] border border-white/[0.06] rounded-xl">
              <button
                type="button"
                onClick={() => setFormat('png')}
                className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  format === 'png'
                    ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                PNG (Kayıpsız)
              </button>
              <button
                type="button"
                onClick={() => setFormat('jpeg')}
                className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  format === 'jpeg'
                    ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                JPG (Fotoğraf Laboratuvarı)
              </button>
            </div>
          </div>

          {format === 'jpeg' && (
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-medium text-slate-300">JPG Kalitesi</span>
                <span className="font-mono-tabular text-slate-300">%{Math.round(quality * 100)}</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1}
                step={0.05}
                value={quality}
                onChange={(e) => setQuality(parseFloat(e.target.value))}
                className="w-full studio-slider"
              />
            </div>
          )}

          {/* Output pixel readout */}
          <div className="p-3 rounded-xl bg-white/[0.035] border border-white/[0.08] flex items-center justify-between text-xs">
            <span className="text-slate-400">Çıktı Boyutu</span>
            <span className="font-mono-tabular font-semibold text-white">
              {outW} × {outH} px
            </span>
          </div>

          {doneMessage && (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>{doneMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-400/35 text-xs text-red-200">
              {errorMessage}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-white/[0.03] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onPrint();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-white/[0.05] border border-white/[0.1] rounded-lg hover:bg-white/[0.1] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Yazdır / PDF</span>
          </button>

          <div className="flex items-center gap-2">
            {pages.length > 1 && (
              <button
                type="button"
                disabled={isExporting}
                onClick={handleDownloadAll}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-white/[0.08] border border-white/[0.1] hover:bg-white/[0.14] rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Tümü ({pages.length})</span>
              </button>
            )}
            <button
              type="button"
              disabled={isExporting}
              onClick={handleDownloadActive}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer disabled:opacity-50 shadow-[0_0_16px_rgba(37,99,235,0.35)]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExporting ? 'Hazırlanıyor...' : 'İndir'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

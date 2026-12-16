import { useEffect, useRef } from 'react';
import type { PlacedBlock, SourcePageData } from '../types/invoice';
import { renderCompositePrintCanvas } from '../lib/pdfExporter';

interface ComparisonViewProps {
  mode: 'compare' | 'originals';
  pages: SourcePageData[];
  blocks: PlacedBlock[];
  pageWidthPt: number;
  pageHeightPt: number;
}

export function ComparisonView({
  mode,
  pages,
  blocks,
  pageWidthPt,
  pageHeightPt,
}: ComparisonViewProps) {
  const mergedCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (mode !== 'compare' || !mergedCanvasRef.current) return;
    const rendered = renderCompositePrintCanvas(
      pages,
      blocks,
      pageWidthPt,
      pageHeightPt,
      2.0,
    );
    const target = mergedCanvasRef.current;
    target.width = rendered.width;
    target.height = rendered.height;
    const ctx = target.getContext('2d');
    if (ctx) {
      ctx.drawImage(rendered, 0, 0);
    }
  }, [mode, pages, blocks, pageWidthPt, pageHeightPt]);

  if (mode === 'originals') {
    return (
      <div className="p-4 sm:p-6 overflow-auto">
        <div className="mx-auto max-w-3xl space-y-6">
          {pages.map((page) => (
            <div key={page.pageIndex} className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                <span className="font-semibold text-white">
                  Orijinal Sayfa {page.pageIndex + 1} / {pages.length}
                </span>
                <span>
                  {Math.round((page.widthPt / 72) * 25.4)} ×{' '}
                  {Math.round((page.heightPt / 72) * 25.4)} mm · {page.bands.length} algılanan bölüm
                </span>
              </div>
              <div className="relative overflow-hidden ring-1 ring-white/20 bg-white shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
                <img
                  src={page.canvas.toDataURL('image/png')}
                  alt={`Orijinal sayfa ${page.pageIndex + 1}`}
                  className="w-full h-auto block"
                />
                {page.bands.map((band) => (
                  <div
                    key={band.id}
                    style={{
                      left: `${band.previewCropCss.xPct}%`,
                      top: `${band.previewCropCss.yPct}%`,
                      width: `${band.previewCropCss.wPct}%`,
                      height: `${band.previewCropCss.hPct}%`,
                    }}
                    className={`pointer-events-none absolute border-2 ${
                      band.sourcePageIndex > 0
                        ? 'border-blue-500/80 bg-blue-500/5'
                        : 'border-emerald-500/60 bg-emerald-500/[0.03]'
                    }`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 overflow-auto">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-2 items-start">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 border-b border-white/[0.08] pb-2">
            <span className="font-semibold text-white">
              Orijinal Belge ({pages.length} Sayfa)
            </span>
            <span className="tabular-nums">Taşan bölümler işaretlendi</span>
          </div>
          <div className="space-y-4">
            {pages.map((page) => (
              <div
                key={page.pageIndex}
                className="relative ring-1 ring-white/20 bg-white shadow-[0_18px_40px_rgba(0,0,0,0.45)] overflow-hidden"
              >
                <img
                  src={page.canvas.toDataURL('image/png')}
                  alt={`Orijinal sayfa ${page.pageIndex + 1}`}
                  className="w-full h-auto block"
                />
                <div className="border-t border-white/[0.08] bg-[#0F1624] px-3 py-1.5 text-[11px] font-medium text-slate-300 tabular-nums">
                  Sayfa {page.pageIndex + 1}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3 lg:sticky lg:top-4">
          <div className="flex items-center justify-between text-xs text-slate-400 border-b border-white/[0.08] pb-2">
            <span className="font-semibold text-[#8AB4F8]">
              Birleştirilmiş Sonuç (Tek Sayfa A4)
            </span>
            <span className="tabular-nums">
              {Math.round((pageWidthPt / 72) * 25.4)} ×{' '}
              {Math.round((pageHeightPt / 72) * 25.4)} mm
            </span>
          </div>
          <div className="ring-1 ring-white/20 bg-white shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
            <canvas ref={mergedCanvasRef} className="w-full h-auto block" />
          </div>
        </div>
      </div>
    </div>
  );
}

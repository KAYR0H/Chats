import React from 'react';
import { Download, Home, Image as ImageIcon, Printer, Ruler, Scissors, Upload, RotateCcw } from 'lucide-react';
import { CutMarksMode } from '../types/print';

interface TopBarProps {
  onUploadClick: () => void;
  showRuler: boolean;
  onToggleRuler: () => void;
  cutMarks: CutMarksMode;
  onCycleCutMarks: () => void;
  onResetLayout: () => void;
  onPrint: () => void;
  onOpenExport: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onUploadClick,
  showRuler,
  onToggleRuler,
  cutMarks,
  onCycleCutMarks,
  onResetLayout,
  onPrint,
  onOpenExport,
}) => {
  return (
    <header className="no-print h-14 px-4 sm:px-6 bg-[#0B0F17]/80 backdrop-blur-xl border-b border-white/[0.08] flex items-center justify-between gap-4 sm:gap-8 shrink-0 z-20">
      {/* Zone 1: Studio Home + Brand */}
      <div className="flex items-center gap-2.5 shrink-0">
        <a
          href="/"
          title="Baskı Stüdyosu Ana Sayfa"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.1] transition-colors shrink-0"
        >
          <Home className="w-4 h-4" />
        </a>
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/15 text-amber-300 shrink-0">
            <ImageIcon className="w-3.5 h-3.5" />
          </span>
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#F1F5FB] whitespace-nowrap shrink-0">
            Kare Baskı
          </span>
        </div>
      </div>

      {/* Zone 2: Concise single-line workspace action links */}
      <nav className="hidden md:flex items-center gap-5 text-xs font-medium text-slate-400">
        <button
          type="button"
          onClick={onUploadClick}
          className="inline-flex items-center gap-1.5 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5 text-slate-400" />
          <span>Fotoğraf Ekle</span>
        </button>

        <button
          type="button"
          onClick={onToggleRuler}
          className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            showRuler ? 'text-[#8AB4F8] font-semibold' : 'hover:text-slate-100'
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
          <span>Cetvel</span>
        </button>

        <button
          type="button"
          onClick={onCycleCutMarks}
          className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            cutMarks !== 'none' ? 'text-[#8AB4F8] font-semibold' : 'hover:text-slate-100'
          }`}
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>
            {cutMarks === 'none'
              ? 'Kesim Çizgisi'
              : cutMarks === 'corners'
              ? 'Kesim: Köşe'
              : 'Kesim: Izgara'}
          </span>
        </button>

        <button
          type="button"
          onClick={onResetLayout}
          className="inline-flex items-center gap-1.5 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
          <span>Varsayılan</span>
        </button>

        <button
          type="button"
          onClick={onPrint}
          className="inline-flex items-center gap-1.5 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5 text-slate-400" />
          <span>Yazdır</span>
        </button>
      </nav>

      {/* Zone 3: Single primary CTA */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onUploadClick}
          className="md:hidden px-3 py-2 text-xs font-medium text-slate-200 bg-white/[0.06] border border-white/[0.1] rounded-lg hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Yükle
        </button>
        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_20px_rgba(37,99,235,0.35)]"
        >
          <Download className="w-3.5 h-3.5" />
          <span>300 DPI İndir</span>
        </button>
      </div>
    </header>
  );
};

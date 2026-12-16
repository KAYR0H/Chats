import { Download, Home, Printer, Redo2, RotateCcw, Undo2 } from 'lucide-react';

interface HeaderProps {
  hasDocument: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isExporting: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onResetDocument: () => void;
  onPrint: () => void;
  onDownloadPdf: () => void;
}

export function Header({
  hasDocument,
  canUndo,
  canRedo,
  isExporting,
  onUndo,
  onRedo,
  onResetDocument,
  onPrint,
  onDownloadPdf,
}: HeaderProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-white/[0.08] bg-[#0B0F17]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/"
            title="Baskı Stüdyosu Ana Sayfa"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-slate-300 hover:bg-white/[0.1] hover:text-white transition-colors shrink-0"
          >
            <Home className="h-4 w-4" />
          </a>

          <button
            type="button"
            onClick={onResetDocument}
            className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            title="Ana ekrana dön"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/15 border border-blue-400/35 text-blue-300 shrink-0 shadow-[0_0_16px_rgba(59,130,246,0.2)]">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <path d="M8 13h8" />
                <path d="M8 17h5" />
              </svg>
            </span>
            <span className="font-display text-base font-bold tracking-tight text-white">
              Fatura Birleştirici
            </span>
          </button>
        </div>

        {hasDocument ? (
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1 border-r border-white/[0.08] pr-2 mr-1">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="Geri Al (Ctrl+Z)"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Undo2 className="h-4 w-4" />
                <span className="hidden md:inline">Geri Al</span>
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                title="Yinele (Ctrl+Y)"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Redo2 className="h-4 w-4" />
                <span className="hidden md:inline">Yinele</span>
              </button>
              <button
                type="button"
                onClick={onResetDocument}
                title="Yeni fatura yükle"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Yeni Dosya</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onPrint}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-slate-200 hover:bg-white/[0.1] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span className="hidden sm:inline">Yazdır</span>
            </button>

            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={isExporting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_18px_rgba(37,99,235,0.35)]"
            >
              <Download className="h-4 w-4" />
              <span>{isExporting ? 'Hazırlanıyor...' : 'PDF İndir'}</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">
              Tarayıcıda Yerel İşleme · Tek A4 Çıktı
            </span>
          </div>
        )}
      </div>
    </header>
  );
}

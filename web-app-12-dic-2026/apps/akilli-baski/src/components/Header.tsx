import React from 'react';
import { HelpCircle, Home } from 'lucide-react';
import { TabType } from '../types';

interface HeaderProps {
  activeTab: TabType;
  onSelectTab: (tab: TabType) => void;
  onOpenGuide: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onOpenGuide,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full max-w-full overflow-x-hidden bg-[#0B0F17]/85 backdrop-blur-xl border-b border-white/[0.08]">
      <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 min-w-0">
        {/* Zone 1: Studio Home + Wordmark */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <a
            href="/"
            title="Baskı Stüdyosu Ana Sayfa"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.1] transition-colors shrink-0"
          >
            <Home className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="flex items-center gap-1.5 shrink-0 cursor-pointer hover:opacity-90 active:scale-[0.98] transition-all text-left min-w-0"
            title="Sayfayı yenile"
          >
            <div className="w-7 h-7 rounded-lg overflow-hidden shadow-sm border border-slate-700/80 bg-slate-800 shrink-0">
              <img src="./app-logo.png" alt="Baskı Matik Logo" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-sm text-slate-100 tracking-tight whitespace-nowrap">
                Baskı Matik
              </span>
            </div>
          </button>
        </div>

        {/* Zone 2: Mobile Navigation Links aligned to the right */}
        <nav className="ml-auto flex items-center justify-end gap-0.5 text-xs font-medium min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => onSelectTab('photos')}
            className={`px-2 py-1.5 rounded-lg text-[11px] transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'photos'
                ? 'bg-blue-600/20 text-blue-400 font-semibold border border-blue-500/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            Fotoğraf Seç
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('pdf')}
            className={`px-2 py-1.5 rounded-lg text-[11px] transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'pdf'
                ? 'bg-blue-600/20 text-blue-400 font-semibold border border-blue-500/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            PDF Seç
          </button>
          <button
            type="button"
            onClick={onOpenGuide}
            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition-colors whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>Kılavuz</span>
          </button>
        </nav>
      </div>
    </header>
  );
};

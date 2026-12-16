import React from 'react';
import { Loader2, Sparkles, FileText, CheckCircle2 } from 'lucide-react';
import { ProgressState } from '../types';

interface ProcessingProgressModalProps {
  progress: ProgressState;
}

export const ProcessingProgressModal: React.FC<ProcessingProgressModalProps> = ({ progress }) => {
  if (!progress.isProcessing) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 text-center space-y-5">
        <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-4 border-slate-800" />
          <div
            className="absolute inset-0 rounded-full border-4 border-blue-500 border-t-transparent animate-spin"
            style={{ animationDuration: '1.2s' }}
          />
          <FileText className="w-6 h-6 text-blue-400" />
        </div>

        <div className="space-y-1.5">
          <h3 className="font-semibold text-slate-100 text-base">
            Baskı Dosyaları Hazırlanıyor
          </h3>
          <p className="text-xs text-slate-400 max-w-xs mx-auto truncate">
            {progress.stepMessage || 'Lütfen bekleyin, sayfalar ayrıştırılıyor...'}
          </p>
        </div>

        {/* Progress bar */}
        <div className="space-y-2">
          <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
            <div
              className="bg-blue-500 h-2.5 rounded-full transition-all duration-200 ease-out"
              style={{ width: `${Math.min(100, Math.max(5, progress.percent))}%` }}
            />
          </div>
          <div className="flex justify-between items-center text-[11px] font-mono text-slate-400">
            <span>İşleniyor</span>
            <span className="font-semibold text-blue-400">{progress.percent}%</span>
          </div>
        </div>

        <div className="text-[11px] text-slate-400">
          Dosyalarınız tamamen tarayıcınızda işlenir, sunucuya gönderilmez.
        </div>
      </div>
    </div>
  );
};

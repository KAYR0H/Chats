import React from 'react';
import {
  HardDrive,
  Printer,
  Trash2,
  FileText,
  Clock
} from 'lucide-react';
import { StoredOutputRecord } from '../utils/offlineStorage';

interface SavedOutputsPanelProps {
  records: StoredOutputRecord[];
  onOpenRecord: (record: StoredOutputRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
}

export const SavedOutputsPanel: React.FC<SavedOutputsPanelProps> = ({
  records,
  onOpenRecord,
  onDeleteRecord,
  onClearAll,
}) => {
  if (records.length === 0) return null;

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatRelativeTime = (timestamp: number) => {
    const diffMs = Date.now() - timestamp;
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Az önce';
    if (diffMin < 60) return `${diffMin} dk önce`;
    const date = new Date(timestamp);
    return date.toLocaleString('tr-TR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <section className="w-full min-w-0 bg-slate-900/75 border border-slate-800 rounded-2xl p-3.5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-100">
              Çevrimdışı Hazır Çıktılarım ({records.length})
            </h3>
            <p className="text-[11px] text-slate-400">
              Cihazınızda saklanır — internet olmadan dilediğiniz zaman açıp yazdırabilirsiniz.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClearAll}
          className="px-2.5 py-1.5 rounded-lg bg-red-950/30 hover:bg-red-900/45 text-red-400 border border-red-900/35 text-[11px] font-medium transition-colors flex items-center gap-1 shrink-0"
        >
          <Trash2 className="w-3 h-3" />
          <span>Geçmişi Temizle</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {records.map((rec) => {
          const totalSize = rec.oddPdf.sizeBytes + rec.evenPdf.sizeBytes;
          return (
            <div
              key={rec.id}
              onClick={() => onOpenRecord(rec)}
              className="group p-3 rounded-xl bg-slate-950/70 hover:bg-slate-950 border border-slate-800 hover:border-blue-500/40 transition-all cursor-pointer flex items-center justify-between gap-2.5 min-w-0"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-10 h-12 rounded-lg bg-slate-900 border border-slate-800 overflow-hidden flex items-center justify-center shrink-0">
                  {rec.oddPdf.thumbnailUrl ? (
                    <img
                      src={rec.oddPdf.thumbnailUrl}
                      alt={rec.title}
                      className="w-full h-full object-contain bg-white"
                    />
                  ) : (
                    <FileText className="w-5 h-5 text-blue-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="font-semibold text-xs text-slate-100 truncate" title={rec.title}>
                    {rec.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 font-mono">
                    <span className="text-blue-300 font-semibold">{rec.totalOriginalPages} Sayfa</span>
                    <span>·</span>
                    <span>{formatFileSize(totalSize)}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Clock className="w-3 h-3" />
                      {formatRelativeTime(rec.createdAt)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenRecord(rec);
                  }}
                  className="p-2 rounded-lg bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 text-xs font-semibold transition-colors flex items-center justify-center"
                  title="Hazır PDF çıktılarını aç ve yazdır"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteRecord(rec.id);
                  }}
                  className="p-2 rounded-lg bg-slate-900 hover:bg-red-950/50 text-slate-400 hover:text-red-400 border border-slate-800 transition-colors"
                  title="Kayıtlı çıktıyı sil"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

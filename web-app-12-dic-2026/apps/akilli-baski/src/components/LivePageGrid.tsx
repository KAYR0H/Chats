import React, { useState } from 'react';
import {
  Sparkles,
  Trash2,
  CheckSquare,
  Square,
  Plus,
  FileText,
  AlertCircle
} from 'lucide-react';
import { EditablePage } from '../types';
import { LivePageCard } from './LivePageCard';

interface LivePageGridProps {
  pages: EditablePage[];
  fileName: string;
  fileSizeBytes: number;
  onUpdatePages: (updatedPages: EditablePage[]) => void;
  onClear: () => void;
  onStartProcess: () => void;
  onAddFilesClick?: () => void;
}

export const LivePageGrid: React.FC<LivePageGridProps> = ({
  pages,
  fileName,
  fileSizeBytes,
  onUpdatePages,
  onClear,
  onStartProcess,
  onAddFilesClick,
}) => {
  const [activePreviewPage, setActivePreviewPage] = useState<EditablePage | null>(null);

  // Move page up
  const handleMoveUp = (index: number) => {
    if (index <= 0) return;
    const newPages = [...pages];
    const temp = newPages[index - 1];
    newPages[index - 1] = newPages[index];
    newPages[index] = temp;
    onUpdatePages(newPages);
  };

  // Move page down
  const handleMoveDown = (index: number) => {
    if (index >= pages.length - 1) return;
    const newPages = [...pages];
    const temp = newPages[index + 1];
    newPages[index + 1] = newPages[index];
    newPages[index] = temp;
    onUpdatePages(newPages);
  };

  // Rotate 90 degrees clockwise
  const handleRotate = (index: number) => {
    const newPages = [...pages];
    const currentRot = newPages[index].rotation || 0;
    newPages[index] = {
      ...newPages[index],
      rotation: (currentRot + 90) % 360,
    };
    onUpdatePages(newPages);
  };

  // Duplicate page
  const handleDuplicate = (index: number) => {
    const target = pages[index];
    const duplicated: EditablePage = {
      ...target,
      id: `copy-${target.id}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
      selected: true,
    };
    const newPages = [...pages];
    newPages.splice(index + 1, 0, duplicated);
    onUpdatePages(newPages);
  };

  // Delete page
  const handleDelete = (index: number) => {
    if (pages.length <= 1) {
      alert('En az 1 sayfa kalmalıdır.');
      return;
    }
    const newPages = pages.filter((_, i) => i !== index);
    onUpdatePages(newPages);
  };

  // Toggle single page selection
  const handleToggleSelect = (index: number) => {
    const newPages = [...pages];
    newPages[index] = {
      ...newPages[index],
      selected: !newPages[index].selected,
    };
    onUpdatePages(newPages);
  };

  // All selected calculation
  // "Tümünü seç herzaman tikli olarak gelsin ben kapatmak istediğimde kendim basarım"
  const allSelected = pages.length > 0 && pages.every((p) => p.selected !== false);
  const selectedCount = pages.filter((p) => p.selected !== false).length;

  const handleToggleSelectAll = () => {
    const nextState = !allSelected;
    onUpdatePages(pages.map((p) => ({ ...p, selected: nextState })));
  };

  // Delete selected pages
  const handleDeleteSelected = () => {
    if (selectedCount === 0) return;
    if (pages.length - selectedCount < 1) {
      alert('Tüm sayfaları silemezsiniz. En az 1 sayfa kalmalıdır.');
      return;
    }
    onUpdatePages(pages.filter((p) => p.selected === false));
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="w-full min-w-0 space-y-4 animate-in fade-in duration-200">
      {/* Top Document Header & Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-3.5 shadow-sm">
        {/* Top Row: File details cleanly bounded inside card */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <h3 className="font-semibold text-slate-100 text-sm truncate min-w-0" title={fileName}>
                {fileName}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30 whitespace-nowrap shrink-0">
                {pages.length} Sayfa
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 font-mono">
              <span>{formatFileSize(fileSizeBytes)}</span>
              <span>·</span>
              <span>{pages.length % 2 === 0 ? 'Çift Sayı' : 'Tek Sayı'}</span>
              <span>·</span>
              <span className="text-blue-400">Canlı Önizleme</span>
            </div>
          </div>
        </div>

        {/* Toolbar: Tümünü Seç + Temizle side-by-side and Page count on right */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                allSelected
                  ? 'bg-blue-600/15 border border-blue-500/30 text-blue-300'
                  : 'bg-slate-800 hover:bg-slate-750 border border-slate-700 text-slate-300'
              }`}
            >
              {allSelected ? (
                <CheckSquare className="w-4 h-4 text-blue-400 shrink-0" />
              ) : (
                <Square className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span>Tümünü Seç</span>
            </button>

            <button
              type="button"
              onClick={onClear}
              className="px-3.5 py-2 rounded-lg bg-red-950/30 hover:bg-red-900/50 text-red-400 hover:text-red-300 border border-red-900/40 text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Bu belgeyi kaldır ve temizle"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Temizle</span>
            </button>

            {selectedCount > 0 && selectedCount < pages.length && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="px-3 py-2 rounded-lg bg-red-950/40 hover:bg-red-900/50 text-red-300 text-xs font-medium border border-red-900/40 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Sil ({selectedCount})</span>
              </button>
            )}
          </div>

          <div className="text-[11px] text-slate-400 font-mono whitespace-nowrap ml-auto">
            {selectedCount} / {pages.length} Sayfa Seçili
          </div>
        </div>

        {/* Big Blue "İşlemi Başlat" Button */}
        <button
          type="button"
          onClick={onStartProcess}
          disabled={selectedCount === 0}
          className="w-full sm:w-auto sm:min-w-[260px] sm:ml-auto py-3 px-6 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>İşlemi Başlat ({selectedCount} Sayfa)</span>
        </button>
      </div>

      {/* Live Pages Grid: 2 cols on mobile, up to 5 cols on desktop */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3.5 w-full min-w-0">
        {pages.map((page, index) => (
          <LivePageCard
            key={page.id}
            page={page}
            displayNumber={index + 1}
            isFirst={index === 0}
            isLast={index === pages.length - 1}
            onMoveUp={() => handleMoveUp(index)}
            onMoveDown={() => handleMoveDown(index)}
            onRotate={() => handleRotate(index)}
            onDuplicate={() => handleDuplicate(index)}
            onDelete={() => handleDelete(index)}
            onToggleSelect={() => handleToggleSelect(index)}
            onClickPreview={() => setActivePreviewPage(page)}
          />
        ))}

        {/* "Sayfa Ekle" Card at the very end of the page grid */}
        {onAddFilesClick && (
          <div
            onClick={onAddFilesClick}
            className="group relative bg-slate-900/40 hover:bg-slate-900/80 border-2 border-dashed border-slate-700/80 hover:border-blue-500 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer transition-all shadow-sm hover:scale-[1.01]"
            title="Yeni sayfa ekle (PDF veya Fotoğraf)"
          >
            {/* Viewport identical to page preview aspect-3/4 */}
            <div className="relative aspect-3/4 p-3 flex flex-col items-center justify-center select-none">
              <div className="w-12 h-12 rounded-2xl bg-blue-600/15 border border-blue-500/25 text-blue-400 group-hover:bg-blue-600/25 group-hover:scale-110 flex items-center justify-center transition-all mb-2 shadow-xs">
                <Plus className="w-5 h-5" />
              </div>
              <div className="font-semibold text-slate-200 text-xs text-center">
                Sayfa Ekle
              </div>
              <div className="text-[10px] text-slate-400 text-center mt-1">
                PDF veya Fotoğraf
              </div>
            </div>

            {/* Bottom spacer toolbar matching LivePageCard toolbar height and padding */}
            <div className="px-2 py-1.5 bg-slate-950/40 border-t border-dashed border-slate-800 flex items-center justify-center text-slate-500 text-[11px] font-medium">
              <span>+ Belge / Resim Ekle</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Floating CTA Bar */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-lg">
        <div className="flex items-start sm:items-center gap-2 text-xs text-slate-400">
          <AlertCircle className="w-4 h-4 text-blue-400 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            {selectedCount} sayfa seçili. <strong>İşlemi Başlat</strong> butonuna dokunarak Canon G3030 için seçenekler penceresini açın.
          </span>
        </div>

        <button
          type="button"
          onClick={onStartProcess}
          disabled={selectedCount === 0}
          className="w-full sm:w-auto px-5 py-3 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          <span>İşlemi Başlat ({selectedCount} Sayfa)</span>
        </button>
      </div>

      {/* Enlarged Page Preview Modal */}
      {activePreviewPage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
          onClick={() => setActivePreviewPage(null)}
        >
          <div
            className="relative w-full max-w-md sm:max-w-xl bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-xs text-slate-300 pb-2 border-b border-slate-800">
              <span className="font-semibold">
                Sayfa Önizlemesi (Döndürme: {activePreviewPage.rotation}°)
              </span>
              <button
                onClick={() => setActivePreviewPage(null)}
                className="p-1 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="flex items-center justify-center max-h-[75vh] overflow-hidden bg-slate-950 p-2 rounded-xl">
              {activePreviewPage.thumbnailUrl ? (
                <img
                  src={activePreviewPage.thumbnailUrl}
                  alt="Sayfa Detayı"
                  style={{ transform: `rotate(${activePreviewPage.rotation}deg)` }}
                  className="max-h-[70vh] object-contain rounded transition-transform duration-200"
                />
              ) : (
                <div className="py-16 px-8 text-slate-400 text-xs font-mono">
                  Önizleme görüntüsü yüklenemedi.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

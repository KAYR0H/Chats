import React from 'react';
import {
  ArrowUp,
  ArrowDown,
  RotateCw,
  Copy,
  Trash2,
  CheckSquare,
  Square
} from 'lucide-react';
import { EditablePage } from '../types';

interface LivePageCardProps {
  page: EditablePage;
  displayNumber: number; // 1-indexed position in current document
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRotate: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggleSelect: () => void;
  onClickPreview: () => void;
}

export const LivePageCard: React.FC<LivePageCardProps> = ({
  page,
  displayNumber,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onRotate,
  onDuplicate,
  onDelete,
  onToggleSelect,
  onClickPreview,
}) => {
  return (
    <div
      className={`group relative bg-slate-900 border rounded-2xl overflow-hidden flex flex-col transition-all shadow-md ${
        page.selected
          ? 'border-blue-500 ring-2 ring-blue-500/20'
          : 'border-slate-800 hover:border-slate-700'
      }`}
    >
      {/* Top Bar Overlay: Selection toggle on left, Page badge #1 on right (2px offset and semi-transparent) */}
      <div className="absolute top-[2px] left-[2px] right-[2px] z-20 flex items-center justify-between pointer-events-none">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect();
          }}
          className="pointer-events-auto w-8 h-8 rounded-lg bg-slate-950/60 hover:bg-slate-900/90 backdrop-blur-sm border border-slate-700/50 text-slate-100 flex items-center justify-center transition-all shadow-sm active:scale-95"
          title="Bu sayfayı seç / seçimi kaldır"
        >
          {page.selected ? (
            <CheckSquare className="w-5 h-5 text-blue-400" />
          ) : (
            <Square className="w-5 h-5 text-slate-300" />
          )}
        </button>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-lg font-mono font-bold text-xs bg-slate-950/60 backdrop-blur-sm text-slate-200 border border-slate-700/50 shadow-sm">
            #{displayNumber}
          </span>
        </div>
      </div>

      {/* Main Page Viewport with live document content and rotation */}
      <div
        onClick={onClickPreview}
        className="relative aspect-3/4 p-3 bg-slate-950/60 flex items-center justify-center overflow-hidden cursor-pointer select-none"
      >
        <div
          className="relative w-full h-full flex items-center justify-center transition-transform duration-200"
          style={{ transform: `rotate(${page.rotation}deg)` }}
        >
          {page.thumbnailUrl ? (
            <img
              src={page.thumbnailUrl}
              alt={`Sayfa ${displayNumber}`}
              className="max-w-full max-h-full object-contain bg-white rounded-sm shadow-sm"
            />
          ) : (
            <div className="w-full h-full bg-white rounded-sm flex items-center justify-center text-slate-400 text-xs font-mono">
              Yükleniyor...
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Toolbar */}
      <div className="px-1.5 py-1.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-0.5 text-slate-400">
        {/* Left Action Group: Move Up, Move Down, Rotate */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={isFirst}
            onClick={(e) => {
              e.stopPropagation();
              onMoveUp();
            }}
            className="p-1 rounded-md hover:bg-slate-800 hover:text-slate-100 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-slate-400 transition-colors"
            title="Yukarı / Önceki sıraya taşı"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={isLast}
            onClick={(e) => {
              e.stopPropagation();
              onMoveDown();
            }}
            className="p-1 rounded-md hover:bg-slate-800 hover:text-slate-100 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-slate-400 transition-colors"
            title="Aşağı / Sonraki sıraya taşı"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRotate();
            }}
            className="p-1 rounded-md hover:bg-slate-800 hover:text-blue-400 transition-colors relative"
            title="90° Saat Yönünde Döndür"
          >
            <RotateCw className="w-3.5 h-3.5" />
            {page.rotation > 0 && (
              <span className="absolute -top-1 -right-1 text-[8px] font-mono font-bold bg-blue-600 text-white rounded-full w-3.5 h-3.5 flex items-center justify-center">
                {page.rotation / 90}
              </span>
            )}
          </button>
        </div>

        {/* Right Action Group: Duplicate, Delete */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="p-1 rounded-md hover:bg-slate-800 hover:text-emerald-400 transition-colors"
            title="Bu sayfayı çoğalt"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-1 rounded-md hover:bg-red-950/40 hover:text-red-400 transition-colors"
            title="Bu sayfayı sil"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

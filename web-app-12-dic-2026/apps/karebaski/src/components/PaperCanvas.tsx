import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  GripVertical,
  ZoomIn,
  ZoomOut,
  AlertTriangle,
  ImagePlus,
  Move,
} from 'lucide-react';
import { FILTER_OPTIONS } from '../data/presets';
import { CellConfig, LayoutConfig, PhotoAsset, SheetPage } from '../types/print';
import { calculateSheetGeometry, formatCm, getPaperDimensionsMm } from '../utils/geometry';

interface PaperCanvasProps {
  page: SheetPage;
  pagesCount: number;
  activePageIndex: number;
  layout: LayoutConfig;
  photos: PhotoAsset[];
  selectedCellIndex: number | null;
  showRuler: boolean;
  onSelectCell: (index: number | null) => void;
  onUpdateCell: (index: number, patch: Partial<CellConfig>) => void;
  onSwapCells: (fromIndex: number, toIndex: number) => void;
  onAssignPhotoToCell: (cellIndex: number, photoId: string) => void;
  onUploadToCell: (cellIndex: number) => void;
  onSwitchPage: (index: number) => void;
  onAddPage: () => void;
  onDeletePage: (index: number) => void;
}

export const PaperCanvas: React.FC<PaperCanvasProps> = ({
  page,
  pagesCount,
  activePageIndex,
  layout,
  photos,
  selectedCellIndex,
  showRuler,
  onSelectCell,
  onUpdateCell,
  onSwapCells,
  onAssignPhotoToCell,
  onUploadToCell,
  onSwitchPage,
  onAddPage,
  onDeletePage,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState({ width: 700, height: 640 });
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [panState, setPanState] = useState<{
    cellIndex: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    cellWidthPx: number;
    cellHeightPx: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewportSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geom = calculateSheetGeometry(layout);
  const paperMeta = getPaperDimensionsMm(layout);

  // Calculate base fit px per mm inside viewport
  const padX = showRuler ? 96 : 64;
  const padY = showRuler ? 96 : 64;
  const availW = Math.max(220, viewportSize.width - padX);
  const availH = Math.max(240, viewportSize.height - padY);

  const fitPxPerMm = Math.min(availW / geom.paperWidthMm, availH / geom.paperHeightMm);
  const pxPerMm = zoomMode === 'fit' ? fitPxPerMm : fitPxPerMm * zoomMode;

  const paperWPx = geom.paperWidthMm * pxPerMm;
  const paperHPx = geom.paperHeightMm * pxPerMm;

  const photoMap = new Map<string, PhotoAsset>();
  photos.forEach((p) => photoMap.set(p.id, p));

  const totalSlots = layout.cols * layout.rows;

  // Handle pointer pan inside selected cell
  useEffect(() => {
    if (!panState) return;
    const handleMove = (e: PointerEvent) => {
      const dx = e.clientX - panState.startX;
      const dy = e.clientY - panState.startY;
      const deltaPanX = (dx / panState.cellWidthPx) * 100;
      const deltaPanY = (dy / panState.cellHeightPx) * 100;
      const clampedX = Math.max(-50, Math.min(50, panState.origPanX + deltaPanX));
      const clampedY = Math.max(-50, Math.min(50, panState.origPanY + deltaPanY));
      onUpdateCell(panState.cellIndex, {
        panX: Math.round(clampedX * 10) / 10,
        panY: Math.round(clampedY * 10) / 10,
      });
    };
    const handleUp = () => setPanState(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [panState, onUpdateCell]);

  const out300W = Math.round((geom.paperWidthMm / 25.4) * 300);
  const out300H = Math.round((geom.paperHeightMm / 25.4) * 300);

  // Ruler ticks in cm
  const cmTicksX = Math.floor(geom.paperWidthMm / 10);
  const cmTicksY = Math.floor(geom.paperHeightMm / 10);

  const isDarkPaper =
    layout.paperColor.toLowerCase() === '#141416' ||
    layout.paperColor.toLowerCase() === '#000000';

  return (
    <main className="no-print order-1 lg:order-2 shrink-0 lg:shrink lg:flex-1 flex flex-col min-w-0 h-[48vh] min-h-[320px] lg:h-full bg-[#080C14]/80 relative overflow-hidden">
      {/* Top Workspace Strip: Pages + Zoom */}
      <div className="h-11 px-4 bg-[#0F1624]/80 backdrop-blur-xl border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
        {/* Multi-page tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {Array.from({ length: pagesCount }).map((_, idx) => {
            const active = idx === activePageIndex;
            return (
              <div
                key={idx}
                className={`inline-flex items-center rounded-lg border text-xs transition-colors shrink-0 ${
                  active
                    ? 'bg-blue-500/20 border-blue-400/50 text-white font-medium'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:border-white/[0.18]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSwitchPage(idx)}
                  className="px-2.5 py-1 whitespace-nowrap cursor-pointer"
                >
                  Sayfa {idx + 1}
                </button>
                {pagesCount > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeletePage(idx)}
                    title="Sayfayı sil"
                    className={`pr-1.5 pl-0.5 py-1 cursor-pointer ${
                      active ? 'text-blue-200 hover:text-white' : 'text-slate-400 hover:text-red-400'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={onAddPage}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-200 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-blue-400" />
            <span>Sayfa Ekle</span>
          </button>
        </div>

        {/* Workspace Zoom */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              setZoomMode((prev) =>
                prev === 'fit' ? 0.85 : Math.max(0.5, Math.round((prev - 0.15) * 100) / 100)
              )
            }
            title="Uzaklaştır"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoomMode('fit')}
            className={`px-2 py-1 text-[11px] font-mono-tabular rounded-lg cursor-pointer ${
              zoomMode === 'fit'
                ? 'bg-white/[0.1] text-white font-semibold border border-white/[0.1]'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            {zoomMode === 'fit' ? 'Sığdır' : `%${Math.round(zoomMode * 100)}`}
          </button>
          <button
            type="button"
            onClick={() =>
              setZoomMode((prev) =>
                prev === 'fit' ? 1.15 : Math.min(1.8, Math.round((prev + 0.15) * 100) / 100)
              )
            }
            title="Yakınlaştır"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Overflow Warning */}
      {geom.isOverflowing && (
        <div className="mx-auto mt-2 px-3 py-1.5 rounded-xl bg-amber-500/15 backdrop-blur-md border border-amber-400/35 text-amber-200 text-xs flex items-center gap-2 z-10">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          <span>
            {layout.sizingMode === 'fixed-cm'
              ? 'Seçilen cm boyutu bu kağıda sığmıyor; sağ panelden cm veya sütun/satır sayısını azaltın.'
              : 'Kenar boşluğu veya aralık değeri kağıt boyutunu aşıyor; hücreler sıkıştırıldı.'}
          </span>
        </div>
      )}

      {/* Center Paper Stage */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto flex items-center justify-center p-6 relative"
        onClick={(e) => {
          if (e.target === e.currentTarget) onSelectCell(null);
        }}
      >
        <div className="relative" style={{ width: paperWPx, height: paperHPx }}>
          {/* Top Ruler (cm) */}
          {showRuler && (
            <div
              className="absolute -top-6 left-0 right-0 h-5 border-b border-slate-500/40 select-none pointer-events-none"
              aria-hidden="true"
            >
              {Array.from({ length: cmTicksX + 1 }).map((_, cm) => {
                const leftPx = cm * 10 * pxPerMm;
                return (
                  <div
                    key={cm}
                    className="absolute bottom-0 border-l border-slate-400/50 h-2.5"
                    style={{ left: leftPx }}
                  >
                    <span className="absolute -top-3.5 left-0.5 text-[9px] font-mono-tabular text-slate-400">
                      {cm}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Left Ruler (cm) */}
          {showRuler && (
            <div
              className="absolute top-0 bottom-0 -left-6 w-5 border-r border-slate-500/40 select-none pointer-events-none"
              aria-hidden="true"
            >
              {Array.from({ length: cmTicksY + 1 }).map((_, cm) => {
                const topPx = cm * 10 * pxPerMm;
                return (
                  <div
                    key={cm}
                    className="absolute right-0 border-t border-slate-400/50 w-2.5"
                    style={{ top: topPx }}
                  >
                    <span className="absolute -left-3.5 -top-1.5 text-[9px] font-mono-tabular text-slate-400">
                      {cm}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Physical Paper Sheet */}
          <div
            className="w-full h-full relative shadow-[0_24px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/20 transition-[background-color] duration-150 overflow-hidden"
            style={{ backgroundColor: layout.paperColor }}
          >
            {/* Margin Guide (subtle hairline when cell selected) */}
            {selectedCellIndex !== null && (
              <div
                className="absolute pointer-events-none border border-dashed border-blue-400/45"
                style={{
                  left: geom.marginLeftMm * pxPerMm,
                  top: geom.marginTopMm * pxPerMm,
                  width: geom.usableWidthMm * pxPerMm,
                  height: geom.usableHeightMm * pxPerMm,
                }}
              />
            )}

            {/* Cells */}
            {Array.from({ length: totalSlots }).map((_, idx) => {
              const col = idx % layout.cols;
              const row = Math.floor(idx / layout.cols);
              const cell = page.cells[idx];
              const photo = cell?.photoId ? photoMap.get(cell.photoId) : undefined;

              const rawLeftPx =
                (geom.marginLeftMm + col * (geom.cellWidthMm + layout.gapXMm)) * pxPerMm;
              const rawRightPx =
                layout.gapXMm === 0
                  ? (geom.marginLeftMm + (col + 1) * geom.cellWidthMm) * pxPerMm
                  : rawLeftPx + geom.cellWidthMm * pxPerMm;

              const rawTopPx =
                (geom.marginTopMm + row * (geom.cellHeightMm + layout.gapYMm)) * pxPerMm;
              const rawBottomPx =
                layout.gapYMm === 0
                  ? (geom.marginTopMm + (row + 1) * geom.cellHeightMm) * pxPerMm
                  : rawTopPx + geom.cellHeightMm * pxPerMm;

              const leftPx = Math.round(rawLeftPx);
              const topPx = Math.round(rawTopPx);
              const cellWPx = Math.max(1, Math.round(rawRightPx) - leftPx);
              const cellHPx = Math.max(1, Math.round(rawBottomPx) - topPx);
              const radiusPx = layout.cornerRadiusMm * pxPerMm;
              const borderPx = layout.borderWidthMm * pxPerMm;

              const leftNeighborPhoto =
                col > 0 ? Boolean(page.cells[idx - 1]?.photoId) : false;
              const topNeighborPhoto =
                row > 0 ? Boolean(page.cells[idx - layout.cols]?.photoId) : false;
              const collapseLeftBorder =
                layout.gapXMm === 0 &&
                col > 0 &&
                layout.cornerRadiusMm === 0 &&
                !leftNeighborPhoto;
              const collapseTopBorder =
                layout.gapYMm === 0 &&
                row > 0 &&
                layout.cornerRadiusMm === 0 &&
                !topNeighborPhoto;

              const isSelected = selectedCellIndex === idx;
              const isDragTarget = dragOverIndex === idx;

              const effectiveFit =
                cell?.fitMode && cell.fitMode !== 'inherit'
                  ? cell.fitMode
                  : layout.globalFitMode;

              const filterObj = cell
                ? FILTER_OPTIONS.find((f) => f.id === cell.filter)
                : undefined;

              const isRotated90 = cell?.rotation === 90 || cell?.rotation === 270;

              return (
                <div
                  key={cell?.id || idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectCell(idx);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverIndex(null);
                    const droppedPhotoId = e.dataTransfer.getData('text/photo-id');
                    const droppedCellIndex = e.dataTransfer.getData('text/cell-index');
                    if (droppedPhotoId) {
                      onAssignPhotoToCell(idx, droppedPhotoId);
                    } else if (droppedCellIndex !== '') {
                      const fromIdx = parseInt(droppedCellIndex, 10);
                      if (!Number.isNaN(fromIdx) && fromIdx !== idx) {
                        onSwapCells(fromIdx, idx);
                      }
                    }
                  }}
                  className={`group absolute select-none transition-shadow ${
                    isSelected
                      ? 'ring-2 ring-blue-500 z-10'
                      : isDragTarget
                      ? 'ring-2 ring-emerald-500 z-10'
                      : 'hover:ring-1 hover:ring-blue-400/70'
                  }`}
                  style={{
                    left: leftPx,
                    top: topPx,
                    width: cellWPx,
                    height: cellHPx,
                    borderRadius: radiusPx,
                  }}
                >
                  {/* Cut marks */}
                  {layout.cutMarks === 'grid' && (
                    <div
                      className={`absolute inset-0 pointer-events-none border border-dashed border-zinc-900/35 z-20 ${
                        layout.gapXMm === 0 && col > 0 && layout.cornerRadiusMm === 0
                          ? 'border-l-0'
                          : ''
                      } ${
                        layout.gapYMm === 0 && row > 0 && layout.cornerRadiusMm === 0
                          ? 'border-t-0'
                          : ''
                      }`}
                      style={{ borderRadius: radiusPx }}
                    />
                  )}
                  {layout.cutMarks === 'corners' && (
                    <div className="absolute inset-0 pointer-events-none z-20">
                      <span className="absolute -top-1.5 -left-1.5 w-3 h-3 border-t border-l border-zinc-800/70" />
                      <span className="absolute -top-1.5 -right-1.5 w-3 h-3 border-t border-r border-zinc-800/70" />
                      <span className="absolute -bottom-1.5 -left-1.5 w-3 h-3 border-b border-l border-zinc-800/70" />
                      <span className="absolute -bottom-1.5 -right-1.5 w-3 h-3 border-b border-r border-zinc-800/70" />
                    </div>
                  )}

                  {/* Content Frame */}
                  <div
                    className="w-full h-full overflow-hidden relative flex items-center justify-center"
                    style={{
                      borderRadius: radiusPx,
                      border:
                        borderPx > 0 && photo
                          ? `${borderPx}px solid ${layout.borderColor}`
                          : undefined,
                    }}
                    onPointerDown={(e) => {
                      if (!photo || !cell) return;
                      if ((e.target as HTMLElement).closest('[data-drag-handle="true"]')) return;
                      onSelectCell(idx);
                      setPanState({
                        cellIndex: idx,
                        startX: e.clientX,
                        startY: e.clientY,
                        origPanX: cell.panX,
                        origPanY: cell.panY,
                        cellWidthPx: Math.max(1, cellWPx),
                        cellHeightPx: Math.max(1, cellHPx),
                      });
                    }}
                  >
                    {photo && cell ? (
                      (() => {
                        const targetW = isRotated90 ? cellHPx : cellWPx;
                        const targetH = isRotated90 ? cellWPx : cellHPx;
                        const imgAspect =
                          photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 1;
                        const boxAspect = targetW / Math.max(1, targetH);

                        let baseW = targetW;
                        let baseH = targetH;
                        if (effectiveFit === 'cover') {
                          if (imgAspect > boxAspect) {
                            baseH = targetH;
                            baseW = targetH * imgAspect;
                          } else {
                            baseW = targetW;
                            baseH = targetW / imgAspect;
                          }
                        } else {
                          if (imgAspect > boxAspect) {
                            baseW = targetW;
                            baseH = targetW / imgAspect;
                          } else {
                            baseH = targetH;
                            baseW = targetH * imgAspect;
                          }
                        }

                        return (
                          <div
                            className={`w-full h-full flex items-center justify-center ${
                              isSelected ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                            }`}
                            style={{
                              transform: `translate(${cell.panX}%, ${cell.panY}%) scale(${cell.zoom})`,
                              filter:
                                filterObj && filterObj.css !== 'none' ? filterObj.css : undefined,
                            }}
                          >
                            <img
                              src={photo.src}
                              alt={photo.name}
                              referrerPolicy="no-referrer"
                              draggable={false}
                              className="pointer-events-none select-none shrink-0"
                              style={{
                                width: `${baseW}px`,
                                height: `${baseH}px`,
                                maxWidth: 'none',
                                maxHeight: 'none',
                                transform: `rotate(${cell.rotation}deg) scaleX(${
                                  cell.flipX ? -1 : 1
                                })`,
                              }}
                            />
                          </div>
                        );
                      })()
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCell(idx);
                          onUploadToCell(idx);
                        }}
                        className={`w-full h-full flex flex-col items-center justify-center gap-1 border border-dashed transition-colors cursor-pointer ${
                          collapseLeftBorder ? 'border-l-0' : ''
                        } ${collapseTopBorder ? 'border-t-0' : ''} ${
                          isDarkPaper
                            ? 'border-zinc-700 bg-zinc-900/40 text-zinc-400 hover:border-blue-400 hover:text-blue-300'
                            : 'border-zinc-300 bg-zinc-50/70 text-zinc-400 hover:border-blue-500 hover:text-blue-600'
                        }`}
                        style={{ borderRadius: radiusPx }}
                      >
                        <ImagePlus className="w-4 h-4" />
                        <span className="text-[10px] font-mono-tabular font-medium">
                          #{idx + 1}
                        </span>
                      </button>
                    )}

                    {/* Swap Drag Handle on Hover / Selected */}
                    {photo && (
                      <div
                        data-drag-handle="true"
                        draggable
                        onDragStart={(e) => {
                          e.stopPropagation();
                          e.dataTransfer.setData('text/cell-index', String(idx));
                        }}
                        title="Başka hücreyle yer değiştirmek için sürükleyin"
                        className={`absolute top-1.5 left-1.5 p-1 rounded bg-[#0F1624]/85 border border-white/15 text-white cursor-move transition-opacity ${
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <GripVertical className="w-3 h-3" />
                      </div>
                    )}

                    {/* Pan Hint Badge when Selected */}
                    {photo && isSelected && cellWPx > 65 && (
                      <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#0F1624]/85 border border-white/15 text-white text-[9px] font-medium flex items-center gap-1 pointer-events-none">
                        <Move className="w-2.5 h-2.5" />
                        <span>Kaydır</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Live Measurement Readout Bar */}
      <div className="h-11 px-4 bg-[#0F1624]/80 backdrop-blur-xl border-t border-white/[0.08] flex items-center justify-between gap-4 text-xs shrink-0 overflow-x-auto">
        <div className="flex items-center gap-3 whitespace-nowrap">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-400/30 text-blue-200 font-mono-tabular text-[11px] font-medium">
            <span>G {formatCm(geom.cellWidthMm)} cm</span>
            <span className="text-blue-300/60" aria-hidden="true">
              ×
            </span>
            <span>Y {formatCm(geom.cellHeightMm)} cm</span>
          </div>

          <span className="text-slate-400 font-mono-tabular text-[11px]">
            {paperMeta.name} ({formatCm(geom.paperWidthMm)} × {formatCm(geom.paperHeightMm)} cm)
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-400 font-mono-tabular whitespace-nowrap">
          <span>
            {layout.cols} sütun × {layout.rows} satır ({totalSlots} fotoğraf)
          </span>
          <span aria-hidden="true">·</span>
          <span>
            300 DPI: {out300W}×{out300H} px
          </span>
        </div>
      </div>
    </main>
  );
};

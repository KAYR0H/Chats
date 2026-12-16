import React from 'react';
import { FILTER_OPTIONS } from '../data/presets';
import { LayoutConfig, PhotoAsset, SheetPage } from '../types/print';
import { calculateSheetGeometry } from '../utils/geometry';

interface PrintViewProps {
  pages: SheetPage[];
  layout: LayoutConfig;
  photos: PhotoAsset[];
}

export const PrintView: React.FC<PrintViewProps> = ({ pages, layout, photos }) => {
  const geom = calculateSheetGeometry(layout);
  const photoMap = new Map<string, PhotoAsset>();
  photos.forEach((p) => photoMap.set(p.id, p));

  const totalSlots = layout.cols * layout.rows;

  return (
    <div className="hidden print-only">
      <style>{`
        @page {
          size: ${geom.paperWidthMm}mm ${geom.paperHeightMm}mm;
          margin: 0;
        }
      `}</style>
      {pages.map((page) => (
        <div
          key={page.id}
          className="print-sheet relative overflow-hidden"
          style={{
            width: `${geom.paperWidthMm}mm`,
            height: `${geom.paperHeightMm}mm`,
            backgroundColor: layout.paperColor,
          }}
        >
          {Array.from({ length: totalSlots }).map((_, idx) => {
            const col = idx % layout.cols;
            const row = Math.floor(idx / layout.cols);
            const cell = page.cells[idx];
            const photo = cell?.photoId ? photoMap.get(cell.photoId) : undefined;

            const leftMm = geom.marginLeftMm + col * (geom.cellWidthMm + layout.gapXMm);
            const topMm = geom.marginTopMm + row * (geom.cellHeightMm + layout.gapYMm);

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
                className="absolute"
                style={{
                  left: `${leftMm}mm`,
                  top: `${topMm}mm`,
                  width: `${geom.cellWidthMm}mm`,
                  height: `${geom.cellHeightMm}mm`,
                  borderRadius: `${layout.cornerRadiusMm}mm`,
                }}
              >
                {layout.cutMarks === 'grid' && (
                  <div
                    className="absolute inset-0 border border-dashed border-zinc-900/35 z-20"
                    style={{ borderRadius: `${layout.cornerRadiusMm}mm` }}
                  />
                )}
                {layout.cutMarks === 'corners' && (
                  <div className="absolute inset-0 z-20">
                    <span className="absolute -top-1 -left-1 w-2.5 h-2.5 border-t border-l border-zinc-900/70" />
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 border-t border-r border-zinc-900/70" />
                    <span className="absolute -bottom-1 -left-1 w-2.5 h-2.5 border-b border-l border-zinc-900/70" />
                    <span className="absolute -bottom-1 -right-1 w-2.5 h-2.5 border-b border-r border-zinc-900/70" />
                  </div>
                )}

                {photo && cell && (() => {
                  const targetW = isRotated90 ? geom.cellHeightMm : geom.cellWidthMm;
                  const targetH = isRotated90 ? geom.cellWidthMm : geom.cellHeightMm;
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
                      className="w-full h-full overflow-hidden flex items-center justify-center"
                      style={{
                        borderRadius: `${layout.cornerRadiusMm}mm`,
                        border:
                          layout.borderWidthMm > 0
                            ? `${layout.borderWidthMm}mm solid ${layout.borderColor}`
                            : undefined,
                      }}
                    >
                      <div
                        className="w-full h-full flex items-center justify-center"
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
                          className="shrink-0"
                          style={{
                            width: `${baseW}mm`,
                            height: `${baseH}mm`,
                            maxWidth: 'none',
                            maxHeight: 'none',
                            transform: `rotate(${cell.rotation}deg) scaleX(${
                              cell.flipX ? -1 : 1
                            })`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};

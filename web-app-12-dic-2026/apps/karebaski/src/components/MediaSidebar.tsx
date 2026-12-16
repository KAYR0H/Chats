import React from 'react';
import { Plus, Trash2, CopyPlus, LayoutGrid, Sparkles, Eraser, Check } from 'lucide-react';
import { ARRANGE_PRESETS } from '../data/presets';
import { ArrangePreset, LayoutConfig, PhotoAsset } from '../types/print';

interface MediaSidebarProps {
  photos: PhotoAsset[];
  layout: LayoutConfig;
  selectedCellIndex: number | null;
  onUploadClick: () => void;
  onApplyPreset: (preset: ArrangePreset) => void;
  onSelectPhotoForCell: (photoId: string) => void;
  onFillAllWithPhoto: (photoId: string) => void;
  onRemovePhotoAsset: (photoId: string) => void;
  onAutoFillSequence: () => void;
  onClearAllCells: () => void;
  onDragStartPhoto: (photoId: string) => void;
}

export const MediaSidebar: React.FC<MediaSidebarProps> = ({
  photos,
  layout,
  selectedCellIndex,
  onUploadClick,
  onApplyPreset,
  onSelectPhotoForCell,
  onFillAllWithPhoto,
  onRemovePhotoAsset,
  onAutoFillSequence,
  onClearAllCells,
  onDragStartPhoto,
}) => {
  const isPresetActive = (p: ArrangePreset) =>
    layout.cols === p.cols &&
    layout.rows === p.rows &&
    Math.abs(layout.gapXMm - p.gapXMm) < 0.05 &&
    Math.abs(layout.gapYMm - p.gapYMm) < 0.05 &&
    Math.abs(layout.marginTopMm - p.marginTopMm) < 0.05 &&
    Math.abs(layout.marginLeftMm - p.marginLeftMm) < 0.05;

  return (
    <aside className="no-print order-3 lg:order-1 w-full lg:w-[296px] bg-[#0F1624]/75 backdrop-blur-xl border-t lg:border-t-0 lg:border-r border-white/[0.08] flex flex-col shrink-0 lg:h-full overflow-hidden">
      {/* Arrange Presets Section */}
      <div className="p-4 border-b border-white/[0.08]">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-xs font-semibold text-[#F1F5FB] flex items-center gap-1.5">
            <LayoutGrid className="w-3.5 h-3.5 text-amber-300" />
            <span>Hızlı Düzen Şablonları</span>
          </h2>
          <span className="text-[11px] font-mono-tabular text-slate-400">
            {layout.cols}×{layout.rows}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 max-h-[212px] overflow-y-auto pr-0.5">
          {ARRANGE_PRESETS.map((preset) => {
            const active = isPresetActive(preset);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset)}
                className={`group text-left p-2 rounded-xl border transition-all cursor-pointer flex items-start gap-2 ${
                  active
                    ? 'bg-blue-500/15 border-blue-400/50 text-white shadow-[0_0_18px_rgba(59,130,246,0.16)]'
                    : 'bg-white/[0.03] border-white/[0.08] hover:border-white/[0.18] hover:bg-white/[0.06] text-slate-200'
                }`}
              >
                {/* Mini Visual Grid Preview */}
                <div
                  className={`w-7 h-9 shrink-0 rounded-[4px] border p-0.5 grid gap-[1.5px] ${
                    active
                      ? 'bg-[#0B0F17]/90 border-blue-400/60'
                      : 'bg-[#0B0F17]/80 border-white/[0.12]'
                  }`}
                  style={{
                    gridTemplateColumns: `repeat(${preset.cols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${preset.rows}, minmax(0, 1fr))`,
                  }}
                  aria-hidden="true"
                >
                  {Array.from({ length: preset.cols * preset.rows }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`rounded-[1px] ${
                        active ? 'bg-blue-400' : 'bg-slate-600 group-hover:bg-slate-400'
                      }`}
                    />
                  ))}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold leading-tight truncate flex items-center justify-between gap-1">
                    <span className="truncate">{preset.name.split(' · ')[0]}</span>
                    {active && <Check className="w-3 h-3 text-blue-400 shrink-0" />}
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight mt-0.5 line-clamp-2">
                    {preset.name.split(' · ')[1] || preset.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Photo Pool Section */}
      <div className="flex-1 flex flex-col min-h-0 p-4">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h2 className="text-xs font-semibold text-[#F1F5FB]">Fotoğraf Havuzu</h2>
            <p className="text-[11px] text-slate-400">
              {selectedCellIndex !== null
                ? `Hücre #${selectedCellIndex + 1} için tıklayın veya sürükleyin`
                : 'Hücreye yerleştirmek için tıklayın'}
            </p>
          </div>
          <span className="text-[11px] font-mono-tabular text-slate-400">{photos.length}</span>
        </div>

        <button
          type="button"
          onClick={onUploadClick}
          className="w-full py-2.5 px-3 mb-3 rounded-xl border border-dashed border-white/[0.18] hover:border-blue-400/60 bg-white/[0.025] hover:bg-blue-500/10 text-xs font-medium text-slate-200 hover:text-blue-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4 text-blue-400" />
          <span>Cihazdan Fotoğraf Yükle</span>
        </button>

        {/* Quick batch actions */}
        <div className="grid grid-cols-2 gap-1.5 mb-3 shrink-0">
          <button
            type="button"
            onClick={onAutoFillSequence}
            disabled={photos.length === 0}
            className="px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.1] disabled:opacity-40 rounded-lg transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span>Sırayla Doldur</span>
          </button>
          <button
            type="button"
            onClick={onClearAllCells}
            className="px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.1] rounded-lg transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Eraser className="w-3 h-3 text-slate-400" />
            <span>Sayfayı Boşalt</span>
          </button>
        </div>

        {/* Thumbnails Grid */}
        <div className="flex-1 overflow-y-auto pr-0.5 min-h-[160px]">
          {photos.length === 0 ? (
            <div className="h-full min-h-[140px] rounded-xl border border-white/[0.08] bg-white/[0.025] flex flex-col items-center justify-center p-4 text-center">
              <p className="text-xs font-medium text-slate-300 mb-1">Henüz fotoğraf yok</p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Bilgisayarınızdan veya telefonunuzdan birden fazla fotoğraf sürükleyip bırakabilirsiniz.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 pb-2">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/photo-id', photo.id);
                    onDragStartPhoto(photo.id);
                  }}
                  className="group relative aspect-square rounded-lg overflow-hidden border border-white/[0.1] bg-[#0B0F17]/70 cursor-pointer hover:border-blue-400/70 transition-colors"
                  onClick={() => onSelectPhotoForCell(photo.id)}
                  title={`${photo.name} — Hücreye eklemek için tıklayın`}
                >
                  <img
                    src={photo.src}
                    alt={photo.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-1 bg-gradient-to-t from-black/85 via-black/45 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onFillAllWithPhoto(photo.id);
                      }}
                      title="Tüm hücrelere çoğalt"
                      className="p-1 rounded bg-[#0F1624]/90 border border-white/15 hover:bg-blue-500/80 text-white cursor-pointer"
                    >
                      <CopyPlus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemovePhotoAsset(photo.id);
                      }}
                      title="Havuzdan kaldır"
                      className="p-1 rounded bg-[#0F1624]/90 border border-white/15 hover:bg-red-500/80 text-red-300 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

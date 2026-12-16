import React, { useState } from 'react';
import {
  Lock,
  Unlock,
  RotateCw,
  FlipHorizontal2,
  CopyPlus,
  Trash2,
  Crosshair,
  SlidersHorizontal,
  FileText,
  Minus,
  Plus,
  AlignCenter,
  Maximize2,
} from 'lucide-react';
import { FILTER_OPTIONS, PAPER_COLORS, PAPER_PRESETS, QUICK_CM_SIZES } from '../data/presets';
import {
  CellConfig,
  CutMarksMode,
  FitMode,
  GridAlign,
  LayoutConfig,
  PhotoAsset,
  SizingMode,
} from '../types/print';
import { calculateMaxFitCm, calculateSheetGeometry, formatCm, formatMm } from '../utils/geometry';

interface InspectorSidebarProps {
  layout: LayoutConfig;
  selectedCellIndex: number | null;
  selectedCell: CellConfig | null;
  selectedPhoto: PhotoAsset | null;
  onUpdateLayout: (patch: Partial<LayoutConfig>) => void;
  onUpdateCell: (index: number, patch: Partial<CellConfig>) => void;
  onFillAllWithPhoto: (photoId: string) => void;
  onClearCell: (index: number) => void;
  onUploadToCell: (index: number) => void;
}

export const InspectorSidebar: React.FC<InspectorSidebarProps> = ({
  layout,
  selectedCellIndex,
  selectedCell,
  selectedPhoto,
  onUpdateLayout,
  onUpdateCell,
  onFillAllWithPhoto,
  onClearCell,
  onUploadToCell,
}) => {
  const [activeTab, setActiveTab] = useState<'paper' | 'cell'>('paper');

  const geom = calculateSheetGeometry(layout);

  const handleBulkCmChange = (axis: 'w' | 'h', rawVal: number) => {
    const val = Math.max(0.5, Math.min(30, Math.round(rawVal * 10) / 10));
    if (layout.lockCellAspect) {
      const ratio = layout.cellHeightCm / Math.max(0.5, layout.cellWidthCm);
      if (axis === 'w') {
        const nextH = Math.max(0.5, Math.min(30, Math.round(val * ratio * 10) / 10));
        onUpdateLayout({
          sizingMode: 'fixed-cm',
          cellWidthCm: val,
          cellHeightCm: nextH,
        });
      } else {
        const nextW = Math.max(0.5, Math.min(30, Math.round((val / ratio) * 10) / 10));
        onUpdateLayout({
          sizingMode: 'fixed-cm',
          cellWidthCm: nextW,
          cellHeightCm: val,
        });
      }
    } else if (axis === 'w') {
      onUpdateLayout({ sizingMode: 'fixed-cm', cellWidthCm: val });
    } else {
      onUpdateLayout({ sizingMode: 'fixed-cm', cellHeightCm: val });
    }
  };

  const handleFitToPaper = () => {
    const { maxWcm, maxHcm } = calculateMaxFitCm(layout);
    const squareSide = Math.max(0.5, Math.min(maxWcm, maxHcm));
    onUpdateLayout({
      sizingMode: 'fixed-cm',
      cellWidthCm: layout.lockCellAspect ? squareSide : maxWcm,
      cellHeightCm: layout.lockCellAspect ? squareSide : maxHcm,
      gridAlign: 'center',
    });
  };

  const handleGapChange = (axis: 'x' | 'y', value: number) => {
    const clamped = Math.max(0, Math.min(40, Math.round(value * 10) / 10));
    if (layout.lockGap) {
      onUpdateLayout({ gapXMm: clamped, gapYMm: clamped });
    } else if (axis === 'x') {
      onUpdateLayout({ gapXMm: clamped });
    } else {
      onUpdateLayout({ gapYMm: clamped });
    }
  };

  const handleMarginChange = (side: 'top' | 'bottom' | 'left' | 'right' | 'all', value: number) => {
    const clamped = Math.max(0, Math.min(50, Math.round(value * 10) / 10));
    if (side === 'all' || layout.lockMargin) {
      onUpdateLayout({
        marginTopMm: clamped,
        marginBottomMm: clamped,
        marginLeftMm: clamped,
        marginRightMm: clamped,
      });
    } else if (side === 'top') {
      onUpdateLayout({ marginTopMm: clamped });
    } else if (side === 'bottom') {
      onUpdateLayout({ marginBottomMm: clamped });
    } else if (side === 'left') {
      onUpdateLayout({ marginLeftMm: clamped });
    } else {
      onUpdateLayout({ marginRightMm: clamped });
    }
  };

  return (
    <aside className="no-print order-2 lg:order-3 w-full lg:w-[340px] bg-[#0F1624]/75 backdrop-blur-xl border-t lg:border-t-0 lg:border-l border-white/[0.08] flex flex-col shrink-0 lg:h-full overflow-hidden">
      {/* Inspector Tab Switcher */}
      <div className="p-3 border-b border-white/[0.08] shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 bg-white/[0.04] border border-white/[0.06] rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('paper')}
            className={`py-1.5 px-2.5 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'paper'
                ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Kağıt & Toplu cm</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cell')}
            className={`py-1.5 px-2.5 text-xs font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'cell'
                ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              Fotoğraf {selectedCellIndex !== null ? `#${selectedCellIndex + 1}` : 'Ayarı'}
            </span>
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === 'paper' ? (
          <>
            {/* 1. BULK CM SIZING SYSTEM */}
            <section className="p-3.5 rounded-xl bg-white/[0.035] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#F1F5FB]">
                  Toplu Fotoğraf Boyutlandırma (cm)
                </h3>
                <span className="text-[11px] font-mono-tabular font-semibold text-[#8AB4F8]">
                  {formatCm(geom.cellWidthMm)}×{formatCm(geom.cellHeightMm)} cm
                </span>
              </div>

              {/* Sizing Mode Switch */}
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-white/[0.04] border border-white/[0.06] rounded-lg">
                {(
                  [
                    { id: 'fixed-cm', label: 'Sabit cm (Ortala)' },
                    { id: 'auto-margin', label: 'Kenar Boşluğuna Göre' },
                  ] as { id: SizingMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdateLayout({ sizingMode: mode.id })}
                    className={`py-1.5 px-2 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                      layout.sizingMode === mode.id
                        ? 'bg-[#1D283E] text-white border border-white/[0.12] font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {layout.sizingMode === 'fixed-cm' && (
                <>
                  {/* Quick cm size chips */}
                  <div>
                    <div className="text-[10px] font-medium text-slate-400 mb-1.5">
                      Hızlı Ölçüler (Tüm Fotoğraflar)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {QUICK_CM_SIZES.map((sz) => {
                        const active =
                          Math.abs(layout.cellWidthCm - sz.w) < 0.05 &&
                          Math.abs(layout.cellHeightCm - sz.h) < 0.05;
                        return (
                          <button
                            key={sz.id}
                            type="button"
                            onClick={() =>
                              onUpdateLayout({
                                sizingMode: 'fixed-cm',
                                cellWidthCm: sz.w,
                                cellHeightCm: sz.h,
                                lockCellAspect: sz.w === sz.h,
                              })
                            }
                            className={`py-1.5 px-1.5 rounded-lg border text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                              active
                                ? 'bg-blue-600 border-blue-400/50 text-white font-semibold shadow-[0_0_14px_rgba(37,99,235,0.3)]'
                                : 'bg-white/[0.04] border-white/[0.08] hover:border-white/[0.18] text-slate-200'
                            }`}
                          >
                            {sz.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Direct Width & Height cm Steppers + Sliders */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">Özel cm Ayarı</span>
                      <button
                        type="button"
                        onClick={() => {
                          const nextLock = !layout.lockCellAspect;
                          if (nextLock) {
                            onUpdateLayout({
                              lockCellAspect: true,
                              cellHeightCm: layout.cellWidthCm,
                            });
                          } else {
                            onUpdateLayout({ lockCellAspect: false });
                          }
                        }}
                        className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                          layout.lockCellAspect
                            ? 'text-[#8AB4F8]'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {layout.lockCellAspect ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                        <span>{layout.lockCellAspect ? 'Kare / Oran Kilitli' : 'Serbest Oran'}</span>
                      </button>
                    </div>

                    {/* Width cm */}
                    <div className="p-2.5 rounded-lg bg-[#0B0F17]/60 border border-white/[0.08] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-300">
                          Genişlik (cm)
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleBulkCmChange('w', layout.cellWidthCm - 0.1)}
                            className="w-6 h-6 rounded border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={0.5}
                            max={30}
                            step={0.1}
                            value={layout.cellWidthCm}
                            onChange={(e) =>
                              handleBulkCmChange('w', parseFloat(e.target.value) || 0.5)
                            }
                            className="w-14 text-center py-0.5 text-xs font-mono-tabular font-semibold text-white bg-white/[0.06] border border-white/[0.12] rounded focus:outline-none focus:border-blue-400"
                          />
                          <button
                            type="button"
                            onClick={() => handleBulkCmChange('w', layout.cellWidthCm + 0.1)}
                            className="w-6 h-6 rounded border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={15}
                        step={0.1}
                        value={Math.min(15, layout.cellWidthCm)}
                        onChange={(e) => handleBulkCmChange('w', parseFloat(e.target.value))}
                        className="w-full studio-slider"
                      />
                    </div>

                    {/* Height cm */}
                    <div className="p-2.5 rounded-lg bg-[#0B0F17]/60 border border-white/[0.08] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-300">
                          Yükseklik (cm)
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleBulkCmChange('h', layout.cellHeightCm - 0.1)}
                            className="w-6 h-6 rounded border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={0.5}
                            max={30}
                            step={0.1}
                            value={layout.cellHeightCm}
                            onChange={(e) =>
                              handleBulkCmChange('h', parseFloat(e.target.value) || 0.5)
                            }
                            className="w-14 text-center py-0.5 text-xs font-mono-tabular font-semibold text-white bg-white/[0.06] border border-white/[0.12] rounded focus:outline-none focus:border-blue-400"
                          />
                          <button
                            type="button"
                            onClick={() => handleBulkCmChange('h', layout.cellHeightCm + 0.1)}
                            className="w-6 h-6 rounded border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={15}
                        step={0.1}
                        value={Math.min(15, layout.cellHeightCm)}
                        onChange={(e) => handleBulkCmChange('h', parseFloat(e.target.value))}
                        className="w-full studio-slider"
                      />
                    </div>
                  </div>

                  {/* Alignment on Paper */}
                  <div>
                    <div className="text-[10px] font-medium text-slate-400 mb-1 flex items-center gap-1">
                      <AlignCenter className="w-3 h-3" />
                      <span>Kağıt Üzerindeki Konum</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-0.5 bg-white/[0.04] border border-white/[0.06] rounded-lg">
                      {(
                        [
                          { id: 'center', label: 'Orta Merkez' },
                          { id: 'top-center', label: 'Üst Orta' },
                          { id: 'top-left', label: 'Üst Sol' },
                        ] as { id: GridAlign; label: string }[]
                      ).map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => onUpdateLayout({ gridAlign: al.id })}
                          className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                            layout.gridAlign === al.id
                              ? 'bg-[#1D283E] text-white border border-white/[0.12] font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {al.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick auto-fit button if overflowing */}
                  {geom.isOverflowing && (
                    <button
                      type="button"
                      onClick={handleFitToPaper}
                      className="w-full py-2 px-3 rounded-lg bg-amber-500/20 border border-amber-400/40 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Kağıda Sığacak Maksimum cm Yap</span>
                    </button>
                  )}
                </>
              )}
            </section>

            {/* 2. Grid Columns (Yan Yana) & Rows (Üstten Aşağı) */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-[#F1F5FB]">
                  Izgara (Yan Yana / Üstten Aşağı)
                </h3>
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {layout.cols * layout.rows} fotoğraf
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-white/[0.035] border border-white/[0.08]">
                  <div className="text-[11px] text-slate-400 mb-1.5">Sütun (Yan Yana)</div>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => onUpdateLayout({ cols: Math.max(1, layout.cols - 1) })}
                      className="w-7 h-7 rounded-lg bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-sm font-mono-tabular font-semibold text-white">
                      {layout.cols}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateLayout({ cols: Math.min(6, layout.cols + 1) })}
                      className="w-7 h-7 rounded-lg bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white/[0.035] border border-white/[0.08]">
                  <div className="text-[11px] text-slate-400 mb-1.5">Satır (Üstten Aşağı)</div>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => onUpdateLayout({ rows: Math.max(1, layout.rows - 1) })}
                      className="w-7 h-7 rounded-lg bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-sm font-mono-tabular font-semibold text-white">
                      {layout.rows}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateLayout({ rows: Math.min(10, layout.rows + 1) })}
                      className="w-7 h-7 rounded-lg bg-white/[0.05] border border-white/[0.1] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <hr className="border-white/[0.08]" />

            {/* 3. Spacing / Gaps Between Photos */}
            <section>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h3 className="text-xs font-semibold text-[#F1F5FB]">Fotoğraflar Arası Mesafe</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateLayout({ gapXMm: 0, gapYMm: 0 })}
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-medium transition-colors cursor-pointer ${
                      layout.gapXMm === 0 && layout.gapYMm === 0
                        ? 'bg-blue-600 border-blue-400/50 text-white'
                        : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:border-white/[0.18]'
                    }`}
                  >
                    Bitişik (0 mm)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextLock = !layout.lockGap;
                      if (nextLock) {
                        onUpdateLayout({ lockGap: true, gapYMm: layout.gapXMm });
                      } else {
                        onUpdateLayout({ lockGap: false });
                      }
                    }}
                    className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                      layout.lockGap ? 'text-[#8AB4F8]' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {layout.lockGap ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    <span>{layout.lockGap ? 'Eşit' : 'Bağımsız'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-white/[0.035] border border-white/[0.08] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-300 font-medium">
                      {layout.lockGap ? 'Tüm Aralıklar (mm)' : 'Yatay Aralık (Yan Yana)'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleGapChange('x', layout.gapXMm - 0.5)}
                        className="w-6 h-6 rounded border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                        title="0,5 mm azalt"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        step={0.1}
                        value={layout.gapXMm}
                        onChange={(e) => {
                          const parsed = parseFloat(e.target.value);
                          handleGapChange('x', Number.isNaN(parsed) ? 0 : parsed);
                        }}
                        className="w-12 text-center py-0.5 text-xs font-mono-tabular font-semibold text-white bg-white/[0.06] border border-white/[0.12] rounded focus:outline-none focus:border-blue-400"
                      />
                      <button
                        type="button"
                        onClick={() => handleGapChange('x', layout.gapXMm + 0.5)}
                        className="w-6 h-6 rounded border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                        title="0,5 mm artır"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    step={0.1}
                    value={Math.min(25, layout.gapXMm)}
                    onChange={(e) => handleGapChange('x', parseFloat(e.target.value))}
                    className="w-full studio-slider"
                  />
                </div>

                {!layout.lockGap && (
                  <div className="p-2.5 rounded-xl bg-white/[0.035] border border-white/[0.08] space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-300 font-medium">Dikey Aralık (Üst-Alt)</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleGapChange('y', layout.gapYMm - 0.5)}
                          className="w-6 h-6 rounded border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                          title="0,5 mm azalt"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={40}
                          step={0.1}
                          value={layout.gapYMm}
                          onChange={(e) => {
                            const parsed = parseFloat(e.target.value);
                            handleGapChange('y', Number.isNaN(parsed) ? 0 : parsed);
                          }}
                          className="w-12 text-center py-0.5 text-xs font-mono-tabular font-semibold text-white bg-white/[0.06] border border-white/[0.12] rounded focus:outline-none focus:border-blue-400"
                        />
                        <button
                          type="button"
                          onClick={() => handleGapChange('y', layout.gapYMm + 0.5)}
                          className="w-6 h-6 rounded border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-slate-200 flex items-center justify-center cursor-pointer"
                          title="0,5 mm artır"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={25}
                      step={0.1}
                      value={Math.min(25, layout.gapYMm)}
                      onChange={(e) => handleGapChange('y', parseFloat(e.target.value))}
                      className="w-full studio-slider"
                    />
                  </div>
                )}
              </div>
            </section>

            <hr className="border-white/[0.08]" />

            {/* 4. Paper Selection System */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-[#F1F5FB]">Kağıt Boyutu Seçimi</h3>
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {formatCm(geom.paperWidthMm)}×{formatCm(geom.paperHeightMm)} cm
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {PAPER_PRESETS.map((paper) => {
                  const active = layout.paperId === paper.id;
                  return (
                    <button
                      key={paper.id}
                      type="button"
                      onClick={() => onUpdateLayout({ paperId: paper.id })}
                      className={`text-left px-2.5 py-2 rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-500/15 border-blue-400/50 text-white'
                          : 'bg-white/[0.03] border-white/[0.08] hover:border-white/[0.18] text-slate-300'
                      }`}
                    >
                      <div className="text-[11px] font-semibold truncate">{paper.name}</div>
                      <div className="text-[10px] font-mono-tabular text-slate-400 truncate">
                        {paper.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>

              {layout.paperId === 'custom' && (
                <div className="mt-2.5 p-2.5 rounded-xl bg-white/[0.035] border border-white/[0.08] grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-medium text-slate-400 mb-1">
                      Genişlik (mm)
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={600}
                      step={0.5}
                      value={layout.customWidthMm}
                      onChange={(e) =>
                        onUpdateLayout({
                          customWidthMm: Math.max(20, parseFloat(e.target.value) || 20),
                        })
                      }
                      className="w-full px-2 py-1 text-xs font-mono-tabular text-white bg-white/[0.06] border border-white/[0.12] rounded-md focus:outline-none focus:border-blue-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-400 mb-1">
                      Yükseklik (mm)
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={600}
                      step={0.5}
                      value={layout.customHeightMm}
                      onChange={(e) =>
                        onUpdateLayout({
                          customHeightMm: Math.max(20, parseFloat(e.target.value) || 20),
                        })
                      }
                      className="w-full px-2 py-1 text-xs font-mono-tabular text-white bg-white/[0.06] border border-white/[0.12] rounded-md focus:outline-none focus:border-blue-400"
                    />
                  </div>
                </div>
              )}

              {/* Orientation & Paper Color */}
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex-1 grid grid-cols-2 gap-1 p-0.5 bg-white/[0.04] border border-white/[0.06] rounded-lg">
                  <button
                    type="button"
                    onClick={() => onUpdateLayout({ orientation: 'portrait' })}
                    className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      layout.orientation === 'portrait'
                        ? 'bg-[#1D283E] text-white border border-white/[0.12] font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Dikey
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateLayout({ orientation: 'landscape' })}
                    className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      layout.orientation === 'landscape'
                        ? 'bg-[#1D283E] text-white border border-white/[0.12] font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Yatay
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {PAPER_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      onClick={() => onUpdateLayout({ paperColor: c.value })}
                      className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                        layout.paperColor.toLowerCase() === c.value.toLowerCase()
                          ? 'ring-2 ring-blue-400 ring-offset-1 ring-offset-[#0F1624] scale-105 border-white/40'
                          : 'border-white/25 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.value }}
                    />
                  ))}
                </div>
              </div>
            </section>

            {/* 5. Page Margins (shown when auto-margin OR top-left/top-center alignment) */}
            {(layout.sizingMode === 'auto-margin' || layout.gridAlign !== 'center') && (
              <>
                <hr className="border-white/[0.08]" />
                <section>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-semibold text-[#F1F5FB]">Sayfa Kenar Boşluğu</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const nextLock = !layout.lockMargin;
                        if (nextLock) {
                          onUpdateLayout({
                            lockMargin: true,
                            marginBottomMm: layout.marginTopMm,
                            marginLeftMm: layout.marginTopMm,
                            marginRightMm: layout.marginTopMm,
                          });
                        } else {
                          onUpdateLayout({ lockMargin: false });
                        }
                      }}
                      className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                        layout.lockMargin ? 'text-[#8AB4F8]' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {layout.lockMargin ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3" />
                      )}
                      <span>{layout.lockMargin ? 'Eşit' : 'Ayrı'}</span>
                    </button>
                  </div>

                  {layout.lockMargin ? (
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-slate-400">Tüm Kenarlar</span>
                        <span className="font-mono-tabular font-medium text-white">
                          {formatMm(layout.marginTopMm)} mm
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={30}
                        step={0.5}
                        value={layout.marginTopMm}
                        onChange={(e) => handleMarginChange('all', parseFloat(e.target.value))}
                        className="w-full studio-slider"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: 'top' as const, label: 'Üst', val: layout.marginTopMm },
                        { key: 'bottom' as const, label: 'Alt', val: layout.marginBottomMm },
                        { key: 'left' as const, label: 'Sol', val: layout.marginLeftMm },
                        { key: 'right' as const, label: 'Sağ', val: layout.marginRightMm },
                      ].map((item) => (
                        <div
                          key={item.key}
                          className="p-2 rounded-lg bg-white/[0.035] border border-white/[0.08]"
                        >
                          <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                            <span>{item.label}</span>
                            <span className="font-mono-tabular font-medium text-white">
                              {formatMm(item.val)} mm
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={30}
                            step={0.5}
                            value={item.val}
                            onChange={(e) =>
                              handleMarginChange(item.key, parseFloat(e.target.value))
                            }
                            className="w-full studio-slider"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            <hr className="border-white/[0.08]" />

            {/* 6. Global Fit, Corner Radius, Border, Cut Marks */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold text-[#F1F5FB]">Görünüm ve Kesim</h3>

              <div>
                <div className="text-[11px] text-slate-400 mb-1">Fotoğraf Sığdırma</div>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-white/[0.04] border border-white/[0.06] rounded-lg">
                  {(['cover', 'contain'] as FitMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateLayout({ globalFitMode: mode })}
                      className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                        layout.globalFitMode === mode
                          ? 'bg-[#1D283E] text-white border border-white/[0.12] font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {mode === 'cover' ? 'Doldur (Kırp)' : 'Tam Sığdır'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-slate-400">Köşe Yuvarlatma</span>
                  <span className="font-mono-tabular font-medium text-white">
                    {formatMm(layout.cornerRadiusMm)} mm
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.5}
                  value={layout.cornerRadiusMm}
                  onChange={(e) =>
                    onUpdateLayout({ cornerRadiusMm: parseFloat(e.target.value) })
                  }
                  className="w-full studio-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-slate-400">Çerçeve Kalınlığı</span>
                  <span className="font-mono-tabular font-medium text-white">
                    {formatMm(layout.borderWidthMm)} mm
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={0.2}
                    value={layout.borderWidthMm}
                    onChange={(e) =>
                      onUpdateLayout({ borderWidthMm: parseFloat(e.target.value) })
                    }
                    className="flex-1 studio-slider"
                  />
                  <input
                    type="color"
                    value={layout.borderColor}
                    onChange={(e) => onUpdateLayout({ borderColor: e.target.value })}
                    title="Çerçeve rengi"
                    className="w-6 h-6 rounded border border-white/20 cursor-pointer p-0 bg-transparent"
                  />
                </div>
              </div>

              <div>
                <div className="text-[11px] text-slate-400 mb-1">Kesim Çizgisi</div>
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-white/[0.04] border border-white/[0.06] rounded-lg">
                  {(
                    [
                      { id: 'none', label: 'Yok' },
                      { id: 'corners', label: 'Köşe' },
                      { id: 'grid', label: 'Izgara' },
                    ] as { id: CutMarksMode; label: string }[]
                  ).map((cm) => (
                    <button
                      key={cm.id}
                      type="button"
                      onClick={() => onUpdateLayout({ cutMarks: cm.id })}
                      className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                        layout.cutMarks === cm.id
                          ? 'bg-[#1D283E] text-white border border-white/[0.12] font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {cm.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </>
        ) : (
          /* TAB 2: Selected Cell Photo Editor */
          <div className="space-y-4">
            {selectedCellIndex === null || !selectedCell ? (
              <div className="p-4 rounded-xl bg-white/[0.035] border border-white/[0.08] text-center">
                <p className="text-xs font-medium text-slate-200 mb-1">Hücre Seçilmedi</p>
                <p className="text-[11px] text-slate-400">
                  Yakınlaştırmak, döndürmek veya filtre uygulamak için kağıt üzerindeki bir fotoğrafa tıklayın.
                </p>
              </div>
            ) : !selectedPhoto ? (
              <div className="p-4 rounded-xl bg-white/[0.035] border border-white/[0.08] text-center space-y-2.5">
                <p className="text-xs font-medium text-white">
                  Hücre #{selectedCellIndex + 1} Boş
                </p>
                <p className="text-[11px] text-slate-400">
                  Fotoğraf havuzundan bir fotoğrafa tıklayın veya cihazdan yeni fotoğraf yükleyin.
                </p>
                <button
                  type="button"
                  onClick={() => onUploadToCell(selectedCellIndex)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer shadow-[0_0_16px_rgba(37,99,235,0.3)]"
                >
                  Fotoğraf Seç
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                  <img
                    src={selectedPhoto.src}
                    alt={selectedPhoto.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-lg object-cover border border-white/[0.12] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">
                      Hücre #{selectedCellIndex + 1} · {selectedPhoto.name}
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-400">
                      {formatCm(geom.cellWidthMm)} × {formatCm(geom.cellHeightMm)} cm
                    </div>
                  </div>
                </div>

                {/* Zoom & Pan */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-200">Yakınlaştırma</span>
                    <span className="font-mono-tabular text-slate-400">
                      {selectedCell.zoom.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.05}
                    value={selectedCell.zoom}
                    onChange={(e) =>
                      onUpdateCell(selectedCellIndex, { zoom: parseFloat(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCell(selectedCellIndex, { zoom: 1, panX: 0, panY: 0 })
                    }
                    className="w-full py-1.5 px-2.5 text-[11px] font-medium text-slate-200 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.1] rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-blue-400" />
                    <span>Konumu ve Yakınlaştırmayı Ortala</span>
                  </button>
                </div>

                <hr className="border-white/[0.08]" />

                {/* Rotate & Flip */}
                <div>
                  <div className="text-xs font-semibold text-[#F1F5FB] mb-2">Döndür ve Çevir</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCell(selectedCellIndex, {
                          rotation: ((selectedCell.rotation + 90) % 360) as 0 | 90 | 180 | 270,
                        })
                      }
                      className="py-2 px-3 rounded-lg bg-white/[0.04] border border-white/[0.08] hover:bg-white/[0.1] text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>90° Döndür</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCell(selectedCellIndex, { flipX: !selectedCell.flipX })
                      }
                      className={`py-2 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
                        selectedCell.flipX
                          ? 'bg-blue-500/15 border-blue-400/50 text-blue-200'
                          : 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.1] text-slate-200'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>Yatay Ayna</span>
                    </button>
                  </div>
                </div>

                <hr className="border-white/[0.08]" />

                {/* Cell Fit Mode Override */}
                <div>
                  <div className="text-xs font-semibold text-[#F1F5FB] mb-1.5">Hücre Sığdırma</div>
                  <div className="grid grid-cols-3 gap-1 p-0.5 bg-white/[0.04] border border-white/[0.06] rounded-lg">
                    {(
                      [
                        { id: 'inherit', label: 'Genel' },
                        { id: 'cover', label: 'Doldur' },
                        { id: 'contain', label: 'Sığdır' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onUpdateCell(selectedCellIndex, { fitMode: m.id })}
                        className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                          selectedCell.fitMode === m.id
                            ? 'bg-[#1D283E] text-white border border-white/[0.12] font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Color Filter */}
                <div>
                  <div className="text-xs font-semibold text-[#F1F5FB] mb-1.5">Renk Efekti</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FILTER_OPTIONS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onUpdateCell(selectedCellIndex, { filter: f.id })}
                        className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                          selectedCell.filter === f.id
                            ? 'bg-blue-500/15 border-blue-400/50 text-blue-200 font-semibold'
                            : 'bg-white/[0.03] border-white/[0.08] hover:bg-white/[0.08] text-slate-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <hr className="border-white/[0.08]" />

                {/* Batch / Clear */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onFillAllWithPhoto(selectedPhoto.id)}
                    className="py-2 px-2.5 rounded-lg bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.1] text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CopyPlus className="w-3.5 h-3.5 text-blue-400" />
                    <span>Tümüne Yay</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearCell(selectedCellIndex)}
                    className="py-2 px-2.5 rounded-lg bg-red-500/15 border border-red-400/35 hover:bg-red-500/25 text-xs font-medium text-red-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hücreyi Boşalt</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

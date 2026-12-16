import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Layers,
  LayoutGrid,
  Maximize2,
  Rows3,
  X,
} from 'lucide-react';
import { VirtualBookletViewer } from './VirtualBookletViewer';
import {
  A4_LANDSCAPE_HEIGHT_MM,
  A4_LANDSCAPE_WIDTH_MM,
  BookletImpositionPlan,
  BookletSettings,
  BookletSlot,
  SheetSide,
  computeSpreadPlacementPct,
} from '../lib/booklet';

interface FlattenedSheetSide {
  id: string;
  sheetNumber: number;
  side: SheetSide['side'];
  left: BookletSlot;
  right: BookletSlot;
}

interface SheetPreviewGridProps {
  plan: BookletImpositionPlan;
  settings: BookletSettings;
  thumbnails: Record<number, string>;
  renderedCount: number;
  totalSourcePages: number;
}

interface HalfPageSlotProps {
  slot: BookletSlot;
  thumbnails: Record<number, string>;
  large?: boolean;
}

const HalfPageSlot: React.FC<HalfPageSlotProps> = ({ slot, thumbnails, large }) => {
  if (slot.isBlank || slot.sourcePageNumber === null) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center border border-dashed border-slate-300 bg-slate-50/80 text-center">
        <span
          className={`font-display font-medium text-slate-400 ${
            large ? 'text-sm' : 'text-[11px]'
          }`}
        >
          Boş Sayfa
        </span>
        <span
          className={`mt-0.5 font-mono text-slate-400/90 tabular-nums ${
            large ? 'text-xs' : 'text-[10px]'
          }`}
        >
          Kitapçık s.{slot.bookletPageNumber}
        </span>
      </div>
    );
  }

  const src = thumbnails[slot.sourcePageNumber];
  if (!src) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 text-slate-400">
        <span className="font-mono text-xs tabular-nums">Sayfa {slot.sourcePageNumber}</span>
        <span className="mt-1 text-[10px] text-slate-400">Önizleme hazırlanıyor...</span>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-white">
      <img
        src={src}
        alt={`Sayfa ${slot.sourcePageNumber}`}
        referrerPolicy="no-referrer"
        draggable={false}
        className="h-full w-full object-contain"
      />
    </div>
  );
};

interface A4SheetCanvasProps {
  item: FlattenedSheetSide;
  settings: BookletSettings;
  thumbnails: Record<number, string>;
  large?: boolean;
}

const A4SheetCanvas: React.FC<A4SheetCanvasProps> = ({
  item,
  settings,
  thumbnails,
  large = false,
}) => {
  const outerXPercent = (settings.outerMarginMm / A4_LANDSCAPE_WIDTH_MM) * 100;
  const outerYPercent = (settings.outerMarginMm / A4_LANDSCAPE_HEIGHT_MM) * 100;
  const gutterPercent = (settings.gutterMm / A4_LANDSCAPE_WIDTH_MM) * 100;
  const placement = computeSpreadPlacementPct(
    settings.scalePercent,
    settings.position
  );
  const isScaledDown = settings.scalePercent < 100;

  return (
    <div className="relative aspect-[297/210] w-full overflow-hidden rounded-lg bg-white shadow-[0_10px_30px_rgba(0,0,0,0.45)] ring-1 ring-black/10">
      {/* Scaled & positioned 2-up spread container */}
      <div
        className={`absolute transition-[left,top,width,height] duration-150 ${
          isScaledDown ? 'ring-1 ring-dashed ring-slate-300' : ''
        }`}
        style={{
          left: `${placement.leftPct}%`,
          top: `${placement.topPct}%`,
          width: `${placement.widthPct}%`,
          height: `${placement.heightPct}%`,
          paddingLeft: `${outerXPercent}%`,
          paddingRight: `${outerXPercent}%`,
          paddingTop: `${outerYPercent}%`,
          paddingBottom: `${outerYPercent}%`,
        }}
      >
        {/* Center fold dashed line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-px -translate-x-1/2 border-l border-dashed border-slate-400/55"
        />

        {/* Optional top and bottom fold ticks */}
        {settings.showFoldMarks && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1/2 z-20 h-[2.5%] w-[1.5px] -translate-x-1/2 bg-slate-600"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-1/2 z-20 h-[2.5%] w-[1.5px] -translate-x-1/2 bg-slate-600"
            />
          </>
        )}

        {/* Left & right half-sheet containers */}
        <div
          className="grid h-full w-full grid-cols-2"
          style={{ columnGap: `${gutterPercent}%` }}
        >
          <div className="h-full w-full overflow-hidden">
            <HalfPageSlot slot={item.left} thumbnails={thumbnails} large={large} />
          </div>
          <div className="h-full w-full overflow-hidden">
            <HalfPageSlot slot={item.right} thumbnails={thumbnails} large={large} />
          </div>
        </div>
      </div>
    </div>
  );
};

function formatSlotLabel(slot: BookletSlot): string {
  if (slot.isBlank || slot.sourcePageNumber === null) {
    return `${slot.bookletPageNumber} (Boş)`;
  }
  return slot.sourcePageNumber === slot.bookletPageNumber
    ? `${slot.sourcePageNumber}`
    : `${slot.bookletPageNumber} (Kaynak ${slot.sourcePageNumber})`;
}

export const SheetPreviewGrid: React.FC<SheetPreviewGridProps> = ({
  plan,
  settings,
  thumbnails,
  renderedCount,
  totalSourcePages,
}) => {
  const [previewTab, setPreviewTab] = useState<'sheets' | 'booklet'>('sheets');
  const [sideFilter, setSideFilter] = useState<'all' | 'front' | 'back'>('all');
  const [density, setDensity] = useState<'comfortable' | 'compact'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024
      ? 'compact'
      : 'comfortable'
  );
  const hasManualDensityRef = useRef(false);
  const [zoomedId, setZoomedId] = useState<string | null>(null);

  useEffect(() => {
    const handleResize = () => {
      if (hasManualDensityRef.current) return;
      setDensity(window.innerWidth < 1024 ? 'compact' : 'comfortable');
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleSelectDensity = (next: 'comfortable' | 'compact') => {
    hasManualDensityRef.current = true;
    setDensity(next);
  };

  const allSides = useMemo<FlattenedSheetSide[]>(() => {
    const list: FlattenedSheetSide[] = [];
    for (const sheet of plan.sheets) {
      list.push({
        id: `${sheet.sheetNumber}-front`,
        sheetNumber: sheet.sheetNumber,
        side: 'front',
        left: sheet.front.left,
        right: sheet.front.right,
      });
      list.push({
        id: `${sheet.sheetNumber}-back`,
        sheetNumber: sheet.sheetNumber,
        side: 'back',
        left: sheet.back.left,
        right: sheet.back.right,
      });
    }
    return list;
  }, [plan.sheets]);

  const filteredSides = useMemo(() => {
    if (sideFilter === 'all') return allSides;
    return allSides.filter((item) => item.side === sideFilter);
  }, [allSides, sideFilter]);

  const zoomedIndex = zoomedId
    ? filteredSides.findIndex((item) => item.id === zoomedId)
    : -1;
  const zoomedItem = zoomedIndex >= 0 ? filteredSides[zoomedIndex] : null;

  useEffect(() => {
    if (!zoomedId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomedId(null);
      } else if (e.key === 'ArrowLeft' && zoomedIndex > 0) {
        setZoomedId(filteredSides[zoomedIndex - 1].id);
      } else if (e.key === 'ArrowRight' && zoomedIndex < filteredSides.length - 1) {
        setZoomedId(filteredSides[zoomedIndex + 1].id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomedId, zoomedIndex, filteredSides]);

  if (plan.selectedCount === 0) {
    return (
      <div className="m3-glass flex min-h-[420px] flex-1 flex-col items-center justify-center rounded-3xl border border-white/[0.09] p-10 text-center">
        <p className="font-display text-lg font-medium text-[#F1F5FB]">
          Önizlenecek sayfa seçilmedi
        </p>
        <p className="mt-1.5 max-w-md text-sm text-[#9AA6BD]">
          Soldaki sayfa aralığı alanından geçerli sayfa numaraları girerek kitapçık düzenini oluşturabilirsiniz.
        </p>
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 max-w-full flex-1 flex-col gap-3.5 sm:gap-5">
      {/* Toolbar */}
      <div className="m3-glass flex w-full min-w-0 flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-white/[0.08] px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {/* Primary Mode Switch: A4 Print Sheets vs Virtual Folded Booklet */}
          <div
            role="tablist"
            aria-label="Önizleme türü"
            className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.05] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'sheets'}
              onClick={() => setPreviewTab('sheets')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                previewTab === 'sheets'
                  ? 'bg-[#8AB4F8] text-[#061326]'
                  : 'text-[#CBD5E1] hover:text-[#F1F5FB]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Baskı Yaprakları
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'booklet'}
              onClick={() => setPreviewTab('booklet')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                previewTab === 'booklet'
                  ? 'bg-[#8AB4F8] text-[#061326]'
                  : 'text-[#CBD5E1] hover:text-[#F1F5FB]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Sanal Kitapçık
            </button>
          </div>

          {previewTab === 'sheets' && (
            <div
              role="tablist"
              aria-label="Yüz filtresi"
              className="inline-flex items-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.04] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={sideFilter === 'all'}
                onClick={() => setSideFilter('all')}
                className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap sm:px-3 ${
                  sideFilter === 'all'
                    ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                    : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
                }`}
              >
                Tümü ({allSides.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sideFilter === 'front'}
                onClick={() => setSideFilter('front')}
                className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap sm:px-3 ${
                  sideFilter === 'front'
                    ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                    : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
                }`}
              >
                Ön ({plan.sheetCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sideFilter === 'back'}
                onClick={() => setSideFilter('back')}
                className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap sm:px-3 ${
                  sideFilter === 'back'
                    ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                    : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
                }`}
              >
                Arka ({plan.sheetCount})
              </button>
            </div>
          )}

          {previewTab === 'sheets' && (
            <div className="hidden items-center gap-2 text-xs text-[#9AA6BD] tabular-nums sm:flex">
              <span>A4 Yatay · {plan.sheetCount} yaprak</span>
              {renderedCount < totalSourcePages && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Önizleme {renderedCount}/{totalSourcePages}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Density switcher (only in A4 sheets mode) */}
        {previewTab === 'sheets' && (
          <div
            role="group"
            aria-label="Görünüm yoğunluğu"
            className="inline-flex items-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.04] p-1"
          >
            <button
              type="button"
              onClick={() => handleSelectDensity('comfortable')}
              aria-pressed={density === 'comfortable'}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                density === 'comfortable'
                  ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                  : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
              }`}
            >
              <Rows3 className="h-3.5 w-3.5" />
              Geniş
            </button>
            <button
              type="button"
              onClick={() => handleSelectDensity('compact')}
              aria-pressed={density === 'compact'}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                density === 'compact'
                  ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                  : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kompakt
            </button>
          </div>
        )}
      </div>

      {previewTab === 'booklet' ? (
        <VirtualBookletViewer
          plan={plan}
          settings={settings}
          thumbnails={thumbnails}
          renderedCount={renderedCount}
          totalSourcePages={totalSourcePages}
        />
      ) : (
        /* Preview Cards Grid */
        <div
          className={`grid ${
            density === 'comfortable'
              ? 'grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-2'
              : 'grid-cols-2 gap-2.5 sm:gap-5 2xl:grid-cols-3'
          }`}
        >
        {filteredSides.map((item) => (
          <div
            key={item.id}
            className={`group m3-glass flex flex-col rounded-2xl border border-white/[0.08] transition-colors duration-150 hover:border-white/[0.16] ${
              density === 'compact' ? 'gap-2 p-2.5 sm:gap-3 sm:p-4' : 'gap-3 p-4'
            }`}
          >
            {/* Card header */}
            <div className="flex items-center justify-between gap-1.5 sm:gap-2">
              <div
                className={`flex items-center gap-1.5 sm:gap-2 ${
                  density === 'compact' ? 'text-[11px] sm:text-xs' : 'text-xs'
                }`}
              >
                <span className="font-display font-semibold text-[#F1F5FB] tabular-nums">
                  {item.sheetNumber}. Yaprak
                </span>
                <span aria-hidden="true" className="text-[#637089]">
                  ·
                </span>
                <span
                  className={
                    item.side === 'front' ? 'text-[#8AB4F8] font-medium' : 'text-[#9AA6BD]'
                  }
                >
                  {item.side === 'front' ? 'Ön Yüz' : 'Arka Yüz'}
                </span>
              </div>

              <button
                type="button"
                aria-label={`${item.sheetNumber}. Yaprak ${
                  item.side === 'front' ? 'Ön Yüz' : 'Arka Yüz'
                } büyüt`}
                onClick={() => setZoomedId(item.id)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#9AA6BD] transition-colors hover:bg-white/[0.08] hover:text-[#F1F5FB]"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Interactive clickable A4 sheet canvas */}
            <button
              type="button"
              onClick={() => setZoomedId(item.id)}
              className="block w-full cursor-zoom-in rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8]"
            >
              <A4SheetCanvas
                item={item}
                settings={settings}
                thumbnails={thumbnails}
              />
            </button>

            {/* Footer page mapping */}
            <div
              className={`grid grid-cols-2 gap-1.5 sm:gap-3 text-[#9AA6BD] tabular-nums ${
                density === 'compact' ? 'text-[10px] sm:text-[11px]' : 'text-[11px]'
              }`}
            >
              <div className="truncate">
                Sol: <span className="font-mono text-[#E6EAF2]">{formatSlotLabel(item.left)}</span>
              </div>
              <div className="truncate text-right">
                Sağ: <span className="font-mono text-[#E6EAF2]">{formatSlotLabel(item.right)}</span>
              </div>
            </div>
          </div>
        ))}
        </div>
      )}

      {/* Zoom Modal */}
      {zoomedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${zoomedItem.sheetNumber}. Yaprak ${
            zoomedItem.side === 'front' ? 'Ön Yüz' : 'Arka Yüz'
          } Detaylı Önizleme`}
          onClick={() => setZoomedId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="m3-glass flex w-full max-w-5xl flex-col gap-4 rounded-3xl border border-white/[0.12] p-5 sm:p-6"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-display font-semibold text-[#F1F5FB] tabular-nums">
                  {zoomedItem.sheetNumber}. Yaprak ·{' '}
                  {zoomedItem.side === 'front' ? 'Ön Yüz' : 'Arka Yüz'}
                </span>
                <span aria-hidden="true" className="text-[#637089]">
                  —
                </span>
                <span className="font-mono text-xs text-[#9AA6BD] tabular-nums">
                  Sol: {formatSlotLabel(zoomedItem.left)} · Sağ:{' '}
                  {formatSlotLabel(zoomedItem.right)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Önceki yüz"
                  disabled={zoomedIndex <= 0}
                  onClick={() =>
                    zoomedIndex > 0 && setZoomedId(filteredSides[zoomedIndex - 1].id)
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-[#E6EAF2] transition-colors hover:bg-white/[0.1] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Sonraki yüz"
                  disabled={zoomedIndex >= filteredSides.length - 1}
                  onClick={() =>
                    zoomedIndex < filteredSides.length - 1 &&
                    setZoomedId(filteredSides[zoomedIndex + 1].id)
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-[#E6EAF2] transition-colors hover:bg-white/[0.1] disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Önizlemeyi kapat"
                  onClick={() => setZoomedId(null)}
                  className="ml-1 flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-[#E6EAF2] transition-colors hover:bg-white/[0.1]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mx-auto w-full max-w-4xl">
              <A4SheetCanvas
                item={zoomedItem}
                settings={settings}
                thumbnails={thumbnails}
                large
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9AA6BD] tabular-nums">
              <span>
                Ölçek: %{settings.scalePercent} ·{' '}
                {settings.position === 'top-center' ? 'Orta Üst' : 'Tam Sayfa / Ortala'} · Dış boşluk:{' '}
                {settings.outerMarginMm.toFixed(1)} mm · Orta pay:{' '}
                {settings.gutterMm.toFixed(1)} mm
              </span>
              <span>ISO A4 Yatay (297 × 210 mm)</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

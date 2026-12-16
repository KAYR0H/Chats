import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  File,
  RotateCcw,
} from 'lucide-react';
import {
  A4_LANDSCAPE_HEIGHT_MM,
  A4_LANDSCAPE_WIDTH_MM,
  BookletImpositionPlan,
  BookletSettings,
  BookletSlot,
} from '../lib/booklet';

interface VirtualBookletViewerProps {
  plan: BookletImpositionPlan;
  settings: BookletSettings;
  thumbnails: Record<number, string>;
  renderedCount: number;
  totalSourcePages: number;
}

interface BookSpread {
  id: string;
  label: string;
  shortLabel: string;
  kind: 'cover' | 'spread' | 'back';
  left: BookletSlot | null;
  right: BookletSlot | null;
}

interface BookPageRenderProps {
  slot: BookletSlot;
  thumbnails: Record<number, string>;
  settings: BookletSettings;
  side: 'left' | 'right' | 'single';
}

const BookPageRender: React.FC<BookPageRenderProps> = ({
  slot,
  thumbnails,
  settings,
  side,
}) => {
  const halfWidthMm = A4_LANDSCAPE_WIDTH_MM / 2;
  const outerPadX = (settings.outerMarginMm / halfWidthMm) * 100;
  const gutterHalfPad = (settings.gutterMm / 2 / halfWidthMm) * 100;
  const outerPadY = (settings.outerMarginMm / A4_LANDSCAPE_HEIGHT_MM) * 100;

  const paddingLeft =
    side === 'left' ? `${outerPadX}%` : side === 'right' ? `${gutterHalfPad}%` : `${outerPadX}%`;
  const paddingRight =
    side === 'left' ? `${gutterHalfPad}%` : side === 'right' ? `${outerPadX}%` : `${outerPadX}%`;

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-white select-none"
      style={{
        paddingLeft,
        paddingRight,
        paddingTop: `${outerPadY}%`,
        paddingBottom: `${outerPadY}%`,
      }}
    >
      {/* Subtle paper crease gradient near the stapled spine */}
      {side === 'left' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-[7%] bg-gradient-to-l from-black/[0.11] via-black/[0.03] to-transparent"
        />
      )}
      {side === 'right' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[7%] bg-gradient-to-r from-black/[0.11] via-black/[0.03] to-transparent"
        />
      )}
      {side === 'single' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-[5%] bg-gradient-to-r from-black/[0.08] to-transparent"
        />
      )}

      {slot.isBlank || slot.sourcePageNumber === null ? (
        <div className="flex h-full w-full flex-col items-center justify-center border border-dashed border-slate-300/90 bg-slate-50/70 text-center px-3">
          <span className="font-display text-xs font-medium text-slate-400 sm:text-sm">
            Boş Sayfa
          </span>
          <span className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums sm:text-xs">
            Kitapçık s.{slot.bookletPageNumber}
          </span>
        </div>
      ) : thumbnails[slot.sourcePageNumber] ? (
        <img
          src={thumbnails[slot.sourcePageNumber]}
          alt={`Kitapçık Sayfa ${slot.bookletPageNumber}`}
          referrerPolicy="no-referrer"
          draggable={false}
          className="h-full w-full object-contain"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 text-slate-400">
          <span className="font-mono text-xs tabular-nums">
            Sayfa {slot.sourcePageNumber}
          </span>
          <span className="mt-1 text-[10px]">Yükleniyor...</span>
        </div>
      )}
    </div>
  );
};

export const VirtualBookletViewer: React.FC<VirtualBookletViewerProps> = ({
  plan,
  settings,
  thumbnails,
  renderedCount,
  totalSourcePages,
}) => {
  const [viewLayout, setViewLayout] = useState<'spread' | 'single'>('spread');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(
    null
  );
  const stageRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);

  // Ordered booklet slots 1..N (N is multiple of 4)
  const orderedSlots = useMemo<BookletSlot[]>(() => {
    const N = plan.totalImposedPages;
    if (N === 0) return [];
    const list: BookletSlot[] = [];
    for (let i = 1; i <= N; i++) {
      if (i <= plan.selectedCount) {
        list.push({
          bookletPageNumber: i,
          sourcePageNumber: plan.selectedSourcePages[i - 1],
          isBlank: false,
        });
      } else {
        list.push({
          bookletPageNumber: i,
          sourcePageNumber: null,
          isBlank: true,
        });
      }
    }
    return list;
  }, [plan]);

  // Build spreads for Spread mode: [Cover (1)], [2|3], [4|5], ..., [Back (N)]
  const spreads = useMemo<BookSpread[]>(() => {
    if (orderedSlots.length === 0) return [];
    if (viewLayout === 'single') {
      return orderedSlots.map((slot, idx) => ({
        id: `page-${slot.bookletPageNumber}`,
        label:
          idx === 0
            ? `Ön Kapak · Sayfa 1`
            : idx === orderedSlots.length - 1
              ? `Arka Kapak · Sayfa ${slot.bookletPageNumber}`
              : `Sayfa ${slot.bookletPageNumber}`,
        shortLabel: `${slot.bookletPageNumber}`,
        kind:
          idx === 0
            ? 'cover'
            : idx === orderedSlots.length - 1
              ? 'back'
              : 'spread',
        left: null,
        right: slot,
      }));
    }

    const result: BookSpread[] = [];
    const N = orderedSlots.length;
    // Front cover (Page 1)
    result.push({
      id: 'cover',
      label: 'Ön Kapak · Sayfa 1',
      shortLabel: 'Kapak',
      kind: 'cover',
      left: null,
      right: orderedSlots[0],
    });

    // Inner facing spreads (2|3, 4|5, ...)
    for (let p = 2; p < N; p += 2) {
      const leftSlot = orderedSlots[p - 1];
      const rightSlot = orderedSlots[p];
      result.push({
        id: `spread-${p}-${p + 1}`,
        label: `Sayfa ${leftSlot.bookletPageNumber} – ${rightSlot.bookletPageNumber}`,
        shortLabel: `${leftSlot.bookletPageNumber}-${rightSlot.bookletPageNumber}`,
        kind: 'spread',
        left: leftSlot,
        right: rightSlot,
      });
    }

    // Back cover (Page N)
    result.push({
      id: 'back',
      label: `Arka Kapak · Sayfa ${N}`,
      shortLabel: 'Arka',
      kind: 'back',
      left: orderedSlots[N - 1],
      right: null,
    });

    return result;
  }, [orderedSlots, viewLayout]);

  const safeIndex = Math.min(currentIndex, Math.max(0, spreads.length - 1));
  const currentSpread = spreads[safeIndex] ?? null;

  useEffect(() => {
    if (currentIndex >= spreads.length && spreads.length > 0) {
      setCurrentIndex(spreads.length - 1);
    }
  }, [currentIndex, spreads.length]);

  // Keep active quick-jump button visible horizontally inside its own strip
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const activeBtn = strip.children[safeIndex] as HTMLElement | undefined;
    if (!activeBtn) return;
    const targetLeft =
      activeBtn.offsetLeft - strip.clientWidth / 2 + activeBtn.clientWidth / 2;
    strip.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [safeIndex]);

  const goPrev = useCallback(() => {
    setCurrentIndex((idx) => Math.max(0, idx - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIndex((idx) => Math.min(spreads.length - 1, idx + 1));
  }, [spreads.length]);

  // Keyboard arrow navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === 'ArrowRight') {
        goNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goPrev, goNext]);

  // Pointer / Touch Swipe gesture on the book stage
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, locked: null };
    setIsDragging(true);
    setDragOffsetPx(0);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const start = dragStartRef.current;
    if (!start) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        start.locked = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
    }

    if (start.locked === 'x') {
      // Apply soft resistance at boundaries
      const atStart = safeIndex === 0 && dx > 0;
      const atEnd = safeIndex === spreads.length - 1 && dx < 0;
      const damped = atStart || atEnd ? dx * 0.25 : dx * 0.85;
      setDragOffsetPx(Math.max(-140, Math.min(140, damped)));
    }
  };

  const finishDrag = () => {
    const start = dragStartRef.current;
    if (start?.locked === 'x') {
      const stageW = stageRef.current?.clientWidth ?? 320;
      const threshold = Math.min(72, stageW * 0.16);
      if (dragOffsetPx <= -threshold && safeIndex < spreads.length - 1) {
        goNext();
      } else if (dragOffsetPx >= threshold && safeIndex > 0) {
        goPrev();
      }
    }
    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffsetPx(0);
  };

  const scaleFactor = Math.min(150, Math.max(50, settings.scalePercent)) / 100;
  const bookletWidthMm = (A4_LANDSCAPE_WIDTH_MM / 2) * scaleFactor;
  const bookletHeightMm = A4_LANDSCAPE_HEIGHT_MM * scaleFactor;

  if (!currentSpread) {
    return null;
  }

  const isSinglePageView =
    viewLayout === 'single' ||
    currentSpread.kind === 'cover' ||
    currentSpread.kind === 'back';

  const singleSlot =
    currentSpread.kind === 'back' ? currentSpread.left : currentSpread.right;

  return (
    <div className="flex w-full min-w-0 max-w-full flex-col gap-3 sm:gap-4">
      {/* Virtual Book Controls Header */}
      <div className="m3-glass flex w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <BookOpen className="h-4 w-4 shrink-0 text-[#8AB4F8]" />
          <span className="truncate font-display font-semibold text-[#F1F5FB] tabular-nums">
            {currentSpread.label}
          </span>
          <span aria-hidden="true" className="hidden text-[#637089] min-[380px]:inline">
            ·
          </span>
          <span className="hidden shrink-0 text-[#9AA6BD] tabular-nums min-[380px]:inline">
            {bookletWidthMm.toFixed(0)} × {bookletHeightMm.toFixed(0)} mm
            {renderedCount < totalSourcePages
              ? ` · ${renderedCount}/${totalSourcePages}`
              : ''}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Spread vs Single Page mode (especially handy on mobile) */}
          <div
            role="group"
            aria-label="Kitap okuma düzeni"
            className="inline-flex items-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.04] p-1"
          >
            <button
              type="button"
              onClick={() => {
                setViewLayout('spread');
                setCurrentIndex(0);
              }}
              aria-pressed={viewLayout === 'spread'}
              className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap sm:min-h-[32px] sm:px-2.5 sm:text-xs ${
                viewLayout === 'spread'
                  ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                  : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              Çift Sayfa
            </button>
            <button
              type="button"
              onClick={() => {
                setViewLayout('single');
                setCurrentIndex(0);
              }}
              aria-pressed={viewLayout === 'single'}
              className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap sm:min-h-[32px] sm:px-2.5 sm:text-xs ${
                viewLayout === 'single'
                  ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                  : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
              }`}
            >
              <File className="h-3.5 w-3.5" />
              Tek Sayfa
            </button>
          </div>

          {safeIndex > 0 && (
            <button
              type="button"
              onClick={() => setCurrentIndex(0)}
              title="Kapağa dön"
              className="inline-flex min-h-[30px] items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.09] whitespace-nowrap sm:min-h-[32px] sm:px-2.5 sm:text-xs"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Başa Dön</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Swipeable Virtual Book Stage */}
      <div className="m3-glass relative flex w-full min-w-0 flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/[0.08] px-2.5 py-3 sm:rounded-3xl sm:px-6 sm:py-6">
        <div className="flex w-full min-w-0 items-center justify-center gap-2 sm:gap-4">
          {/* Desktop Left Turn Arrow */}
          <button
            type="button"
            aria-label="Önceki sayfa"
            disabled={safeIndex <= 0}
            onClick={goPrev}
            className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.05] text-[#E6EAF2] transition-all hover:bg-white/[0.12] disabled:opacity-25 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          {/* Swipeable Book Viewport */}
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onPointerLeave={finishDrag}
            style={{ touchAction: 'pan-y' }}
            className="relative flex w-full min-w-0 max-w-[740px] cursor-grab items-center justify-center overflow-hidden py-0.5 active:cursor-grabbing sm:py-1"
          >
            <div
              style={{
                transform: `translate3d(${dragOffsetPx}px, 0, 0)`,
                opacity: isDragging
                  ? Math.max(0.75, 1 - Math.abs(dragOffsetPx) / 400)
                  : 1,
                transition: isDragging
                  ? 'none'
                  : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease',
              }}
              className="flex w-full min-w-0 items-center justify-center"
            >
              {viewLayout === 'single' && singleSlot ? (
                <div className="relative aspect-[148.5/210] w-full max-w-[230px] sm:max-w-[330px] overflow-hidden rounded-lg bg-white shadow-[0_12px_32px_rgba(0,0,0,0.5)] ring-1 ring-black/15">
                  <BookPageRender
                    slot={singleSlot}
                    thumbnails={thumbnails}
                    settings={settings}
                    side="single"
                  />
                </div>
              ) : (
                <div className="flex aspect-[297/210] w-full max-w-[440px] sm:max-w-none items-center justify-center">
                  {isSinglePageView && singleSlot ? (
                    <div className="relative mx-auto h-full w-1/2 overflow-hidden rounded-lg bg-white shadow-[0_12px_36px_rgba(0,0,0,0.52)] ring-1 ring-black/15">
                      <BookPageRender
                        slot={singleSlot}
                        thumbnails={thumbnails}
                        settings={settings}
                        side="single"
                      />
                    </div>
                  ) : (
                    <div className="relative grid h-full w-full grid-cols-2 overflow-hidden rounded-lg bg-white shadow-[0_12px_36px_rgba(0,0,0,0.52)] ring-1 ring-black/15">
                      {/* Center Fold Spine & Subtle Staple Ticks */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-px -translate-x-1/2 bg-slate-300/80"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-[24%] left-1/2 z-30 h-[5%] w-[2px] -translate-x-1/2 rounded-full bg-slate-500/80"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-[24%] left-1/2 z-30 h-[5%] w-[2px] -translate-x-1/2 rounded-full bg-slate-500/80"
                      />

                      <div className="h-full w-full overflow-hidden">
                        {currentSpread.left && (
                          <BookPageRender
                            slot={currentSpread.left}
                            thumbnails={thumbnails}
                            settings={settings}
                            side="left"
                          />
                        )}
                      </div>
                      <div className="h-full w-full overflow-hidden">
                        {currentSpread.right && (
                          <BookPageRender
                            slot={currentSpread.right}
                            thumbnails={thumbnails}
                            settings={settings}
                            side="right"
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Desktop Right Turn Arrow */}
          <button
            type="button"
            aria-label="Sonraki sayfa"
            disabled={safeIndex >= spreads.length - 1}
            onClick={goNext}
            className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.05] text-[#E6EAF2] transition-all hover:bg-white/[0.12] disabled:opacity-25 disabled:cursor-not-allowed"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Mobile & Direct Page Navigation Controls */}
        <div className="mt-3 flex w-full min-w-0 max-w-[740px] flex-col gap-2.5 sm:mt-4 sm:gap-3">
          {/* Touch-friendly Prev / Scrubber / Next Row */}
          <div className="flex w-full min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              disabled={safeIndex <= 0}
              onClick={goPrev}
              className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1 rounded-xl border border-white/[0.1] bg-white/[0.05] px-2.5 text-[11px] font-medium text-[#E6EAF2] transition-colors hover:bg-white/[0.1] disabled:opacity-35 whitespace-nowrap sm:hidden"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Önceki
            </button>

            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <input
                type="range"
                aria-label="Sayfa geçiş çubuğu"
                min={0}
                max={Math.max(0, spreads.length - 1)}
                step={1}
                value={safeIndex}
                onChange={(e) => setCurrentIndex(Number(e.target.value))}
                className="studio-slider min-w-0 flex-1"
              />
              <span className="shrink-0 font-mono text-[11px] text-[#CBD5E1] tabular-nums sm:text-xs">
                {safeIndex + 1} / {spreads.length}
              </span>
            </div>

            <button
              type="button"
              disabled={safeIndex >= spreads.length - 1}
              onClick={goNext}
              className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1 rounded-xl border border-white/[0.1] bg-white/[0.05] px-2.5 text-[11px] font-medium text-[#E6EAF2] transition-colors hover:bg-white/[0.1] disabled:opacity-35 whitespace-nowrap sm:hidden"
            >
              Sonraki
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Direct Quick-Jump Buttons Strip */}
          <div
            ref={stripRef}
            className="flex w-full min-w-0 items-center gap-1.5 overflow-x-auto pb-1"
          >
            {spreads.map((sp, idx) => {
              const active = idx === safeIndex;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`min-h-[28px] shrink-0 rounded-lg px-2.5 py-0.5 font-mono text-[10.5px] font-medium transition-colors tabular-nums whitespace-nowrap sm:min-h-[30px] sm:rounded-xl sm:px-3 sm:py-1 sm:text-[11px] ${
                    active
                      ? 'bg-[#8AB4F8] text-[#061326] font-semibold'
                      : 'border border-white/[0.08] bg-white/[0.03] text-[#9AA6BD] hover:bg-white/[0.08] hover:text-[#E6EAF2]'
                  }`}
                >
                  {sp.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

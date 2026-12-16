import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { PlacedBlock, SourcePageData } from '../types/invoice';

interface BlockSliceCanvasProps {
  sourcePage: SourcePageData;
  block: PlacedBlock;
}

function BlockSliceCanvas({ sourcePage, block }: BlockSliceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const outCanvas = canvasRef.current;
    if (!outCanvas) return;

    const { canvas: srcCanvas, renderScale, heightPt } = sourcePage;
    const sx = Math.max(0, block.cropBoxPt.left * renderScale);
    const sy = Math.max(0, (heightPt - block.cropBoxPt.top) * renderScale);
    const sw = Math.max(
      1,
      Math.min(
        srcCanvas.width - sx,
        (block.cropBoxPt.right - block.cropBoxPt.left) * renderScale,
      ),
    );
    const sh = Math.max(
      1,
      Math.min(
        srcCanvas.height - sy,
        (block.cropBoxPt.top - block.cropBoxPt.bottom) * renderScale,
      ),
    );

    outCanvas.width = Math.round(sw);
    outCanvas.height = Math.round(sh);
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);
    ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);
  }, [sourcePage, block.cropBoxPt]);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full block pointer-events-none select-none"
    />
  );
}

interface A4CanvasEditorProps {
  pages: SourcePageData[];
  blocks: PlacedBlock[];
  pageWidthPt: number;
  pageHeightPt: number;
  marginPt: number;
  zoom: number;
  showGuides: boolean;
  selectedBlockId: string | null;
  hoveredPageIndex: number | null;
  onSelectBlock: (id: string | null) => void;
  onPreviewUpdateBlock: (id: string, patch: Partial<PlacedBlock>) => void;
  onCommitBlockChange: (beforeBlocks: PlacedBlock[], afterBlocks: PlacedBlock[]) => void;
}

function isBlockOverlappingAny(target: PlacedBlock, all: PlacedBlock[]): boolean {
  if (!target.visible) return false;
  const ax1 = target.xPt;
  const ay1 = target.yTopPt;
  const ax2 = ax1 + target.sourceWidthPt * target.scale;
  const ay2 = ay1 + target.sourceHeightPt * target.scale;

  for (const other of all) {
    if (!other.visible || other.id === target.id) continue;
    const bx1 = other.xPt;
    const by1 = other.yTopPt;
    const bx2 = bx1 + other.sourceWidthPt * other.scale;
    const by2 = by1 + other.sourceHeightPt * other.scale;
    if (ax1 < bx2 - 1 && ax2 > bx1 + 1 && ay1 < by2 - 1 && ay2 > by1 + 1) {
      return true;
    }
  }
  return false;
}

export function A4CanvasEditor({
  pages,
  blocks,
  pageWidthPt,
  pageHeightPt,
  marginPt,
  zoom,
  showGuides,
  selectedBlockId,
  hoveredPageIndex,
  onSelectBlock,
  onPreviewUpdateBlock,
  onCommitBlockChange,
}: A4CanvasEditorProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [snapGuideX, setSnapGuideX] = useState<number | null>(null);
  const [snapGuideY, setSnapGuideY] = useState<number | null>(null);

  const interactionRef = useRef<{
    mode: 'drag' | 'resize';
    blockId: string;
    startClientX: number;
    startClientY: number;
    origXPt: number;
    origYPt: number;
    origScale: number;
    snapshotBefore: PlacedBlock[];
    latestBlocks: PlacedBlock[];
  } | null>(null);

  const startDrag = (
    e: ReactPointerEvent<HTMLDivElement>,
    block: PlacedBlock,
  ) => {
    e.stopPropagation();
    onSelectBlock(block.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    interactionRef.current = {
      mode: 'drag',
      blockId: block.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origXPt: block.xPt,
      origYPt: block.yTopPt,
      origScale: block.scale,
      snapshotBefore: blocks.map((b) => ({ ...b })),
      latestBlocks: blocks.map((b) => ({ ...b })),
    };
  };

  const startResize = (
    e: ReactPointerEvent<HTMLButtonElement>,
    block: PlacedBlock,
  ) => {
    e.stopPropagation();
    onSelectBlock(block.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    interactionRef.current = {
      mode: 'resize',
      blockId: block.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origXPt: block.xPt,
      origYPt: block.yTopPt,
      origScale: block.scale,
      snapshotBefore: blocks.map((b) => ({ ...b })),
      latestBlocks: blocks.map((b) => ({ ...b })),
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const state = interactionRef.current;
    const sheet = sheetRef.current;
    if (!state || !sheet) return;

    const rect = sheet.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ptPerPxX = pageWidthPt / rect.width;
    const ptPerPxY = pageHeightPt / rect.height;
    const dxPt = (e.clientX - state.startClientX) * ptPerPxX;
    const dyPt = (e.clientY - state.startClientY) * ptPerPxY;

    const target = state.snapshotBefore.find((b) => b.id === state.blockId);
    if (!target) return;

    if (state.mode === 'drag') {
      const wPt = target.sourceWidthPt * target.scale;
      const hPt = target.sourceHeightPt * target.scale;

      let nextX = state.origXPt + dxPt;
      let nextY = state.origYPt + dyPt;

      // Smart snap guides (5pt threshold)
      const SNAP = 5;
      let gx: number | null = null;
      let gy: number | null = null;

      const xCandidates = [
        marginPt,
        pageWidthPt - marginPt - wPt,
        (pageWidthPt - wPt) / 2,
        ...state.snapshotBefore
          .filter((b) => b.visible && b.id !== target.id)
          .map((b) => b.xPt),
      ];
      for (const cx of xCandidates) {
        if (Math.abs(nextX - cx) < SNAP) {
          nextX = cx;
          gx = cx;
          break;
        }
      }

      const yCandidates = [
        marginPt,
        pageHeightPt - marginPt - hPt,
        ...state.snapshotBefore
          .filter((b) => b.visible && b.id !== target.id)
          .flatMap((b) => [
            b.yTopPt,
            b.yTopPt + b.sourceHeightPt * b.scale + 8,
          ]),
      ];
      for (const cy of yCandidates) {
        if (Math.abs(nextY - cy) < SNAP) {
          nextY = cy;
          gy = cy;
          break;
        }
      }

      // Clamp comfortably inside page bounds
      nextX = Math.max(0, Math.min(pageWidthPt - Math.min(wPt, pageWidthPt), nextX));
      nextY = Math.max(0, Math.min(pageHeightPt - Math.min(hPt, pageHeightPt), nextY));

      setSnapGuideX(gx);
      setSnapGuideY(gy);

      const patch = { xPt: nextX, yTopPt: nextY };
      state.latestBlocks = state.snapshotBefore.map((b) =>
        b.id === state.blockId ? { ...b, ...patch } : b,
      );
      onPreviewUpdateBlock(state.blockId, patch);
    } else {
      // Proportional corner resize
      const origW = target.sourceWidthPt * state.origScale;
      const newW = Math.max(40, origW + dxPt);
      const nextScale = Math.max(
        0.3,
        Math.min(1.4, Number((newW / target.sourceWidthPt).toFixed(4))),
      );
      const patch = { scale: nextScale };
      state.latestBlocks = state.snapshotBefore.map((b) =>
        b.id === state.blockId ? { ...b, ...patch } : b,
      );
      onPreviewUpdateBlock(state.blockId, patch);
    }
  };

  const endInteraction = () => {
    const state = interactionRef.current;
    if (!state) return;
    interactionRef.current = null;
    setSnapGuideX(null);
    setSnapGuideY(null);
    onCommitBlockChange(state.snapshotBefore, state.latestBlocks);
  };

  // Base width scales nicely with zoom while fitting desktop & mobile viewports
  const basePxWidth = pageWidthPt > pageHeightPt ? 760 : 560;
  const displayWidthPx = Math.round(basePxWidth * zoom);

  return (
    <div
      className="relative flex justify-center py-4 px-3 sm:px-6 overflow-auto"
      onClick={() => onSelectBlock(null)}
    >
      <div
        ref={sheetRef}
        style={{
          width: `${displayWidthPx}px`,
          maxWidth: zoom <= 1 ? '100%' : undefined,
          aspectRatio: `${pageWidthPt} / ${pageHeightPt}`,
        }}
        className="relative bg-white shadow-[0_24px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/20 select-none shrink-0"
      >
        {/* Printable margin guide */}
        {showGuides && (
          <div
            style={{
              left: `${(marginPt / pageWidthPt) * 100}%`,
              top: `${(marginPt / pageHeightPt) * 100}%`,
              right: `${(marginPt / pageWidthPt) * 100}%`,
              bottom: `${(marginPt / pageHeightPt) * 100}%`,
            }}
            className="pointer-events-none absolute border border-dashed border-slate-300/80"
          />
        )}

        {/* Magnetic alignment guide lines during drag */}
        {snapGuideX !== null && (
          <div
            style={{ left: `${(snapGuideX / pageWidthPt) * 100}%` }}
            className="pointer-events-none absolute inset-y-0 z-30 w-px bg-blue-500"
          />
        )}
        {snapGuideY !== null && (
          <div
            style={{ top: `${(snapGuideY / pageHeightPt) * 100}%` }}
            className="pointer-events-none absolute inset-x-0 z-30 h-px bg-blue-500"
          />
        )}

        {/* Placed content blocks */}
        {blocks.map((block) => {
          if (!block.visible) return null;
          const srcPage = pages[block.sourcePageIndex];
          if (!srcPage) return null;

          const leftPct = (block.xPt / pageWidthPt) * 100;
          const topPct = (block.yTopPt / pageHeightPt) * 100;
          const widthPct = ((block.sourceWidthPt * block.scale) / pageWidthPt) * 100;
          const heightPct = ((block.sourceHeightPt * block.scale) / pageHeightPt) * 100;

          const isSelected = block.id === selectedBlockId;
          const isPageHovered = hoveredPageIndex === block.sourcePageIndex;
          const overlaps = isBlockOverlappingAny(block, blocks);
          const clipsEdge =
            block.xPt < -0.5 ||
            block.yTopPt < -0.5 ||
            block.xPt + block.sourceWidthPt * block.scale > pageWidthPt + 0.5 ||
            block.yTopPt + block.sourceHeightPt * block.scale > pageHeightPt + 0.5;

          return (
            <div
              key={block.id}
              onPointerDown={(e) => startDrag(e, block)}
              onPointerMove={handlePointerMove}
              onPointerUp={endInteraction}
              onPointerCancel={endInteraction}
              onClick={(e) => {
                e.stopPropagation();
                onSelectBlock(block.id);
              }}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: `${widthPct}%`,
                height: `${heightPct}%`,
              }}
              className={`group absolute touch-none cursor-grab active:cursor-grabbing ${
                isSelected ? 'z-20' : 'z-10'
              }`}
            >
              <BlockSliceCanvas sourcePage={srcPage} block={block} />

              {/* Visual boundary indicator */}
              {(showGuides || isSelected || isPageHovered || overlaps || clipsEdge) && (
                <div
                  className={`pointer-events-none absolute inset-0 transition-colors ${
                    overlaps || clipsEdge
                      ? 'border-2 border-red-500 bg-red-500/5'
                      : isSelected
                        ? 'border-2 border-blue-600 bg-blue-500/5'
                        : block.movedFromOverflow
                          ? 'border border-dashed border-blue-500/75 bg-blue-500/[0.03]'
                          : isPageHovered
                            ? 'border border-blue-400 bg-blue-500/[0.03]'
                            : 'border border-dashed border-slate-400/50'
                  }`}
                />
              )}

              {/* Subtle tag for moved overflow section or selected block */}
              {(isSelected || (showGuides && block.movedFromOverflow)) && (
                <div
                  className={`pointer-events-none absolute -top-5 left-0 flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap shadow-xs ${
                    overlaps || clipsEdge
                      ? 'bg-red-600 text-white'
                      : block.movedFromOverflow
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-white'
                  }`}
                >
                  <span>
                    {block.movedFromOverflow
                      ? `${block.sourcePageIndex + 1}. Sayfadan Taşındı`
                      : block.label}
                  </span>
                  <span className="opacity-80 tabular-nums">
                    · %{Math.round(block.scale * 100)}
                  </span>
                </div>
              )}

              {/* Proportional resize handle */}
              {isSelected && (
                <button
                  type="button"
                  aria-label="Orantılı yeniden boyutlandır"
                  onPointerDown={(e) => startResize(e, block)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={endInteraction}
                  onPointerCancel={endInteraction}
                  className="absolute -bottom-2 -right-2 h-5 w-5 rounded bg-blue-600 border-2 border-white shadow cursor-nwse-resize touch-none flex items-center justify-center"
                >
                  <span className="h-1.5 w-1.5 rounded-xs bg-white" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

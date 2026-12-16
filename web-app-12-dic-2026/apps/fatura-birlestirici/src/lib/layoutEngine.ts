import {
  A4_PORTRAIT_HEIGHT_PT,
  A4_PORTRAIT_WIDTH_PT,
  mmToPt,
} from './pdfAnalyzer';
import type {
  ContentBand,
  LayoutResult,
  LayoutSettings,
  LayoutWarning,
  PlacedBlock,
  SourcePageData,
} from '../types/invoice';

export function getA4Dimensions(orientation: LayoutSettings['orientation']): {
  pageWidthPt: number;
  pageHeightPt: number;
} {
  return orientation === 'portrait'
    ? { pageWidthPt: A4_PORTRAIT_WIDTH_PT, pageHeightPt: A4_PORTRAIT_HEIGHT_PT }
    : { pageWidthPt: A4_PORTRAIT_HEIGHT_PT, pageHeightPt: A4_PORTRAIT_WIDTH_PT };
}

export function detectBlockOverlaps(blocks: PlacedBlock[]): boolean {
  const active = blocks.filter((b) => b.visible);
  for (let i = 0; i < active.length; i++) {
    const a = active[i];
    const ax1 = a.xPt;
    const ay1 = a.yTopPt;
    const ax2 = ax1 + a.sourceWidthPt * a.scale;
    const ay2 = ay1 + a.sourceHeightPt * a.scale;
    for (let j = i + 1; j < active.length; j++) {
      const b = active[j];
      const bx1 = b.xPt;
      const by1 = b.yTopPt;
      const bx2 = bx1 + b.sourceWidthPt * b.scale;
      const by2 = by1 + b.sourceHeightPt * b.scale;
      // Allow 1pt tolerance for exact seam contact
      if (ax1 < bx2 - 1 && ax2 > bx1 + 1 && ay1 < by2 - 1 && ay2 > by1 + 1) {
        return true;
      }
    }
  }
  return false;
}

export function countClippedBlocks(
  blocks: PlacedBlock[],
  pageWidthPt: number,
  pageHeightPt: number,
): number {
  let clipped = 0;
  for (const b of blocks) {
    if (!b.visible) continue;
    const right = b.xPt + b.sourceWidthPt * b.scale;
    const bottom = b.yTopPt + b.sourceHeightPt * b.scale;
    if (b.xPt < -1 || b.yTopPt < -1 || right > pageWidthPt + 1 || bottom > pageHeightPt + 1) {
      clipped++;
    }
  }
  return clipped;
}

/**
 * Computes an intelligent, non-overlapping single-A4 placement plan
 * preserving original reading order and horizontal column alignment.
 */
export function computeSmartLayout(
  pages: SourcePageData[],
  settings: LayoutSettings,
): LayoutResult {
  const { pageWidthPt, pageHeightPt } = getA4Dimensions(settings.orientation);
  const marginPt = mmToPt(settings.marginMm);
  const printableW = Math.max(100, pageWidthPt - marginPt * 2);
  const printableH = Math.max(100, pageHeightPt - marginPt * 2);

  const allBands: ContentBand[] = pages.flatMap((p) => p.bands);

  if (allBands.length === 0) {
    return {
      blocks: [],
      effectiveScale: 1,
      pageWidthPt,
      pageHeightPt,
      warning: {
        severity: 'error',
        message: 'Yüklenen sayfalarda işlenebilir fatura içeriği algılanamadı.',
      },
      hasOverlap: false,
      clippedCount: 0,
      spaceSavedPt: 0,
      strategySummary: 'İçerik algılanamadı',
    };
  }

  // Group bands by page to evaluate preservation vs compaction
  const page0Bands = pages[0]?.bands ?? [];
  const overflowBands = pages.slice(1).flatMap((p) => p.bands);

  // Measure horizontal alignment span across all bands so columns stay aligned
  const globalLeftPt = Math.min(...allBands.map((b) => b.cropBoxPt.left));
  const globalRightPt = Math.max(...allBands.map((b) => b.cropBoxPt.right));
  const globalContentW = Math.max(1, globalRightPt - globalLeftPt);

  // Strategy 1: If mode is 'move_p2_footer' or 'auto', try keeping Page 1 intact or lightly compacting
  const getPage1IntactHeight = (): number => {
    if (page0Bands.length === 0) return 0;
    const topY = Math.min(...page0Bands.map((b) => pages[0].heightPt - b.cropBoxPt.top));
    const botY = Math.max(...page0Bands.map((b) => pages[0].heightPt - b.cropBoxPt.bottom));
    return botY - topY;
  };

  // Compute raw stacked height when internal gaps are compacted vs preserved
  const gapBetweenBands = Math.max(4, settings.blockGapPt);

  // Determine which bands to keep separated vs intact on Page 1
  const buildSequence = (compactPage1: boolean): Array<{
    band: ContentBand;
    gapBefore: number;
    preservePage1Offset: boolean;
  }> => {
    const seq: Array<{
      band: ContentBand;
      gapBefore: number;
      preservePage1Offset: boolean;
    }> = [];

    if (!compactPage1 && page0Bands.length > 0) {
      // Keep original inter-band spacing on Page 1
      const p1TopPt = pages[0].heightPt - page0Bands[0].cropBoxPt.top;
      for (let i = 0; i < page0Bands.length; i++) {
        const b = page0Bands[i];
        const bTopPt = pages[0].heightPt - b.cropBoxPt.top;
        const prevBotPt =
          i === 0 ? p1TopPt : pages[0].heightPt - page0Bands[i - 1].cropBoxPt.bottom;
        seq.push({
          band: b,
          gapBefore: i === 0 ? 0 : Math.max(0, bTopPt - prevBotPt),
          preservePage1Offset: true,
        });
      }
    } else {
      // Compact oversized whitespace gaps on Page 1 down to clean breathing room
      for (let i = 0; i < page0Bands.length; i++) {
        const b = page0Bands[i];
        const gap =
          i === 0
            ? 0
            : Math.min(b.gapAbovePt, settings.compactGaps ? gapBetweenBands : b.gapAbovePt);
        seq.push({
          band: b,
          gapBefore: gap,
          preservePage1Offset: false,
        });
      }
    }

    // Append Page 2+ overflow bands in exact reading order
    for (let i = 0; i < overflowBands.length; i++) {
      const b = overflowBands[i];
      // Smaller seam gap right under Page 1's footer/return box so continuation feels native
      const seamGap = i === 0 ? Math.min(gapBetweenBands, 8) : Math.min(b.gapAbovePt, gapBetweenBands);
      seq.push({
        band: b,
        gapBefore: seq.length === 0 ? 0 : seamGap,
        preservePage1Offset: false,
      });
    }

    return seq;
  };

  // Decide whether Page 1 can stay uncompacted (Direct Bottom Fit) or needs Gap Compaction
  const overflowTotalHeight =
    overflowBands.reduce((acc, b) => acc + b.sourceHeightPt, 0) +
    overflowBands.length * gapBetweenBands;

  const intactSequenceHeight = getPage1IntactHeight() + overflowTotalHeight;
  const shouldCompactPage1 =
    settings.mode === 'optimize_gaps' ||
    settings.mode === 'auto' ||
    settings.mode === 'fit_all_a4'
      ? settings.compactGaps && (intactSequenceHeight > printableH || settings.mode === 'optimize_gaps')
      : settings.compactGaps && intactSequenceHeight > printableH;

  // In 'auto' mode, prefer keeping Page 1 intact ONLY if intact fits at 100% scale; otherwise compact gaps first before shrinking!
  const useCompacted =
    settings.mode === 'auto'
      ? intactSequenceHeight > printableH || globalContentW > printableW
        ? true
        : false
      : shouldCompactPage1;

  const sequence = buildSequence(useCompacted);

  const totalRawHeight = sequence.reduce(
    (sum, item) => sum + item.gapBefore + item.band.sourceHeightPt,
    0,
  );

  // Calculate original uncompacted page height span across all pages for space-saved metric
  const originalSpanPt = pages.reduce((sum, p) => {
    if (!p.inkBoundsPt) return sum;
    return sum + (p.inkBoundsPt.top - p.inkBoundsPt.bottom);
  }, 0);

  // Determine effective proportional scale
  const widthFitScale = globalContentW > printableW ? printableW / globalContentW : 1.0;
  const heightFitScale = totalRawHeight > printableH ? printableH / totalRawHeight : 1.0;

  let effectiveScale = settings.globalScale;
  if (settings.mode === 'fit_all_a4') {
    effectiveScale = Math.min(widthFitScale, heightFitScale, settings.globalScale);
  } else if (settings.mode === 'auto' || settings.mode === 'move_p2_footer' || settings.mode === 'optimize_gaps') {
    if (settings.proportionalShrink) {
      effectiveScale = Math.min(widthFitScale, heightFitScale, settings.globalScale);
    } else {
      effectiveScale = Math.min(widthFitScale, settings.globalScale);
    }
  }

  // Clamp scale cleanly
  effectiveScale = Math.max(0.35, Math.min(1.25, Number(effectiveScale.toFixed(4))));

  // Horizontal centering of the unified invoice block
  const scaledGlobalW = globalContentW * effectiveScale;
  const baseLeftPt = marginPt + Math.max(0, (printableW - scaledGlobalW) / 2);

  // Vertical start: top-aligned inside printable margin, or slightly centered if extra room
  const scaledTotalH = totalRawHeight * effectiveScale;
  const startTopPt =
    scaledTotalH < printableH * 0.92
      ? marginPt + Math.min(10, (printableH - scaledTotalH) * 0.25)
      : marginPt;

  let cursorYTopPt = startTopPt;
  const blocks: PlacedBlock[] = [];

  for (let i = 0; i < sequence.length; i++) {
    const { band, gapBefore } = sequence[i];
    cursorYTopPt += gapBefore * effectiveScale;

    // Preserve exact relative horizontal column alignment across Page 1 and Page 2+
    const relXPt = (band.cropBoxPt.left - globalLeftPt) * effectiveScale;
    const xPt = baseLeftPt + relXPt;

    blocks.push({
      id: `block-${band.id}`,
      bandId: band.id,
      sourcePageIndex: band.sourcePageIndex,
      label: band.label,
      semanticRole: band.semanticRole,
      cropBoxPt: { ...band.cropBoxPt },
      sourceWidthPt: band.sourceWidthPt,
      sourceHeightPt: band.sourceHeightPt,
      xPt,
      yTopPt: cursorYTopPt,
      scale: effectiveScale,
      visible: true,
      movedFromOverflow: band.sourcePageIndex > 0,
    });

    cursorYTopPt += band.sourceHeightPt * effectiveScale;
  }

  const hasOverlap = detectBlockOverlaps(blocks);
  const clippedCount = countClippedBlocks(blocks, pageWidthPt, pageHeightPt);

  // Build helpful warning if scale gets too small or content clips
  let warning: LayoutWarning | null = null;
  if (clippedCount > 0) {
    warning = {
      severity: 'warning',
      message:
        'Seçili ölçekte bazı bölümler A4 kağıt sınırının dışına taşıyor.',
      suggestion:
        'Kenar boşluklarını daraltın veya "Tüm sayfaları tek A4\'e sığdır" seçeneğini kullanın.',
    };
  } else if (effectiveScale < 0.68) {
    const altOrientation = settings.orientation === 'portrait' ? 'landscape' : 'portrait';
    warning = {
      severity: 'warning',
      message: `İçerik tek A4 sayfaya sığdırılırken %${Math.round(effectiveScale * 100)} ölçeğe küçüldü; yazılar küçük görünebilir.`,
      suggestion:
        settings.orientation === 'portrait'
          ? 'Daha geniş yerleşim için Yatay (Landscape) düzeni veya kenar boşluklarını daraltmayı deneyebilirsiniz.'
          : 'Kenar boşluklarını daraltarak veya gereksiz alt bölümleri gizleyerek okunabilirliği artırabilirsiniz.',
      suggestedOrientation: altOrientation,
    };
  }

  const spaceSavedPt = Math.max(0, originalSpanPt - totalRawHeight);
  const pct = Math.round(effectiveScale * 100);
  let strategySummary = '';
  if (pages.length === 1) {
    strategySummary = `Tek sayfa A4 düzenine hizalandı (%${pct} ölçek)`;
  } else if (effectiveScale >= 0.97) {
    strategySummary = useCompacted
      ? `1. sayfadaki gereksiz dikey boşluklar sıkıştırıldı ve ${pages.length}. sayfaya taşan bölüm orijinal %${pct} ölçekle yerleştirildi`
      : `2. sayfaya taşan bölüm 1. sayfanın alt boşluğuna %${pct} ölçekle yerleştirildi`;
  } else {
    strategySummary = `${pages.length} sayfa tek A4 düzenine %${pct} orantılı ölçekle sığdırıldı`;
  }

  return {
    blocks,
    effectiveScale,
    pageWidthPt,
    pageHeightPt,
    warning,
    hasOverlap,
    clippedCount,
    spaceSavedPt,
    strategySummary,
  };
}

import { PAPER_PRESETS } from '../data/presets';
import { LayoutConfig } from '../types/print';

export interface SheetGeometry {
  paperWidthMm: number;
  paperHeightMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  usableWidthMm: number;
  usableHeightMm: number;
  totalGridWidthMm: number;
  totalGridHeightMm: number;
  cellWidthMm: number;
  cellHeightMm: number;
  isOverflowing: boolean;
}

export function getPaperDimensionsMm(layout: LayoutConfig): { widthMm: number; heightMm: number; name: string } {
  let rawW = layout.customWidthMm;
  let rawH = layout.customHeightMm;
  let name = 'Özel Boyut';

  if (layout.paperId !== 'custom') {
    const preset = PAPER_PRESETS.find((p) => p.id === layout.paperId);
    if (preset) {
      rawW = preset.widthMm;
      rawH = preset.heightMm;
      name = preset.name;
    }
  }

  const minSide = Math.max(20, Math.min(rawW, rawH));
  const maxSide = Math.max(20, Math.max(rawW, rawH));

  if (layout.orientation === 'portrait') {
    return { widthMm: minSide, heightMm: maxSide, name };
  }
  return { widthMm: maxSide, heightMm: minSide, name };
}

export function calculateSheetGeometry(layout: LayoutConfig): SheetGeometry {
  const { widthMm: paperWidthMm, heightMm: paperHeightMm } = getPaperDimensionsMm(layout);

  const totalGapX = Math.max(0, layout.cols - 1) * layout.gapXMm;
  const totalGapY = Math.max(0, layout.rows - 1) * layout.gapYMm;

  if (layout.sizingMode === 'fixed-cm') {
    const cellWidthMm = Math.max(5, layout.cellWidthCm * 10);
    const cellHeightMm = Math.max(5, layout.cellHeightCm * 10);

    const totalGridWidthMm = layout.cols * cellWidthMm + totalGapX;
    const totalGridHeightMm = layout.rows * cellHeightMm + totalGapY;

    let marginLeftMm = (paperWidthMm - totalGridWidthMm) / 2;
    let marginRightMm = marginLeftMm;
    let marginTopMm = (paperHeightMm - totalGridHeightMm) / 2;
    let marginBottomMm = marginTopMm;

    if (layout.gridAlign === 'top-center') {
      marginTopMm = layout.marginTopMm;
      marginBottomMm = paperHeightMm - totalGridHeightMm - marginTopMm;
    } else if (layout.gridAlign === 'top-left') {
      marginLeftMm = layout.marginLeftMm;
      marginTopMm = layout.marginTopMm;
      marginRightMm = paperWidthMm - totalGridWidthMm - marginLeftMm;
      marginBottomMm = paperHeightMm - totalGridHeightMm - marginTopMm;
    }

    const isOverflowing =
      totalGridWidthMm > paperWidthMm + 0.05 ||
      totalGridHeightMm > paperHeightMm + 0.05 ||
      marginLeftMm < -0.05 ||
      marginTopMm < -0.05;

    return {
      paperWidthMm,
      paperHeightMm,
      marginLeftMm,
      marginRightMm,
      marginTopMm,
      marginBottomMm,
      usableWidthMm: totalGridWidthMm,
      usableHeightMm: totalGridHeightMm,
      totalGridWidthMm,
      totalGridHeightMm,
      cellWidthMm,
      cellHeightMm,
      isOverflowing,
    };
  }

  // Auto-margin mode: cell sizes derive from paper - margins - gaps
  const usableWidthMm = paperWidthMm - layout.marginLeftMm - layout.marginRightMm;
  const usableHeightMm = paperHeightMm - layout.marginTopMm - layout.marginBottomMm;

  const rawCellW = (usableWidthMm - totalGapX) / layout.cols;
  const rawCellH = (usableHeightMm - totalGapY) / layout.rows;

  const isOverflowing = rawCellW <= 2 || rawCellH <= 2;

  const cellWidthMm = Math.max(2, rawCellW);
  const cellHeightMm = Math.max(2, rawCellH);

  return {
    paperWidthMm,
    paperHeightMm,
    marginLeftMm: layout.marginLeftMm,
    marginRightMm: layout.marginRightMm,
    marginTopMm: layout.marginTopMm,
    marginBottomMm: layout.marginBottomMm,
    usableWidthMm: Math.max(2, usableWidthMm),
    usableHeightMm: Math.max(2, usableHeightMm),
    totalGridWidthMm: layout.cols * cellWidthMm + totalGapX,
    totalGridHeightMm: layout.rows * cellHeightMm + totalGapY,
    cellWidthMm,
    cellHeightMm,
    isOverflowing,
  };
}

export function calculateMaxFitCm(layout: LayoutConfig): { maxWcm: number; maxHcm: number } {
  const { widthMm, heightMm } = getPaperDimensionsMm(layout);
  const totalGapX = Math.max(0, layout.cols - 1) * layout.gapXMm;
  const totalGapY = Math.max(0, layout.rows - 1) * layout.gapYMm;
  const maxWmm = Math.max(5, (widthMm - totalGapX) / layout.cols);
  const maxHmm = Math.max(5, (heightMm - totalGapY) / layout.rows);
  return {
    maxWcm: Math.floor((maxWmm / 10) * 10) / 10,
    maxHcm: Math.floor((maxHmm / 10) * 10) / 10,
  };
}

export function formatCm(mm: number): string {
  const cm = mm / 10;
  return cm.toFixed(1).replace('.', ',');
}

export function formatMm(mm: number): string {
  return Number.isInteger(mm) ? `${mm}` : mm.toFixed(1).replace('.', ',');
}

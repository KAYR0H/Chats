import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export const MM_TO_PT = 72 / 25.4;
export const A4_LANDSCAPE_WIDTH_MM = 297;
export const A4_LANDSCAPE_HEIGHT_MM = 210;
export const A4_LANDSCAPE_WIDTH_PT = A4_LANDSCAPE_WIDTH_MM * MM_TO_PT;
export const A4_LANDSCAPE_HEIGHT_PT = A4_LANDSCAPE_HEIGHT_MM * MM_TO_PT;

export interface BookletSlot {
  /** 1-based page number inside the final folded booklet */
  bookletPageNumber: number;
  /** 1-based page number from the source PDF, or null if blank padding page */
  sourcePageNumber: number | null;
  isBlank: boolean;
}

export interface SheetSide {
  side: 'front' | 'back';
  left: BookletSlot;
  right: BookletSlot;
}

export interface BookletSheet {
  /** 1-based physical A4 sheet index */
  sheetNumber: number;
  front: SheetSide;
  back: SheetSide;
}

export interface BookletImpositionPlan {
  selectedSourcePages: number[];
  selectedCount: number;
  totalImposedPages: number;
  blankPagesAdded: number;
  sheetCount: number;
  sheets: BookletSheet[];
}

export type BookletPosition = 'center' | 'top-center';

export type PrintBatchPart = 'all' | 'front' | 'back';

export interface PrintOrderOptions {
  part?: PrintBatchPart;
  reverseFront?: boolean;
  reverseBack?: boolean;
  reverseAll?: boolean;
}

export interface OrderedSheetSide {
  sheetNumber: number;
  side: 'front' | 'back';
  left: BookletSlot;
  right: BookletSlot;
}

export interface BookletSettings {
  /** Outer margin on top, bottom, left, right edges in mm */
  outerMarginMm: number;
  /** Total center gutter (staple/fold allowance) between left and right pages in mm */
  gutterMm: number;
  /** Draw subtle fold ticks on top and bottom center edge */
  showFoldMarks: boolean;
  /** Overall scale percentage of the 2-up spread on the A4 landscape sheet (50-150) */
  scalePercent: number;
  /** Placement of the scaled spread on the A4 landscape sheet */
  position: BookletPosition;
}

export interface SpreadPlacementPct {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

export function computeSpreadPlacementPct(
  scalePercent: number,
  position: BookletPosition
): SpreadPlacementPct {
  const s = Math.min(150, Math.max(50, scalePercent)) / 100;
  const widthPct = s * 100;
  const heightPct = s * 100;
  const leftPct = (100 - widthPct) / 2;
  const topPct = position === 'top-center' ? 0 : (100 - heightPct) / 2;
  return { leftPct, topPct, widthPct, heightPct };
}

export interface PageRangeParseResult {
  pages: number[];
  error: string | null;
}

/**
 * Parses a human-entered page range string (e.g. "1-8, 10, 12-16") into 1-based page numbers.
 * Empty input selects all pages [1..totalPages].
 */
export function parsePageRange(input: string, totalPages: number): PageRangeParseResult {
  if (totalPages <= 0) {
    return { pages: [], error: null };
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return {
      pages: Array.from({ length: totalPages }, (_, i) => i + 1),
      error: null,
    };
  }

  const tokens = trimmed.split(',').map((t) => t.trim()).filter(Boolean);
  if (tokens.length === 0) {
    return {
      pages: [],
      error: 'Lütfen geçerli bir sayfa aralığı girin (örn. 1-8, 10).',
    };
  }

  const seen = new Set<number>();
  const result: number[] = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const pageNum = Number(token);
      if (pageNum < 1 || pageNum > totalPages) {
        return {
          pages: [],
          error: `Sayfa ${pageNum} belgede bulunmuyor (1–${totalPages} arası olmalı).`,
        };
      }
      if (!seen.has(pageNum)) {
        seen.add(pageNum);
        result.push(pageNum);
      }
    } else if (/^\d+\s*-\s*\d+$/.test(token)) {
      const [startStr, endStr] = token.split('-').map((s) => s.trim());
      const start = Number(startStr);
      const end = Number(endStr);

      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        return {
          pages: [],
          error: `"${token}" aralığı belge sınırlarının dışında (1–${totalPages}).`,
        };
      }
      if (start > end) {
        return {
          pages: [],
          error: `"${token}" aralığında başlangıç bitişten büyük olamaz.`,
        };
      }

      for (let p = start; p <= end; p++) {
        if (!seen.has(p)) {
          seen.add(p);
          result.push(p);
        }
      }
    } else {
      return {
        pages: [],
        error: `"${token}" geçersiz format. Örnek: 1-8, 11, 13-16`,
      };
    }
  }

  if (result.length === 0) {
    return { pages: [], error: 'En az 1 sayfa seçilmelidir.' };
  }

  return { pages: result, error: null };
}

/**
 * Computes saddle-stitch booklet imposition:
 * - Pads page count to a multiple of 4 using blank pages at the end.
 * - For each sheet s = 0..sheetCount-1:
 *   Front: Left = N - 2s, Right = 1 + 2s
 *   Back:  Left = 2 + 2s, Right = N - 1 - 2s
 */
export function computeBookletPlan(selectedSourcePages: number[]): BookletImpositionPlan {
  const selectedCount = selectedSourcePages.length;
  if (selectedCount === 0) {
    return {
      selectedSourcePages: [],
      selectedCount: 0,
      totalImposedPages: 0,
      blankPagesAdded: 0,
      sheetCount: 0,
      sheets: [],
    };
  }

  const totalImposedPages = Math.ceil(selectedCount / 4) * 4;
  const blankPagesAdded = totalImposedPages - selectedCount;
  const sheetCount = totalImposedPages / 4;

  const makeSlot = (bookletPageNum: number): BookletSlot => {
    if (bookletPageNum <= selectedCount) {
      return {
        bookletPageNumber: bookletPageNum,
        sourcePageNumber: selectedSourcePages[bookletPageNum - 1],
        isBlank: false,
      };
    }
    return {
      bookletPageNumber: bookletPageNum,
      sourcePageNumber: null,
      isBlank: true,
    };
  };

  const sheets: BookletSheet[] = [];
  for (let s = 0; s < sheetCount; s++) {
    const frontLeft = makeSlot(totalImposedPages - 2 * s);
    const frontRight = makeSlot(1 + 2 * s);
    const backLeft = makeSlot(2 + 2 * s);
    const backRight = makeSlot(totalImposedPages - 1 - 2 * s);

    sheets.push({
      sheetNumber: s + 1,
      front: {
        side: 'front',
        left: frontLeft,
        right: frontRight,
      },
      back: {
        side: 'back',
        left: backLeft,
        right: backRight,
      },
    });
  }

  return {
    selectedSourcePages,
    selectedCount,
    totalImposedPages,
    blankPagesAdded,
    sheetCount,
    sheets,
  };
}

/**
 * Returns the ordered sequence of A4 sheet sides according to the selected print batch
 * (all, front only, back only) and reverse-order options for printers that feed/print backwards.
 */
export function getOrderedSheetSides(
  plan: BookletImpositionPlan,
  options: PrintOrderOptions = {}
): OrderedSheetSide[] {
  const part = options.part ?? 'all';

  if (part === 'front') {
    const fronts: OrderedSheetSide[] = plan.sheets.map((sheet) => ({
      sheetNumber: sheet.sheetNumber,
      side: 'front',
      left: sheet.front.left,
      right: sheet.front.right,
    }));
    return options.reverseFront ? fronts.reverse() : fronts;
  }

  if (part === 'back') {
    const backs: OrderedSheetSide[] = plan.sheets.map((sheet) => ({
      sheetNumber: sheet.sheetNumber,
      side: 'back',
      left: sheet.back.left,
      right: sheet.back.right,
    }));
    return options.reverseBack ? backs.reverse() : backs;
  }

  const allSides: OrderedSheetSide[] = [];
  for (const sheet of plan.sheets) {
    allSides.push({
      sheetNumber: sheet.sheetNumber,
      side: 'front',
      left: sheet.front.left,
      right: sheet.front.right,
    });
    allSides.push({
      sheetNumber: sheet.sheetNumber,
      side: 'back',
      left: sheet.back.left,
      right: sheet.back.right,
    });
  }

  return options.reverseAll ? allSides.reverse() : allSides;
}

/**
 * Builds the final A4 Landscape 2-up booklet PDF completely client-side using pdf-lib.
 */
export async function buildBookletPdf(
  sourceBytes: Uint8Array,
  plan: BookletImpositionPlan,
  settings: BookletSettings,
  onProgress?: (completedSides: number, totalSides: number) => void,
  orderOptions?: PrintOrderOptions
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(sourceBytes);
  const outDoc = await PDFDocument.create();

  const srcTitle = srcDoc.getTitle();
  outDoc.setTitle(srcTitle ? `${srcTitle} (Kitapçık)` : 'Kitapçık PDF');
  outDoc.setCreator('KatlaPDF İstemci Taraflı Kitapçık Düzenleyici');

  const scaleFactor = Math.min(150, Math.max(50, settings.scalePercent)) / 100;
  const spreadW = A4_LANDSCAPE_WIDTH_PT * scaleFactor;
  const spreadH = A4_LANDSCAPE_HEIGHT_PT * scaleFactor;
  const spreadX = (A4_LANDSCAPE_WIDTH_PT - spreadW) / 2;
  const spreadY =
    settings.position === 'top-center'
      ? A4_LANDSCAPE_HEIGHT_PT - spreadH
      : (A4_LANDSCAPE_HEIGHT_PT - spreadH) / 2;

  const outerMarginPt = Math.max(0, settings.outerMarginMm) * MM_TO_PT * scaleFactor;
  const gutterPt = Math.max(0, settings.gutterMm) * MM_TO_PT * scaleFactor;

  const halfSheetW = spreadW / 2;
  const slotW = Math.max(10, halfSheetW - outerMarginPt - gutterPt / 2);
  const slotH = Math.max(10, spreadH - outerMarginPt * 2);

  const leftSlotX = spreadX + outerMarginPt;
  const rightSlotX = spreadX + halfSheetW + gutterPt / 2;
  const slotY = spreadY + outerMarginPt;

  // Collect all unique 1-based source page numbers that need embedding
  const neededSourcePages = new Set<number>();
  for (const sheet of plan.sheets) {
    for (const slot of [sheet.front.left, sheet.front.right, sheet.back.left, sheet.back.right]) {
      if (!slot.isBlank && slot.sourcePageNumber !== null) {
        neededSourcePages.add(slot.sourcePageNumber);
      }
    }
  }

  const embeddedMap = new Map<
    number,
    {
      embedded: Awaited<ReturnType<PDFDocument['embedPage']>>;
      rawW: number;
      rawH: number;
      rotation: number;
    }
  >();

  for (const pageNum of neededSourcePages) {
    const srcPage = srcDoc.getPage(pageNum - 1);
    const { width: rawW, height: rawH } = srcPage.getSize();
    const rotation = ((srcPage.getRotation().angle % 360) + 360) % 360;
    const embedded = await outDoc.embedPage(srcPage);
    embeddedMap.set(pageNum, { embedded, rawW, rawH, rotation });
  }

  const drawSlot = (
    outPage: ReturnType<PDFDocument['addPage']>,
    slot: BookletSlot,
    boxX: number,
    boxY: number
  ) => {
    if (slot.isBlank || slot.sourcePageNumber === null) {
      return;
    }

    const entry = embeddedMap.get(slot.sourcePageNumber);
    if (!entry) return;

    const { embedded, rawW, rawH, rotation } = entry;
    const isQuarterTurn = rotation === 90 || rotation === 270;
    const visualW = isQuarterTurn ? rawH : rawW;
    const visualH = isQuarterTurn ? rawW : rawH;

    const scale = Math.min(slotW / visualW, slotH / visualH);
    const drawnVisualW = visualW * scale;
    const drawnVisualH = visualH * scale;

    // Center proportionally inside the allocated half-sheet slot
    const targetX = boxX + (slotW - drawnVisualW) / 2;
    const targetY = boxY + (slotH - drawnVisualH) / 2;

    const scaledRawW = rawW * scale;
    const scaledRawH = rawH * scale;

    if (rotation === 0) {
      outPage.drawPage(embedded, {
        x: targetX,
        y: targetY,
        width: scaledRawW,
        height: scaledRawH,
      });
    } else if (rotation === 90) {
      // PDF /Rotate 90 is 90° clockwise => -90° in pdf-lib CCW coordinates
      outPage.drawPage(embedded, {
        x: targetX,
        y: targetY + scaledRawW,
        width: scaledRawW,
        height: scaledRawH,
        rotate: degrees(-90),
      });
    } else if (rotation === 180) {
      outPage.drawPage(embedded, {
        x: targetX + scaledRawW,
        y: targetY + scaledRawH,
        width: scaledRawW,
        height: scaledRawH,
        rotate: degrees(180),
      });
    } else if (rotation === 270) {
      // PDF /Rotate 270 is 270° clockwise => +90° in pdf-lib CCW coordinates
      outPage.drawPage(embedded, {
        x: targetX + scaledRawH,
        y: targetY,
        width: scaledRawW,
        height: scaledRawH,
        rotate: degrees(90),
      });
    } else {
      outPage.drawPage(embedded, {
        x: targetX,
        y: targetY,
        width: scaledRawW,
        height: scaledRawH,
      });
    }
  };

  const drawFoldMarks = (outPage: ReturnType<PDFDocument['addPage']>) => {
    if (!settings.showFoldMarks) return;
    const tickLen = 4.5 * MM_TO_PT * Math.min(1, scaleFactor);
    const centerX = A4_LANDSCAPE_WIDTH_PT / 2;
    const markColor = rgb(0.55, 0.58, 0.64);

    // Top fold tick of the booklet spread
    outPage.drawLine({
      start: { x: centerX, y: spreadY + spreadH },
      end: { x: centerX, y: spreadY + spreadH - tickLen },
      thickness: 0.45,
      color: markColor,
    });

    // Bottom fold tick of the booklet spread
    outPage.drawLine({
      start: { x: centerX, y: spreadY },
      end: { x: centerX, y: spreadY + tickLen },
      thickness: 0.45,
      color: markColor,
    });
  };

  const orderedSides = getOrderedSheetSides(plan, orderOptions);
  const totalSides = orderedSides.length;
  let completedSides = 0;

  for (const item of orderedSides) {
    const outPage = outDoc.addPage([A4_LANDSCAPE_WIDTH_PT, A4_LANDSCAPE_HEIGHT_PT]);
    drawSlot(outPage, item.left, leftSlotX, slotY);
    drawSlot(outPage, item.right, rightSlotX, slotY);
    drawFoldMarks(outPage);
    completedSides += 1;
    onProgress?.(completedSides, totalSides);
  }

  return outDoc.save();
}

/**
 * Generates an instant sample multi-page A4 portrait PDF in the browser so users can test
 * booklet imposition immediately without needing an external file.
 */
export async function generateSamplePdfBytes(pageCount = 10): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const a4W = 595.28;
  const a4H = 841.89;

  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage([a4W, a4H]);
    const isCover = i === 1;

    // Subtle page frame
    page.drawRectangle({
      x: 36,
      y: 36,
      width: a4W - 72,
      height: a4H - 72,
      borderColor: isCover ? rgb(0.18, 0.38, 0.72) : rgb(0.82, 0.85, 0.9),
      borderWidth: isCover ? 2 : 1,
      color: isCover ? rgb(0.95, 0.97, 1) : rgb(1, 1, 1),
    });

    if (isCover) {
      page.drawText('ORNEK KITAPCIK KAPAGI', {
        x: 72,
        y: a4H - 160,
        size: 26,
        font: fontBold,
        color: rgb(0.1, 0.22, 0.45),
      });
      page.drawText(`Toplam ${pageCount} Sayfalik Test Dokumani`, {
        x: 72,
        y: a4H - 200,
        size: 14,
        font: fontRegular,
        color: rgb(0.32, 0.38, 0.48),
      });
      page.drawText('KatlaPDF ile A4 Yatay 2-Up Formata Hazirlandi', {
        x: 72,
        y: 96,
        size: 11,
        font: fontRegular,
        color: rgb(0.45, 0.5, 0.58),
      });
    } else {
      page.drawText(`Bolum ${i - 1}`, {
        x: 72,
        y: a4H - 110,
        size: 13,
        font: fontBold,
        color: rgb(0.2, 0.4, 0.75),
      });
      page.drawText(`Sayfa ${i}`, {
        x: 72,
        y: a4H - 150,
        size: 32,
        font: fontBold,
        color: rgb(0.12, 0.15, 0.22),
      });

      // Simulated editorial layout lines
      for (let line = 0; line < 14; line++) {
        const yPos = a4H - 210 - line * 28;
        const lineW = line % 4 === 3 ? a4W - 220 : a4W - 144;
        page.drawRectangle({
          x: 72,
          y: yPos,
          width: lineW,
          height: 10,
          color: rgb(0.88, 0.9, 0.94),
        });
      }
    }

    // Large watermark-free bottom corner page number for easy physical fold verification
    page.drawText(`${i} / ${pageCount}`, {
      x: a4W / 2 - 18,
      y: 56,
      size: 12,
      font: fontBold,
      color: rgb(0.35, 0.4, 0.48),
    });
  }

  return doc.save();
}

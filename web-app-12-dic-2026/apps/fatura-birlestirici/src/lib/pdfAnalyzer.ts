import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  ContentBand,
  CropBoxPt,
  RectPt,
  SemanticRole,
  SourceDocumentData,
  SourcePageData,
} from '../types/invoice';

if (typeof window !== 'undefined' && typeof pdfjsWorkerUrl === 'string') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;
}

const PT_PER_INCH = 72;
const MM_PER_INCH = 25.4;
export const A4_PORTRAIT_WIDTH_PT = (210 / MM_PER_INCH) * PT_PER_INCH; // 595.276
export const A4_PORTRAIT_HEIGHT_PT = (297 / MM_PER_INCH) * PT_PER_INCH; // 841.89

export function mmToPt(mm: number): number {
  return (mm / MM_PER_INCH) * PT_PER_INCH;
}

export function ptToMm(pt: number): number {
  return (pt / PT_PER_INCH) * MM_PER_INCH;
}

interface TextItemSummary {
  text: string;
  yTopPt: number;
}

function inferBandLabel(
  texts: TextItemSummary[],
  yTopStartPt: number,
  yTopEndPt: number,
  pageIndex: number,
  bandIdx: number,
  totalBandsOnPage: number,
): { label: string; role: SemanticRole } {
  const matched = texts
    .filter((t) => t.yTopPt >= yTopStartPt - 6 && t.yTopPt <= yTopEndPt + 6)
    .map((t) => t.text)
    .join(' ')
    .toLocaleLowerCase('tr-TR');

  if (pageIndex === 0) {
    if (
      matched.includes('i̇ade bölümü') ||
      matched.includes('iade bölümü') ||
      matched.includes('ödeme şekli') ||
      matched.includes('return section')
    ) {
      return { label: 'Ödeme Şekli ve İade Başlığı', role: 'footer' };
    }
    if (bandIdx === 0 && totalBandsOnPage > 1) {
      return { label: 'Ana Fatura Gövdesi ve Tablolar', role: 'body' };
    }
    if (bandIdx === totalBandsOnPage - 1 && totalBandsOnPage > 1) {
      return { label: '1. Sayfa Alt Bölümü', role: 'footer' };
    }
    return { label: '1. Sayfa Fatura İçeriği', role: 'body' };
  }

  if (
    matched.includes('ödeme tarihi') ||
    matched.includes('iade eden') ||
    matched.includes('imza') ||
    matched.includes('elektronik ortamda')
  ) {
    return {
      label: `${pageIndex + 1}. Sayfa Ödeme ve İade/İmza Bölümü`,
      role: 'overflow',
    };
  }

  return {
    label: `${pageIndex + 1}. Sayfa İçerik Bölümü ${bandIdx + 1}`,
    role: 'overflow',
  };
}

function analyzeCanvasInk(
  canvas: HTMLCanvasElement,
  widthPt: number,
  heightPt: number,
  renderScale: number,
  pageIndex: number,
  textItems: TextItemSummary[],
): {
  inkBoundsPt: CropBoxPt | null;
  bands: ContentBand[];
  emptyPocketsPt: RectPt[];
} {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { inkBoundsPt: null, bands: [], emptyPocketsPt: [] };
  }

  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h).data;

  // White threshold: catches dark text, gray fills (~215), QR modules, borders
  const INK_THRESHOLD = 247;
  const rowHasInk = new Uint8Array(h);
  const rowMinX = new Int32Array(h).fill(w);
  const rowMaxX = new Int32Array(h).fill(-1);

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w * 4;
    let minX = w;
    let maxX = -1;
    for (let x = 0; x < w; x++) {
      const idx = rowOffset + x * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const a = imgData[idx + 3];
      if (a > 20 && (r < INK_THRESHOLD || g < INK_THRESHOLD || b < INK_THRESHOLD)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
    if (maxX >= minX) {
      rowHasInk[y] = 1;
      rowMinX[y] = minX;
      rowMaxX[y] = maxX;
    }
  }

  // Compute global ink bounds
  let globalMinY = h;
  let globalMaxY = -1;
  let globalMinX = w;
  let globalMaxX = -1;
  for (let y = 0; y < h; y++) {
    if (rowHasInk[y]) {
      if (y < globalMinY) globalMinY = y;
      if (y > globalMaxY) globalMaxY = y;
      if (rowMinX[y] < globalMinX) globalMinX = rowMinX[y];
      if (rowMaxX[y] > globalMaxX) globalMaxX = rowMaxX[y];
    }
  }

  if (globalMaxY < globalMinY || globalMaxX < globalMinX) {
    return { inkBoundsPt: null, bands: [], emptyPocketsPt: [] };
  }

  const padPx = Math.max(2, Math.round(3 * renderScale));
  const inkBoundsPt: CropBoxPt = {
    left: Math.max(0, (globalMinX - padPx) / renderScale),
    right: Math.min(widthPt, (globalMaxX + 1 + padPx) / renderScale),
    top: Math.min(heightPt, heightPt - Math.max(0, globalMinY - padPx) / renderScale),
    bottom: Math.max(0, heightPt - Math.min(h, globalMaxY + 1 + padPx) / renderScale),
  };

  // Segment into horizontal content bands separated by clean white gaps >= 18pt
  const minGapPx = Math.max(8, Math.round(18 * renderScale));
  const rawBands: Array<{ startY: number; endY: number; minX: number; maxX: number }> = [];

  let currentStart = -1;
  let currentEnd = -1;
  let currentMinX = w;
  let currentMaxX = -1;
  let emptyRun = 0;

  for (let y = globalMinY; y <= globalMaxY; y++) {
    if (rowHasInk[y]) {
      if (currentStart === -1) {
        currentStart = y;
        currentMinX = rowMinX[y];
        currentMaxX = rowMaxX[y];
      } else {
        if (rowMinX[y] < currentMinX) currentMinX = rowMinX[y];
        if (rowMaxX[y] > currentMaxX) currentMaxX = rowMaxX[y];
      }
      currentEnd = y;
      emptyRun = 0;
    } else if (currentStart !== -1) {
      emptyRun++;
      if (emptyRun >= minGapPx) {
        rawBands.push({
          startY: currentStart,
          endY: currentEnd,
          minX: currentMinX,
          maxX: currentMaxX,
        });
        currentStart = -1;
        currentEnd = -1;
        currentMinX = w;
        currentMaxX = -1;
        emptyRun = 0;
      }
    }
  }
  if (currentStart !== -1) {
    rawBands.push({
      startY: currentStart,
      endY: currentEnd,
      minX: currentMinX,
      maxX: currentMaxX,
    });
  }

  // Convert raw pixel bands to ContentBand with safe padding that never overlaps neighboring bands
  const bands: ContentBand[] = rawBands.map((rb, idx) => {
    const prevEnd = idx > 0 ? rawBands[idx - 1].endY : -1;
    const nextStart = idx < rawBands.length - 1 ? rawBands[idx + 1].startY : h + 1;

    const safeTopPx = Math.max(
      0,
      prevEnd >= 0 ? Math.max(rb.startY - padPx, Math.floor((prevEnd + rb.startY) / 2)) : rb.startY - padPx,
    );
    const safeBottomPx = Math.min(
      h,
      nextStart <= h
        ? Math.min(rb.endY + 1 + padPx, Math.ceil((rb.endY + 1 + nextStart) / 2))
        : rb.endY + 1 + padPx,
    );
    const safeLeftPx = Math.max(0, rb.minX - padPx);
    const safeRightPx = Math.min(w, rb.maxX + 1 + padPx);

    const cropTopPt = heightPt - safeTopPx / renderScale;
    const cropBottomPt = heightPt - safeBottomPx / renderScale;
    const cropLeftPt = safeLeftPx / renderScale;
    const cropRightPt = safeRightPx / renderScale;

    const yTopStartPt = safeTopPx / renderScale;
    const yTopEndPt = safeBottomPx / renderScale;
    const prevBottomPt = prevEnd >= 0 ? (prevEnd + 1) / renderScale : 0;
    const gapAbovePt = idx === 0 ? yTopStartPt : Math.max(0, yTopStartPt - prevBottomPt);

    const { label, role } = inferBandLabel(
      textItems,
      yTopStartPt,
      yTopEndPt,
      pageIndex,
      idx,
      rawBands.length,
    );

    return {
      id: `p${pageIndex}-b${idx}`,
      sourcePageIndex: pageIndex,
      label,
      semanticRole: role,
      cropBoxPt: {
        left: cropLeftPt,
        bottom: cropBottomPt,
        right: cropRightPt,
        top: cropTopPt,
      },
      sourceWidthPt: Math.max(1, cropRightPt - cropLeftPt),
      sourceHeightPt: Math.max(1, cropTopPt - cropBottomPt),
      previewCropCss: {
        xPct: (safeLeftPx / w) * 100,
        yPct: (safeTopPx / h) * 100,
        wPct: ((safeRightPx - safeLeftPx) / w) * 100,
        hPct: ((safeBottomPx - safeTopPx) / h) * 100,
      },
      gapAbovePt,
    };
  });

  // Coarse 2D empty pocket detection (useful for side pockets & bottom whitespace)
  const emptyPocketsPt = detectEmptyPockets(imgData, w, h, renderScale, widthPt, heightPt);

  return { inkBoundsPt, bands, emptyPocketsPt };
}

function detectEmptyPockets(
  imgData: Uint8ClampedArray,
  w: number,
  h: number,
  renderScale: number,
  widthPt: number,
  heightPt: number,
): RectPt[] {
  const cellPt = 12;
  const cols = Math.floor(widthPt / cellPt);
  const rows = Math.floor(heightPt / cellPt);
  if (cols <= 4 || rows <= 4) return [];

  const grid = new Uint8Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    const py0 = Math.floor(r * cellPt * renderScale);
    const py1 = Math.min(h, Math.ceil((r + 1) * cellPt * renderScale));
    for (let c = 0; c < cols; c++) {
      const px0 = Math.floor(c * cellPt * renderScale);
      const px1 = Math.min(w, Math.ceil((c + 1) * cellPt * renderScale));
      let hasInk = false;
      for (let y = py0; y < py1 && !hasInk; y += 2) {
        const rowOff = y * w * 4;
        for (let x = px0; x < px1; x += 2) {
          const i = rowOff + x * 4;
          if (imgData[i] < 246 || imgData[i + 1] < 246 || imgData[i + 2] < 246) {
            hasInk = true;
            break;
          }
        }
      }
      grid[r * cols + c] = hasInk ? 1 : 0;
    }
  }

  // Find significant empty rectangles in lower half of page (rows >= rows * 0.45)
  const pockets: RectPt[] = [];
  const minRows = 4; // >= 48pt tall
  const minCols = 14; // >= 168pt wide
  const startRow = Math.floor(rows * 0.45);

  const heights = new Int32Array(cols);
  for (let r = startRow; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      heights[c] = grid[r * cols + c] === 0 ? heights[c] + 1 : 0;
    }
    // Check contiguous runs of height >= minRows
    let runStart = -1;
    let minH = Infinity;
    for (let c = 0; c <= cols; c++) {
      const ch = c < cols ? heights[c] : 0;
      if (ch >= minRows) {
        if (runStart === -1) {
          runStart = c;
          minH = ch;
        } else {
          minH = Math.min(minH, ch);
        }
      } else if (runStart !== -1) {
        const runCols = c - runStart;
        if (runCols >= minCols && minH < Infinity) {
          const rect: RectPt = {
            x: runStart * cellPt,
            yTop: (r + 1 - minH) * cellPt,
            width: runCols * cellPt,
            height: minH * cellPt,
          };
          pockets.push(rect);
        }
        runStart = -1;
        minH = Infinity;
      }
    }
  }

  // Return top 4 largest non-duplicate pockets
  pockets.sort((a, b) => b.width * b.height - a.width * a.height);
  const unique: RectPt[] = [];
  for (const p of pockets) {
    const overlaps = unique.some(
      (u) =>
        p.x < u.x + u.width &&
        p.x + p.width > u.x &&
        p.yTop < u.yTop + u.height &&
        p.yTop + p.height > u.yTop,
    );
    if (!overlaps) {
      unique.push(p);
      if (unique.length >= 4) break;
    }
  }
  return unique;
}

export async function parseSourceFiles(files: File[]): Promise<{
  documents: SourceDocumentData[];
  pages: SourcePageData[];
}> {
  const documents: SourceDocumentData[] = [];
  const pages: SourcePageData[] = [];
  let globalPageIdx = 0;

  for (let fIdx = 0; fIdx < files.length; fIdx++) {
    const file = files[fIdx];
    const docId = `doc-${Date.now()}-${fIdx}`;
    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage =
      file.type.startsWith('image/') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg');

    if (!isPdf && !isImage) {
      throw new Error(
        `Desteklenmeyen dosya türü: "${file.name}". Lütfen PDF, JPG veya PNG dosyası yükleyin.`,
      );
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    if (bytes.byteLength === 0) {
      throw new Error(`"${file.name}" dosyası boş veya okunamıyor.`);
    }

    if (isPdf) {
      let pdfDoc: pdfjsLib.PDFDocumentProxy;
      try {
        const loadingTask = pdfjsLib.getDocument({
          data: bytes.slice(),
          useSystemFonts: true,
        });
        pdfDoc = await loadingTask.promise;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        const name = err instanceof Error ? err.name : '';
        if (name === 'PasswordException' || msg.toLowerCase().includes('password')) {
          throw new Error(
            `"${file.name}" şifre korumalı bir PDF dosyasıdır. Lütfen şifresi kaldırılmış bir kopya yükleyin.`,
          );
        }
        throw new Error(
          `"${file.name}" PDF dosyası açılamadı veya hasarlı görünüyor (${msg}).`,
        );
      }

      if (pdfDoc.numPages === 0) {
        throw new Error(`"${file.name}" içinde sayfa bulunamadı.`);
      }

      documents.push({
        id: docId,
        name: file.name,
        kind: 'pdf',
        bytes,
        pageCount: pdfDoc.numPages,
      });

      for (let pNum = 1; pNum <= pdfDoc.numPages; pNum++) {
        const page = await pdfDoc.getPage(pNum);
        const baseViewport = page.getViewport({ scale: 1.0 });
        const widthPt = baseViewport.width;
        const heightPt = baseViewport.height;
        const renderScale = Math.min(
          2.5,
          Math.max(1.75, 1600 / Math.max(widthPt, heightPt)),
        );
        const scaledViewport = page.getViewport({ scale: renderScale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(scaledViewport.width);
        canvas.height = Math.round(scaledViewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Tarayıcı canvas bağlamı oluşturulamadı.');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: ctx,
          viewport: scaledViewport,
          canvas,
        }).promise;

        const tc = await page.getTextContent();
        const textItems: TextItemSummary[] = [];
        for (const item of tc.items) {
          if ('str' in item && item.str.trim().length > 0) {
            const pdfY = item.transform[5] as number;
            textItems.push({
              text: item.str.trim(),
              yTopPt: heightPt - pdfY,
            });
          }
        }

        const thumbScale = Math.min(0.35, 220 / widthPt);
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = Math.max(1, Math.round(widthPt * thumbScale));
        thumbCanvas.height = Math.max(1, Math.round(heightPt * thumbScale));
        const thumbCtx = thumbCanvas.getContext('2d');
        if (thumbCtx) {
          thumbCtx.fillStyle = '#ffffff';
          thumbCtx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
          thumbCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
        }

        const { inkBoundsPt, bands, emptyPocketsPt } = analyzeCanvasInk(
          canvas,
          widthPt,
          heightPt,
          renderScale,
          globalPageIdx,
          textItems,
        );

        pages.push({
          pageIndex: globalPageIdx,
          sourceDocId: docId,
          widthPt,
          heightPt,
          renderScale,
          canvas,
          thumbnailUrl: thumbCanvas.toDataURL('image/png'),
          inkBoundsPt,
          bands,
          emptyPocketsPt,
          textPreview: textItems.slice(0, 20).map((t) => t.text).join(' '),
        });

        globalPageIdx++;
      }
    } else {
      // Raster Image (JPG / PNG)
      const blob = new Blob([bytes], { type: file.type || 'image/png' });
      const imgUrl = URL.createObjectURL(blob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error(`"${file.name}" görseli yüklenemedi.`));
          el.src = imgUrl;
        });

        // Normalize image width to A4 width in points so scaling is natural
        const widthPt = A4_PORTRAIT_WIDTH_PT;
        const heightPt = (img.naturalHeight / img.naturalWidth) * widthPt;
        const renderScale = img.naturalWidth / widthPt;

        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Tarayıcı canvas bağlamı oluşturulamadı.');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);

        const thumbW = 200;
        const thumbH = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * thumbW));
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = thumbW;
        thumbCanvas.height = thumbH;
        const thumbCtx = thumbCanvas.getContext('2d');
        thumbCtx?.drawImage(canvas, 0, 0, thumbW, thumbH);

        const { inkBoundsPt, bands, emptyPocketsPt } = analyzeCanvasInk(
          canvas,
          widthPt,
          heightPt,
          renderScale,
          globalPageIdx,
          [],
        );

        documents.push({
          id: docId,
          name: file.name,
          kind: 'image',
          bytes,
          pageCount: 1,
        });

        pages.push({
          pageIndex: globalPageIdx,
          sourceDocId: docId,
          widthPt,
          heightPt,
          renderScale,
          canvas,
          thumbnailUrl: thumbCanvas.toDataURL('image/png'),
          inkBoundsPt,
          bands,
          emptyPocketsPt,
          textPreview: '',
        });

        globalPageIdx++;
      } finally {
        URL.revokeObjectURL(imgUrl);
      }
    }
  }

  return { documents, pages };
}

import { PDFDocument } from 'pdf-lib';
import type {
  PlacedBlock,
  SourceDocumentData,
  SourcePageData,
} from '../types/invoice';

async function cropCanvasRegionToPngBytes(
  page: SourcePageData,
  cropBoxPt: PlacedBlock['cropBoxPt'],
): Promise<Uint8Array> {
  const { canvas, renderScale, heightPt } = page;
  const sx = Math.max(0, Math.floor(cropBoxPt.left * renderScale));
  const sy = Math.max(0, Math.floor((heightPt - cropBoxPt.top) * renderScale));
  const sw = Math.max(
    1,
    Math.min(canvas.width - sx, Math.ceil((cropBoxPt.right - cropBoxPt.left) * renderScale)),
  );
  const sh = Math.max(
    1,
    Math.min(canvas.height - sy, Math.ceil((cropBoxPt.top - cropBoxPt.bottom) * renderScale)),
  );

  const sliceCanvas = document.createElement('canvas');
  sliceCanvas.width = sw;
  sliceCanvas.height = sh;
  const ctx = sliceCanvas.getContext('2d');
  if (!ctx) throw new Error('Dışa aktarma için canvas oluşturulamadı.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

  const blob = await new Promise<Blob>((resolve, reject) => {
    sliceCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('PNG çıktısı üretilemedi.'))),
      'image/png',
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Builds a single-page A4 vector-preserving PDF using pdf-lib.
 * Uses PDF Form XObject boundingBox clipping for PDF sources (zero rasterization loss).
 */
export async function exportSinglePagePdf(
  documents: SourceDocumentData[],
  pages: SourcePageData[],
  blocks: PlacedBlock[],
  pageWidthPt: number,
  pageHeightPt: number,
): Promise<Uint8Array> {
  const targetDoc = await PDFDocument.create();
  targetDoc.setTitle('Fatura Birleştirici – Tek Sayfa A4');
  targetDoc.setCreator('Fatura Birleştirici');
  targetDoc.setProducer('Fatura Birleştirici (pdf-lib)');

  const outputPage = targetDoc.addPage([pageWidthPt, pageHeightPt]);

  // Cache loaded source PDFDocuments and per-page local indices
  const loadedPdfs = new Map<string, PDFDocument>();
  const pageLocalMap = new Map<
    number,
    { doc: SourceDocumentData; localPageIndex: number }
  >();

  let runningIndex = 0;
  for (const doc of documents) {
    if (doc.kind === 'pdf') {
      const loaded = await PDFDocument.load(doc.bytes, { ignoreEncryption: false });
      loadedPdfs.set(doc.id, loaded);
    }
    for (let i = 0; i < doc.pageCount; i++) {
      pageLocalMap.set(runningIndex, { doc, localPageIndex: i });
      runningIndex++;
    }
  }

  for (const block of blocks) {
    if (!block.visible) continue;

    const sourcePageData = pages[block.sourcePageIndex];
    const mapping = pageLocalMap.get(block.sourcePageIndex);
    if (!sourcePageData || !mapping) continue;

    const drawW = block.sourceWidthPt * block.scale;
    const drawH = block.sourceHeightPt * block.scale;
    const drawX = block.xPt;
    // PDF coordinates originate at bottom-left
    const drawY = pageHeightPt - block.yTopPt - drawH;

    const loadedSourcePdf = loadedPdfs.get(mapping.doc.id);
    if (mapping.doc.kind === 'pdf' && loadedSourcePdf) {
      const srcPage = loadedSourcePdf.getPage(mapping.localPageIndex);
      const rotation = srcPage.getRotation().angle % 360;
      const mediaBox = srcPage.getMediaBox();

      if (rotation === 0) {
        // Pure lossless vector Form XObject embedding cropped cleanly to content band
        const embedded = await targetDoc.embedPage(srcPage, {
          left: block.cropBoxPt.left + mediaBox.x,
          bottom: block.cropBoxPt.bottom + mediaBox.y,
          right: block.cropBoxPt.right + mediaBox.x,
          top: block.cropBoxPt.top + mediaBox.y,
        });

        outputPage.drawPage(embedded, {
          x: drawX,
          y: drawY,
          width: drawW,
          height: drawH,
        });
        continue;
      }
    }

    // Fallback for rotated PDFs or JPG/PNG source images: crisp high-DPI PNG slice
    const pngBytes = await cropCanvasRegionToPngBytes(sourcePageData, block.cropBoxPt);
    const pngImage = await targetDoc.embedPng(pngBytes);
    outputPage.drawImage(pngImage, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });
  }

  return await targetDoc.save();
}

/**
 * Renders the composed single-page A4 sheet to an offscreen high-DPI canvas
 * for crisp printing and visual export preview.
 */
export function renderCompositePrintCanvas(
  pages: SourcePageData[],
  blocks: PlacedBlock[],
  pageWidthPt: number,
  pageHeightPt: number,
  dpiScale = 2.5,
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.round(pageWidthPt * dpiScale);
  out.height = Math.round(pageHeightPt * dpiScale);
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);

  for (const block of blocks) {
    if (!block.visible) continue;
    const srcPage = pages[block.sourcePageIndex];
    if (!srcPage) continue;

    const { canvas, renderScale, heightPt } = srcPage;
    const sx = Math.max(0, block.cropBoxPt.left * renderScale);
    const sy = Math.max(0, (heightPt - block.cropBoxPt.top) * renderScale);
    const sw = Math.max(
      1,
      Math.min(canvas.width - sx, (block.cropBoxPt.right - block.cropBoxPt.left) * renderScale),
    );
    const sh = Math.max(
      1,
      Math.min(canvas.height - sy, (block.cropBoxPt.top - block.cropBoxPt.bottom) * renderScale),
    );

    const dx = block.xPt * dpiScale;
    const dy = block.yTopPt * dpiScale;
    const dw = block.sourceWidthPt * block.scale * dpiScale;
    const dh = block.sourceHeightPt * block.scale * dpiScale;

    ctx.drawImage(canvas, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  return out;
}

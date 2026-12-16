import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

export interface PdfMetadataInfo {
  numPages: number;
  firstPageWidthPt: number;
  firstPageHeightPt: number;
}

/**
 * Inspects a PDF file completely client-side via pdfjs-dist using a cloned buffer
 * so the caller's Uint8Array is never detached.
 */
export async function loadPdfDocumentProxy(
  bytes: Uint8Array
): Promise<pdfjsLib.PDFDocumentProxy> {
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    cMapPacked: true,
  });
  return loadingTask.promise;
}

export async function inspectPdfProxy(
  proxy: pdfjsLib.PDFDocumentProxy
): Promise<PdfMetadataInfo> {
  const firstPage = await proxy.getPage(1);
  const viewport = firstPage.getViewport({ scale: 1 });
  return {
    numPages: proxy.numPages,
    firstPageWidthPt: viewport.width,
    firstPageHeightPt: viewport.height,
  };
}

/**
 * Renders a single 1-based page number to a JPEG/PNG Data URL thumbnail.
 */
export async function renderPageThumbnail(
  proxy: pdfjsLib.PDFDocumentProxy,
  pageNumber: number,
  targetWidthPx = 420,
  quality = 0.86
): Promise<string> {
  const page = await proxy.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.max(0.2, Math.min(4, targetWidthPx / baseViewport.width));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tarayıcı 2D kanvas bağlamı oluşturulamadı.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: ctx,
    viewport,
    canvas,
  }).promise;

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  // Release canvas memory promptly
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { EditablePage } from '../types';

// Set local bundled worker source
if (typeof window !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
}

const RAW_BASE = import.meta.env.BASE_URL || './';
const PDFJS_ASSETS_BASE = `${RAW_BASE.endsWith('/') ? RAW_BASE : `${RAW_BASE}/`}pdfjs/`;

/**
 * Renders all pages of a PDF document to lightweight, memory-efficient preview thumbnails.
 * Crucially cleans up canvas memory and destroys PDF.js document proxies to prevent tab crashes.
 */
export async function renderAllPdfPages(
  pdfData: ArrayBuffer | Uint8Array,
  onProgress?: (current: number, total: number) => void
): Promise<EditablePage[]> {

  // Always clone the data so PDF.js worker transfer does not detach caller's ArrayBuffer
  const clonedData = pdfData instanceof Uint8Array
    ? new Uint8Array(pdfData.slice())
    : new Uint8Array(pdfData.slice(0));

  const loadingTask = pdfjsLib.getDocument({
    data: clonedData,
    cMapUrl: `${PDFJS_ASSETS_BASE}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS_ASSETS_BASE}standard_fonts/`,
    iccUrl: `${PDFJS_ASSETS_BASE}iccs/`,
    wasmUrl: `${PDFJS_ASSETS_BASE}wasm/`,
  } as any);

  let pdf: pdfjsLib.PDFDocumentProxy | null = null;

  try {
    pdf = await loadingTask.promise;
    const numPages = pdf.numPages;
    const editablePages: EditablePage[] = [];

    // Memory-optimized dimension: 420px is crystal-clear for grid cards while taking ~25KB per page
    const maxDim = 420;

    for (let i = 1; i <= numPages; i++) {
      let page: pdfjsLib.PDFPageProxy | null = null;
      let canvas: HTMLCanvasElement | null = null;

      try {
        page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1.0 });

        const scale = Math.min(maxDim / viewport.width, maxDim / viewport.height, 1.8);
        const scaledViewport = page.getViewport({ scale });

        canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(scaledViewport.width));
        canvas.height = Math.max(1, Math.round(scaledViewport.height));

        const context = canvas.getContext('2d', { willReadFrequently: false });
        if (context) {
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, canvas.width, canvas.height);

          await page.render({
            canvasContext: context,
            viewport: scaledViewport,
          } as any).promise;

          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);

          editablePages.push({
            id: `page-${i}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
            sourceType: 'pdf',
            originalPageNumber: i,
            sourceIndex: i - 1,
            rotation: 0,
            thumbnailUrl: dataUrl,
            width: Math.round(viewport.width),
            height: Math.round(viewport.height),
            selected: true,
          });
        }
      } catch (pageErr) {
        console.warn(`Sayfa ${i} önizleme oluşturma hatası:`, pageErr);
      } finally {
        // Immediate cleanup of canvas bitmap memory and page resources
        if (page) {
          try {
            page.cleanup();
          } catch {}
        }
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
          canvas = null;
        }
      }

      if (onProgress) {
        onProgress(i, numPages);
      }
    }

    return editablePages;
  } finally {
    // CRITICAL: Destroy PDFDocumentProxy and LoadingTask to release workers and WASM memory!
    if (pdf) {
      try {
        await pdf.cleanup();
        await (pdf as any).destroy?.();
      } catch {}
    }
    try {
      await loadingTask.destroy();
    } catch {}
  }
}

/**
 * Generates a single thumbnail with strict memory cleanup
 */
export async function renderPdfThumbnail(
  pdfData: ArrayBuffer | Uint8Array,
  pageNum: number,
  maxDim = 360
): Promise<string> {
  let pdf: pdfjsLib.PDFDocumentProxy | null = null;
  let loadingTask: any = null;

  try {
    const clonedData = pdfData instanceof Uint8Array
      ? new Uint8Array(pdfData.slice())
      : new Uint8Array(pdfData.slice(0));

    loadingTask = pdfjsLib.getDocument({
      data: clonedData,
      cMapUrl: `${PDFJS_ASSETS_BASE}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${PDFJS_ASSETS_BASE}standard_fonts/`,
      iccUrl: `${PDFJS_ASSETS_BASE}iccs/`,
      wasmUrl: `${PDFJS_ASSETS_BASE}wasm/`,
    } as any);

    const doc = await loadingTask.promise;
    pdf = doc;
    if (!doc || pageNum > doc.numPages) return '';

    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.0 });

    const scale = Math.min(maxDim / viewport.width, maxDim / viewport.height, 1.5);
    const scaledViewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(scaledViewport.width));
    canvas.height = Math.max(1, Math.round(scaledViewport.height));

    const context = canvas.getContext('2d', { willReadFrequently: false });
    if (!context) {
      canvas.width = 0;
      canvas.height = 0;
      return '';
    }

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: context,
      viewport: scaledViewport,
    } as any).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', 0.70);

    try {
      page.cleanup();
    } catch {}
    canvas.width = 0;
    canvas.height = 0;

    return dataUrl;
  } catch (err) {
    console.warn(`Sayfa ${pageNum} önizlemesi oluşturulamadı:`, err);
    return '';
  } finally {
    if (pdf) {
      try {
        await pdf.cleanup();
        await (pdf as any).destroy?.();
      } catch {}
    }
    if (loadingTask) {
      try {
        await loadingTask.destroy();
      } catch {}
    }
  }
}

/**
 * Renders every page of a generated PDF Blob to print-quality JPEG Blob URLs.
 * Uses adaptive resolution based on page count and immediately releases canvas memory
 * per page so printing large documents on Android Chrome does not exhaust RAM.
 */
export async function renderPdfPagesForPrint(
  pdfBlob: Blob,
  onProgress?: (current: number, total: number) => void
): Promise<string[]> {
  const buffer = await pdfBlob.arrayBuffer();
  const data = new Uint8Array(buffer);

  const loadingTask = pdfjsLib.getDocument({
    data,
    cMapUrl: `${PDFJS_ASSETS_BASE}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS_ASSETS_BASE}standard_fonts/`,
    iccUrl: `${PDFJS_ASSETS_BASE}iccs/`,
    wasmUrl: `${PDFJS_ASSETS_BASE}wasm/`,
  } as any);

  let pdf: pdfjsLib.PDFDocumentProxy | null = null;
  const pageUrls: string[] = [];

  try {
    pdf = await loadingTask.promise;
    const numPages = pdf.numPages;

    // Adaptive target resolution to keep print crisp while staying safe on mobile RAM
    const maxDim = numPages <= 15 ? 1400 : numPages <= 45 ? 1180 : 960;
    const quality = numPages <= 15 ? 0.90 : numPages <= 45 ? 0.85 : 0.80;

    for (let i = 1; i <= numPages; i++) {
      let page: pdfjsLib.PDFPageProxy | null = null;
      let canvas: HTMLCanvasElement | null = null;

      try {
        page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1.0 });
        const scale = Math.min(maxDim / viewport.width, maxDim / viewport.height, 2.2);
        const scaledViewport = page.getViewport({ scale });

        canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(scaledViewport.width));
        canvas.height = Math.max(1, Math.round(scaledViewport.height));

        const context = canvas.getContext('2d', { willReadFrequently: false });
        if (context) {
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, canvas.width, canvas.height);

          await page.render({
            canvasContext: context,
            viewport: scaledViewport,
          } as any).promise;

          const imgBlob = await new Promise<Blob | null>((resolve) => {
            canvas!.toBlob((b) => resolve(b), 'image/jpeg', quality);
          });

          if (imgBlob) {
            pageUrls.push(URL.createObjectURL(imgBlob));
          }
        }
      } catch (err) {
        console.warn(`Yazdırma sayfası ${i} hazırlama hatası:`, err);
      } finally {
        if (page) {
          try {
            page.cleanup();
          } catch {}
        }
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
          canvas = null;
        }
      }

      if (onProgress) {
        onProgress(i, numPages);
      }
    }

    return pageUrls;
  } catch (err) {
    // Cleanup partial URLs on failure
    pageUrls.forEach((u) => URL.revokeObjectURL(u));
    throw err;
  } finally {
    if (pdf) {
      try {
        await pdf.cleanup();
        await (pdf as any).destroy?.();
      } catch {}
    }
    try {
      await loadingTask.destroy();
    } catch {}
  }
}

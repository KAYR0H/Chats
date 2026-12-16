import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import JSZip from 'jszip';
import { EditablePage, PhotoSettings, PrintSettings, SplitResult, GeneratedPdfResult } from '../types';
import { renderPdfThumbnail, renderPdfPagesForPrint } from './pdfRenderer';

export const PAPER_SIZES = {
  A4: { width: 595.28, height: 841.89, label: 'A4 (210 × 297 mm)' },
  A5: { width: 419.53, height: 595.28, label: 'A5 (148 × 210 mm)' },
  '10x15': { width: 283.46, height: 425.20, label: '10×15 cm Fotoğraf Kartı' },
};

export const MM_TO_POINTS = 2.83465;

let activePrintUrls: string[] = [];
let activeAfterPrintHandler: (() => void) | null = null;

function cleanupPrintRoot() {
  const existing = document.getElementById('baskimatik-print-root');
  if (existing) {
    existing.remove();
  }
  activePrintUrls.forEach((url) => URL.revokeObjectURL(url));
  activePrintUrls = [];
  if (activeAfterPrintHandler) {
    window.removeEventListener('afterprint', activeAfterPrintHandler);
    activeAfterPrintHandler = null;
  }
}

/**
 * Direct Print Spooler helper:
 * Renders PDF pages into crisp images inside a dedicated @media print DOM container
 * and invokes native window.print() directly. This launches Android System Print Spooler
 * (and Desktop Print Dialog) straight away, bypassing Chrome's Android PDF viewer/editor.
 */
export async function printPdfBlob(
  blob: Blob,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  cleanupPrintRoot();

  const pageUrls = await renderPdfPagesForPrint(blob, onProgress);
  if (pageUrls.length === 0) {
    throw new Error('Yazdırılacak sayfa görüntüsü oluşturulamadı.');
  }

  activePrintUrls = pageUrls;

  const printRoot = document.createElement('div');
  printRoot.id = 'baskimatik-print-root';

  const loadPromises: Promise<void>[] = [];

  for (let i = 0; i < pageUrls.length; i++) {
    const url = pageUrls[i];
    if (!url) continue;

    const pageDiv = document.createElement('div');
    pageDiv.className = 'baskimatik-print-page';

    const img = document.createElement('img');
    img.src = url;
    img.alt = `Yazdırma Sayfası ${i + 1}`;
    img.decoding = 'sync';

    const imgReady = new Promise<void>((resolve) => {
      if (img.complete) {
        resolve();
      } else {
        img.onload = () => resolve();
        img.onerror = () => resolve();
      }
    }).then(() => img.decode().catch(() => undefined));

    loadPromises.push(imgReady);
    pageDiv.appendChild(img);
    printRoot.appendChild(pageDiv);
  }

  document.body.appendChild(printRoot);
  await Promise.all(loadPromises);

  // Give browser layout engine one frame to settle print elements
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => setTimeout(resolve, 60))
  );

  const onAfterPrint = () => {
    cleanupPrintRoot();
  };
  activeAfterPrintHandler = onAfterPrint;
  window.addEventListener('afterprint', onAfterPrint, { once: true });

  // Safety cleanup after 10 minutes if browser doesn't fire afterprint
  setTimeout(() => {
    if (activeAfterPrintHandler === onAfterPrint) {
      cleanupPrintRoot();
    }
  }, 10 * 60 * 1000);

  window.print();
}

/**
 * Downloads a Blob directly
 */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Shares a PDF Blob as an actual .pdf File via the Web Share API
 * so Android opens the system Share / "Open with" sheet (Canon PRINT, PDF viewers, etc.).
 * Falls back to direct PDF download if file sharing isn't supported in the current browser.
 */
export async function sharePdfBlob(
  blob: Blob,
  filename: string
): Promise<'shared' | 'cancelled' | 'downloaded'> {
  const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const pdfFile = new File([blob], safeName, { type: 'application/pdf' });

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const canShareFiles =
      typeof navigator.canShare !== 'function' || navigator.canShare({ files: [pdfFile] });

    if (canShareFiles) {
      try {
        await navigator.share({
          files: [pdfFile],
          title: safeName,
        });
        return 'shared';
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return 'cancelled';
        }
        console.warn('Web Share API file share failed, falling back to download:', err);
      }
    }
  }

  downloadBlob(blob, safeName);
  return 'downloaded';
}

/**
 * Processes an edited set of pages (with reorders, rotations, duplicates, deletions)
 * from an uploaded PDF and creates:
 * 1. Tek Sayfalar PDF (reversed odd pages)
 * 2. Çift Sayfalar PDF (reversed even pages)
 * 3. Full PDF (all pages in current order with rotations)
 * 4. ZIP package containing both PDFs
 */
/**
 * Safely appends a page to targetDoc either via high-fidelity native copyPages
 * or by embedding the rendered preview/photo as an image.
 */
async function appendPageItem(
  targetDoc: PDFDocument,
  sourceDoc: PDFDocument | null,
  pageItem: EditablePage
): Promise<void> {
  // If native vector page copy is possible, prioritize it for 100% vector sharpness
  if (
    sourceDoc &&
    pageItem.sourceType === 'pdf' &&
    typeof pageItem.sourceIndex === 'number' &&
    pageItem.sourceIndex >= 0 &&
    pageItem.sourceIndex < sourceDoc.getPageCount()
  ) {
    try {
      const [copied] = await targetDoc.copyPages(sourceDoc, [pageItem.sourceIndex]);
      if (pageItem.rotation && pageItem.rotation !== 0) {
        const curRot = copied.getRotation().angle;
        copied.setRotation(degrees((curRot + pageItem.rotation) % 360));
      }
      targetDoc.addPage(copied);
      return;
    } catch (copyErr) {
      console.warn(`Vector copy failed for page ${pageItem.originalPageNumber}, falling back to image embed:`, copyErr);
    }
  }

  // Fallback: Embed from photoFile or high-res thumbnail dataUrl
  const pageWidth = pageItem.width || 595.28;
  const pageHeight = pageItem.height || 841.89;
  const page = targetDoc.addPage([pageWidth, pageHeight]);

  if (pageItem.rotation && pageItem.rotation !== 0) {
    page.setRotation(degrees(pageItem.rotation % 360));
  }

  if (pageItem.photoFile) {
    try {
      const ab = await pageItem.photoFile.arrayBuffer();
      const uint8 = new Uint8Array(ab);
      const isPng = pageItem.photoFile.type.toLowerCase().includes('png');
      const embeddedImg = isPng ? await targetDoc.embedPng(uint8) : await targetDoc.embedJpg(uint8);
      page.drawImage(embeddedImg, { x: 0, y: 0, width: pageWidth, height: pageHeight });
      return;
    } catch (e) {
      console.warn('Embedding photoFile failed:', e);
    }
  }

  if (pageItem.thumbnailUrl && pageItem.thumbnailUrl.startsWith('data:image/')) {
    try {
      const isPng = pageItem.thumbnailUrl.startsWith('data:image/png');
      const base64Data = pageItem.thumbnailUrl.split(',')[1];
      const binaryStr = atob(base64Data);
      const len = binaryStr.length;
      const bytes = new Uint8Array(len);
      for (let b = 0; b < len; b++) {
        bytes[b] = binaryStr.charCodeAt(b);
      }
      const embeddedImg = isPng ? await targetDoc.embedPng(bytes) : await targetDoc.embedJpg(bytes);
      page.drawImage(embeddedImg, { x: 0, y: 0, width: pageWidth, height: pageHeight });
    } catch (imgErr) {
      console.warn('Embedding thumbnail dataUrl failed:', imgErr);
    }
  }
}

export async function splitEditedPdf(
  rawBytes: Uint8Array,
  pages: EditablePage[],
  baseFilename: string,
  settings: PrintSettings,
  onProgress: (percent: number, stepMessage: string) => void
): Promise<SplitResult> {
  if (pages.length === 0) {
    throw new Error('İşlem yapılacak sayfa bulunamadı.');
  }

  onProgress(5, 'Kaynak PDF belgesi doğrulanıyor...');

  let sourceDoc: PDFDocument | null = null;
  try {
    sourceDoc = await PDFDocument.load(rawBytes.slice(), {
      ignoreEncryption: true,
      throwOnInvalidObject: false,
      updateMetadata: false,
    });
  } catch (err: any) {
    console.warn('PDFDocument.load notice:', err);
    // If all pages have valid thumbnails, we can proceed with high-resolution visual fallback
    const hasVisuals = pages.length > 0 && pages.every((p) => Boolean(p.thumbnailUrl || p.photoFile));
    if (!hasVisuals) {
      if (err?.message?.includes('password') && !err?.message?.includes('ignoreEncryption')) {
        throw new Error('Bu PDF dosyası parola korumalıdır. Lütfen parolasız bir PDF yükleyin.');
      }
      throw new Error(`PDF belgesi açılamadı: ${err?.message || 'Bozuk dosya'}`);
    }
  }

  const totalPages = pages.length;
  onProgress(15, `${totalPages} sayfa için tek ve çift sayfa dizilimleri hesaplanıyor...`);

  // Current display numbers are 1..totalPages
  // Odd pages: 1, 3, 5, 7, 9...
  // Even pages: 2, 4, 6, 8...
  const oddIndices: number[] = [];
  const evenIndices: number[] = [];

  for (let i = 0; i < totalPages; i++) {
    const pageNum = i + 1;
    if (pageNum % 2 === 1) {
      oddIndices.push(i);
    } else {
      evenIndices.push(i);
    }
  }

  // Canon G3030 reverse ordering:
  // e.g. for 9 pages:
  // Odd: 1, 3, 5, 7, 9 -> [9, 7, 5, 3, 1]
  // Even: 2, 4, 6, 8 -> [8, 6, 4, 2]
  const finalOddIndices = settings.reverseOdd ? [...oddIndices].reverse() : [...oddIndices];
  const finalEvenIndices = settings.reverseEven ? [...evenIndices].reverse() : [...evenIndices];

  const oddPageNumbers = finalOddIndices.map((idx) => idx + 1);
  const evenPageNumbers = finalEvenIndices.map((idx) => idx + 1);

  const isOddTotal = totalPages % 2 === 1;
  let addedBlankPage = false;

  const cleanBaseName = baseFilename.replace(/\.[^/.]+$/, '');

  // 1. Build Odd Pages PDF
  onProgress(25, '1. Bölüm (Tek Sayfalar) PDF dosyası oluşturuluyor...');
  const oddDoc = await PDFDocument.create();

  for (let i = 0; i < finalOddIndices.length; i++) {
    const pageIdx = finalOddIndices[i];
    const pageItem = pages[pageIdx];
    await appendPageItem(oddDoc, sourceDoc, pageItem);

    const subPercent = 25 + Math.round((i / finalOddIndices.length) * 20);
    onProgress(subPercent, `1. Bölüm: Sayfa ${pageIdx + 1} işleniyor (${i + 1}/${finalOddIndices.length})...`);
  }

  const oddBytes = await oddDoc.save();
  const oddBlob = new Blob([oddBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const oddUrl = URL.createObjectURL(oddBlob);

  // 2. Build Even Pages PDF
  onProgress(50, '2. Bölüm (Çift Sayfalar) PDF dosyası oluşturuluyor...');
  const evenDoc = await PDFDocument.create();

  for (let i = 0; i < finalEvenIndices.length; i++) {
    const pageIdx = finalEvenIndices[i];
    const pageItem = pages[pageIdx];
    await appendPageItem(evenDoc, sourceDoc, pageItem);

    const subPercent = 50 + Math.round((i / finalEvenIndices.length) * 20);
    onProgress(subPercent, `2. Bölüm: Sayfa ${pageIdx + 1} işleniyor (${i + 1}/${finalEvenIndices.length})...`);
  }

  const evenBytes = await evenDoc.save();
  const evenBlob = new Blob([evenBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const evenUrl = URL.createObjectURL(evenBlob);

  // 3. Build Full PDF (all pages in current modified sequence 1..totalPages with rotation)
  onProgress(75, 'Tam sıralı PDF belgesi oluşturuluyor...');
  const fullDoc = await PDFDocument.create();

  for (let i = 0; i < pages.length; i++) {
    const pageItem = pages[i];
    await appendPageItem(fullDoc, sourceDoc, pageItem);
  }

  const fullBytes = await fullDoc.save();
  const fullBlob = new Blob([fullBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const fullUrl = URL.createObjectURL(fullBlob);

  // 4. Create ZIP package
  onProgress(88, 'İndirme paketi (ZIP) hazırlanıyor...');
  let zipBlob: Blob | undefined;
  let zipUrl: string | undefined;
  const zipFilename = `${cleanBaseName}_Cift_Tarafli_Baski_Paketi.zip`;

  try {
    const zip = new JSZip();
    zip.file(`1_BOLUM_TEK_SAYFALAR_TERS.pdf`, oddBlob);
    zip.file(`2_BOLUM_CIFT_SAYFALAR_TERS.pdf`, evenBlob);
    zip.file(`TAM_BELGE_SIRALI.pdf`, fullBlob);
    zipBlob = await zip.generateAsync({ type: 'blob' });
    zipUrl = URL.createObjectURL(zipBlob);
  } catch (zipErr) {
    console.warn('ZIP creation error:', zipErr);
  }

  // Generate quick preview thumbnails
  onProgress(95, 'Önizlemeler tamamlanıyor...');
  let oddThumbnail: string | undefined;
  let evenThumbnail: string | undefined;
  let fullThumbnail: string | undefined;

  try {
    if (oddBytes.length > 0) {
      oddThumbnail = await renderPdfThumbnail(oddBytes, 1, 240);
    }
  } catch (e) {
    console.warn(e);
  }

  try {
    if (evenBytes.length > 0) {
      evenThumbnail = await renderPdfThumbnail(evenBytes, 1, 240);
    }
  } catch (e) {
    console.warn(e);
  }

  try {
    if (fullBytes.length > 0) {
      fullThumbnail = await renderPdfThumbnail(fullBytes, 1, 240);
    }
  } catch (e) {
    console.warn(e);
  }

  onProgress(100, 'Tüm belgeler başarıyla hazırlandı!');

  return {
    oddPdf: {
      blob: oddBlob,
      url: oddUrl,
      filename: `${cleanBaseName}_1_BOLUM_TEK_SAYFALAR_TERS.pdf`,
      pageCount: finalOddIndices.length,
      sizeBytes: oddBytes.byteLength,
      pageSequence: oddPageNumbers,
      thumbnailUrl: oddThumbnail,
    },
    evenPdf: {
      blob: evenBlob,
      url: evenUrl,
      filename: `${cleanBaseName}_2_BOLUM_CIFT_SAYFALAR_TERS.pdf`,
      pageCount: finalEvenIndices.length,
      sizeBytes: evenBytes.byteLength,
      pageSequence: evenPageNumbers,
      thumbnailUrl: evenThumbnail,
    },
    fullPdf: {
      blob: fullBlob,
      url: fullUrl,
      filename: `${cleanBaseName}_TAM_BELGE.pdf`,
      pageCount: totalPages,
      sizeBytes: fullBytes.byteLength,
      pageSequence: Array.from({ length: totalPages }, (_, i) => i + 1),
      thumbnailUrl: fullThumbnail,
    },
    zipBlob,
    zipUrl,
    zipFilename,
    totalOriginalPages: totalPages,
    isOddTotal,
    addedBlankPage,
  };
}

/**
 * Creates PDFs from editable photo pages
 */
export async function splitEditedPhotoPages(
  pages: EditablePage[],
  photoSettings: PhotoSettings,
  printSettings: PrintSettings,
  onProgress: (percent: number, stepMessage: string) => void
): Promise<SplitResult> {
  if (pages.length === 0) {
    throw new Error('İşlem yapılacak fotoğraf bulunamadı.');
  }

  const totalPages = pages.length;
  onProgress(5, `${totalPages} fotoğraf PDF sayfalarına yerleştiriliyor...`);

  const baseDim = PAPER_SIZES[photoSettings.paperSize] || PAPER_SIZES.A4;
  const marginPt = photoSettings.marginMm * MM_TO_POINTS;

  // Build master PDF
  const masterDoc = await PDFDocument.create();

  for (let i = 0; i < pages.length; i++) {
    const pageItem = pages[i];
    onProgress(10 + Math.round((i / totalPages) * 45), `Fotoğraf ${i + 1}/${totalPages} işleniyor...`);

    if (!pageItem.photoFile) continue;

    const arrayBuffer = await pageItem.photoFile.arrayBuffer();
    const uint8 = new Uint8Array(arrayBuffer);
    const mime = pageItem.photoFile.type.toLowerCase();

    let embeddedImage: any;
    try {
      if (mime.includes('png')) {
        embeddedImage = await masterDoc.embedPng(uint8);
      } else {
        embeddedImage = await masterDoc.embedJpg(uint8);
      }
    } catch {
      const imgBlob = await convertImageToJpegBlob(pageItem.photoFile);
      const convertedBuffer = await imgBlob.arrayBuffer();
      embeddedImage = await masterDoc.embedJpg(new Uint8Array(convertedBuffer));
    }

    const imgWidth = embeddedImage.width;
    const imgHeight = embeddedImage.height;

    let isLandscape = false;
    if (photoSettings.orientation === 'landscape') isLandscape = true;
    else if (photoSettings.orientation === 'portrait') isLandscape = false;
    else isLandscape = imgWidth > imgHeight;

    const pageWidth = isLandscape ? Math.max(baseDim.width, baseDim.height) : Math.min(baseDim.width, baseDim.height);
    const pageHeight = isLandscape ? Math.min(baseDim.width, baseDim.height) : Math.max(baseDim.width, baseDim.height);

    const page = masterDoc.addPage([pageWidth, pageHeight]);

    // Apply rotation
    if (pageItem.rotation !== 0) {
      page.setRotation(degrees(pageItem.rotation % 360));
    }

    const usableWidth = Math.max(10, pageWidth - marginPt * 2);
    const usableHeight = Math.max(10, pageHeight - marginPt * 2);

    let drawWidth = usableWidth;
    let drawHeight = usableHeight;
    let drawX = marginPt;
    let drawY = marginPt;

    if (photoSettings.fitMode === 'fit') {
      const scale = Math.min(usableWidth / imgWidth, usableHeight / imgHeight);
      drawWidth = imgWidth * scale;
      drawHeight = imgHeight * scale;
      drawX = marginPt + (usableWidth - drawWidth) / 2;
      drawY = marginPt + (usableHeight - drawHeight) / 2;
    } else {
      const scale = Math.max(usableWidth / imgWidth, usableHeight / imgHeight);
      drawWidth = imgWidth * scale;
      drawHeight = imgHeight * scale;
      drawX = marginPt + (usableWidth - drawWidth) / 2;
      drawY = marginPt + (usableHeight - drawHeight) / 2;
    }

    page.drawImage(embeddedImage, {
      x: drawX,
      y: drawY,
      width: drawWidth,
      height: drawHeight,
    });
  }

  const masterBytes = await masterDoc.save();

  // Create editable pages for the master PDF
  const masterEditablePages: EditablePage[] = pages.map((p, idx) => ({
    ...p,
    sourceType: 'pdf',
    sourceIndex: idx,
    rotation: 0, // already applied to masterDoc
  }));

  return await splitEditedPdf(
    masterBytes,
    masterEditablePages,
    'Fotograflarim',
    printSettings,
    (percent, msg) => {
      onProgress(55 + Math.round((percent / 100) * 45), msg);
    }
  );
}

export function convertImageToJpegBlob(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context could not be created'));
        return;
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('JPEG conversion returned null'));
        },
        'image/jpeg',
        0.95
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Fotoğraf yüklenemedi'));
    };

    img.src = url;
  });
}

export async function generatePrinterTestPage(): Promise<{ blob: Blob; url: string; filename: string }> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await doc.embedFont(StandardFonts.Helvetica);

  const page = doc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();

  page.drawRectangle({
    x: 20,
    y: 20,
    width: width - 40,
    height: height - 40,
    borderWidth: 2,
    borderColor: rgb(0.1, 0.45, 0.9),
    color: rgb(0.98, 0.99, 1),
  });

  page.drawRectangle({
    x: 40,
    y: height - 120,
    width: width - 80,
    height: 70,
    color: rgb(0.08, 0.35, 0.8),
  });

  page.drawText('UST KENAR - ILK GIRECEK YON (TOP / FEED ARROW)', {
    x: 80,
    y: height - 85,
    size: 16,
    font,
    color: rgb(1, 1, 1),
  });

  page.drawText('^ YAZICIYA BU KENAR ONCE GIRER ^', {
    x: 160,
    y: height - 105,
    size: 12,
    font,
    color: rgb(0.9, 0.95, 1),
  });

  page.drawText('TEK TARAFLI BASKI TEST SAYFASI', {
    x: 110,
    y: height - 170,
    size: 22,
    font,
    color: rgb(0.08, 0.15, 0.3),
  });

  const boxY = height - 540;
  page.drawRectangle({
    x: 60,
    y: boxY,
    width: width - 120,
    height: 310,
    color: rgb(1, 1, 1),
    borderWidth: 1,
    borderColor: rgb(0.8, 0.85, 0.9),
  });

  page.drawText('CANON G3030 VE TEK TARAFLI YAZICILAR ICIN TEST ADIMLARI:', {
    x: 80,
    y: boxY + 280,
    size: 13,
    font,
    color: rgb(0.08, 0.35, 0.8),
  });

  const steps = [
    '1. Bu sayfayi yazicinizdan normal sekilde yazdirin.',
    '2. Sayfa ciktiktan sonra kalemle uzerine "ON YUZ" yazin.',
    '3. Canon G3030 gibi arka tepsili yazicilarda kagit on yuzu size/yukari bakar.',
    '4. Cikan kagidi alip arkasini cevirmeden ayni sekilde tepsiye koydugunuzda',
    '   yazici arkasina basacaktir.',
    '5. Uygulamamizin hazirladigi TEK SAYFALAR PDF\'i yazdirildiktan sonra,',
    '   desteyi cevirmeden veya sadece ters yuz ederek tepsiye koyabilirsiniz.',
    '6. Bu test sayfasi sayesinde hangi kenarin onde basildigini kesinlestirin!',
  ];

  steps.forEach((step, idx) => {
    page.drawText(step, {
      x: 80,
      y: boxY + 245 - idx * 28,
      size: 11,
      font: regularFont,
      color: rgb(0.15, 0.2, 0.3),
    });
  });

  const bytes = await doc.save();
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  return {
    blob,
    url,
    filename: 'Akilli_Yazici_Test_Sayfasi.pdf',
  };
}

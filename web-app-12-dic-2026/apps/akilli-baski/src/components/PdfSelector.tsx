import React, { useRef, useState } from 'react';
import {
  Upload,
  FileText,
  AlertTriangle,
  Loader2
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { PdfDocumentSource, EditablePage } from '../types';
import { renderAllPdfPages } from '../utils/pdfRenderer';
import { convertImageToJpegBlob } from '../utils/pdfGenerator';
import { LivePageGrid } from './LivePageGrid';

interface PdfSelectorProps {
  pdfSource: PdfDocumentSource | null;
  onUpdatePdf: (source: PdfDocumentSource | null) => void;
  onProcess: () => void;
}

function createOptimizedThumbnail(
  file: File,
  maxDim = 450
): Promise<{ previewUrl: string; width: number; height: number }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const origW = img.naturalWidth || 800;
      const origH = img.naturalHeight || 1000;
      const scale = Math.min(maxDim / origW, maxDim / origH, 1.0);
      const targetW = Math.max(1, Math.round(origW * scale));
      const targetH = Math.max(1, Math.round(origH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d', { willReadFrequently: false });
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
      }
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      canvas.width = 0;
      canvas.height = 0;
      resolve({ previewUrl: dataUrl, width: origW, height: origH });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ previewUrl: '', width: 800, height: 1000 });
    };

    img.src = objectUrl;
  });
}

export const PdfSelector: React.FC<PdfSelectorProps> = ({
  pdfSource,
  onUpdatePdf,
  onProcess,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState<{ current: number; total: number } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setErrorMessage('Lütfen geçerli bir .pdf dosyası seçin.');
      return;
    }

    setErrorMessage(null);
    setLoadingFile(true);
    setLoadingProgress(null);

    try {
      const buffer = await file.arrayBuffer();
      const rawBytes = new Uint8Array(buffer);

      // Verify structure with pdf-lib with ignoreEncryption: true
      let pdfDoc: PDFDocument | null = null;
      let pageCount = 0;
      try {
        pdfDoc = await PDFDocument.load(rawBytes.slice(), {
          ignoreEncryption: true,
          throwOnInvalidObject: false,
          updateMetadata: false,
        });
        pageCount = pdfDoc.getPageCount();
      } catch (err: any) {
        console.warn('Initial PDFDocument.load notice:', err);
        if (err?.message?.includes('password') && !err?.message?.includes('ignoreEncryption')) {
          throw new Error('Bu PDF dosyası parola korumalıdır. Lütfen parolasız bir PDF yükleyin.');
        }
      }

      setLoadingProgress({ current: 0, total: pageCount || 1 });

      // Render high-res live previews for all pages (selected: true by default!)
      const editablePages = await renderAllPdfPages(rawBytes.slice(), (current, total) => {
        setLoadingProgress({ current, total });
      });

      if (editablePages.length === 0) {
        throw new Error('Seçilen PDF belgesinde sayfa bulunamadı.');
      }

      pageCount = editablePages.length;

      const newSource: PdfDocumentSource = {
        file,
        name: file.name,
        sizeBytes: file.size,
        pageCount,
        editablePages,
        initialPages: editablePages,
        rawBytes,
      };

      onUpdatePdf(newSource);
      setLoadingFile(false);
      setLoadingProgress(null);
    } catch (err: any) {
      setLoadingFile(false);
      setLoadingProgress(null);
      setErrorMessage(err.message || 'PDF dosyası işlenirken beklenmeyen bir hata oluştu.');
      onUpdatePdf(null);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Append additional PDF or image pages when user clicks "Sayfa Ekle" at bottom of preview grid
  const handleAddMoreFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !pdfSource) return;

    setLoadingFile(true);
    setLoadingProgress(null);
    setErrorMessage(null);

    try {
      const files = Array.from(fileList);

      // Load or create master doc
      let currentDoc: PDFDocument;
      try {
        currentDoc = await PDFDocument.load(pdfSource.rawBytes.slice(), {
          ignoreEncryption: true,
          throwOnInvalidObject: false,
          updateMetadata: false,
        });
      } catch {
        currentDoc = await PDFDocument.create();
      }

      const currentPages = [...pdfSource.editablePages];

      for (const file of files) {
        if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
          const buffer = await file.arrayBuffer();
          const incomingBytes = new Uint8Array(buffer);

          // Render high-res thumbnails using PDF.js
          const incomingRendered = await renderAllPdfPages(incomingBytes.slice());
          if (incomingRendered.length === 0) continue;

          // Attempt native vector copy if incomingDoc can be loaded by pdf-lib
          let vectorCopySuccess = false;
          const preCount = currentDoc.getPageCount();

          try {
            const incomingDoc = await PDFDocument.load(incomingBytes.slice(), {
              ignoreEncryption: true,
              throwOnInvalidObject: false,
              updateMetadata: false,
            });
            const pageIndices = incomingDoc.getPageIndices();
            const copiedPages = await currentDoc.copyPages(incomingDoc, pageIndices);
            copiedPages.forEach((p) => currentDoc.addPage(p));
            vectorCopySuccess = true;
          } catch (loadErr) {
            console.warn('Native PDF copy failed for incoming file, embedding rendered pages:', loadErr);
          }

          // If vector copy wasn't possible, embed rendered page images directly into currentDoc
          if (!vectorCopySuccess) {
            for (const renderedPage of incomingRendered) {
              const base64Data = renderedPage.thumbnailUrl.split(',')[1];
              const binaryStr = atob(base64Data);
              const bytes = new Uint8Array(binaryStr.length);
              for (let b = 0; b < binaryStr.length; b++) {
                bytes[b] = binaryStr.charCodeAt(b);
              }
              const img = await currentDoc.embedJpg(bytes);
              const page = currentDoc.addPage([renderedPage.width, renderedPage.height]);
              page.drawImage(img, { x: 0, y: 0, width: renderedPage.width, height: renderedPage.height });
            }
          }

          const baseSourceIndex = preCount;
          const reIndexed: EditablePage[] = incomingRendered.map((p, idx) => ({
            ...p,
            id: `page-add-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}-${idx}`,
            originalPageNumber: currentPages.length + idx + 1,
            sourceIndex: baseSourceIndex + idx,
            selected: true,
          }));

          currentPages.push(...reIndexed);
        } else if (file.type.startsWith('image/')) {
          const thumb = await createOptimizedThumbnail(file, 450);
          const imgBytes = new Uint8Array(await file.arrayBuffer());

          let embedded: any;
          if (file.type.toLowerCase().includes('png')) {
            try {
              embedded = await currentDoc.embedPng(imgBytes);
            } catch {
              const imgBlob = await convertImageToJpegBlob(file);
              embedded = await currentDoc.embedJpg(new Uint8Array(await imgBlob.arrayBuffer()));
            }
          } else {
            try {
              embedded = await currentDoc.embedJpg(imgBytes);
            } catch {
              const imgBlob = await convertImageToJpegBlob(file);
              embedded = await currentDoc.embedJpg(new Uint8Array(await imgBlob.arrayBuffer()));
            }
          }

          const page = currentDoc.addPage([embedded.width, embedded.height]);
          page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });

          const newPage: EditablePage = {
            id: `page-img-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
            sourceType: 'photo',
            originalPageNumber: currentPages.length + 1,
            sourceIndex: currentDoc.getPageCount() - 1,
            rotation: 0,
            thumbnailUrl: thumb.previewUrl,
            width: embedded.width,
            height: embedded.height,
            selected: true,
            photoFile: file,
          };
          currentPages.push(newPage);
        }
      }

      const mergedBytes = await currentDoc.save();
      const mergedBlob = new Blob([mergedBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const mergedFile = new File([mergedBlob], pdfSource.name, { type: 'application/pdf' });

      onUpdatePdf({
        file: mergedFile,
        name: pdfSource.name,
        sizeBytes: mergedBytes.byteLength,
        pageCount: currentPages.length,
        editablePages: currentPages,
        initialPages: currentPages,
        rawBytes: mergedBytes,
      });
    } catch (err: any) {
      console.error('Sayfa ekleme hatası:', err);
      setErrorMessage('Ek sayfalar yüklenirken hata oluştu: ' + (err.message || ''));
    } finally {
      setLoadingFile(false);
      setLoadingProgress(null);
      if (addMoreRef.current) addMoreRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleUpdatePages = (updatedPages: EditablePage[]) => {
    if (!pdfSource) return;
    onUpdatePdf({
      ...pdfSource,
      editablePages: updatedPages,
      pageCount: updatedPages.length,
    });
  };

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Upload Box (when no PDF is selected) */}
      {!pdfSource && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative w-full border-2 border-dashed rounded-2xl p-5 sm:p-10 text-center cursor-pointer transition-all ${
            dragOver
              ? 'border-blue-500 bg-blue-500/10 scale-[1.005]'
              : 'border-slate-700 hover:border-slate-600 bg-slate-900/60 hover:bg-slate-900/90'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          <div className="flex flex-col items-center justify-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-600/15 border border-blue-500/20 text-blue-400 flex items-center justify-center">
              {loadingFile ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <FileText className="w-6 h-6" />
              )}
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-100">
                {loadingFile
                  ? loadingProgress
                    ? `Sayfalar Canlı Önizlemeye Aktarılıyor: ${loadingProgress.current} / ${loadingProgress.total}`
                    : 'PDF Dosyası Yükleniyor...'
                  : 'Cihazınızdan PDF Dosyası Seçin'}
              </h3>
              <p className="text-xs text-slate-400">
                {loadingFile
                  ? 'Lütfen bekleyin, yüksek çözünürlüklü sayfa önizlemeleri oluşturuluyor'
                  : 'PDF dosyasını buraya sürükleyin veya dosya seçmek için dokunun'}
              </p>
            </div>
            {!loadingFile && (
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-slate-400 pt-1">
                <span>Canlı sayfa sıralama ve döndürme</span>
                <span>·</span>
                <span>Tüm işlemler cihazınızda gerçekleşir</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Error alert */}
      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-800/60 text-red-300 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
          <div className="space-y-1 min-w-0">
            <div className="font-semibold text-red-200">Dosya Yüklenemedi</div>
            <p className="text-xs text-red-300/90 break-words">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Live Page Preview Grid (Matching Screenshot 1) */}
      {pdfSource && (
        <div>
          <input
            ref={addMoreRef}
            type="file"
            accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => handleAddMoreFiles(e.target.files)}
          />

          <LivePageGrid
            pages={pdfSource.editablePages}
            fileName={pdfSource.name}
            fileSizeBytes={pdfSource.sizeBytes}
            onUpdatePages={handleUpdatePages}
            onClear={() => onUpdatePdf(null)}
            onStartProcess={onProcess}
            onAddFilesClick={() => addMoreRef.current?.click()}
          />
        </div>
      )}
    </div>
  );
};

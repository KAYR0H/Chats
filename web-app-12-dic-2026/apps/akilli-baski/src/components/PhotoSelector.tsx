import React, { useRef, useState } from 'react';
import {
  Upload,
  ArrowUp,
  ArrowDown,
  RotateCw,
  Copy,
  Trash2,
  Plus,
  Sliders,
  Sparkles,
  Maximize2,
  Info,
  Loader2
} from 'lucide-react';
import { PhotoItem, PhotoSettings, PaperSize, FitMode, PageOrientation } from '../types';
import { renderAllPdfPages } from '../utils/pdfRenderer';

interface PhotoSelectorProps {
  photos: PhotoItem[];
  photoSettings: PhotoSettings;
  onUpdatePhotos: (photos: PhotoItem[]) => void;
  onUpdateSettings: (settings: PhotoSettings) => void;
  onProcess: () => void;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
  const binary = atob(parts[1]);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    array[i] = binary.charCodeAt(i);
  }
  return new Blob([array], { type: mime });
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

export const PhotoSelector: React.FC<PhotoSelectorProps> = ({
  photos,
  photoSettings,
  onUpdatePhotos,
  onUpdateSettings,
  onProcess,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState<string>('');
  const [previewModalImg, setPreviewModalImg] = useState<PhotoItem | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    setLoadingFiles(true);
    setLoadingMessage('Dosyalar inceleniyor...');
    const newItems: PhotoItem[] = [];
    const filesArray = Array.from(fileList);

    for (let fIdx = 0; fIdx < filesArray.length; fIdx++) {
      const file = filesArray[fIdx];
      setLoadingMessage(`${file.name} aktarılıyor (${fIdx + 1}/${filesArray.length})...`);

      if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
        try {
          const buffer = await file.arrayBuffer();
          const incomingBytes = new Uint8Array(buffer);
          const renderedPages = await renderAllPdfPages(incomingBytes.slice());

          for (const p of renderedPages) {
            const blob = dataUrlToBlob(p.thumbnailUrl);
            const pageFile = new File([blob], `${file.name}-Sayfa-${p.originalPageNumber}.jpg`, {
              type: 'image/jpeg',
            });
            newItems.push({
              id: `page-pdf-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}-${p.originalPageNumber}`,
              file: pageFile,
              previewUrl: p.thumbnailUrl,
              name: `${file.name} (S. ${p.originalPageNumber})`,
              sizeBytes: blob.size,
              width: p.width,
              height: p.height,
              rotation: 0,
            });
          }
        } catch (pdfErr) {
          console.error('PDF parsing error in photo mode:', pdfErr);
        }
      } else if (file.type.startsWith('image/')) {
        try {
          const thumb = await createOptimizedThumbnail(file, 450);
          newItems.push({
            id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
            file,
            previewUrl: thumb.previewUrl,
            name: file.name,
            sizeBytes: file.size,
            width: thumb.width,
            height: thumb.height,
            rotation: 0,
          });
        } catch (imgErr) {
          console.error('Image loading error:', imgErr);
        }
      }
    }

    if (newItems.length > 0) {
      onUpdatePhotos([...photos, ...newItems]);
    }
    setLoadingFiles(false);
    setLoadingMessage('');

    if (fileInputRef.current) fileInputRef.current.value = '';
    if (addMoreRef.current) addMoreRef.current.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleMoveUp = (index: number) => {
    if (index <= 0) return;
    const updated = [...photos];
    const temp = updated[index - 1];
    updated[index - 1] = updated[index];
    updated[index] = temp;
    onUpdatePhotos(updated);
  };

  const handleMoveDown = (index: number) => {
    if (index >= photos.length - 1) return;
    const updated = [...photos];
    const temp = updated[index + 1];
    updated[index + 1] = updated[index];
    updated[index] = temp;
    onUpdatePhotos(updated);
  };

  const handleRotate = (index: number) => {
    const updated = [...photos];
    const currentRot = updated[index].rotation || 0;
    updated[index] = {
      ...updated[index],
      rotation: (currentRot + 90) % 360,
    };
    onUpdatePhotos(updated);
  };

  const handleDuplicate = (index: number) => {
    const target = photos[index];
    const duplicate: PhotoItem = {
      ...target,
      id: Math.random().toString(36).substring(2, 9) + Date.now().toString(36),
    };
    const updated = [...photos];
    updated.splice(index + 1, 0, duplicate);
    onUpdatePhotos(updated);
  };

  const handleDelete = (id: string) => {
    const item = photos.find((p) => p.id === id);
    if (item) {
      URL.revokeObjectURL(item.previewUrl);
    }
    onUpdatePhotos(photos.filter((p) => p.id !== id));
  };

  const handleClearAll = () => {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    onUpdatePhotos([]);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Hidden input for Sayfa Ekle */}
      <input
        ref={addMoreRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/jpg,.pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {/* Upload Zone (Strictly for Photos to trigger phone gallery) */}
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
          accept="image/*,image/jpeg,image/png,image/webp,image/jpg"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        <div className="flex flex-col items-center justify-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-blue-600/15 border border-blue-500/20 text-blue-400 flex items-center justify-center">
            {loadingFiles ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <Upload className="w-6 h-6" />
            )}
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-100">
              {loadingFiles
                ? loadingMessage || 'Fotoğraflar Yükleniyor...'
                : 'Telefon Galerisinden veya Dosyalardan Fotoğrafları Seçin'}
            </h3>
            <p className="text-xs text-slate-400">
              {loadingFiles
                ? 'Lütfen bekleyin, fotoğraflar canlı önizlemeye hazırlanıyor...'
                : 'Birden fazla fotoğrafı buraya sürükleyin veya galeriyi açmak için dokunun'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-slate-400 pt-1">
            <span>JPG, PNG, WebP desteklenir</span>
            <span>·</span>
            <span>Canlı sıralama, döndürme ve çoğaltma</span>
          </div>
        </div>
      </div>

      {/* Settings Bar */}
      {photos.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
            <div className="flex items-center gap-2 min-w-0">
              <Sliders className="w-4 h-4 text-blue-400 shrink-0" />
              <h4 className="text-xs font-semibold text-slate-200 truncate">
                Sayfa ve Yerleşim Seçenekleri
              </h4>
            </div>
            <div className="text-[11px] text-slate-400 font-mono shrink-0">
              {photos.length} Sayfa
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {/* Kağıt Boyutu */}
            <div className="space-y-1.5">
              <label className="text-slate-400 font-medium">Kağıt Boyutu</label>
              <select
                value={photoSettings.paperSize}
                onChange={(e) =>
                  onUpdateSettings({ ...photoSettings, paperSize: e.target.value as PaperSize })
                }
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="A4">A4 (210 × 297 mm) Standart</option>
                <option value="A5">A5 (148 × 210 mm) Yarım Boy</option>
                <option value="10x15">10 × 15 cm Fotoğraf Kartı</option>
              </select>
            </div>

            {/* Yerleşim Modu */}
            <div className="space-y-1.5">
              <label className="text-slate-400 font-medium">Fotoğraf Yerleşimi</label>
              <select
                value={photoSettings.fitMode}
                onChange={(e) =>
                  onUpdateSettings({ ...photoSettings, fitMode: e.target.value as FitMode })
                }
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="fit">Sayfaya Sığdır (Oranları Koru)</option>
                <option value="fill">Sayfayı Doldur (Kenarlıksız Kırp)</option>
              </select>
            </div>

            {/* Sayfa Yönü */}
            <div className="space-y-1.5">
              <label className="text-slate-400 font-medium">Sayfa Yönü</label>
              <select
                value={photoSettings.orientation}
                onChange={(e) =>
                  onUpdateSettings({ ...photoSettings, orientation: e.target.value as PageOrientation })
                }
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="auto">Otomatik (Fotoğraf Yönüne Göre)</option>
                <option value="portrait">Dikey (Portrait)</option>
                <option value="landscape">Yatay (Landscape)</option>
              </select>
            </div>

            {/* Kenar Boşluğu */}
            <div className="space-y-1.5">
              <label className="text-slate-400 font-medium">Kenar Boşluğu</label>
              <select
                value={photoSettings.marginMm}
                onChange={(e) =>
                  onUpdateSettings({ ...photoSettings, marginMm: Number(e.target.value) })
                }
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value={0}>Kenarlıksız (0 mm)</option>
                <option value={5}>İnce Kenar Boşluğu (5 mm)</option>
                <option value={10}>Standart Boşluk (10 mm)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Photos Grid & Ordering */}
      {photos.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-xs font-semibold text-slate-200">
                Canlı Fotoğraf Önizlemeleri ({photos.length} Sayfa)
              </span>
              <span className="text-[11px] text-slate-400">
                · Sırala, döndür, çoğalt, sil
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (addMoreRef.current) {
                    addMoreRef.current.value = '';
                    addMoreRef.current.click();
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 rounded-lg text-xs font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Sayfa Ekle (Fotoğraf/PDF)</span>
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-red-950/30 hover:bg-red-900/40 text-red-400 rounded-lg text-xs font-medium border border-red-900/30 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Tümünü Sil</span>
              </button>
            </div>
          </div>

          {/* Cards Grid: 2 cols on mobile, up to 5 cols on desktop */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3.5 w-full min-w-0">
            {photos.map((item, index) => {
              const pageNumber = index + 1;
              const rot = item.rotation || 0;

              return (
                <div
                  key={item.id}
                  className="group relative bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl overflow-hidden flex flex-col transition-all shadow-md"
                >
                  {/* Top Bar Overlay (2px offset and semi-transparent) */}
                  <div className="absolute top-[2px] left-[2px] right-[2px] z-20 flex items-center justify-between pointer-events-none">
                    <span className="pointer-events-auto px-2 py-0.5 rounded-md font-mono text-[10px] font-medium bg-slate-950/60 backdrop-blur-sm text-slate-200 border border-slate-700/50 shadow-sm">
                      {formatFileSize(item.sizeBytes)}
                    </span>

                    <span className="pointer-events-auto px-2 py-0.5 rounded-lg font-mono font-bold text-xs bg-slate-950/60 backdrop-blur-sm text-slate-200 border border-slate-700/50 shadow-sm">
                      #{pageNumber}
                    </span>
                  </div>

                  {/* Thumbnail with rotation */}
                  <div
                    onClick={() => setPreviewModalImg(item)}
                    className="relative aspect-3/4 p-3 bg-slate-950/60 flex items-center justify-center overflow-hidden cursor-pointer select-none"
                  >
                    <div
                      className="relative w-full h-full flex items-center justify-center transition-transform duration-200"
                      style={{ transform: `rotate(${rot}deg)` }}
                    >
                      {item.previewUrl ? (
                        <img
                          src={item.previewUrl}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="max-w-full max-h-full object-contain rounded-sm shadow-sm"
                        />
                      ) : (
                        <div className="w-full h-full bg-slate-800 rounded-sm flex items-center justify-center text-slate-400 text-xs font-mono">
                          Önizleme Yok
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Toolbar: [ ↑  ↓  ↻ ] on left, [ ❐  🗑 ] on right */}
                  <div className="px-1.5 py-1.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-0.5 text-slate-400">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => handleMoveUp(index)}
                        className="p-1 rounded-md hover:bg-slate-800 hover:text-slate-100 disabled:opacity-25 transition-colors"
                        title="Yukarı / Önceki sıraya taşı"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={index === photos.length - 1}
                        onClick={() => handleMoveDown(index)}
                        className="p-1 rounded-md hover:bg-slate-800 hover:text-slate-100 disabled:opacity-25 transition-colors"
                        title="Aşağı / Sonraki sıraya taşı"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRotate(index)}
                        className="p-1 rounded-md hover:bg-slate-800 hover:text-blue-400 transition-colors relative"
                        title="90° Saat Yönünde Döndür"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        {rot > 0 && (
                          <span className="absolute -top-1 -right-1 text-[8px] font-mono font-bold bg-blue-600 text-white rounded-full w-3.5 h-3.5 flex items-center justify-center">
                            {rot / 90}
                          </span>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(index)}
                        className="p-1 rounded-md hover:bg-slate-800 hover:text-emerald-400 transition-colors"
                        title="Bu sayfayı çoğalt"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1 rounded-md hover:bg-red-950/40 hover:text-red-400 transition-colors"
                        title="Bu sayfayı sil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* "Sayfa Ekle" Card at the very end of the photo grid - structured with matching height and bottom bar */}
            <div
              onClick={() => {
                if (addMoreRef.current) {
                  addMoreRef.current.value = '';
                  addMoreRef.current.click();
                }
              }}
              className="group relative bg-slate-900/40 hover:bg-slate-900/80 border-2 border-dashed border-slate-700/80 hover:border-blue-500 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer transition-all shadow-sm hover:scale-[1.01]"
              title="Yeni sayfa ekle (Fotoğraf veya PDF)"
            >
              {/* Viewport identical to photo aspect-3/4 */}
              <div className="relative aspect-3/4 p-3 flex flex-col items-center justify-center select-none">
                <div className="w-12 h-12 rounded-2xl bg-blue-600/15 border border-blue-500/25 text-blue-400 group-hover:bg-blue-600/25 group-hover:scale-110 flex items-center justify-center transition-all mb-2 shadow-xs">
                  <Plus className="w-5 h-5" />
                </div>
                <div className="font-semibold text-slate-200 text-xs text-center">
                  Sayfa Ekle
                </div>
                <div className="text-[10px] text-slate-400 text-center mt-1">
                  Fotoğraf veya PDF
                </div>
              </div>

              {/* Bottom spacer toolbar matching photo card toolbar height and padding */}
              <div className="px-2 py-1.5 bg-slate-950/40 border-t border-dashed border-slate-800 flex items-center justify-center text-slate-500 text-[11px] font-medium">
                <span>+ Dosya Seç</span>
              </div>
            </div>
          </div>

          {/* Action CTA bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-lg">
            <div className="text-xs text-slate-400 flex items-start sm:items-center gap-2">
              <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                {photos.length} fotoğraf sırasıyla sayfalara yerleştirilecek. <strong>İşlemi Başlat</strong> butonuna dokunarak Canon G3030 için seçenekler penceresini açın.
              </span>
            </div>
            <button
              type="button"
              onClick={onProcess}
              className="w-full sm:w-auto px-5 py-3 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white font-bold rounded-xl text-sm transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>İşlemi Başlat ({photos.length} Sayfa)</span>
            </button>
          </div>
        </div>
      )}

      {/* Image Preview Modal */}
      {previewModalImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
          onClick={() => setPreviewModalImg(null)}
        >
          <div
            className="relative w-full max-w-md sm:max-w-xl max-h-[90vh] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 p-2 text-slate-300 text-xs border-b border-slate-800">
              <span className="font-medium truncate min-w-0">{previewModalImg.name}</span>
              <button
                onClick={() => setPreviewModalImg(null)}
                className="p-1 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="p-2 flex items-center justify-center max-h-[75vh] overflow-hidden">
              {previewModalImg.previewUrl ? (
                <img
                  src={previewModalImg.previewUrl}
                  alt={previewModalImg.name}
                  referrerPolicy="no-referrer"
                  style={{ transform: `rotate(${previewModalImg.rotation || 0}deg)` }}
                  className="max-h-[70vh] object-contain rounded transition-transform duration-200"
                />
              ) : (
                <div className="py-16 px-8 text-slate-400 text-xs font-mono">
                  Önizleme görüntüsü yüklenemedi.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

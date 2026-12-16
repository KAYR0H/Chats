import { FILTER_OPTIONS } from '../data/presets';
import { CellConfig, LayoutConfig, PhotoAsset, SheetPage } from '../types/print';
import { calculateSheetGeometry } from './geometry';

export interface ExportOptions {
  dpi: 150 | 300 | 600;
  format: 'png' | 'jpeg';
  quality: number; // 0.6 to 1.0
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export async function renderSheetToBlob(
  page: SheetPage,
  layout: LayoutConfig,
  photos: PhotoAsset[],
  options: ExportOptions
): Promise<{ blob: Blob; pixelWidth: number; pixelHeight: number }> {
  const geom = calculateSheetGeometry(layout);
  const pxPerMm = options.dpi / 25.4;

  const canvasW = Math.round(geom.paperWidthMm * pxPerMm);
  const canvasH = Math.round(geom.paperHeightMm * pxPerMm);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D bağlamı oluşturulamadı.');
  }

  // Fill paper background
  ctx.fillStyle = layout.paperColor || '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Preload unique images used on this page
  const photoMap = new Map<string, PhotoAsset>();
  photos.forEach((p) => photoMap.set(p.id, p));

  const uniqueSrcs = new Set<string>();
  page.cells.forEach((cell) => {
    if (cell.photoId) {
      const p = photoMap.get(cell.photoId);
      if (p) uniqueSrcs.add(p.src);
    }
  });

  const loadedImages = new Map<string, HTMLImageElement>();
  await Promise.all(
    Array.from(uniqueSrcs).map(async (src) => {
      try {
        const img = await loadImage(src);
        loadedImages.set(src, img);
      } catch {
        // Skip failed images gracefully
      }
    })
  );

  const marginLeftPx = geom.marginLeftMm * pxPerMm;
  const marginTopPx = geom.marginTopMm * pxPerMm;
  const cellWPx = geom.cellWidthMm * pxPerMm;
  const cellHPx = geom.cellHeightMm * pxPerMm;
  const gapXPx = layout.gapXMm * pxPerMm;
  const gapYPx = layout.gapYMm * pxPerMm;
  const radiusPx = layout.cornerRadiusMm * pxPerMm;
  const borderPx = layout.borderWidthMm * pxPerMm;

  const totalSlots = layout.cols * layout.rows;

  for (let idx = 0; idx < totalSlots; idx++) {
    const col = idx % layout.cols;
    const row = Math.floor(idx / layout.cols);
    const cell: CellConfig | undefined = page.cells[idx];

    const rawX = marginLeftPx + col * (cellWPx + gapXPx);
    const rawRight =
      layout.gapXMm === 0
        ? marginLeftPx + (col + 1) * cellWPx
        : rawX + cellWPx;
    const rawY = marginTopPx + row * (cellHPx + gapYPx);
    const rawBottom =
      layout.gapYMm === 0
        ? marginTopPx + (row + 1) * cellHPx
        : rawY + cellHPx;

    const x = Math.round(rawX);
    const y = Math.round(rawY);
    const boxW = Math.max(1, Math.round(rawRight) - x);
    const boxH = Math.max(1, Math.round(rawBottom) - y);

    if (cell && cell.photoId) {
      const photo = photoMap.get(cell.photoId);
      const img = photo ? loadedImages.get(photo.src) : undefined;

      if (img) {
        ctx.save();
        drawRoundedRectPath(ctx, x, y, boxW, boxH, radiusPx);
        ctx.clip();

        // Filter
        const filterObj = FILTER_OPTIONS.find((f) => f.id === cell.filter);
        ctx.filter = filterObj && filterObj.css !== 'none' ? filterObj.css : 'none';

        // Transform centered on cell
        const cx = x + boxW / 2;
        const cy = y + boxH / 2;
        ctx.translate(cx, cy);

        // Pan in cell percentages
        const panOffsetX = (cell.panX / 100) * boxW;
        const panOffsetY = (cell.panY / 100) * boxH;
        ctx.translate(panOffsetX, panOffsetY);

        if (cell.rotation !== 0) {
          ctx.rotate((cell.rotation * Math.PI) / 180);
        }
        if (cell.flipX) {
          ctx.scale(-1, 1);
        }

        const isRotated90 = cell.rotation === 90 || cell.rotation === 270;
        const targetW = isRotated90 ? boxH : boxW;
        const targetH = isRotated90 ? boxW : boxH;

        const effectiveFit = cell.fitMode === 'inherit' ? layout.globalFitMode : cell.fitMode;
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const boxAspect = targetW / targetH;

        let drawW = targetW;
        let drawH = targetH;

        if (effectiveFit === 'cover') {
          if (imgAspect > boxAspect) {
            drawH = targetH;
            drawW = targetH * imgAspect;
          } else {
            drawW = targetW;
            drawH = targetW / imgAspect;
          }
        } else {
          if (imgAspect > boxAspect) {
            drawW = targetW;
            drawH = targetW / imgAspect;
          } else {
            drawH = targetH;
            drawW = targetH * imgAspect;
          }
        }

        drawW *= cell.zoom;
        drawH *= cell.zoom;

        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      }
    }

    // Cell border if enabled
    if (borderPx > 0 && cell?.photoId) {
      ctx.save();
      drawRoundedRectPath(ctx, x, y, boxW, boxH, radiusPx);
      ctx.lineWidth = borderPx;
      ctx.strokeStyle = layout.borderColor || '#E4E4E7';
      ctx.stroke();
      ctx.restore();
    }

    // Cut marks
    if (layout.cutMarks === 'grid') {
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.35)';
      ctx.lineWidth = Math.max(1, 0.25 * pxPerMm);
      ctx.setLineDash([2 * pxPerMm, 2 * pxPerMm]);
      ctx.strokeRect(x, y, boxW, boxH);
      ctx.restore();
    } else if (layout.cutMarks === 'corners') {
      ctx.save();
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.65)';
      ctx.lineWidth = Math.max(1, 0.25 * pxPerMm);
      const tick = Math.min(2.5 * pxPerMm, boxW * 0.2, boxH * 0.2);

      // Top-left
      ctx.beginPath();
      ctx.moveTo(x - tick, y);
      ctx.lineTo(x + tick * 0.4, y);
      ctx.moveTo(x, y - tick);
      ctx.lineTo(x, y + tick * 0.4);
      // Top-right
      ctx.moveTo(x + boxW - tick * 0.4, y);
      ctx.lineTo(x + boxW + tick, y);
      ctx.moveTo(x + boxW, y - tick);
      ctx.lineTo(x + boxW, y + tick * 0.4);
      // Bottom-left
      ctx.moveTo(x - tick, y + boxH);
      ctx.lineTo(x + tick * 0.4, y + boxH);
      ctx.moveTo(x, y + boxH - tick * 0.4);
      ctx.lineTo(x, y + boxH + tick);
      // Bottom-right
      ctx.moveTo(x + boxW - tick * 0.4, y + boxH);
      ctx.lineTo(x + boxW + tick, y + boxH);
      ctx.moveTo(x + boxW, y + boxH - tick * 0.4);
      ctx.lineTo(x + boxW, y + boxH + tick);
      ctx.stroke();
      ctx.restore();
    }
  }

  const mimeType = options.format === 'png' ? 'image/png' : 'image/jpeg';
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Görsel dosyası oluşturulamadı.'));
          return;
        }
        resolve({ blob, pixelWidth: canvasW, pixelHeight: canvasH });
      },
      mimeType,
      options.format === 'jpeg' ? options.quality : undefined
    );
  });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

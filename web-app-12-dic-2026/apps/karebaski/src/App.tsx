import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExportModal } from './components/ExportModal';
import { InspectorSidebar } from './components/InspectorSidebar';
import { MediaSidebar } from './components/MediaSidebar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PaperCanvas } from './components/PaperCanvas';
import { PrintView } from './components/PrintView';
import { TopBar } from './components/TopBar';
import { DEFAULT_LAYOUT } from './data/presets';
import {
  ArrangePreset,
  CellConfig,
  LayoutConfig,
  PhotoAsset,
  SheetPage,
} from './types/print';

function createEmptyCell(index: number, photoId: string | null = null): CellConfig {
  return {
    id: `cell-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    photoId,
    fitMode: 'inherit',
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation: 0,
    flipX: false,
    filter: 'none',
  };
}

function buildInitialPage(photos: PhotoAsset[], slots: number): SheetPage {
  const cells: CellConfig[] = [];
  for (let i = 0; i < slots; i++) {
    const sample = photos.length > 0 ? photos[i % photos.length] : null;
    cells.push(createEmptyCell(i, sample ? sample.id : null));
  }
  return {
    id: 'page-1',
    name: 'Sayfa 1',
    cells,
  };
}

function readImageDimensions(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 1000, height: 1000 });
    img.src = src;
  });
}

export default function App() {
  const [photos, setPhotos] = useState<PhotoAsset[]>([]);
  const [layout, setLayout] = useState<LayoutConfig>(DEFAULT_LAYOUT);
  const [pages, setPages] = useState<SheetPage[]>(() =>
    [buildInitialPage([], DEFAULT_LAYOUT.cols * DEFAULT_LAYOUT.rows)]
  );
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [selectedCellIndex, setSelectedCellIndex] = useState<number | null>(0);
  const [showRuler, setShowRuler] = useState(true);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [pendingUploadCell, setPendingUploadCell] = useState<number | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const totalSlots = layout.cols * layout.rows;

  // Ensure every page always has at least `totalSlots` cells
  const syncPagesToSlotCount = useCallback((slots: number) => {
    setPages((prev) =>
      prev.map((page) => {
        if (page.cells.length >= slots) return page;
        const nextCells = [...page.cells];
        while (nextCells.length < slots) {
          nextCells.push(createEmptyCell(nextCells.length, null));
        }
        return { ...page, cells: nextCells };
      })
    );
  }, []);

  const handleUpdateLayout = useCallback(
    (patch: Partial<LayoutConfig>) => {
      setLayout((prev) => {
        const next = { ...prev, ...patch };
        const nextSlots = next.cols * next.rows;
        if (nextSlots !== prev.cols * prev.rows) {
          syncPagesToSlotCount(nextSlots);
        }
        return next;
      });
    },
    [syncPagesToSlotCount]
  );

  const handleApplyPreset = useCallback(
    (preset: ArrangePreset) => {
      setLayout((prev) => {
        const next: LayoutConfig = {
          ...prev,
          cols: preset.cols,
          rows: preset.rows,
          sizingMode: preset.sizingMode ?? prev.sizingMode,
          cellWidthCm: preset.cellWidthCm ?? prev.cellWidthCm,
          cellHeightCm: preset.cellHeightCm ?? prev.cellHeightCm,
          gridAlign: 'center',
          gapXMm: preset.gapXMm,
          gapYMm: preset.gapYMm,
          marginTopMm: preset.marginTopMm,
          marginBottomMm: preset.marginBottomMm,
          marginLeftMm: preset.marginLeftMm,
          marginRightMm: preset.marginRightMm,
          lockGap: preset.lockGap ?? prev.lockGap,
          lockMargin: preset.lockMargin ?? prev.lockMargin,
          orientation: preset.orientation ?? prev.orientation,
        };
        const nextSlots = next.cols * next.rows;
        syncPagesToSlotCount(nextSlots);
        return next;
      });
      setSelectedCellIndex((prevIdx) => {
        const nextSlots = preset.cols * preset.rows;
        if (prevIdx !== null && prevIdx >= nextSlots) return 0;
        return prevIdx;
      });
    },
    [syncPagesToSlotCount]
  );

  const handleUpdateCell = useCallback(
    (cellIndex: number, patch: Partial<CellConfig>) => {
      setPages((prev) =>
        prev.map((page, pIdx) => {
          if (pIdx !== activePageIndex) return page;
          const nextCells = [...page.cells];
          const existing = nextCells[cellIndex] || createEmptyCell(cellIndex, null);
          nextCells[cellIndex] = { ...existing, ...patch };
          return { ...page, cells: nextCells };
        })
      );
    },
    [activePageIndex]
  );

  const handleSwapCells = useCallback(
    (fromIndex: number, toIndex: number) => {
      setPages((prev) =>
        prev.map((page, pIdx) => {
          if (pIdx !== activePageIndex) return page;
          const nextCells = [...page.cells];
          const a = nextCells[fromIndex] || createEmptyCell(fromIndex, null);
          const b = nextCells[toIndex] || createEmptyCell(toIndex, null);
          nextCells[fromIndex] = b;
          nextCells[toIndex] = a;
          return { ...page, cells: nextCells };
        })
      );
      setSelectedCellIndex(toIndex);
    },
    [activePageIndex]
  );

  const handleAssignPhotoToCell = useCallback(
    (cellIndex: number, photoId: string) => {
      handleUpdateCell(cellIndex, {
        photoId,
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        flipX: false,
      });
      setSelectedCellIndex(cellIndex);
    },
    [handleUpdateCell]
  );

  const handleSelectPhotoFromPool = useCallback(
    (photoId: string) => {
      const currentPage = pages[activePageIndex];
      if (!currentPage) return;

      let targetIndex = selectedCellIndex;
      if (targetIndex === null || targetIndex >= totalSlots) {
        const firstEmpty = currentPage.cells
          .slice(0, totalSlots)
          .findIndex((c) => !c.photoId);
        targetIndex = firstEmpty !== -1 ? firstEmpty : 0;
      }

      handleAssignPhotoToCell(targetIndex, photoId);
    },
    [activePageIndex, handleAssignPhotoToCell, pages, selectedCellIndex, totalSlots]
  );

  const handleFillAllWithPhoto = useCallback(
    (photoId: string) => {
      setPages((prev) =>
        prev.map((page, pIdx) => {
          if (pIdx !== activePageIndex) return page;
          const nextCells = [...page.cells];
          for (let i = 0; i < totalSlots; i++) {
            const existing = nextCells[i] || createEmptyCell(i, null);
            nextCells[i] = {
              ...existing,
              photoId,
              zoom: 1,
              panX: 0,
              panY: 0,
              rotation: 0,
              flipX: false,
            };
          }
          return { ...page, cells: nextCells };
        })
      );
    },
    [activePageIndex, totalSlots]
  );

  const handleAutoFillSequence = useCallback(() => {
    if (photos.length === 0) return;
    setPages((prev) =>
      prev.map((page, pIdx) => {
        if (pIdx !== activePageIndex) return page;
        const nextCells = [...page.cells];
        for (let i = 0; i < totalSlots; i++) {
          const photo = photos[i % photos.length];
          const existing = nextCells[i] || createEmptyCell(i, null);
          nextCells[i] = {
            ...existing,
            photoId: photo.id,
            zoom: 1,
            panX: 0,
            panY: 0,
            rotation: 0,
            flipX: false,
          };
        }
        return { ...page, cells: nextCells };
      })
    );
  }, [activePageIndex, photos, totalSlots]);

  const handleClearAllCells = useCallback(() => {
    setPages((prev) =>
      prev.map((page, pIdx) => {
        if (pIdx !== activePageIndex) return page;
        return {
          ...page,
          cells: page.cells.map((c) => ({ ...c, photoId: null, zoom: 1, panX: 0, panY: 0 })),
        };
      })
    );
  }, [activePageIndex]);

  const handleClearCell = useCallback(
    (index: number) => {
      handleUpdateCell(index, {
        photoId: null,
        zoom: 1,
        panX: 0,
        panY: 0,
        rotation: 0,
        flipX: false,
        filter: 'none',
      });
    },
    [handleUpdateCell]
  );

  const handleRemovePhotoAsset = useCallback((photoId: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === photoId);
      if (target && target.src.startsWith('blob:')) {
        URL.revokeObjectURL(target.src);
      }
      return prev.filter((p) => p.id !== photoId);
    });
    setPages((prev) =>
      prev.map((page) => ({
        ...page,
        cells: page.cells.map((c) => (c.photoId === photoId ? { ...c, photoId: null } : c)),
      }))
    );
  }, []);

  const handleFilesAdded = useCallback(
    async (fileList: FileList | File[], targetCellIdx: number | null = null) => {
      const imageFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) return;

      const newAssets: PhotoAsset[] = await Promise.all(
        imageFiles.map(async (file, i) => {
          const src = URL.createObjectURL(file);
          const dims = await readImageDimensions(src);
          return {
            id: `upload-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name.replace(/\.[^.]+$/, ''),
            src,
            width: dims.width,
            height: dims.height,
          };
        })
      );

      setPhotos((prev) => [...newAssets, ...prev]);

      // Place uploaded photos into target cell or sequentially into empty slots
      setPages((prev) =>
        prev.map((page, pIdx) => {
          if (pIdx !== activePageIndex) return page;
          const nextCells = [...page.cells];
          while (nextCells.length < totalSlots) {
            nextCells.push(createEmptyCell(nextCells.length, null));
          }

          if (targetCellIdx !== null && targetCellIdx < totalSlots) {
            nextCells[targetCellIdx] = {
              ...nextCells[targetCellIdx],
              photoId: newAssets[0].id,
              zoom: 1,
              panX: 0,
              panY: 0,
            };
            let assetCursor = 1;
            for (let i = 0; i < totalSlots && assetCursor < newAssets.length; i++) {
              if (!nextCells[i].photoId) {
                nextCells[i] = { ...nextCells[i], photoId: newAssets[assetCursor++].id };
              }
            }
          } else {
            let assetCursor = 0;
            for (let i = 0; i < totalSlots && assetCursor < newAssets.length; i++) {
              if (!nextCells[i].photoId) {
                nextCells[i] = {
                  ...nextCells[i],
                  photoId: newAssets[assetCursor++].id,
                  zoom: 1,
                  panX: 0,
                  panY: 0,
                };
              }
            }
            // If all cells were occupied, place the first uploaded photo into selected cell (or cell 0)
            if (assetCursor === 0 && newAssets.length > 0) {
              const slot =
                selectedCellIndex !== null && selectedCellIndex < totalSlots
                  ? selectedCellIndex
                  : 0;
              nextCells[slot] = {
                ...nextCells[slot],
                photoId: newAssets[0].id,
                zoom: 1,
                panX: 0,
                panY: 0,
              };
            }
          }
          return { ...page, cells: nextCells };
        })
      );
    },
    [activePageIndex, selectedCellIndex, totalSlots]
  );

  const handleCycleCutMarks = useCallback(() => {
    setLayout((prev) => ({
      ...prev,
      cutMarks:
        prev.cutMarks === 'none'
          ? 'corners'
          : prev.cutMarks === 'corners'
          ? 'grid'
          : 'none',
    }));
  }, []);

  const handleResetLayout = useCallback(() => {
    setLayout(DEFAULT_LAYOUT);
    syncPagesToSlotCount(DEFAULT_LAYOUT.cols * DEFAULT_LAYOUT.rows);
  }, [syncPagesToSlotCount]);

  const handleAddPage = useCallback(() => {
    setPages((prev) => {
      const nextNum = prev.length + 1;
      const newPage = buildInitialPage([], totalSlots);
      newPage.id = `page-${Date.now()}`;
      newPage.name = `Sayfa ${nextNum}`;
      return [...prev, newPage];
    });
    setActivePageIndex(pages.length);
    setSelectedCellIndex(0);
  }, [pages.length, totalSlots]);

  const handleDeletePage = useCallback(
    (idx: number) => {
      if (pages.length <= 1) return;
      setPages((prev) => prev.filter((_, i) => i !== idx));
      setActivePageIndex((prevIdx) => {
        if (prevIdx >= idx) return Math.max(0, prevIdx - 1);
        return prevIdx;
      });
    },
    [pages.length]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        setSelectedCellIndex(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedCellIndex !== null) {
        handleClearCell(selectedCellIndex);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClearCell, selectedCellIndex]);

  const activePage = pages[activePageIndex] || pages[0];
  const selectedCell =
    selectedCellIndex !== null ? activePage.cells[selectedCellIndex] || null : null;
  const selectedPhoto =
    selectedCell?.photoId
      ? photos.find((p) => p.id === selectedCell.photoId) || null
      : null;

  return (
    <div
      className="relative h-screen w-screen flex flex-col bg-[#0B0F17] text-[#E6EAF2] overflow-hidden"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          setIsDraggingFile(false);
          handleFilesAdded(e.dataTransfer.files, null);
        }
      }}
    >
      {/* Subtle ambient depth glows */}
      <div aria-hidden="true" className="no-print pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-36 left-1/4 h-[420px] w-[420px] rounded-full bg-blue-500/[0.08] blur-[140px]" />
        <div className="absolute -bottom-32 right-1/4 h-[380px] w-[380px] rounded-full bg-amber-500/[0.06] blur-[140px]" />
      </div>

      {/* Hidden Multi-File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            handleFilesAdded(e.target.files, pendingUploadCell);
            setPendingUploadCell(null);
            e.target.value = '';
          }
        }}
      />

      {/* Global File Drag Overlay */}
      {isDraggingFile && (
        <div className="no-print fixed inset-0 z-50 bg-blue-500/15 backdrop-blur-sm border-2 border-dashed border-blue-400 m-3 rounded-2xl flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-2xl bg-[#101829]/90 backdrop-blur-xl shadow-2xl border border-white/15 text-center">
            <p className="text-sm font-semibold text-slate-100">Fotoğrafları Buraya Bırakın</p>
            <p className="text-xs text-slate-400 mt-0.5">
              Seçili fotoğraflar otomatik olarak sayfa hücrelerine yerleştirilecektir.
            </p>
          </div>
        </div>
      )}

      {/* Top Navigation Bar */}
      <TopBar
        onUploadClick={() => {
          setPendingUploadCell(null);
          fileInputRef.current?.click();
        }}
        showRuler={showRuler}
        onToggleRuler={() => setShowRuler((r) => !r)}
        cutMarks={layout.cutMarks}
        onCycleCutMarks={handleCycleCutMarks}
        onResetLayout={handleResetLayout}
        onPrint={() => window.print()}
        onOpenExport={() => setIsExportOpen(true)}
      />

      {/* Main 3-Column Studio Workspace */}
      <div className="no-print flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
        <MediaSidebar
          photos={photos}
          layout={layout}
          selectedCellIndex={selectedCellIndex}
          onUploadClick={() => {
            setPendingUploadCell(null);
            fileInputRef.current?.click();
          }}
          onApplyPreset={handleApplyPreset}
          onSelectPhotoForCell={handleSelectPhotoFromPool}
          onFillAllWithPhoto={handleFillAllWithPhoto}
          onRemovePhotoAsset={handleRemovePhotoAsset}
          onAutoFillSequence={handleAutoFillSequence}
          onClearAllCells={handleClearAllCells}
          onDragStartPhoto={() => {}}
        />

        <PaperCanvas
          page={activePage}
          pagesCount={pages.length}
          activePageIndex={activePageIndex}
          layout={layout}
          photos={photos}
          selectedCellIndex={selectedCellIndex}
          showRuler={showRuler}
          onSelectCell={setSelectedCellIndex}
          onUpdateCell={handleUpdateCell}
          onSwapCells={handleSwapCells}
          onAssignPhotoToCell={handleAssignPhotoToCell}
          onUploadToCell={(cellIdx) => {
            setPendingUploadCell(cellIdx);
            fileInputRef.current?.click();
          }}
          onSwitchPage={(idx) => {
            setActivePageIndex(idx);
            setSelectedCellIndex(0);
          }}
          onAddPage={handleAddPage}
          onDeletePage={handleDeletePage}
        />

        <InspectorSidebar
          layout={layout}
          selectedCellIndex={selectedCellIndex}
          selectedCell={selectedCell}
          selectedPhoto={selectedPhoto}
          onUpdateLayout={handleUpdateLayout}
          onUpdateCell={handleUpdateCell}
          onFillAllWithPhoto={handleFillAllWithPhoto}
          onClearCell={handleClearCell}
          onUploadToCell={(cellIdx) => {
            setPendingUploadCell(cellIdx);
            fileInputRef.current?.click();
          }}
        />
      </div>

      {/* Export Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        pages={pages}
        activePageIndex={activePageIndex}
        layout={layout}
        photos={photos}
        onPrint={() => window.print()}
      />

      {/* Dedicated Physical 1:1 Print DOM */}
      <PrintView pages={pages} layout={layout} photos={photos} />

      {/* Offline Status Indicator */}
      <OfflineIndicator />
    </div>
  );
}

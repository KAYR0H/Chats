import { useRef, type ChangeEvent } from 'react';
import { Plus, FileText } from 'lucide-react';
import type { PlacedBlock, SourceDocumentData, SourcePageData } from '../types/invoice';

interface ThumbnailSidebarProps {
  documents: SourceDocumentData[];
  pages: SourcePageData[];
  placedBlocks: PlacedBlock[];
  selectedBlockId: string | null;
  hoveredPageIndex: number | null;
  onHoverPage: (pageIdx: number | null) => void;
  onSelectPageBlocks: (pageIdx: number) => void;
  onAddFiles: (files: File[]) => void;
}

export function ThumbnailSidebar({
  documents,
  pages,
  placedBlocks,
  selectedBlockId,
  hoveredPageIndex,
  onHoverPage,
  onSelectPageBlocks,
  onAddFiles,
}: ThumbnailSidebarProps) {
  const addInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onAddFiles(files);
    }
    e.target.value = '';
  };

  const docName =
    documents.length === 1
      ? documents[0].name
      : `${documents.length} dosya yüklendi`;

  return (
    <aside className="no-print flex flex-col border-b lg:border-b-0 lg:border-r border-white/[0.08] bg-[#0F1624]/75 backdrop-blur-xl lg:h-full lg:overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
        <div className="min-w-0">
          <h2 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-400">
            Kaynak Sayfalar
          </h2>
          <p className="mt-0.5 truncate text-xs font-medium text-white" title={docName}>
            {docName}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {pages.length} sayfa · {placedBlocks.filter((b) => b.visible).length} aktif bölüm
          </p>
        </div>

        <input
          ref={addInputRef}
          type="file"
          accept=".pdf,application/pdf,image/png,image/jpeg,image/jpg"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => addInputRef.current?.click()}
          title="Ek sayfa veya görsel ekle"
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.05] px-2.5 text-xs font-medium text-slate-200 hover:bg-white/[0.1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 text-blue-400" />
          <span>Ekle</span>
        </button>
      </div>

      <div className="flex lg:flex-col gap-3 overflow-x-auto lg:overflow-y-auto p-3.5">
        {pages.map((page) => {
          const pageBlocks = placedBlocks.filter(
            (b) => b.sourcePageIndex === page.pageIndex,
          );
          const isSelected = pageBlocks.some((b) => b.id === selectedBlockId);
          const isHovered = hoveredPageIndex === page.pageIndex;

          return (
            <button
              key={page.pageIndex}
              type="button"
              onMouseEnter={() => onHoverPage(page.pageIndex)}
              onMouseLeave={() => onHoverPage(null)}
              onClick={() => onSelectPageBlocks(page.pageIndex)}
              className={`group relative flex flex-col items-center rounded-xl border p-2 text-left transition-all shrink-0 w-36 lg:w-full cursor-pointer ${
                isSelected || isHovered
                  ? 'border-blue-400/60 bg-blue-500/15 shadow-[0_0_18px_rgba(59,130,246,0.16)]'
                  : 'border-white/[0.08] bg-white/[0.03] hover:border-white/[0.18] hover:bg-white/[0.06]'
              }`}
            >
              <div className="relative w-full overflow-hidden rounded-lg border border-white/15 bg-white">
                <img
                  src={page.thumbnailUrl}
                  alt={`Sayfa ${page.pageIndex + 1}`}
                  className="w-full h-auto block"
                />
                {page.bands.map((band) => (
                  <div
                    key={band.id}
                    style={{
                      left: `${band.previewCropCss.xPct}%`,
                      top: `${band.previewCropCss.yPct}%`,
                      width: `${band.previewCropCss.wPct}%`,
                      height: `${band.previewCropCss.hPct}%`,
                    }}
                    className={`pointer-events-none absolute border ${
                      band.sourcePageIndex > 0
                        ? 'border-blue-500/80 bg-blue-500/10'
                        : 'border-slate-400/70 bg-slate-400/5'
                    }`}
                  />
                ))}
              </div>

              <div className="mt-2 flex w-full items-center justify-between gap-1 text-[11px] text-slate-400 tabular-nums">
                <span className="inline-flex items-center gap-1 font-medium text-slate-200">
                  <FileText className="h-3 w-3 text-blue-400" />
                  Sayfa {page.pageIndex + 1}
                </span>
                <span>{page.bands.length} bölüm</span>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

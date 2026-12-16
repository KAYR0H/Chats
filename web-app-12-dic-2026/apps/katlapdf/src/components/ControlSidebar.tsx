import React, { useState } from 'react';
import {
  AlignCenter,
  AlignVerticalJustifyStart,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  FolderOpen,
  Info,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  A4_LANDSCAPE_HEIGHT_MM,
  A4_LANDSCAPE_WIDTH_MM,
  BookletImpositionPlan,
  BookletPosition,
  BookletSettings,
} from '../lib/booklet';

interface ControlSidebarProps {
  fileName: string;
  fileSizeBytes: number;
  totalSourcePages: number;
  rangeMode: 'all' | 'custom';
  onRangeModeChange: (mode: 'all' | 'custom') => void;
  rangeInput: string;
  onRangeInputChange: (value: string) => void;
  rangeError: string | null;
  settings: BookletSettings;
  onSettingsChange: (next: BookletSettings) => void;
  plan: BookletImpositionPlan;
  isExporting: boolean;
  isPrinting: boolean;
  exportProgress: { completed: number; total: number } | null;
  onExportPdf: () => void;
  onPrintPdf: () => void;
  onPickNewFile: () => void;
  onResetSettings: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ControlSidebar: React.FC<ControlSidebarProps> = ({
  fileName,
  fileSizeBytes,
  totalSourcePages,
  rangeMode,
  onRangeModeChange,
  rangeInput,
  onRangeInputChange,
  rangeError,
  settings,
  onSettingsChange,
  plan,
  isExporting,
  isPrinting,
  exportProgress,
  onExportPdf,
  onPrintPdf,
  onPickNewFile,
  onResetSettings,
}) => {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const scaleFactor = Math.min(150, Math.max(50, settings.scalePercent)) / 100;
  const scaledBookletWidthMm = (A4_LANDSCAPE_WIDTH_MM / 2) * scaleFactor;
  const scaledBookletHeightMm = A4_LANDSCAPE_HEIGHT_MM * scaleFactor;

  const halfWidthMm = A4_LANDSCAPE_WIDTH_MM / 2;
  const slotWidthMm = Math.max(
    10,
    (halfWidthMm - settings.outerMarginMm - settings.gutterMm / 2) * scaleFactor
  );
  const slotHeightMm = Math.max(
    10,
    (A4_LANDSCAPE_HEIGHT_MM - settings.outerMarginMm * 2) * scaleFactor
  );

  const clampMargin = (val: number) => Math.min(25, Math.max(0, Math.round(val * 2) / 2));
  const clampGutter = (val: number) => Math.min(30, Math.max(0, Math.round(val * 2) / 2));
  const clampScale = (val: number) => Math.min(150, Math.max(50, Math.round(val)));

  const canExport = !isExporting && !isPrinting && !rangeError && plan.selectedCount > 0;

  return (
    <aside className="m3-glass flex w-full flex-col rounded-2xl border border-white/[0.09] lg:sticky lg:top-20 lg:w-[356px] lg:shrink-0 lg:rounded-3xl">
      {/* Compact File summary section */}
      <div className="border-b border-white/[0.08] px-3.5 py-3 lg:p-4">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#8AB4F8]/14 text-[#8AB4F8] lg:h-9 lg:w-9 lg:rounded-xl">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p
                className="truncate font-display text-xs font-semibold text-[#F1F5FB] lg:text-sm"
                title={fileName}
              >
                {fileName}
              </p>
              <p className="text-[11px] text-[#9AA6BD] tabular-nums">
                {plan.selectedCount} sayfa · {plan.sheetCount} A4 yaprak · {formatBytes(fileSizeBytes)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onPickNewFile}
            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-[#E6EAF2] transition-colors hover:bg-white/[0.09] whitespace-nowrap"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#8AB4F8]" />
            Değiştir
          </button>
        </div>
      </div>

      {/* Compact Scale & Position section (always visible) */}
      <div className="border-b border-white/[0.08] px-3.5 py-3 space-y-2.5 lg:p-4 lg:space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xs font-semibold text-[#F1F5FB] lg:text-sm">
            Ölçek ve Konum
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Ölçeği azalt"
              onClick={() =>
                onSettingsChange({
                  ...settings,
                  scalePercent: clampScale(settings.scalePercent - 5),
                })
              }
              className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.04] text-[#CBD5E1] hover:bg-white/[0.1]"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-11 text-center font-mono text-xs font-semibold text-[#F1F5FB] tabular-nums">
              %{settings.scalePercent}
            </span>
            <button
              type="button"
              aria-label="Ölçeği artır"
              onClick={() =>
                onSettingsChange({
                  ...settings,
                  scalePercent: clampScale(settings.scalePercent + 5),
                })
              }
              className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.04] text-[#CBD5E1] hover:bg-white/[0.1]"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>

        <input
          id="scale-percent-slider"
          aria-label="Ölçek Yüzdesi"
          type="range"
          min={50}
          max={150}
          step={1}
          value={settings.scalePercent}
          onChange={(e) =>
            onSettingsChange({
              ...settings,
              scalePercent: Number(e.target.value),
            })
          }
          className="studio-slider w-full"
        />

        <div className="grid grid-cols-4 gap-1.5">
          {[70, 80, 90, 100].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() =>
                onSettingsChange({
                  ...settings,
                  scalePercent: pct,
                })
              }
              className={`min-h-[28px] rounded-lg font-mono text-[11px] font-medium transition-colors tabular-nums lg:min-h-[30px] ${
                settings.scalePercent === pct
                  ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                  : 'bg-white/[0.04] text-[#9AA6BD] hover:bg-white/[0.08] hover:text-[#E6EAF2]'
              }`}
            >
              %{pct}
            </button>
          ))}
        </div>

        <div
          role="radiogroup"
          aria-label="Sayfa konumu"
          className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.06] bg-white/[0.04] p-1"
        >
          {(
            [
              {
                id: 'center' as BookletPosition,
                label: 'Tam Sayfa / Ortala',
                icon: AlignCenter,
              },
              {
                id: 'top-center' as BookletPosition,
                label: 'Orta Üst (2 Kesim)',
                icon: AlignVerticalJustifyStart,
              },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = settings.position === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() =>
                  onSettingsChange({
                    ...settings,
                    position: opt.id,
                  })
                }
                className={`inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap lg:min-h-[34px] ${
                  active
                    ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                    : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <p className="hidden text-[11px] leading-relaxed text-[#8E9AB0] tabular-nums lg:block">
          Katlanmış kitapçık: {scaledBookletWidthMm.toFixed(1)} × {scaledBookletHeightMm.toFixed(1)} mm
          {settings.position === 'top-center' && settings.scalePercent < 100
            ? ' · Üst kenar hizalı, yalnızca alt ve yan kesim gerekir.'
            : ''}
        </p>
      </div>

      {/* Mobile-only collapsible toggle for Page Range, Margins & Print Guide */}
      <button
        type="button"
        aria-expanded={mobileExpanded}
        onClick={() => setMobileExpanded((prev) => !prev)}
        className={`flex min-h-[56px] w-full items-center justify-between gap-2.5 px-4 py-4 text-left text-[13px] text-[#CBD5E1] transition-colors hover:bg-white/[0.04] active:bg-white/[0.07] lg:hidden ${
          mobileExpanded ? '' : 'rounded-b-2xl'
        }`}
      >
        <span className="flex items-center gap-2.5 truncate tabular-nums">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#8AB4F8]" />
          <span className="font-medium text-[#E6EAF2]">Sayfa & Kenar Ayarları</span>
          <span className="text-xs text-[#8E9AB0] truncate">
            · {settings.outerMarginMm} / {settings.gutterMm} mm
          </span>
        </span>
        {mobileExpanded ? (
          <ChevronUp className="h-[18px] w-[18px] shrink-0 text-[#9AA6BD]" />
        ) : (
          <ChevronDown className="h-[18px] w-[18px] shrink-0 text-[#9AA6BD]" />
        )}
      </button>

      {/* Collapsible on mobile, always expanded on lg+ */}
      <div className={`${mobileExpanded ? 'block border-t border-white/[0.08]' : 'hidden'} lg:block`}>
        {/* Page range selection */}
        <div className="border-b border-white/[0.08] px-3.5 py-3 space-y-2.5 lg:p-4 lg:space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xs font-semibold text-[#F1F5FB] lg:text-sm">
              Sayfa Aralığı
            </h2>
            <span className="font-mono text-[11px] text-[#9AA6BD] tabular-nums">
              {plan.selectedCount} / {totalSourcePages} sayfa
              {plan.blankPagesAdded > 0 ? ` (+${plan.blankPagesAdded} boş)` : ''}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Sayfa seçim modu"
            className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] p-1 border border-white/[0.06]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rangeMode === 'all'}
              onClick={() => onRangeModeChange('all')}
              className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                rangeMode === 'all'
                  ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                  : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
              }`}
            >
              Tüm Sayfalar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rangeMode === 'custom'}
              onClick={() => onRangeModeChange('custom')}
              className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                rangeMode === 'custom'
                  ? 'bg-[#8AB4F8]/20 text-[#AECBFA]'
                  : 'text-[#9AA6BD] hover:text-[#E6EAF2]'
              }`}
            >
              Özel Aralık
            </button>
          </div>

          {rangeMode === 'custom' && (
            <div className="space-y-1.5">
              <label htmlFor="page-range-input" className="sr-only">
                Sayfa aralığı girin
              </label>
              <input
                id="page-range-input"
                type="text"
                value={rangeInput}
                onChange={(e) => onRangeInputChange(e.target.value)}
                placeholder={`Örn: 1-${Math.min(8, totalSourcePages)} veya 1-4, 7`}
                className={`w-full rounded-xl border bg-[#0A0E16] px-3 py-2 font-mono text-xs text-[#F1F5FB] placeholder:text-[#637089] focus:outline-none focus:ring-2 ${
                  rangeError
                    ? 'border-red-400/50 focus:ring-red-400/40'
                    : 'border-white/[0.12] focus:border-[#8AB4F8] focus:ring-[#8AB4F8]/30'
                }`}
              />
              {rangeError && <p className="text-xs text-red-300">{rangeError}</p>}
            </div>
          )}
        </div>

        {/* Margins & Gutter settings */}
        <div className="border-b border-white/[0.08] px-3.5 py-3 space-y-3.5 lg:p-4 lg:space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xs font-semibold text-[#F1F5FB] lg:text-sm">
              Kenar Boşluğu ve Zımba Payı
            </h2>
            <button
              type="button"
              onClick={onResetSettings}
              title="Varsayılan ölçülere sıfırla"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#9AA6BD] transition-colors hover:bg-white/[0.06] hover:text-[#E6EAF2] whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              Sıfırla
            </button>
          </div>

          {/* Outer Margin */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="outer-margin-slider"
                className="text-xs font-medium text-[#CBD5E1]"
              >
                Dış Kenar Boşluğu
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Dış kenar boşluğunu azalt"
                  onClick={() =>
                    onSettingsChange({
                      ...settings,
                      outerMarginMm: clampMargin(settings.outerMarginMm - 1),
                    })
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.04] text-[#CBD5E1] hover:bg-white/[0.1]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-14 text-center font-mono text-xs font-semibold text-[#F1F5FB] tabular-nums">
                  {settings.outerMarginMm.toFixed(1)} mm
                </span>
                <button
                  type="button"
                  aria-label="Dış kenar boşluğunu artır"
                  onClick={() =>
                    onSettingsChange({
                      ...settings,
                      outerMarginMm: clampMargin(settings.outerMarginMm + 1),
                    })
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.04] text-[#CBD5E1] hover:bg-white/[0.1]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <input
              id="outer-margin-slider"
              type="range"
              min={0}
              max={25}
              step={0.5}
              value={settings.outerMarginMm}
              onChange={(e) =>
                onSettingsChange({
                  ...settings,
                  outerMarginMm: Number(e.target.value),
                })
              }
              className="studio-slider w-full"
            />
          </div>

          {/* Center Gutter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="gutter-slider"
                className="text-xs font-medium text-[#CBD5E1]"
              >
                Orta Pay (Zımba / Katlama)
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Orta payı azalt"
                  onClick={() =>
                    onSettingsChange({
                      ...settings,
                      gutterMm: clampGutter(settings.gutterMm - 1),
                    })
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.04] text-[#CBD5E1] hover:bg-white/[0.1]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-14 text-center font-mono text-xs font-semibold text-[#F1F5FB] tabular-nums">
                  {settings.gutterMm.toFixed(1)} mm
                </span>
                <button
                  type="button"
                  aria-label="Orta payı artır"
                  onClick={() =>
                    onSettingsChange({
                      ...settings,
                      gutterMm: clampGutter(settings.gutterMm + 1),
                    })
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.04] text-[#CBD5E1] hover:bg-white/[0.1]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <input
              id="gutter-slider"
              type="range"
              min={0}
              max={30}
              step={0.5}
              value={settings.gutterMm}
              onChange={(e) =>
                onSettingsChange({
                  ...settings,
                  gutterMm: Number(e.target.value),
                })
              }
              className="studio-slider w-full"
            />

            <p className="text-[11px] text-[#8E9AB0] tabular-nums">
              Her yarı sayfa alanı: {slotWidthMm.toFixed(1)} × {slotHeightMm.toFixed(1)} mm
            </p>
          </div>

          {/* Fold Marks toggle */}
          <div className="flex items-center justify-between pt-0.5">
            <div>
              <p className="text-xs font-medium text-[#E6EAF2]">Katlama Çentikleri</p>
              <p className="text-[11px] text-[#8E9AB0]">Üst ve alt orta kenara kılavuz ekle</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showFoldMarks}
              onClick={() =>
                onSettingsChange({
                  ...settings,
                  showFoldMarks: !settings.showFoldMarks,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8] ${
                settings.showFoldMarks ? 'bg-[#8AB4F8]' : 'bg-white/[0.15]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                  settings.showFoldMarks
                    ? 'translate-x-6 bg-[#061326]'
                    : 'translate-x-1 bg-[#E6EAF2]'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Print Guide */}
        <div className="border-b border-white/[0.08] px-3.5 py-3 lg:p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F1F5FB]">
            <Printer className="h-3.5 w-3.5 text-[#8AB4F8]" />
            <span>Yazdırma Rehberi</span>
          </div>
          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-[#9AA6BD] lg:text-xs">
            <li className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8AB4F8]" />
              <span>
                Ölçekleme ayarını <strong className="font-medium text-[#E6EAF2]">Gerçek Boyut / %100 Ölçek</strong> bırakın.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8AB4F8]" />
              <span>
                Çift taraflıda <strong className="font-medium text-[#E6EAF2]">Kısa Kenardan Çevir (Flip on Short Edge)</strong> seçin.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8AB4F8]" />
              <span>
                Kağıt: <strong className="font-medium text-[#E6EAF2]">ISO A4 Yatay (297 × 210 mm)</strong>.
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* Desktop Export & Print CTAs (mobile uses sticky header buttons) */}
      <div className="hidden lg:block p-4 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!canExport}
            onClick={onPrintPdf}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-white/[0.12] bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-[#E6EAF2] transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <Printer className="h-4 w-4 text-[#8AB4F8]" />
            {isPrinting ? 'Hazırlanıyor...' : 'Yazdır'}
          </button>

          <button
            type="button"
            disabled={!canExport}
            onClick={onExportPdf}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#8AB4F8] px-4 py-2.5 text-xs font-semibold text-[#061326] shadow-[0_6px_24px_rgba(138,180,248,0.22)] transition-all duration-150 hover:bg-[#AECBFA] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            {isExporting && exportProgress
              ? `${exportProgress.completed}/${exportProgress.total}`
              : 'PDF İndir'}
          </button>
        </div>
      </div>
    </aside>
  );
};

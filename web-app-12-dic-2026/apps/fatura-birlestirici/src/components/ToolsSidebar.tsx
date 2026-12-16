import {
  Download,
  Eye,
  EyeOff,
  Maximize2,
  Printer,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  LayoutResult,
  LayoutSettings,
  MergeMode,
  Orientation,
  PlacedBlock,
} from '../types/invoice';
import { mmToPt, ptToMm } from '../lib/pdfAnalyzer';

interface ToolsSidebarProps {
  settings: LayoutSettings;
  layoutResult: LayoutResult;
  selectedBlock: PlacedBlock | null;
  outputFilename: string;
  isExporting: boolean;
  isAiAnalyzing: boolean;
  aiSummary: string | null;
  aiError: string | null;
  onAutoMerge: () => void;
  onChangeMode: (mode: MergeMode) => void;
  onChangeOrientation: (orientation: Orientation) => void;
  onChangeMarginMm: (mm: number) => void;
  onChangeGlobalScale: (scale: number) => void;
  onToggleCompactGaps: (val: boolean) => void;
  onToggleProportionalShrink: (val: boolean) => void;
  onUpdateSelectedBlock: (patch: Partial<PlacedBlock>) => void;
  onResetSelectedBlock: () => void;
  onRunAiLabeling: () => void;
  onChangeFilename: (name: string) => void;
  onDownloadPdf: () => void;
  onPrint: () => void;
}

const MODE_OPTIONS: Array<{ id: MergeMode; label: string; desc: string }> = [
  {
    id: 'auto',
    label: 'Otomatik birleştir',
    desc: 'Önce boşlukları kullanır, gerekmedikçe küçültmez',
  },
  {
    id: 'move_p2_footer',
    label: '2. sayfanın alt bölümünü ilk sayfaya taşı',
    desc: 'İlk sayfanın yapısını koruyarak taşan bölümü ekler',
  },
  {
    id: 'fit_all_a4',
    label: 'Tüm sayfaları tek A4\'e sığdır',
    desc: 'İçeriği tek A4 sınırına göre orantılı sığdırır',
  },
  {
    id: 'optimize_gaps',
    label: 'Boşlukları otomatik optimize et',
    desc: 'Fazla kenar ve bölüm arası boşlukları sıkıştırır',
  },
];

export function ToolsSidebar({
  settings,
  layoutResult,
  selectedBlock,
  outputFilename,
  isExporting,
  isAiAnalyzing,
  aiSummary,
  aiError,
  onAutoMerge,
  onChangeMode,
  onChangeOrientation,
  onChangeMarginMm,
  onChangeGlobalScale,
  onToggleCompactGaps,
  onToggleProportionalShrink,
  onUpdateSelectedBlock,
  onResetSelectedBlock,
  onRunAiLabeling,
  onChangeFilename,
  onDownloadPdf,
  onPrint,
}: ToolsSidebarProps) {
  return (
    <aside className="no-print flex flex-col border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#0F1624]/75 backdrop-blur-xl lg:h-full lg:overflow-y-auto">
      <div className="p-4 border-b border-white/[0.08]">
        <button
          type="button"
          onClick={onAutoMerge}
          className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors cursor-pointer shadow-[0_0_20px_rgba(37,99,235,0.35)]"
        >
          <Wand2 className="h-4 w-4" />
          <span>Otomatik Birleştir</span>
        </button>
        <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
          {layoutResult.strategySummary}
        </p>
      </div>

      {/* Placement Mode */}
      <div className="p-4 border-b border-white/[0.08] space-y-2.5">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-400">
          Yerleştirme Yöntemi
        </h3>
        <div className="space-y-1.5">
          {MODE_OPTIONS.map((opt) => {
            const active = settings.mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeMode(opt.id)}
                className={`w-full rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-blue-400/50 bg-blue-500/15 text-white shadow-[0_0_16px_rgba(59,130,246,0.14)]'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-white/[0.18] hover:bg-white/[0.06]'
                }`}
              >
                <div className="text-xs font-semibold leading-snug">
                  {opt.label}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Page Setup & Scaling */}
      <div className="p-4 border-b border-white/[0.08] space-y-4">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-slate-400">
          Sayfa ve Ölçek Ayarları
        </h3>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Sayfa Yönü (A4)
          </label>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.04] border border-white/[0.06] p-1">
            <button
              type="button"
              onClick={() => onChangeOrientation('portrait')}
              className={`rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                settings.orientation === 'portrait'
                  ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Dikey
            </button>
            <button
              type="button"
              onClick={() => onChangeOrientation('landscape')}
              className={`rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                settings.orientation === 'landscape'
                  ? 'bg-[#1D283E] text-white border border-white/[0.12] shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Yatay
            </button>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label htmlFor="margin-slider" className="font-medium text-slate-300">
              Kenar Boşluğu
            </label>
            <span className="font-mono text-slate-200 tabular-nums">
              {settings.marginMm} mm
            </span>
          </div>
          <input
            id="margin-slider"
            type="range"
            min={4}
            max={20}
            step={1}
            value={settings.marginMm}
            onChange={(e) => onChangeMarginMm(Number(e.target.value))}
            className="w-full studio-slider"
          />
          <div className="mt-2 flex gap-1.5">
            {[
              { label: 'Dar (5mm)', val: 5 },
              { label: 'Normal (8mm)', val: 8 },
              { label: 'Geniş (14mm)', val: 14 },
            ].map((preset) => (
              <button
                key={preset.val}
                type="button"
                onClick={() => onChangeMarginMm(preset.val)}
                className={`flex-1 rounded-lg border py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  settings.marginMm === preset.val
                    ? 'border-blue-400/50 bg-blue-500/15 text-blue-200'
                    : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label htmlFor="scale-slider" className="font-medium text-slate-300">
              Orantılı Ölçek
            </label>
            <div className="flex items-center gap-2">
              <span className="font-mono text-slate-200 tabular-nums">
                %{Math.round(layoutResult.effectiveScale * 100)}
              </span>
              {Math.round(settings.globalScale * 100) !== 100 && (
                <button
                  type="button"
                  onClick={() => onChangeGlobalScale(1)}
                  className="text-[11px] text-blue-400 hover:underline cursor-pointer"
                >
                  %100
                </button>
              )}
            </div>
          </div>
          <input
            id="scale-slider"
            type="range"
            min={55}
            max={110}
            step={1}
            value={Math.round(settings.globalScale * 100)}
            onChange={(e) => onChangeGlobalScale(Number(e.target.value) / 100)}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-2 pt-1">
          <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
            <span>İç boşlukları sıkıştır</span>
            <input
              type="checkbox"
              checked={settings.compactGaps}
              onChange={(e) => onToggleCompactGaps(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-white/10 accent-blue-500"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs text-slate-300 cursor-pointer">
            <span>Sığmazsa orantılı küçült</span>
            <input
              type="checkbox"
              checked={settings.proportionalShrink}
              onChange={(e) => onToggleProportionalShrink(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-white/10 accent-blue-500"
            />
          </label>
        </div>
      </div>

      {/* Selected Block Inspector */}
      {selectedBlock && (
        <div className="p-4 border-b border-white/[0.08] bg-white/[0.025] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-[#8AB4F8]">
              Seçili Bölüm
            </h3>
            <button
              type="button"
              onClick={onResetSelectedBlock}
              title="Bölümü sıfırla"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Sıfırla</span>
            </button>
          </div>

          <p className="text-xs font-medium text-white">
            {selectedBlock.label}
          </p>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-0.5">
                Sol (mm)
              </label>
              <input
                type="number"
                step={0.5}
                value={Number(ptToMm(selectedBlock.xPt).toFixed(1))}
                onChange={(e) =>
                  onUpdateSelectedBlock({
                    xPt: Math.max(0, mmToPt(Number(e.target.value) || 0)),
                  })
                }
                className="w-full rounded-lg border border-white/[0.12] bg-white/[0.06] px-2.5 py-1.5 text-xs font-mono text-white tabular-nums focus:border-blue-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-0.5">
                Üst (mm)
              </label>
              <input
                type="number"
                step={0.5}
                value={Number(ptToMm(selectedBlock.yTopPt).toFixed(1))}
                onChange={(e) =>
                  onUpdateSelectedBlock({
                    yTopPt: Math.max(0, mmToPt(Number(e.target.value) || 0)),
                  })
                }
                className="w-full rounded-lg border border-white/[0.12] bg-white/[0.06] px-2.5 py-1.5 text-xs font-mono text-white tabular-nums focus:border-blue-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1">
              <span className="inline-flex items-center gap-1">
                <Maximize2 className="h-3 w-3 text-blue-400" />
                Bölüm Ölçeği
              </span>
              <span className="font-mono tabular-nums text-white">
                %{Math.round(selectedBlock.scale * 100)}
              </span>
            </div>
            <input
              type="range"
              min={45}
              max={120}
              step={1}
              value={Math.round(selectedBlock.scale * 100)}
              onChange={(e) =>
                onUpdateSelectedBlock({ scale: Number(e.target.value) / 100 })
              }
              className="w-full studio-slider"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateSelectedBlock({ visible: !selectedBlock.visible })
            }
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.1] cursor-pointer"
          >
            {selectedBlock.visible ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                <span>Bu Bölümü Gizle</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                <span>Bu Bölümü Göster</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Opt-in AI Semantic Labeling */}
      <div className="p-4 border-b border-white/[0.08] space-y-2">
        <button
          type="button"
          disabled={isAiAnalyzing}
          onClick={onRunAiLabeling}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-2 text-xs font-medium text-indigo-100 hover:bg-indigo-500/25 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
          <span>
            {isAiAnalyzing
              ? 'Yapay Zekâ İnceliyor...'
              : 'Yapay Zekâ ile Bölümleri Etiketle'}
          </span>
        </button>
        <p className="text-[11px] leading-snug text-slate-400">
          İsteğe bağlıdır: Yalnızca tıkladığınızda sayfa görselleri alan tanıma
          için Gemini analizine gönderilir.
        </p>
        {aiSummary && (
          <p className="rounded-xl border border-blue-400/35 bg-blue-500/15 px-3 py-2 text-xs text-blue-100">
            {aiSummary}
          </p>
        )}
        {aiError && (
          <p className="rounded-xl border border-red-400/35 bg-red-500/15 px-3 py-2 text-xs text-red-200">
            {aiError}
          </p>
        )}
      </div>

      {/* Export & Print */}
      <div className="p-4 space-y-3 mt-auto">
        <div>
          <label
            htmlFor="output-filename"
            className="block text-xs font-medium text-slate-300 mb-1"
          >
            Çıktı Dosya Adı
          </label>
          <input
            id="output-filename"
            type="text"
            value={outputFilename}
            onChange={(e) => onChangeFilename(e.target.value)}
            className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 py-2 text-xs font-medium text-white focus:border-blue-400 focus:outline-none"
          />
        </div>

        <button
          type="button"
          disabled={isExporting}
          onClick={onDownloadPdf}
          className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer shadow-[0_0_20px_rgba(37,99,235,0.35)]"
        >
          <Download className="h-4 w-4" />
          <span>{isExporting ? 'PDF Hazırlanıyor...' : 'Tek Sayfa A4 PDF İndir'}</span>
        </button>

        <button
          type="button"
          onClick={onPrint}
          className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/[0.1] transition-colors cursor-pointer"
        >
          <Printer className="h-4 w-4" />
          <span>Yazdır / Önizle</span>
        </button>
      </div>
    </aside>
  );
}

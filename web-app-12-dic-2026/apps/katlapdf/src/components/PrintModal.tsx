import React, { useEffect, useMemo } from 'react';
import {
  ArrowDownUp,
  Download,
  Layers,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import {
  BookletImpositionPlan,
  PrintBatchPart,
  getOrderedSheetSides,
} from '../lib/booklet';

export interface PrintPreferences {
  mode: 'duplex-manual' | 'all';
  reverseFront: boolean;
  reverseBack: boolean;
  reverseAll: boolean;
}

interface PrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: BookletImpositionPlan;
  prefs: PrintPreferences;
  onPrefsChange: (next: PrintPreferences) => void;
  busyAction: { part: PrintBatchPart; action: 'print' | 'share' | 'download' } | null;
  feedback: { type: 'success' | 'error' | 'info'; text: string } | null;
  onPrintPart: (part: PrintBatchPart) => void;
  onSharePart: (part: PrintBatchPart) => void;
  onDownloadPart: (part: PrintBatchPart) => void;
}

function formatSheetSequence(
  plan: BookletImpositionPlan,
  part: PrintBatchPart,
  prefs: PrintPreferences
): string {
  const items = getOrderedSheetSides(plan, {
    part,
    reverseFront: prefs.reverseFront,
    reverseBack: prefs.reverseBack,
    reverseAll: prefs.reverseAll,
  });

  if (items.length === 0) return '—';

  const labels = items.map((item) =>
    part === 'all'
      ? `${item.sheetNumber}.${item.side === 'front' ? 'Ön' : 'Arka'}`
      : `${item.sheetNumber}. Yaprak`
  );

  if (labels.length <= 5) {
    return labels.join(' → ');
  }

  return `${labels[0]} → ${labels[1]} → ... → ${labels[labels.length - 1]}`;
}

export const PrintModal: React.FC<PrintModalProps> = ({
  isOpen,
  onClose,
  plan,
  prefs,
  onPrefsChange,
  busyAction,
  feedback,
  onPrintPart,
  onSharePart,
  onDownloadPart,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const frontSequence = useMemo(
    () => formatSheetSequence(plan, 'front', prefs),
    [plan, prefs]
  );
  const backSequence = useMemo(
    () => formatSheetSequence(plan, 'back', prefs),
    [plan, prefs]
  );
  const allSequence = useMemo(
    () => formatSheetSequence(plan, 'all', prefs),
    [plan, prefs]
  );

  if (!isOpen) return null;

  const isBusy = busyAction !== null;

  const renderActionRow = (part: PrintBatchPart, printLabel: string, primary = true) => {
    const printingThis = busyAction?.part === part && busyAction.action === 'print';
    const sharingThis = busyAction?.part === part && busyAction.action === 'share';
    const downloadingThis =
      busyAction?.part === part && busyAction.action === 'download';

    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onPrintPart(part)}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap ${
            primary
              ? 'bg-[#8AB4F8] text-[#061326] hover:bg-[#AECBFA]'
              : 'border border-[#8AB4F8]/35 bg-[#8AB4F8]/14 text-[#AECBFA] hover:bg-[#8AB4F8]/22'
          }`}
        >
          <Printer className="h-4 w-4 shrink-0" />
          <span>{printingThis ? 'Hazırlanıyor...' : printLabel}</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => onSharePart(part)}
          title="Başka yazdırma uygulamalarıyla paylaş (yüksek kaliteli vektör PDF)"
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-2 text-xs font-medium text-[#E6EAF2] transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
        >
          <Share2 className="h-3.5 w-3.5 text-[#8AB4F8]" />
          <span>{sharingThis ? '...' : 'Paylaş'}</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => onDownloadPart(part)}
          title="Bu bölümü PDF olarak indir"
          aria-label="PDF olarak indir"
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-2 text-xs font-medium text-[#E6EAF2] transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 text-[#CBD5E1]" />
          <span className="hidden min-[420px]:inline">
            {downloadingThis ? '...' : 'İndir'}
          </span>
        </button>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Yazdırma ve Paylaşım Seçenekleri"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-md sm:items-center sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="m3-glass flex max-h-[92vh] w-full max-w-xl flex-col overflow-y-auto rounded-t-3xl border border-white/[0.12] sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Printer className="h-4 w-4 shrink-0 text-[#8AB4F8]" />
              <h2 className="font-display text-base font-semibold text-[#F1F5FB] sm:text-lg">
                Yazdır ve Paylaş
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#9AA6BD] tabular-nums">
              {plan.sheetCount} A4 yatay yaprak · {plan.totalImposedPages} sayfa kitapçık
            </p>
          </div>

          <button
            type="button"
            aria-label="Yazdırma penceresini kapat"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-[#E6EAF2] transition-colors hover:bg-white/[0.1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col divide-y divide-white/[0.08]">
          {/* Mode Tabs */}
          <div className="px-5 py-4 sm:px-6">
            <div
              role="tablist"
              aria-label="Yazdırma yöntemi"
              className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.06] bg-white/[0.04] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={prefs.mode === 'duplex-manual'}
                onClick={() => onPrefsChange({ ...prefs, mode: 'duplex-manual' })}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  prefs.mode === 'duplex-manual'
                    ? 'bg-[#8AB4F8] text-[#061326]'
                    : 'text-[#CBD5E1] hover:text-[#F1F5FB]'
                }`}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span>Ön / Arka Ayrı</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={prefs.mode === 'all'}
                onClick={() => onPrefsChange({ ...prefs, mode: 'all' })}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  prefs.mode === 'all'
                    ? 'bg-[#8AB4F8] text-[#061326]'
                    : 'text-[#CBD5E1] hover:text-[#F1F5FB]'
                }`}
              >
                <Printer className="h-3.5 w-3.5 shrink-0" />
                <span>Tüm Yüzler</span>
              </button>
            </div>
          </div>

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`px-5 py-2.5 text-xs sm:px-6 ${
                feedback.type === 'error'
                  ? 'bg-red-500/10 text-red-200'
                  : feedback.type === 'success'
                    ? 'bg-emerald-500/10 text-emerald-200'
                    : 'bg-[#8AB4F8]/10 text-[#AECBFA]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {prefs.mode === 'duplex-manual' ? (
            <>
              {/* Reverse Order Controls */}
              <div className="space-y-3 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#F1F5FB]">
                  <ArrowDownUp className="h-3.5 w-3.5 text-[#8AB4F8]" />
                  <span>Yazıcı Sıralama Ayarı</span>
                </div>

                {/* Reverse Front toggle */}
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#E6EAF2]">
                      Ön Yüzleri Ters Sırala (Sondan Başa)
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#8E9AB0] tabular-nums truncate">
                      {frontSequence}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs.reverseFront}
                    onClick={() =>
                      onPrefsChange({ ...prefs, reverseFront: !prefs.reverseFront })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8] ${
                      prefs.reverseFront ? 'bg-[#8AB4F8]' : 'bg-white/[0.15]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                        prefs.reverseFront
                          ? 'translate-x-6 bg-[#061326]'
                          : 'translate-x-1 bg-[#E6EAF2]'
                      }`}
                    />
                  </button>
                </div>

                {/* Reverse Back toggle */}
                <div className="flex items-center justify-between gap-4 pt-1">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#E6EAF2]">
                      Arka Yüzleri Ters Sırala (Sondan Başa)
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#8E9AB0] tabular-nums truncate">
                      {backSequence}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={prefs.reverseBack}
                    onClick={() =>
                      onPrefsChange({ ...prefs, reverseBack: !prefs.reverseBack })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8] ${
                      prefs.reverseBack ? 'bg-[#8AB4F8]' : 'bg-white/[0.15]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                        prefs.reverseBack
                          ? 'translate-x-6 bg-[#061326]'
                          : 'translate-x-1 bg-[#E6EAF2]'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Step 1: Front Sides */}
              <div className="space-y-3 px-5 py-4 sm:px-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-[#F1F5FB]">
                    01. Ön Yüzler
                  </span>
                  <span className="font-mono text-[11px] text-[#9AA6BD] tabular-nums">
                    {plan.sheetCount} sayfa · İlk basım
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#9AA6BD] tabular-nums">
                  Sıra: <span className="font-mono text-[#CBD5E1]">{frontSequence}</span>
                </p>
                {renderActionRow('front', 'Ön Yüzleri Yazdır', false)}
              </div>

              {/* Step 2: Back Sides */}
              <div className="space-y-3 px-5 py-4 sm:px-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-[#F1F5FB]">
                    02. Arka Yüzler
                  </span>
                  <span className="font-mono text-[11px] text-[#9AA6BD] tabular-nums">
                    {plan.sheetCount} sayfa · İkinci basım
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#9AA6BD]">
                  Ön yüzler bittikten sonra kağıtları kısa kenardan çevirip tepsiye yerleştirin.
                </p>
                <p className="text-xs leading-relaxed text-[#9AA6BD] tabular-nums">
                  Sıra: <span className="font-mono text-[#CBD5E1]">{backSequence}</span>
                </p>
                {renderActionRow('back', 'Arka Yüzleri Yazdır', false)}
              </div>
            </>
          ) : (
            <div className="space-y-4 px-5 py-4 sm:px-6">
              {/* Reverse All toggle */}
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#E6EAF2]">
                    Sayfaları Sondan Başa Sırala
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#8E9AB0]">
                    Son sayfadan başlayarak yazdıran yazıcılar için sırayı tersine çevirir
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.reverseAll}
                  onClick={() =>
                    onPrefsChange({ ...prefs, reverseAll: !prefs.reverseAll })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8AB4F8] ${
                    prefs.reverseAll ? 'bg-[#8AB4F8]' : 'bg-white/[0.15]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                      prefs.reverseAll
                        ? 'translate-x-6 bg-[#061326]'
                        : 'translate-x-1 bg-[#E6EAF2]'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1 text-xs text-[#9AA6BD] tabular-nums">
                <p>Toplam {plan.sheetCount * 2} sayfa (Ön ve Arka yüzler tek PDF)</p>
                <p className="font-mono text-[11px] text-[#CBD5E1]">{allSequence}</p>
              </div>

              {renderActionRow('all', 'Tümünü Yazdır', false)}
            </div>
          )}

          {/* Share info footer */}
          <div className="px-5 py-3.5 text-[11px] leading-relaxed text-[#8E9AB0] sm:px-6">
            <strong className="font-medium text-[#CBD5E1]">Paylaş</strong> ile vektör PDF dosyasını
            Canon Print, NokoPrint veya Mopria gibi yazdırma uygulamalarına gönderip daha yüksek baskı
            kalitesi alabilirsiniz.
          </div>
        </div>
      </div>
    </div>
  );
};

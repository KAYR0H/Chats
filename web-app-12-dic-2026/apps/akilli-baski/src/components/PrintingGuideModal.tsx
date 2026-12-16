import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CheckSquare,
  Square,
  Printer,
  AlertCircle,
  Layers,
  RotateCcw,
  FileCheck,
  Download,
  Loader2
} from 'lucide-react';
import { generatePrinterTestPage, printPdfBlob, downloadBlob } from '../utils/pdfGenerator';

interface PrintingGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrintingGuideModal: React.FC<PrintingGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [loadingTest, setLoadingTest] = useState(false);

  if (!isOpen) return null;

  const toggleStep = (stepNumber: number) => {
    setCheckedSteps((prev) => ({
      ...prev,
      [stepNumber]: !prev[stepNumber],
    }));
  };

  const resetSteps = () => setCheckedSteps({});

  const handleDownloadTestPage = async () => {
    try {
      setLoadingTest(true);
      const { blob, filename } = await generatePrinterTestPage();
      downloadBlob(blob, filename);
    } catch (err) {
      console.error('Test sayfası indirme hatası:', err);
    } finally {
      setLoadingTest(false);
    }
  };

  const handlePrintTestPage = async () => {
    try {
      setLoadingTest(true);
      const { blob } = await generatePrinterTestPage();
      await printPdfBlob(blob);
    } catch (err) {
      console.error('Test sayfası yazdırma hatası:', err);
    } finally {
      setLoadingTest(false);
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-slate-800 bg-slate-900/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/15 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-100 text-sm truncate">
                Çift Taraflı Baskı Rehberi
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Canon G3030 ve ters basan yazıcılar için kılavuz
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {/* Canon G3030 Architecture Note */}
          <div className="p-3.5 rounded-xl bg-blue-950/30 border border-blue-800/40 text-blue-200 text-xs leading-relaxed space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-blue-300">
              <Layers className="w-4 h-4 shrink-0" />
              <span>Canon G3030 Çalışma Mantığı</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Canon G3030 arkadan beslemeli bir yazıcıdır ve kağıtları <strong>sondan başa doğru</strong> basar. Uygulamamız tek sayfaları (21, 19... 1) ve çift sayfaları (22, 20... 2) ters dizerek hazırlar. Böylece baskı bittiğinde sayfalar kendiliğinden 1, 2, 3... sırasına oturur!
            </p>
          </div>

          {/* Integrated Printer Direction Test Sheet Section */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-950/50 border border-emerald-800/40 text-emerald-400 flex items-center justify-center shrink-0">
                  <FileCheck className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-100 text-xs sm:text-sm">
                    Yazıcı Yön Test Sayfası
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Kağıdın tepsiye hangi kenarla gireceğini ve nereye basacağını görmek için 1 sayfalık şablon.
                  </p>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Yazıcınızın kağıdı çekerken hangi yüzüne bastığını tam bilmiyorsanız, aşağıdaki test sayfasını yazdırıp üzerine kurşun kalemle "ÖN YÜZ" yazın. Ardından çevirmeden tekrar tepsiye koyarak yazıcınızın besleme yönünü kesinleştirin.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handlePrintTestPage}
                disabled={loadingTest}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-all shadow-xs"
              >
                {loadingTest ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Printer className="w-3.5 h-3.5" />
                )}
                <span>Test Sayfasını Yazdır</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadTestPage}
                disabled={loadingTest}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-medium transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" />
                <span>PDF İndir</span>
              </button>
            </div>
          </div>

          {/* Step-by-step interactive instructions */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Baskı Adımları (İşaretleyerek Takip Edin)
              </h4>
              <button
                type="button"
                onClick={resetSteps}
                className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-300"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Sıfırla</span>
              </button>
            </div>

            {/* Step 1 */}
            <div
              onClick={() => toggleStep(1)}
              className={`p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                checkedSteps[1]
                  ? 'bg-slate-800/40 border-emerald-500/30 text-slate-400'
                  : 'bg-slate-850 border-slate-750 hover:border-slate-600 text-slate-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <button type="button" className="mt-0.5 text-emerald-400 shrink-0">
                  {checkedSteps[1] ? (
                    <CheckSquare className="w-5 h-5" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-500" />
                  )}
                </button>
                <div className="space-y-1">
                  <div className="font-semibold text-xs sm:text-sm flex items-center gap-2">
                    <span>1. Adım: "1. BÖLÜM – TEK SAYFALAR" PDF Dosyasını Yazdırın</span>
                    {checkedSteps[1] && (
                      <span className="text-[10px] text-emerald-400 font-mono font-medium">Tamamlandı</span>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed">
                    İndirdiğiniz <strong>TEK SAYFALAR</strong> PDF dosyasını açın ve yazdırın. Yazıcınız sayfaları sondan başa doğru basacak ve çıkış tepsisinde en üstte <strong>1. Sayfa</strong> kalacaktır.
                  </p>
                </div>
              </div>
            </div>

            {/* Step 2 */}
            <div
              onClick={() => toggleStep(2)}
              className={`p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                checkedSteps[2]
                  ? 'bg-slate-800/40 border-emerald-500/30 text-slate-400'
                  : 'bg-slate-850 border-slate-750 hover:border-slate-600 text-slate-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <button type="button" className="mt-0.5 text-emerald-400 shrink-0">
                  {checkedSteps[2] ? (
                    <CheckSquare className="w-5 h-5" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-500" />
                  )}
                </button>
                <div className="space-y-1">
                  <div className="font-semibold text-xs sm:text-sm flex items-center gap-2">
                    <span>2. Adım: Kağıt Destesini Yönünü Bozmadan Tepsiye Yerleştirin</span>
                    {checkedSteps[2] && (
                      <span className="text-[10px] text-emerald-400 font-mono font-medium">Tamamlandı</span>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed">
                    Çıkan kağıt destesini sırasını hiç bozmadan alın. Canon G3030 arka tepsisi için:
                    Yazdırılmış yüzü arkaya (boş beyaz yüzü size bakacak şekilde) ve üst kenarı aşağı bakacak şekilde yerleştirin.
                  </p>
                </div>
              </div>
            </div>

            {/* Step 3 */}
            <div
              onClick={() => toggleStep(3)}
              className={`p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                checkedSteps[3]
                  ? 'bg-slate-800/40 border-emerald-500/30 text-slate-400'
                  : 'bg-slate-850 border-slate-750 hover:border-slate-600 text-slate-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <button type="button" className="mt-0.5 text-emerald-400 shrink-0">
                  {checkedSteps[3] ? (
                    <CheckSquare className="w-5 h-5" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-500" />
                  )}
                </button>
                <div className="space-y-1">
                  <div className="font-semibold text-xs sm:text-sm flex items-center gap-2">
                    <span>3. Adım: "2. BÖLÜM – ÇİFT SAYFALAR" PDF Dosyasını Yazdırın</span>
                    {checkedSteps[3] && (
                      <span className="text-[10px] text-emerald-400 font-mono font-medium">Tamamlandı</span>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed">
                    İndirdiğiniz <strong>ÇİFT SAYFALAR</strong> PDF dosyasını yazdırın. Yazıcı arka yüzlere 22, 20... 2 şeklinde basacak ve 1. sayfanın arkasına tam olarak 2. sayfa gelecektir!
                  </p>
                </div>
              </div>
            </div>

            {/* Step 4 */}
            <div
              onClick={() => toggleStep(4)}
              className={`p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                checkedSteps[4]
                  ? 'bg-slate-800/40 border-emerald-500/30 text-slate-400'
                  : 'bg-slate-850 border-slate-750 hover:border-slate-600 text-slate-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <button type="button" className="mt-0.5 text-emerald-400 shrink-0">
                  {checkedSteps[4] ? (
                    <CheckSquare className="w-5 h-5" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-500" />
                  )}
                </button>
                <div className="space-y-1">
                  <div className="font-semibold text-xs sm:text-sm flex items-center gap-2">
                    <span>4. Adım: Çift Taraflı Baskınız Kusursuz Hazır</span>
                    {checkedSteps[4] && (
                      <span className="text-[10px] text-emerald-400 font-mono font-medium">Tamamlandı</span>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed">
                    Yazıcıdan çıkan kağıtları alın. Sayfalarınız hem doğru sırada (1, 2, 3...) hem de tam arkalı önlü hizalanmış durumdadır.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-4 border-t border-slate-800 bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold transition-colors shadow-xs"
          >
            Anladım, Kapat
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : null;
};

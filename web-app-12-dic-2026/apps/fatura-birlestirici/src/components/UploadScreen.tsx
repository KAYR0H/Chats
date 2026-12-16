import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  FileText,
  FileUp,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface UploadScreenProps {
  isLoading: boolean;
  error: string | null;
  onFilesSelected: (files: File[]) => void;
  onLoadSampleAmazon: () => void;
}

export function UploadScreen({
  isLoading,
  error,
  onFilesSelected,
  onLoadSampleAmazon,
}: UploadScreenProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      onFilesSelected(dropped);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 0) {
      onFilesSelected(selected);
    }
    e.target.value = '';
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 relative z-10">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#F1F5FB] sm:text-4xl [text-wrap:balance]">
          Çok Sayfalı Faturaları Tek A4 Sayfaya Sığdırın
        </h1>
        <p className="mt-3.5 text-base leading-relaxed text-slate-400">
          Amazon ve e-Arşiv faturalarında ikinci sayfaya taşan ödeme tarihi, iade ve
          imza bölümlerini orijinal yazı tipi, tablo ve QR kod kalitesini bozmadan
          ilk sayfadaki uygun alana otomatik birleştirin.
        </p>
      </div>

      <div className="mx-auto mt-8 max-w-3xl">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center backdrop-blur-xl transition-all ${
            isDragging
              ? 'border-blue-400 bg-blue-500/15 shadow-[0_0_40px_rgba(59,130,246,0.2)]'
              : 'border-white/[0.14] bg-[#0F1624]/70 hover:border-white/[0.28]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,application/pdf,image/png,image/jpeg,image/jpg"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/15 border border-blue-400/30 text-blue-300 shadow-[0_0_24px_rgba(59,130,246,0.2)]">
            <FileUp className="h-7 w-7" />
          </div>

          <h2 className="mt-4 font-display text-lg font-semibold text-white">
            Fatura PDF veya Görsel Dosyasını Buraya Bırakın
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            Çok sayfalı PDF, JPG ve PNG dosyaları desteklenir · Tüm işlemler tarayıcıda yapılır
          </p>

          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_22px_rgba(37,99,235,0.38)]"
            >
              <FileText className="h-4 w-4" />
              <span>{isLoading ? 'Fatura Analiz Ediliyor...' : 'Dosya Seç'}</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={onLoadSampleAmazon}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/[0.1] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-blue-400" />
              <span>Örnek e-Arşiv Faturasını Yükle</span>
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-xl border border-red-400/35 bg-red-500/15 backdrop-blur-md px-4 py-3 text-sm text-red-200"
          >
            <AlertCircle className="h-5 w-5 shrink-0 text-red-300 mt-0.5" />
            <div>
              <p className="font-medium text-white">Dosya Yüklenemedi</p>
              <p className="mt-0.5 text-red-200/90">{error}</p>
            </div>
          </div>
        )}
      </div>

      <div className="mx-auto mt-10 max-w-4xl grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0F1624]/65 backdrop-blur-xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/15 border border-blue-400/25 text-blue-300 shrink-0">
              <Layers className="h-4 w-4" />
            </span>
            <span>Akıllı Boşluk Yerleşimi</span>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
            İlk sayfadaki kullanılmayan boşlukları tespit eder, ikinci sayfaya taşan
            bölümleri yazıları küçültmeden veya kesmeden yerleştirir.
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0F1624]/65 backdrop-blur-xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 shrink-0">
              <FileText className="h-4 w-4" />
            </span>
            <span>Orijinal Vektör Kalitesi</span>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
            Fatura yeniden yazılmaz. QR kodlar, logolar, barkodlar, kaşe ve tablo
            çizgileri orijinal PDF vektör kalitesinde korunur.
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#0F1624]/65 backdrop-blur-xl p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 shrink-0">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <span>Tarayıcı İçi Gizlilik</span>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
            Faturalarınız varsayılan olarak cihazınızdan çıkmaz. Tüm PDF birleştirme ve
            dışa aktarma işlemleri tarayıcınızda çalışır.
          </p>
        </div>
      </div>
    </main>
  );
}

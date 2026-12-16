import { Check, Copy, Database, HardDrive, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ALLOWED_EXTENSIONS, BLOCKED_EXTENSIONS } from '../types/chat';
import type { ChatProvider } from '../services/chatProvider';
import { getFirebaseEnvStatus } from '../services/providers/firebaseProvider';

interface InfrastructureModalProps {
  isOpen: boolean;
  onClose: () => void;
  provider: ChatProvider;
  maxFileSizeMb: number;
  retentionDays: number;
}

const FIREBASE_ENV_TEMPLATE = `VITE_FIREBASE_API_KEY="AIza..."
VITE_FIREBASE_AUTH_DOMAIN="proje-id.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="proje-id"
VITE_FIREBASE_STORAGE_BUCKET="proje-id.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="1234567890"
VITE_FIREBASE_APP_ID="1:1234567890:web:abcdef"`;

export function InfrastructureModal({
  isOpen,
  onClose,
  provider,
  maxFileSizeMb,
  retentionDays,
}: InfrastructureModalProps) {
  const [copiedEnv, setCopiedEnv] = useState(false);
  const firebaseStatus = getFirebaseEnvStatus();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(FIREBASE_ENV_TEMPLATE);
      setCopiedEnv(true);
      window.setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="infra-modal-title"
        className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-3xl glass-panel border border-[var(--border-strong)] shadow-2xl overflow-hidden text-[var(--text-primary)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[var(--accent)]" />
            <h2
              id="infra-modal-title"
              className="font-[family-name:var(--font-display)] text-base font-semibold"
            >
              Veritabanı ve Dosya Depolama Altyapısı
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto custom-scrollbar space-y-5 text-sm">
          {/* Active Provider */}
          <section className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--text-muted)]">Aktif Çalışma Modu</span>
              <span className="text-xs font-medium text-[var(--accent)]">Çalışıyor</span>
            </div>
            <p className="text-base font-semibold">{provider.label}</p>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{provider.storageDescription}</p>
            {provider.kind === 'server' && (
              <p className="text-[11px] leading-relaxed text-amber-600 dark:text-amber-300/90 pt-1">
                Not: Sunucu diskindeki <code className="font-mono">data/uploads/</code> ve{' '}
                <code className="font-mono">data/chat-db.json</code> dosyaları sunucu çalıştığı sürece korunur; ancak
                konteyner yeniden başlatıldığında veya yeni sürüm dağıtıldığında sıfırlanabilir. Uzun vadeli bulut
                kalıcılığı için aşağıdan Firebase bağlantısını ekleyebilirsiniz.
              </p>
            )}
          </section>

          {/* Security & Limits */}
          <section className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
              <span>Dosya Yükleme Kuralları ve Güvenlik</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[var(--text-muted)] mb-1">Maksimum Dosya Boyutu</p>
                <p className="font-mono tabular-nums font-medium">
                  {maxFileSizeMb >= 1024 ? `${(maxFileSizeMb / 1024).toFixed(1)} GB` : `${maxFileSizeMb} MB`}{' '}
                  <span className="text-[var(--text-muted)] font-sans">(parçalı yükleme aktif)</span>
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)] mb-1">Otomatik Saklama Süresi</p>
                <p className="font-mono tabular-nums font-medium">
                  {retentionDays} gün <span className="text-[var(--text-muted)] font-sans">(süresi dolanlar otomatik silinir)</span>
                </p>
              </div>
            </div>
            <div className="text-xs">
              <p className="text-[var(--text-muted)] mb-1">Desteklenen Dosya Türleri</p>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                {BLOCKED_EXTENSIONS.length === 0 && ALLOWED_EXTENSIONS.length === 0
                  ? 'Tüm dosya uzantıları desteklenir (.dwg, .dxf, .psd, .ai, .stl, .pdf, .zip, .rar, .apk, görsel, video, ses ve diğer tüm formatlar). Yüklenen dosyalar güvenli indirme başlığıyla servis edilir.'
                  : ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(', ')}
              </p>
            </div>
          </section>

          {/* Modular Firebase Instructions */}
          <section className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <HardDrive className="w-4 h-4 text-[var(--accent)]" />
                <span>Firebase Firestore & Storage Bağlantısı (Modüler)</span>
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                {firebaseStatus.configured ? 'Bağlı' : 'Yapılandırılmadı'}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Uygulama modüler bir sağlayıcı katmanı (<code className="font-mono">src/services/chatProvider.ts</code>)
              kullanır. Şu anda harici Firebase ortam değişkenleri tanımlı olmadığı için dahili Express + WebSocket + Kalıcı Disk
              altyapısı otomatik olarak aktiftir. Firebase Firestore ve Firebase Storage kullanmak isterseniz aşağıdaki ortam
              değişkenlerini <code className="font-mono">.env</code> dosyanıza eklemeniz yeterlidir:
            </p>

            {!firebaseStatus.configured && firebaseStatus.missingVars.length > 0 && (
              <div className="text-xs text-amber-600 dark:text-amber-300/90">
                Eksik değişkenler: <span className="font-mono">{firebaseStatus.missingVars.join(', ')}</span>
              </div>
            )}

            <div className="relative rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3">
              <button
                type="button"
                onClick={handleCopyEnv}
                className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated-hover)] text-xs flex items-center gap-1.5"
              >
                {copiedEnv ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Kopyalandı</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Kopyala</span>
                  </>
                )}
              </button>
              <pre className="text-[11.5px] font-mono text-[var(--text-secondary)] overflow-x-auto pr-20 leading-relaxed">
                {FIREBASE_ENV_TEMPLATE}
              </pre>
            </div>

            <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
              Firebase projenizde <code className="font-mono">public_messages</code> ve{' '}
              <code className="font-mono">public_presence</code> Firestore koleksiyonları ile{' '}
              <code className="font-mono">public_uploads/</code> Storage yolu için herkese açık okuma/yazma ve
              boyut limiti kurallarını etkinleştirdikten sonra uygulamayı yeniden başlatın.
            </p>
          </section>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold transition-colors"
          >
            Tamam
          </button>
        </div>
      </div>
    </div>
  );
}

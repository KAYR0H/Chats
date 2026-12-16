import { Check, CheckCheck, Info, X } from 'lucide-react';
import { useEffect } from 'react';
import type { ChatMessage } from '../types/chat';
import { formatDayLabelTR, formatTimeTR } from '../utils/identity';

interface MessageInfoModalProps {
  message: ChatMessage | null;
  onClose: () => void;
}

export function MessageInfoModal({ message, onClose }: MessageInfoModalProps) {
  useEffect(() => {
    if (!message) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [message, onClose]);

  if (!message) return null;

  const seenCount = message.seenBy?.length ?? 0;
  const deliveredCount = message.deliveredTo?.length ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mesaj Bilgisi"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl glass-panel border border-[var(--border-strong)] shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-[family-name:var(--font-display)] text-sm font-semibold text-[var(--text-primary)]">
              Mesaj Bilgisi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
            <p className="font-semibold text-[var(--text-primary)] mb-1">
              {message.senderName}
            </p>
            <p className="text-[var(--text-secondary)] line-clamp-3">
              {message.text ||
                (message.attachment ? `📎 ${message.attachment.fileName}` : 'Mesaj')}
            </p>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)] flex items-center gap-2">
                <Check className="w-3.5 h-3.5" />
                Gönderildi
              </span>
              <span className="font-mono text-[var(--text-primary)]">
                {formatDayLabelTR(message.createdAt)}, {formatTimeTR(message.createdAt)}
              </span>
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)] flex items-center gap-2">
                <CheckCheck className="w-3.5 h-3.5" />
                İletildi
              </span>
              <span className="font-mono text-[var(--text-primary)]">
                {deliveredCount > 0 ? `${deliveredCount} katılımcı` : 'Henüz yok'}
              </span>
            </div>

            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-[var(--text-muted)] flex items-center gap-2">
                <CheckCheck className="w-3.5 h-3.5 text-[var(--seen-tick)]" />
                Görüldü
              </span>
              <span className="font-mono text-[var(--text-primary)]">
                {seenCount > 0 ? `${seenCount} katılımcı` : 'Henüz yok'}
              </span>
            </div>

            {message.editedAt && (
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[var(--text-muted)]">Düzenlenme</span>
                <span className="font-mono text-[var(--text-primary)]">
                  {formatDayLabelTR(message.editedAt)}, {formatTimeTR(message.editedAt)}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

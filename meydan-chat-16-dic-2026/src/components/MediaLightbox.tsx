import { ChevronLeft, ChevronRight, Download, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatFileSize } from '../types/chat';
import type { ChatMessage } from '../types/chat';
import { formatTimeTR } from '../utils/identity';

interface MediaLightboxProps {
  message: ChatMessage | null;
  mediaMessages?: ChatMessage[];
  onSelectMessage?: (message: ChatMessage) => void;
  onClose: () => void;
}

export function MediaLightbox({
  message,
  mediaMessages = [],
  onSelectMessage,
  onClose,
}: MediaLightboxProps) {
  const [zoomed, setZoomed] = useState(false);

  const currentIndex = message
    ? mediaMessages.findIndex((item) => item.id === message.id)
    : -1;
  const hasGallery = mediaMessages.length > 1 && currentIndex !== -1 && Boolean(onSelectMessage);
  const prevItem = hasGallery && currentIndex > 0 ? mediaMessages[currentIndex - 1] : null;
  const nextItem =
    hasGallery && currentIndex < mediaMessages.length - 1
      ? mediaMessages[currentIndex + 1]
      : null;

  useEffect(() => {
    setZoomed(false);
  }, [message?.id]);

  useEffect(() => {
    if (!message) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && prevItem && onSelectMessage) {
        e.preventDefault();
        onSelectMessage(prevItem);
      } else if (e.key === 'ArrowRight' && nextItem && onSelectMessage) {
        e.preventDefault();
        onSelectMessage(nextItem);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [message, prevItem, nextItem, onSelectMessage, onClose]);

  if (!message || !message.attachment || !message.attachment.previewUrl) {
    return null;
  }

  const file = message.attachment;
  const isVideo = file.kind === 'video';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${file.fileName} önizleme penceresi`}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg sm:max-w-2xl max-h-[86dvh] rounded-3xl glass-panel border border-[var(--border-strong)] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Compact Popup Header */}
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {file.fileName}
              </p>
              {hasGallery && (
                <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                  {currentIndex + 1} / {mediaMessages.length}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums truncate">
              {message.senderName} · {formatTimeTR(message.createdAt)} · {formatFileSize(file.fileSize)}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isVideo && (
              <button
                type="button"
                onClick={() => setZoomed((prev) => !prev)}
                aria-label={zoomed ? 'Uzaklaştır' : 'Yakınlaştır'}
                title={zoomed ? 'Normal boyut' : 'Yakınlaştır'}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
              </button>
            )}
            <a
              href={file.downloadUrl}
              download={file.fileName}
              className="min-h-[38px] px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              İndir
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Önizlemeyi kapat"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Centered Image/Video Viewport with Gallery Arrows */}
        <div className="relative flex-1 min-h-[220px] max-h-[64dvh] p-3 sm:p-4 bg-[var(--bg-canvas)]/75 flex items-center justify-center overflow-auto custom-scrollbar">
          {prevItem && onSelectMessage && (
            <button
              type="button"
              onClick={() => onSelectMessage(prevItem)}
              aria-label="Önceki medya"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-transform active:scale-95"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          {isVideo ? (
            <video
              key={file.previewUrl}
              src={file.previewUrl}
              controls
              autoPlay
              playsInline
              className="w-full max-h-[56dvh] rounded-xl bg-black shadow-md"
            />
          ) : (
            <img
              src={file.previewUrl}
              alt={file.fileName}
              referrerPolicy="no-referrer"
              onClick={() => setZoomed((prev) => !prev)}
              className={`rounded-xl shadow-md transition-all duration-200 cursor-zoom-in ${
                zoomed
                  ? 'max-w-none w-auto h-auto scale-125 origin-center cursor-zoom-out'
                  : 'max-w-full max-h-[56dvh] object-contain'
              }`}
            />
          )}

          {nextItem && onSelectMessage && (
            <button
              type="button"
              onClick={() => onSelectMessage(nextItem)}
              aria-label="Sonraki medya"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-transform active:scale-95"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>

        {message.text && (
          <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/80 text-xs text-[var(--text-secondary)] line-clamp-2 shrink-0">
            {message.text}
          </div>
        )}
      </div>
    </div>
  );
}

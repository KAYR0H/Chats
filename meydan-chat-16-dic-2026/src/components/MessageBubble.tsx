import {
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  Download,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Film,
  Forward,
  ImageOff,
  Link2,
  Loader2,
  Maximize2,
  Music,
  Pause,
  Pencil,
  Pin,
  Play,
  Plus,
  Reply,
  Smartphone,
  Star,
  Trash2,
} from 'lucide-react';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MAX_MESSAGE_LENGTH, formatFileSize, isSafeHttpUrl } from '../types/chat';
import type { ChatMessage, FileAttachment, LinkPreview } from '../types/chat';
import { downloadMediaViaProxy } from '../utils/download';
import { formatTimeTR, getSenderColor, splitTextWithLinks } from '../utils/identity';

interface MessageBubbleProps {
  message: ChatMessage;
  clientId: string;
  isOwn: boolean;
  isSelected: boolean;
  isTelegramMenuOpen: boolean;
  hasAnySelection: boolean;
  isEditingExternal: boolean;
  showSenderHeader: boolean;
  isPinned: boolean;
  isStarred: boolean;
  isNearTop: boolean;
  searchQuery: string;
  isSearchHighlighted: boolean;
  onSelectMessage: (message: ChatMessage) => void;
  onClearSelection: () => void;
  onOpenTelegramMenu: (message: ChatMessage) => void;
  onToggleTelegramMenu: (message: ChatMessage) => void;
  onCloseTelegramMenu: () => void;
  onCancelExternalEdit: () => void;
  onPreviewImage: (message: ChatMessage) => void;
  onReply: (message: ChatMessage) => void;
  onForward: (message: ChatMessage) => void;
  onToggleStar: (messageId: string) => void;
  onTogglePin: (message: ChatMessage) => void;
  onOpenInfo: (message: ChatMessage) => void;
  onStartEdit: (message: ChatMessage) => void;
  onReact: (messageId: string, emoji: string) => Promise<void>;
  onJumpToMessage: (messageId: string) => void;
  onEditMessage: (messageId: string, nextText: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
}

const PRIMARY_REACTIONS = ['❤️', '👍', '😂', '🔥', '😮', '👏'];
const EXTRA_REACTIONS = ['🙏', '😢', '👎', '🥰', '💯', '🎉', '🤩', '🤔', '🫶', '🫡', '🥳', '✅'];

function getDocumentIcon(extension: string) {
  const ext = extension.toLowerCase();
  if (ext === 'zip' || ext === 'rar' || ext === '7z' || ext === 'tar' || ext === 'gz') {
    return FileArchive;
  }
  if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') {
    return FileSpreadsheet;
  }
  if (ext === 'apk' || ext === 'xapk' || ext === 'apkm' || ext === 'ipa') {
    return Smartphone;
  }
  if (ext === 'mp4' || ext === 'webm' || ext === 'mov' || ext === 'mkv' || ext === 'avi') {
    return Film;
  }
  if (ext === 'mp3' || ext === 'wav' || ext === 'ogg' || ext === 'm4a' || ext === 'flac') {
    return Music;
  }
  return FileText;
}

function highlightText(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="bg-amber-400/40 text-inherit rounded-xs px-0.5">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function AudioPlayerCard({
  attachment,
  isOwn,
}: {
  attachment: FileAttachment;
  isOwn: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio) {
        audio.pause();
      }
    };
  }, []);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.playbackRate = rate;
      void audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  };

  const cycleRate = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextRate: 1 | 1.5 | 2 = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const next = Number(e.target.value);
    if (audioRef.current && Number.isFinite(next)) {
      audioRef.current.currentTime = next;
      setCurrentTime(next);
    }
  };

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className="mb-1.5 rounded-2xl bg-black/10 dark:bg-black/25 backdrop-blur-sm border border-[var(--border-subtle)] p-2.5 space-y-2 min-w-[235px] sm:min-w-[265px]"
    >
      <audio
        ref={audioRef}
        src={attachment.previewUrl || undefined}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
      />

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? 'Sesi duraklat' : 'Sesi oynat'}
          className="w-10 h-10 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] flex items-center justify-center shrink-0 shadow-xs transition-transform active:scale-95"
        >
          {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          <input
            type="range"
            min={0}
            max={safeDuration || 100}
            step={0.1}
            value={safeDuration ? Math.min(currentTime, safeDuration) : 0}
            disabled={!safeDuration}
            onChange={handleSeek}
            aria-label="Ses konumu"
            className="w-full h-1.5 accent-[var(--accent)] cursor-pointer disabled:opacity-50"
          />
          <div
            className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${
              isOwn ? 'text-[var(--bubble-out-meta)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <span>{formatAudioTime(currentTime)}</span>
            <span>{safeDuration ? formatAudioTime(safeDuration) : formatFileSize(attachment.fileSize)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={cycleRate}
          aria-label="Oynatma hızı"
          className="min-h-[28px] px-2 rounded-lg bg-black/15 dark:bg-white/10 text-[11px] font-mono font-semibold hover:bg-black/25 transition-colors shrink-0"
        >
          {rate}x
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
        <span className="truncate opacity-80 flex items-center gap-1 min-w-0">
          <Music className="w-3 h-3 text-[var(--accent)] shrink-0" />
          <span className="truncate">{attachment.fileName}</span>
        </span>
        <a
          href={attachment.downloadUrl}
          download={attachment.fileName}
          onClick={(e) => e.stopPropagation()}
          className="text-[var(--accent)] font-semibold flex items-center gap-1 shrink-0 hover:underline"
        >
          <Download className="w-3 h-3" />
          İndir
        </a>
      </div>
    </div>
  );
}

function AttachmentCard({
  attachment,
  isOwn,
  isInteractiveBlocked,
  onPreviewImage,
}: {
  attachment: FileAttachment;
  isOwn: boolean;
  isInteractiveBlocked: boolean;
  onPreviewImage: () => void;
}) {
  const [imageError, setImageError] = useState(false);

  if (attachment.kind === 'image' && attachment.previewUrl && !imageError) {
    return (
      <div className="mb-1.5 overflow-hidden rounded-xl bg-black/10 dark:bg-black/25 border border-[var(--border-subtle)]">
        <div className="relative group/img">
          <img
            src={attachment.previewUrl}
            alt={attachment.fileName}
            referrerPolicy="no-referrer"
            loading="lazy"
            draggable={false}
            onError={() => setImageError(true)}
            onClick={(e) => {
              if (isInteractiveBlocked) return;
              e.stopPropagation();
              onPreviewImage();
            }}
            className="w-full max-h-72 object-cover cursor-pointer transition-transform duration-200 group-hover/img:scale-[1.01] select-none"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPreviewImage();
            }}
            aria-label="Görseli büyüt"
            className="absolute top-2 right-2 p-2 rounded-lg bg-black/60 text-white opacity-0 group-hover/img:opacity-100 focus:opacity-100 transition-opacity"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
        <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="truncate opacity-90">{attachment.fileName}</span>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`font-mono tabular-nums ${
                isOwn ? 'text-[var(--bubble-out-meta)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {formatFileSize(attachment.fileSize)}
            </span>
            <a
              href={attachment.downloadUrl}
              download={attachment.fileName}
              onClick={(e) => e.stopPropagation()}
              className="text-[var(--accent)] font-semibold flex items-center gap-1 whitespace-nowrap hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              İndir
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (attachment.kind === 'image' && imageError) {
    return (
      <div className="mb-1.5 rounded-xl bg-black/10 dark:bg-black/25 border border-[var(--border-subtle)] p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <ImageOff className="w-5 h-5 text-[var(--text-muted)] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium truncate">{attachment.fileName}</p>
            <p className="text-[11px] opacity-70">Önizleme yüklenemedi</p>
          </div>
        </div>
        <a
          href={attachment.downloadUrl}
          download={attachment.fileName}
          onClick={(e) => e.stopPropagation()}
          className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold shrink-0"
        >
          İndir
        </a>
      </div>
    );
  }

  if (attachment.kind === 'video' && attachment.previewUrl) {
    return (
      <div className="mb-1.5 overflow-hidden rounded-xl bg-black/20 border border-[var(--border-subtle)]">
        <div className="relative group/vid">
          <video
            src={attachment.previewUrl}
            controls
            playsInline
            preload="metadata"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-72 bg-black"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPreviewImage();
            }}
            aria-label="Videoyu pencerede aç"
            className="absolute top-2 right-2 p-2 rounded-lg bg-black/60 text-white opacity-0 group-hover/vid:opacity-100 focus:opacity-100 transition-opacity"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
        <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="truncate opacity-90">{attachment.fileName}</span>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`font-mono tabular-nums ${
                isOwn ? 'text-[var(--bubble-out-meta)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {formatFileSize(attachment.fileSize)}
            </span>
            <a
              href={attachment.downloadUrl}
              download={attachment.fileName}
              onClick={(e) => e.stopPropagation()}
              className="text-[var(--accent)] font-semibold flex items-center gap-1 whitespace-nowrap hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              İndir
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (attachment.kind === 'audio' && attachment.previewUrl) {
    return <AudioPlayerCard attachment={attachment} isOwn={isOwn} />;
  }

  const DocIcon = getDocumentIcon(attachment.extension);
  return (
    <div className="mb-1.5 rounded-xl p-3 border bg-black/[0.06] dark:bg-black/20 border-[var(--border-subtle)] flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 flex flex-col items-center justify-center text-[var(--accent)] shrink-0">
          <DocIcon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium truncate" title={attachment.fileName}>
            {attachment.fileName}
          </p>
          <p
            className={`text-xs font-mono tabular-nums truncate ${
              isOwn ? 'text-[var(--bubble-out-meta)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {attachment.extension.toUpperCase()} · {formatFileSize(attachment.fileSize)}
          </p>
        </div>
      </div>

      <a
        href={attachment.downloadUrl}
        download={attachment.fileName}
        onClick={(e) => e.stopPropagation()}
        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        İndir
      </a>
    </div>
  );
}

function LinkPreviewCard({
  preview,
  isOwn,
  isInteractiveBlocked,
}: {
  preview: LinkPreview;
  isOwn: boolean;
  isInteractiveBlocked: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const [iconError, setIconError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (!isSafeHttpUrl(preview.url)) return null;

  const hasImage = Boolean(preview.imageUrl && isSafeHttpUrl(preview.imageUrl) && !imgError);
  const hasFavicon = Boolean(preview.faviconUrl && isSafeHttpUrl(preview.faviconUrl) && !iconError);
  const hasDirectMedia = Boolean(preview.mediaUrl && isSafeHttpUrl(preview.mediaUrl));
  const downloadLabel =
    preview.mediaType === 'video' || preview.mediaMimeType?.startsWith('video/')
      ? 'Videoyu İndir'
      : preview.mediaType === 'image'
        ? 'Görseli İndir'
        : 'Dosyayı İndir';

  const handleProxyDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isInteractiveBlocked || downloading || !preview.mediaUrl) return;
    setDownloadError(null);
    setDownloading(true);
    try {
      await downloadMediaViaProxy(preview.mediaUrl, preview.title || 'medya');
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Medya indirilemedi.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mb-1.5 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black/12 dark:bg-black/25 backdrop-blur-sm text-left no-touch-callout">
      <a
        data-preview-card="true"
        href={preview.url}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        onClick={(e) => {
          if (isInteractiveBlocked) {
            e.preventDefault();
            return;
          }
          e.stopPropagation();
        }}
        className="block hover:bg-black/10 transition-colors"
      >
        {hasImage && (
          <div className="relative w-full bg-black/25 overflow-hidden">
            <img
              src={preview.imageUrl!}
              alt={preview.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              draggable={false}
              onError={() => setImgError(true)}
              className="w-full max-h-60 object-cover select-none"
            />
            {preview.mediaType === 'video' && (
              <>
                <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span className="w-11 h-11 rounded-full bg-black/60 backdrop-blur-xs text-white flex items-center justify-center shadow-lg border border-white/20">
                    <Play className="w-5 h-5 fill-white ml-0.5" />
                  </span>
                </span>
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold tracking-wide flex items-center gap-1">
                  <Film className="w-3 h-3" />
                  Video
                </span>
              </>
            )}
            {preview.mediaType === 'image' && (
              <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold tracking-wide">
                Görsel
              </span>
            )}
          </div>
        )}

        <div className="px-3 pt-2.5 pb-1.5 space-y-1">
          <p className="text-[13.5px] font-semibold leading-snug line-clamp-2 text-inherit">
            {preview.title}
          </p>

          {preview.description && (
            <p
              className={`text-xs leading-relaxed line-clamp-3 ${
                isOwn ? 'text-[var(--bubble-out-text)]/85' : 'text-[var(--text-secondary)]'
              }`}
            >
              {preview.description}
            </p>
          )}
        </div>
      </a>

      <div
        className={`px-3 pb-2.5 pt-1 flex items-center justify-between gap-2 text-[11.5px] ${
          isOwn ? 'text-[var(--bubble-out-meta)]' : 'text-[var(--text-muted)]'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          {hasFavicon ? (
            <img
              src={preview.faviconUrl!}
              alt=""
              referrerPolicy="no-referrer"
              loading="lazy"
              draggable={false}
              onError={() => setIconError(true)}
              className="w-3.5 h-3.5 rounded-xs object-contain shrink-0"
            />
          ) : (
            <Link2 className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="truncate">{preview.domain}</span>
        </span>

        {hasDirectMedia && (
          <button
            type="button"
            disabled={downloading}
            onClick={(e) => void handleProxyDownload(e)}
            className="text-[var(--accent)] font-semibold flex items-center gap-1 whitespace-nowrap hover:underline disabled:opacity-60 shrink-0"
          >
            {downloading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Download className="w-3 h-3" />
            )}
            {downloading ? 'İndiriliyor...' : downloadLabel}
          </button>
        )}
      </div>
      {downloadError && (
        <p className="px-3 pb-2 text-[11px] text-rose-400 leading-snug">{downloadError}</p>
      )}
    </div>
  );
}

export const MessageBubble = memo(function MessageBubble({
  message,
  clientId,
  isOwn,
  isSelected,
  isTelegramMenuOpen,
  hasAnySelection,
  isEditingExternal,
  showSenderHeader,
  isPinned,
  isStarred,
  isNearTop,
  searchQuery,
  isSearchHighlighted,
  onSelectMessage: _onSelectMessage,
  onClearSelection,
  onOpenTelegramMenu,
  onToggleTelegramMenu,
  onCloseTelegramMenu,
  onCancelExternalEdit,
  onPreviewImage,
  onReply,
  onForward,
  onToggleStar: _onToggleStar,
  onTogglePin,
  onOpenInfo: _onOpenInfo,
  onStartEdit,
  onReact,
  onJumpToMessage,
  onEditMessage,
  onDeleteMessage,
}: MessageBubbleProps) {
  const [editDraft, setEditDraft] = useState(message.text);
  const [savingEdit, setSavingEdit] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showMoreEmojis, setShowMoreEmojis] = useState(false);
  const [confirmMenuDelete, setConfirmMenuDelete] = useState(false);
  const [deletingMenu, setDeletingMenu] = useState(false);
  const [copiedTick, setCopiedTick] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });

  const rowRef = useRef<HTMLDivElement | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const pressTimerRef = useRef<number | null>(null);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const lastLongPressAtRef = useRef(0);
  const lastTouchTimeRef = useRef(0);
  const openedAtRef = useRef(0);
  const movedTooFarRef = useRef(false);

  const reactionBarVisible = (isSelected || isTelegramMenuOpen) && !isEditingExternal;

  useEffect(() => {
    if (isTelegramMenuOpen) {
      openedAtRef.current = Date.now();
    }
  }, [isTelegramMenuOpen]);

  useEffect(() => {
    if (isEditingExternal) {
      setEditDraft(message.text);
      setActionError(null);
    }
  }, [isEditingExternal, message.text]);

  useEffect(() => {
    if (!reactionBarVisible) {
      setShowMoreEmojis(false);
      setConfirmMenuDelete(false);
      setCopiedTick(false);
      setMenuPos((prev) => (prev.ready ? { top: 0, left: 0, ready: false } : prev));
    }
  }, [reactionBarVisible]);

  useLayoutEffect(() => {
    if (!isTelegramMenuOpen || isEditingExternal) return;

    const updatePosition = () => {
      const targetEl = articleRef.current || rowRef.current;
      const popupEl = popupRef.current;
      if (!targetEl || !popupEl) return;

      const rect = targetEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const menuW = popupEl.offsetWidth || 292;
      const menuH = popupEl.offsetHeight || 260;

      const headerSafeTop = 68;
      const composerSafeBottom = 78;
      const centerY = rect.top + rect.height / 2;

      // Center over tall messages; for compact messages keep emoji bar across the message middle/top
      const idealTop =
        rect.height > menuH * 0.72
          ? centerY - menuH / 2
          : Math.max(rect.top - 10, centerY - 26);

      const maxTop = Math.max(headerSafeTop, vh - composerSafeBottom - menuH);
      const clampedTop = Math.round(Math.min(Math.max(idealTop, headerSafeTop), maxTop));

      const preferredLeft = isOwn ? rect.right - menuW : rect.left;
      const maxLeft = Math.max(12, vw - menuW - 12);
      const clampedLeft = Math.round(Math.min(Math.max(preferredLeft, 12), maxLeft));

      setMenuPos({ top: clampedTop, left: clampedLeft, ready: true });
    };

    updatePosition();
    const rafId = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isTelegramMenuOpen, isEditingExternal, isOwn, showMoreEmojis, confirmMenuDelete]);

  useEffect(() => {
    if (!isTelegramMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseTelegramMenu();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isTelegramMenuOpen, onCloseTelegramMenu]);

  useEffect(() => {
    return () => {
      if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
    };
  }, []);

  const clearLongPress = () => {
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    startPointRef.current = null;
  };

  const beginLongPress = (clientX: number, clientY: number, target: HTMLElement) => {
    if (isEditingExternal) return;
    if (target.closest('button, input, textarea, video, audio, a:not([data-preview-card])')) {
      return;
    }

    clearLongPress();
    longPressTriggeredRef.current = false;
    movedTooFarRef.current = false;
    startPointRef.current = { x: clientX, y: clientY };

    window.getSelection()?.removeAllRanges();

    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      longPressTriggeredRef.current = true;
      lastLongPressAtRef.current = Date.now();
      window.getSelection()?.removeAllRanges();
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(18);
      }
      openedAtRef.current = Date.now();
      onOpenTelegramMenu(message);
    }, 360);
  };

  const trackMove = (clientX: number, clientY: number) => {
    if (!startPointRef.current) return;
    const dx = Math.abs(clientX - startPointRef.current.x);
    const dy = Math.abs(clientY - startPointRef.current.y);
    if (dx > 18 || dy > 18) {
      movedTooFarRef.current = true;
      clearLongPress();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchTimeRef.current = Date.now();
    if (e.touches.length !== 1) {
      clearLongPress();
      return;
    }
    const touch = e.touches[0];
    beginLongPress(touch.clientX, touch.clientY, e.target as HTMLElement);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    trackMove(touch.clientX, touch.clientY);
  };

  const handleTouchEnd = () => {
    lastTouchTimeRef.current = Date.now();
    if (longPressTriggeredRef.current) {
      lastLongPressAtRef.current = Date.now();
    }
    clearLongPress();
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (Date.now() - lastTouchTimeRef.current < 1000) return;
    beginLongPress(e.clientX, e.clientY, e.target as HTMLElement);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - lastTouchTimeRef.current < 1000) return;
    trackMove(e.clientX, e.clientY);
  };

  const handleBubbleClick = (e: React.MouseEvent<HTMLElement>) => {
    if (isEditingExternal) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea, video, audio')) {
      return;
    }
    e.stopPropagation();

    if (longPressTriggeredRef.current || Date.now() - lastLongPressAtRef.current < 500) {
      longPressTriggeredRef.current = false;
      return;
    }
    if (movedTooFarRef.current) {
      movedTooFarRef.current = false;
      return;
    }

    if (hasAnySelection) {
      onClearSelection();
      onOpenTelegramMenu(message);
      return;
    }

    // Single tap opens the Telegram-style emoji reaction bar + vertical action menu
    openedAtRef.current = Date.now();
    onToggleTelegramMenu(message);
  };

  const handleCopyText = async () => {
    if (!message.text) return;
    try {
      await navigator.clipboard.writeText(message.text);
      setCopiedTick(true);
      window.setTimeout(() => {
        onCloseTelegramMenu();
      }, 450);
    } catch {
      onCloseTelegramMenu();
    }
  };

  const handleDeleteFromMenu = async () => {
    if (!confirmMenuDelete) {
      setConfirmMenuDelete(true);
      return;
    }
    setDeletingMenu(true);
    try {
      await onDeleteMessage(message.id);
      onCloseTelegramMenu();
    } catch {
      setDeletingMenu(false);
      setConfirmMenuDelete(false);
    }
  };

  const handleSaveEdit = async () => {
    const trimmed = editDraft.trim();
    if (!trimmed && !message.attachment) {
      setActionError('Mesaj metni boş bırakılamaz.');
      return;
    }
    if (trimmed === message.text.trim()) {
      onCancelExternalEdit();
      setActionError(null);
      return;
    }
    setSavingEdit(true);
    setActionError(null);
    try {
      await onEditMessage(message.id, trimmed);
      onCancelExternalEdit();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Mesaj düzenlenemedi.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleReactClick = async (emoji: string) => {
    setShowMoreEmojis(false);
    if (isTelegramMenuOpen) {
      onCloseTelegramMenu();
    }
    try {
      await onReact(message.id, emoji);
    } catch {
      // Ignore transient reaction error
    }
  };

  const segments = message.text ? splitTextWithLinks(message.text) : [];
  const seenCount = message.seenBy?.length ?? 0;
  const deliveredCount = message.deliveredTo?.length ?? 0;

  const receiptLabel =
    seenCount > 0
      ? `Görüldü (${seenCount} kişi)`
      : deliveredCount > 0
        ? 'İletildi'
        : 'Gönderildi';

  const reactionEntries = Object.entries(message.reactions || {}).filter(
    ([, users]) => Array.isArray(users) && users.length > 0
  );

  const canPin = message.senderId !== 'system-guide';

  const telegramActionCard = isTelegramMenuOpen && !isEditingExternal && (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-48 rounded-2xl glass-panel border border-[var(--border-strong)] shadow-[0_14px_38px_rgba(0,0,0,0.45)] py-1.5 overflow-hidden"
    >
      <button
        type="button"
        onClick={() => {
          onReply(message);
          onCloseTelegramMenu();
        }}
        className="w-full px-4 py-2.5 text-left text-[13.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] flex items-center gap-3.5"
      >
        <Reply className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
        Yanıtla
      </button>

      {message.text && (
        <button
          type="button"
          onClick={() => void handleCopyText()}
          className="w-full px-4 py-2.5 text-left text-[13.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] flex items-center gap-3.5"
        >
          {copiedTick ? (
            <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
          ) : (
            <Copy className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          )}
          {copiedTick ? 'Kopyalandı' : 'Kopyala'}
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          onForward(message);
          onCloseTelegramMenu();
        }}
        className="w-full px-4 py-2.5 text-left text-[13.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] flex items-center gap-3.5"
      >
        <Forward className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
        İlet
      </button>

      {isOwn && (
        <button
          type="button"
          onClick={() => {
            onStartEdit(message);
            onCloseTelegramMenu();
          }}
          className="w-full px-4 py-2.5 text-left text-[13.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] flex items-center gap-3.5"
        >
          <Pencil className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          Düzenle
        </button>
      )}

      {canPin && (
        <button
          type="button"
          onClick={() => {
            onTogglePin(message);
            onCloseTelegramMenu();
          }}
          className="w-full px-4 py-2.5 text-left text-[13.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] flex items-center gap-3.5"
        >
          <Pin className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          {isPinned ? 'Sabiti Kaldır' : 'Sabitle'}
        </button>
      )}

      {isOwn && (
        <button
          type="button"
          disabled={deletingMenu}
          onClick={() => void handleDeleteFromMenu()}
          className={`w-full px-4 py-2.5 text-left text-[13.5px] font-medium flex items-center gap-3.5 ${
            confirmMenuDelete
              ? 'bg-rose-500/15 text-rose-400 font-semibold'
              : 'text-rose-400 hover:bg-rose-500/10 active:bg-rose-500/10'
          }`}
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          {deletingMenu
            ? 'Siliniyor...'
            : confirmMenuDelete
              ? 'Emin misin? Dokun'
              : 'Sil'}
        </button>
      )}
    </div>
  );

  const emojiPill = (
    <div className="px-2 py-1.5 rounded-full glass-panel border border-[var(--border-strong)] shadow-[0_10px_30px_rgba(0,0,0,0.45)] flex items-center gap-1">
      {PRIMARY_REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => void handleReactClick(emoji)}
          className="w-8 h-8 rounded-full hover:bg-[var(--bg-elevated)] flex items-center justify-center text-xl transition-transform active:scale-90 hover:scale-115"
        >
          {emoji}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setShowMoreEmojis((prev) => !prev)}
        aria-label="Daha fazla ifade"
        className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated-hover)] text-[var(--text-secondary)] flex items-center justify-center transition-colors"
      >
        {isTelegramMenuOpen ? (
          <ChevronDown
            className={`w-4 h-4 transition-transform ${showMoreEmojis ? 'rotate-180' : ''}`}
          />
        ) : (
          <Plus className="w-4 h-4" />
        )}
      </button>
    </div>
  );

  return (
    <div
      ref={rowRef}
      id={`msg-${message.id}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={clearLongPress}
      onMouseLeave={clearLongPress}
      onContextMenu={(e) => {
        if (isEditingExternal) return;
        e.preventDefault();
        e.stopPropagation();
        clearLongPress();
        longPressTriggeredRef.current = true;
        lastLongPressAtRef.current = Date.now();
        openedAtRef.current = Date.now();
        window.getSelection()?.removeAllRanges();
        onOpenTelegramMenu(message);
      }}
      className={`relative flex items-end gap-2 ${isOwn ? 'justify-end' : 'justify-start'} group transition-colors no-touch-callout ${
        isSelected
          ? 'bg-[var(--accent)]/20 -mx-3 sm:-mx-6 md:-mx-10 px-3 sm:px-6 md:px-10 py-1.5 rounded-sm z-30'
          : isTelegramMenuOpen
            ? 'z-40'
            : ''
      }`}
    >
      {/* Incoming Sender Avatar */}
      {!isOwn && (
        <div className="w-7 h-7 shrink-0 mb-0.5">
          {showSenderHeader ? (
            message.senderAvatarUrl ? (
              <img
                src={message.senderAvatarUrl}
                alt={message.senderName}
                draggable={false}
                className="w-7 h-7 rounded-full object-cover border border-[var(--border-subtle)]"
              />
            ) : (
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-[#0B141A]"
                style={{ backgroundColor: getSenderColor(message.senderId) }}
              >
                {message.senderName.slice(0, 2).toUpperCase()}
              </div>
            )
          ) : null}
        </div>
      )}

      <div
        className={`relative flex flex-col ${
          isOwn ? 'items-end' : 'items-start'
        } max-w-[85%] sm:max-w-[74%] md:max-w-[66%]`}
      >
        {/* Selection Mode Emoji Pill (Long-press) */}
        {isSelected && !isTelegramMenuOpen && !isEditingExternal && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute ${
              isNearTop ? 'top-full mt-2' : '-top-13'
            } ${isOwn ? 'right-0' : 'left-0'} z-40`}
          >
            {emojiPill}
            {showMoreEmojis && (
              <div className="mt-1.5 p-2 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-2xl grid grid-cols-6 gap-1">
                {EXTRA_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => void handleReactClick(emoji)}
                    className="w-8 h-8 rounded-lg hover:bg-[var(--bg-elevated)] flex items-center justify-center text-lg"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Telegram-Style Single Tap Popup Portal (Always Emoji Top + Card Below, Centered on Message) */}
        {isTelegramMenuOpen &&
          !isEditingExternal &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              onClick={(e) => {
                e.stopPropagation();
                if (Date.now() - openedAtRef.current < 340) return;
                onCloseTelegramMenu();
              }}
              className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[1.5px]"
            >
              <div
                ref={popupRef}
                onClick={(e) => e.stopPropagation()}
                style={{
                  top: `${menuPos.top}px`,
                  left: `${menuPos.left}px`,
                  opacity: menuPos.ready ? 1 : 0,
                }}
                className={`fixed flex flex-col gap-2 ${
                  isOwn ? 'items-end' : 'items-start'
                } transition-opacity duration-100`}
              >
                {emojiPill}
                {showMoreEmojis && (
                  <div className="p-2 rounded-2xl bg-[var(--bg-panel)]/95 backdrop-blur-md border border-[var(--border-strong)] shadow-2xl grid grid-cols-6 gap-1">
                    {EXTRA_REACTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => void handleReactClick(emoji)}
                        className="w-8 h-8 rounded-lg hover:bg-[var(--bg-elevated)] flex items-center justify-center text-lg"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
                {telegramActionCard}
              </div>
            </div>,
            document.body
          )}

        <article
          ref={articleRef}
          onClick={handleBubbleClick}
          className={`relative w-full px-3.5 py-2 shadow-sm border backdrop-blur-md transition-shadow cursor-pointer ${
            isEditingExternal ? 'select-text cursor-auto' : 'no-touch-callout'
          } ${
            isOwn
              ? 'bg-[var(--bubble-out)] border-[var(--bubble-out-border)] text-[var(--bubble-out-text)] rounded-2xl rounded-tr-xs'
              : 'bg-[var(--bubble-in)] border-[var(--bubble-in-border)] text-[var(--text-primary)] rounded-2xl rounded-tl-xs'
          } ${
            isSearchHighlighted || isTelegramMenuOpen
              ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-canvas)]'
              : ''
          }`}
        >
          {/* Subtle Desktop Hover Selector Chevron */}
          {!isSelected && !isTelegramMenuOpen && !isEditingExternal && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleTelegramMenu(message);
              }}
              aria-label="Mesaj seçeneklerini aç"
              className="hidden sm:flex absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/15 dark:bg-black/35 text-[var(--text-primary)] opacity-0 group-hover:opacity-100 focus:opacity-100 items-center justify-center transition-opacity z-10"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Forwarded Badge */}
          {message.forwardedFrom && (
            <div
              className={`mb-1 flex items-center gap-1 text-[11px] italic ${
                isOwn ? 'text-[var(--bubble-out-meta)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Forward className="w-3 h-3" />
              <span>İletildi · {message.forwardedFrom}</span>
            </div>
          )}

          {/* Sender Name */}
          {showSenderHeader && !isOwn && (
            <div className="mb-1 flex items-center justify-between gap-4 pr-5">
              <span
                className="text-xs font-semibold truncate"
                style={{ color: getSenderColor(message.senderId) }}
              >
                {highlightText(message.senderName, searchQuery)}
              </span>
            </div>
          )}

          {/* Reply Quote Preview */}
          {message.replyTo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJumpToMessage(message.replyTo!.messageId);
              }}
              className="w-full mb-2 px-2.5 py-1.5 rounded-xl bg-black/10 dark:bg-black/25 border border-[var(--border-subtle)] text-left flex items-stretch gap-2 hover:bg-black/15 transition-colors"
            >
              <span className="w-1 rounded-full bg-[var(--accent)] shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-[var(--accent)] truncate">
                  {message.replyTo.senderName}
                </p>
                <p className="text-xs opacity-80 truncate">
                  {message.replyTo.text ||
                    (message.replyTo.attachmentName
                      ? `📎 ${message.replyTo.attachmentName}`
                      : 'Mesaj')}
                </p>
              </div>
            </button>
          )}

          {message.attachment && (
            <AttachmentCard
              attachment={message.attachment}
              isOwn={isOwn}
              isInteractiveBlocked={isSelected || isTelegramMenuOpen}
              onPreviewImage={() => onPreviewImage(message)}
            />
          )}

          {!isEditingExternal && message.linkPreview && !message.attachment && (
            <LinkPreviewCard
              preview={message.linkPreview}
              isOwn={isOwn}
              isInteractiveBlocked={isSelected || isTelegramMenuOpen}
            />
          )}

          {isEditingExternal ? (
            <div className="space-y-2 mt-1 min-w-[220px] sm:min-w-[280px] select-text">
              <textarea
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                maxLength={MAX_MESSAGE_LENGTH}
                rows={2}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSaveEdit();
                  } else if (e.key === 'Escape') {
                    onCancelExternalEdit();
                    setEditDraft(message.text);
                    setActionError(null);
                  }
                }}
                className="w-full rounded-xl bg-black/15 dark:bg-black/25 border border-[var(--accent)]/60 px-3 py-2 text-sm focus:outline-none resize-y select-text"
              />
              {actionError && <p className="text-[11px] text-rose-400">{actionError}</p>}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onCancelExternalEdit();
                    setEditDraft(message.text);
                    setActionError(null);
                  }}
                  disabled={savingEdit}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium opacity-80 hover:opacity-100 hover:bg-black/10"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveEdit()}
                  disabled={savingEdit}
                  className="px-3 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingEdit ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </div>
          ) : (
            message.text &&
            (!message.linkPreview ||
              message.text.trim() !== message.linkPreview.url ||
              searchQuery.trim().length > 0) && (
              <p className="text-[14.5px] leading-[1.52] whitespace-pre-wrap break-words tracking-[0.005em] pr-2">
                {segments.map((seg, idx) =>
                  seg.type === 'link' ? (
                    <a
                      key={idx}
                      href={seg.value}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-[var(--link-color)] underline underline-offset-2 break-all"
                    >
                      {seg.value}
                    </a>
                  ) : (
                    <span key={idx}>{highlightText(seg.value, searchQuery)}</span>
                  )
                )}
              </p>
            )
          )}

          {/* Clean Footer */}
          <div className="mt-1 flex items-center justify-end gap-1.5">
            {isStarred && <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />}
            {isPinned && <Pin className="w-2.5 h-2.5 text-[var(--accent)] shrink-0" />}

            {message.editedAt && (
              <span
                className={`text-[10.5px] italic ${
                  isOwn ? 'text-[var(--bubble-out-meta)]' : 'text-[var(--text-muted)]'
                }`}
              >
                düzenlendi
              </span>
            )}

            <time
              dateTime={message.createdAt}
              className={`text-[11px] font-mono tabular-nums ${
                isOwn ? 'text-[var(--bubble-out-meta)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {formatTimeTR(message.createdAt)}
            </time>

            {isOwn && (
              <span
                title={receiptLabel}
                aria-label={receiptLabel}
                className="inline-flex items-center shrink-0"
              >
                {seenCount > 0 ? (
                  <CheckCheck className="w-4 h-4 text-[var(--seen-tick)]" />
                ) : deliveredCount > 0 ? (
                  <CheckCheck className="w-4 h-4 text-[var(--bubble-out-meta)]" />
                ) : (
                  <Check className="w-3.5 h-3.5 text-[var(--bubble-out-meta)]" />
                )}
              </span>
            )}
          </div>
        </article>

        {/* Emoji Reactions Strip */}
        {reactionEntries.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 mt-1 px-1">
            {reactionEntries.map(([emoji, users]) => {
              const iReacted = users.includes(clientId);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleReactClick(emoji);
                  }}
                  className={`px-2 py-0.5 rounded-full text-xs flex items-center gap-1 border shadow-xs transition-colors ${
                    iReacted
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]/50 text-[var(--text-primary)]'
                      : 'bg-[var(--bg-panel)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span>{emoji}</span>
                  <span className="text-[11px] font-mono tabular-nums">{users.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});

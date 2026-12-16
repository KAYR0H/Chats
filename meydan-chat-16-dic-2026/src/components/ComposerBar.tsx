import {
  AlertCircle,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Link2,
  Mic,
  Paperclip,
  Play,
  Send,
  Smile,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  MAX_MESSAGE_LENGTH,
  extractFirstUrl,
  formatFileSize,
  getFileExtension,
  isSafeHttpUrl,
  validateFileSelection,
} from '../types/chat';
import type { ChatMessage, FileAttachment, LinkPreview } from '../types/chat';
import type { UploadProgressCallbacks } from '../services/chatProvider';

interface ComposerBarProps {
  maxFileSizeBytes: number;
  maxFileSizeMb: number;
  droppedFile: File | null;
  replyingTo: ChatMessage | null;
  onCancelReply: () => void;
  onConsumeDroppedFile: () => void;
  onTypingChange: (isTyping: boolean) => void;
  onUploadFile: (file: File, callbacks?: UploadProgressCallbacks) => Promise<FileAttachment>;
  onSendMessage: (
    text: string,
    attachment: FileAttachment | null,
    options?: { linkPreview?: LinkPreview | null; skipLinkPreview?: boolean }
  ) => Promise<void>;
}

const EMOJI_GROUPS = [
  {
    label: 'Sık Kullanılanlar',
    emojis: ['😀', '😂', '🥹', '😍', '🤩', '😎', '🤔', '🙌', '👏', '🔥', '❤️', '💯', '👍', '🙏', '🎉', '✨'],
  },
  {
    label: 'İfadeler',
    emojis: ['😊', '🥳', '😅', '😉', '😌', '😴', '🤯', '😱', '😢', '😡', '🤝', '🫡', '🫶', '💪', '👀', '☕'],
  },
  {
    label: 'Dosya & İş',
    emojis: ['📎', '📄', '📁', '🖼️', '🎬', '🎵', '📦', '📱', '💻', '🔗', '✅', '⚡', '🚀', '🛠️', '📌', '📝'],
  },
];

function formatRecordingDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function normalizeClipboardFile(file: File): File {
  const cleanName = (file.name || '').trim();
  const hasDot = cleanName.includes('.') && !cleanName.endsWith('.');
  if (hasDot && cleanName.toLowerCase() !== 'blob') {
    return file;
  }
  const ext = getFileExtension(cleanName, file.type || 'image/png');
  const prefix = file.type?.startsWith('image/') ? 'pano-gorsel' : 'pano-dosya';
  return new File([file], `${prefix}-${Date.now()}.${ext}`, {
    type: file.type || 'application/octet-stream',
  });
}

function dataUrlToImageFile(dataUrl: string): File | null {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif|bmp|avif));base64,([a-zA-Z0-9+/=\s]+)$/i);
  if (!match) return null;
  try {
    const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const binary = atob(match[2].replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const ext = getFileExtension('', mime);
    return new File([bytes], `pano-gorsel-${Date.now()}.${ext}`, { type: mime });
  } catch {
    return null;
  }
}

function extractFileFromDataTransfer(dataTransfer: DataTransfer | null | undefined): File | null {
  if (!dataTransfer) return null;

  if (dataTransfer.items && dataTransfer.items.length > 0) {
    for (const item of Array.from(dataTransfer.items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f && f.size > 0) {
          return normalizeClipboardFile(f);
        }
      }
    }
  }

  if (dataTransfer.files && dataTransfer.files.length > 0) {
    const first = dataTransfer.files[0];
    if (first && first.size > 0) {
      return normalizeClipboardFile(first);
    }
  }

  const html = dataTransfer.getData?.('text/html');
  if (html) {
    const imgMatch = html.match(/<img[^>]+src=["'](data:image\/[^"']+)["']/i);
    if (imgMatch?.[1]) {
      const converted = dataUrlToImageFile(imgMatch[1]);
      if (converted) return converted;
    }
  }

  return null;
}

export function ComposerBar({
  maxFileSizeBytes,
  maxFileSizeMb,
  droppedFile,
  replyingTo,
  onCancelReply,
  onConsumeDroppedFile,
  onTypingChange,
  onUploadFile,
  onSendMessage,
}: ComposerBarProps) {
  const [text, setText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiTab, setEmojiTab] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pendingFileName, setPendingFileName] = useState<string | null>(null);
  const [pendingFileSize, setPendingFileSize] = useState<number>(0);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedAttachment, setUploadedAttachment] = useState<FileAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [queuedAutoSend, setQueuedAutoSend] = useState(false);

  // Live link preview state
  const [linkPreview, setLinkPreview] = useState<LinkPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [dismissedPreviewUrl, setDismissedPreviewUrl] = useState<string | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const discardVoiceRef = useRef(false);
  const recordTimerRef = useRef<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const emojiContainerRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const textRef = useRef(text);
  const queuedAutoSendRef = useRef(queuedAutoSend);
  const typingStopTimerRef = useRef<number | null>(null);
  const lastPasteHandledRef = useRef(0);

  textRef.current = text;
  queuedAutoSendRef.current = queuedAutoSend;

  const detectedUrl = extractFirstUrl(text);

  useEffect(() => {
    if (!detectedUrl || pendingFileName || dismissedPreviewUrl === detectedUrl) {
      setLinkPreview((prev) => (prev && detectedUrl === prev.url && dismissedPreviewUrl !== detectedUrl ? prev : null));
      setLoadingPreview(false);
      return;
    }

    if (linkPreview?.url === detectedUrl) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingPreview(true);
      try {
        const res = await fetch(`/api/link-preview?url=${encodeURIComponent(detectedUrl)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setLinkPreview(null);
          return;
        }
        const data = (await res.json()) as { preview?: LinkPreview | null };
        if (!controller.signal.aborted) {
          setLinkPreview(data.preview ?? null);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLinkPreview(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPreview(false);
        }
      }
    }, 380);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [detectedUrl, pendingFileName, dismissedPreviewUrl, linkPreview?.url]);

  useEffect(() => {
    if (droppedFile) {
      void startFileUpload(droppedFile);
      onConsumeDroppedFile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [droppedFile]);

  useEffect(() => {
    if (replyingTo) {
      textareaRef.current?.focus();
    }
  }, [replyingTo]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        emojiOpen &&
        emojiContainerRef.current &&
        !emojiContainerRef.current.contains(event.target as Node)
      ) {
        setEmojiOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && emojiOpen) {
        setEmojiOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [emojiOpen]);

  // Global clipboard paste support (handles Ctrl+V anywhere & keyboard clipboard images)
  useEffect(() => {
    const onWindowPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target !== textareaRef.current && target.closest('input, textarea')) {
        return;
      }
      if (Date.now() - lastPasteHandledRef.current < 150) return;
      const pastedFile = extractFileFromDataTransfer(event.clipboardData);
      if (pastedFile) {
        lastPasteHandledRef.current = Date.now();
        event.preventDefault();
        void startFileUpload(pastedFile);
      }
    };

    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxFileSizeBytes]);

  // Only revoke object URL when localPreviewUrl changes or unmounts
  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  // Abort active upload / cleanup media recorder only on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        discardVoiceRef.current = true;
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const adjustTextareaHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  };

  const resetAttachmentState = (abortOngoing: boolean) => {
    if (abortOngoing && abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setLocalPreviewUrl(null);
    setPendingFileName(null);
    setPendingFileSize(0);
    setUploadedAttachment(null);
    setUploading(false);
    setUploadProgress(0);
    setQueuedAutoSend(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const emitTyping = (nextValue: string) => {
    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
    }
    if (nextValue.trim().length > 0) {
      onTypingChange(true);
      typingStopTimerRef.current = window.setTimeout(() => {
        onTypingChange(false);
      }, 2400);
    } else {
      onTypingChange(false);
    }
  };

  const dispatchMessage = async (messageText: string, attachment: FileAttachment | null) => {
    setSending(true);
    onTypingChange(false);
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    const currentUrl = extractFirstUrl(messageText);
    const isDismissed = Boolean(currentUrl && dismissedPreviewUrl === currentUrl);
    const previewToSend =
      !attachment && !isDismissed && linkPreview && currentUrl === linkPreview.url
        ? linkPreview
        : null;
    try {
      await onSendMessage(messageText, attachment, {
        linkPreview: previewToSend,
        skipLinkPreview: isDismissed,
      });
      setText('');
      setLinkPreview(null);
      setDismissedPreviewUrl(null);
      setLoadingPreview(false);
      resetAttachmentState(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Mesaj gönderilemedi.');
    } finally {
      setSending(false);
    }
  };

  const startFileUpload = async (file: File) => {
    setErrorMsg(null);
    const normalizedFile = normalizeClipboardFile(file);
    const check = validateFileSelection(normalizedFile, maxFileSizeBytes);
    if (!check.valid) {
      setErrorMsg(check.error);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    resetAttachmentState(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (check.kind === 'image') {
      setLocalPreviewUrl(URL.createObjectURL(normalizedFile));
    }

    setPendingFileName(normalizedFile.name);
    setPendingFileSize(normalizedFile.size);
    setUploading(true);
    setUploadProgress(0);

    try {
      const attachment = await onUploadFile(normalizedFile, {
        onProgress: (pct) => setUploadProgress(pct),
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      setUploadedAttachment(attachment);
      setUploading(false);
      setUploadProgress(100);
      abortControllerRef.current = null;

      if (queuedAutoSendRef.current) {
        await dispatchMessage(textRef.current.trim(), attachment);
      } else {
        textareaRef.current?.focus();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Dosya yüklenemedi.';
      if (!controller.signal.aborted) {
        setErrorMsg(msg);
        resetAttachmentState(false);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Tarayıcınız sesli mesaj kaydını desteklemiyor.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
        ? 'audio/ogg;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      audioChunksRef.current = [];
      discardVoiceRef.current = false;
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setIsRecording(false);
        setRecordingSec(0);

        if (discardVoiceRef.current || audioChunksRef.current.length === 0) {
          return;
        }

        const actualMime = recorder.mimeType || 'audio/ogg';
        const ext = actualMime.includes('ogg') ? 'ogg' : actualMime.includes('wav') ? 'wav' : 'mp3';
        const blob = new Blob(audioChunksRef.current, { type: actualMime });
        if (blob.size < 500) {
          setErrorMsg('Ses kaydı çok kısa olduğu için gönderilmedi.');
          return;
        }

        const voiceFile = new File([blob], `sesli-mesaj-${Date.now()}.${ext}`, {
          type: actualMime,
        });
        void (async () => {
          setUploading(true);
          setPendingFileName(voiceFile.name);
          setPendingFileSize(voiceFile.size);
          try {
            const uploaded = await onUploadFile(voiceFile, {
              onProgress: (p) => setUploadProgress(p),
            });
            await dispatchMessage('', uploaded);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Sesli mesaj gönderilemedi.');
            resetAttachmentState(false);
          }
        })();
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg('Mikrofon izni verilmedi veya mikrofon bulunamadı.');
    }
  };

  const stopRecording = (discard: boolean) => {
    discardVoiceRef.current = discard;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      void startFileUpload(selected);
    }
    e.target.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFile = extractFileFromDataTransfer(e.clipboardData);
    if (pastedFile) {
      lastPasteHandledRef.current = Date.now();
      e.preventDefault();
      e.stopPropagation();
      void startFileUpload(pastedFile);
    }
  };

  // Supports Android Gboard / mobile keyboard clipboard image commits via beforeinput
  const handleBeforeInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const nativeEvt = e.nativeEvent as InputEvent;
    if (nativeEvt && nativeEvt.dataTransfer) {
      const file = extractFileFromDataTransfer(nativeEvt.dataTransfer);
      if (file) {
        lastPasteHandledRef.current = Date.now();
        e.preventDefault();
        void startFileUpload(file);
      }
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      const next = text + emoji;
      setText(next);
      emitTyping(next);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    if (next.length <= MAX_MESSAGE_LENGTH) {
      setText(next);
      emitTyping(next);
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + emoji.length, start + emoji.length);
        adjustTextareaHeight();
      });
    }
  };

  const handleSubmit = async () => {
    if (sending) return;

    if (uploading) {
      setQueuedAutoSend(true);
      return;
    }

    const trimmed = text.trim();
    if (!trimmed && !uploadedAttachment) {
      setErrorMsg('Boş mesaj gönderilemez. Lütfen bir metin yazın veya dosya ekleyin.');
      return;
    }

    setErrorMsg(null);
    await dispatchMessage(trimmed, uploadedAttachment);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const hasContent = text.trim().length > 0 || uploadedAttachment !== null || uploading;
  const canSend = !sending && hasContent;
  const limitLabel = maxFileSizeMb >= 1024 ? `${(maxFileSizeMb / 1024).toFixed(1)} GB` : `${maxFileSizeMb} MB`;

  return (
    <footer className="shrink-0 glass-panel border-t border-[var(--border-subtle)] px-3 sm:px-5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] relative z-20">
      {/* Validation / Upload Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="mb-2.5 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 dark:text-rose-200 text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
            <span className="leading-snug">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Hata mesajını kapat"
            className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Active Reply Quote Preview */}
      {replyingTo && (
        <div className="mb-2.5 px-3 py-2 rounded-2xl glass-card flex items-center justify-between gap-3">
          <div className="flex items-stretch gap-2.5 min-w-0 flex-1">
            <span className="w-1 rounded-full bg-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[var(--accent)] truncate">
                {replyingTo.senderName} kişisine yanıt veriliyor
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {replyingTo.text ||
                  (replyingTo.attachment ? `📎 ${replyingTo.attachment.fileName}` : 'Mesaj')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Yanıtlamayı iptal et"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated-hover)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Live Link Preview Card in Composer */}
      {!pendingFileName && (loadingPreview || linkPreview) && detectedUrl && dismissedPreviewUrl !== detectedUrl && (
        <div className="mb-2.5 p-2 rounded-2xl glass-card flex items-center justify-between gap-3">
          {loadingPreview && !linkPreview ? (
            <div className="flex items-center gap-2.5 px-1 py-1 min-w-0 flex-1">
              <Link2 className="w-4 h-4 text-[var(--accent)] animate-pulse shrink-0" />
              <span className="text-xs text-[var(--text-secondary)] truncate">
                Bağlantı önizlemesi yükleniyor...
              </span>
            </div>
          ) : (
            linkPreview && (
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {linkPreview.imageUrl && isSafeHttpUrl(linkPreview.imageUrl) ? (
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-black/20 shrink-0 border border-[var(--border-subtle)]">
                    <img
                      src={linkPreview.imageUrl}
                      alt={linkPreview.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {linkPreview.mediaType === 'video' && (
                      <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                        <Play className="w-4 h-4 text-white fill-white" />
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="w-11 h-11 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)] shrink-0">
                    {linkPreview.mediaType === 'video' ? (
                      <Film className="w-5 h-5" />
                    ) : (
                      <Globe className="w-5 h-5" />
                    )}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {linkPreview.title}
                  </p>
                  {linkPreview.description && (
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                      {linkPreview.description}
                    </p>
                  )}
                  <p className="text-[10.5px] text-[var(--text-muted)] truncate flex items-center gap-1 mt-0.5">
                    <Link2 className="w-3 h-3 shrink-0" />
                    <span>{linkPreview.domain}</span>
                  </p>
                </div>
              </div>
            )
          )}
          <button
            type="button"
            onClick={() => {
              setDismissedPreviewUrl(detectedUrl);
              setLinkPreview(null);
              setLoadingPreview(false);
            }}
            aria-label="Bağlantı önizlemesini kaldır"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated-hover)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Attachment + Upload Progress Card */}
      {pendingFileName && (
        <div className="mb-2.5 p-2.5 rounded-2xl glass-card flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {localPreviewUrl ? (
              <img
                src={localPreviewUrl}
                alt={pendingFileName}
                className="w-11 h-11 rounded-lg object-cover border border-[var(--border-subtle)] shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)] shrink-0">
                {uploadedAttachment?.kind === 'video' ? (
                  <Film className="w-5 h-5" />
                ) : uploadedAttachment?.kind === 'image' ? (
                  <ImageIcon className="w-5 h-5" />
                ) : (
                  <FileText className="w-5 h-5" />
                )}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[var(--text-primary)] truncate">{pendingFileName}</p>
                <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                  {formatFileSize(pendingFileSize)}
                </span>
              </div>

              {uploading ? (
                <div className="mt-1.5 space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--accent)] w-9 text-right">
                      %{uploadProgress}
                    </span>
                  </div>
                  {queuedAutoSend && (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Yükleme bitince otomatik gönderilecek...
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--accent)] mt-0.5">
                  Yüklendi · Göndermek için "Gönder" butonuna basın
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => resetAttachmentState(true)}
            aria-label={uploading ? 'Yüklemeyi iptal et' : 'Ekli dosyayı kaldır'}
            className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated-hover)] flex items-center gap-1 shrink-0"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">{uploading ? 'İptal' : 'Kaldır'}</span>
          </button>
        </div>
      )}

      {/* Main Composer Row or Voice Recording Bar */}
      {isRecording ? (
        <div className="flex items-center justify-between gap-3 bg-[var(--bg-elevated)] border border-rose-500/40 rounded-2xl px-4 py-2">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
            <span className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">
              Ses kaydediliyor...
            </span>
            <span className="text-xs font-mono tabular-nums text-rose-500 font-semibold">
              {formatRecordingDuration(recordingSec)}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => stopRecording(true)}
              aria-label="Ses kaydını iptal et"
              className="min-h-[38px] px-3 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden sm:inline">Sil</span>
            </button>
            <button
              type="button"
              onClick={() => stopRecording(false)}
              aria-label="Sesli mesajı gönder"
              className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Gönder
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-end gap-1.5 sm:gap-2.5 relative">
          {/* Emoji Picker Popover */}
          <div ref={emojiContainerRef} className="relative">
            <button
              type="button"
              onClick={() => setEmojiOpen((prev) => !prev)}
              aria-label="Emoji seçici"
              aria-expanded={emojiOpen}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                emojiOpen
                  ? 'bg-[var(--bg-elevated)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <Smile className="w-5 h-5" />
            </button>

            {emojiOpen && (
              <div className="absolute bottom-14 left-0 w-72 sm:w-80 rounded-2xl glass-panel border border-[var(--border-strong)] shadow-2xl p-3 z-40">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] mb-2.5">
                  {EMOJI_GROUPS.map((group, index) => (
                    <button
                      key={group.label}
                      type="button"
                      onClick={() => setEmojiTab(index)}
                      className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                        emojiTab === index
                          ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {group.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {EMOJI_GROUPS[emojiTab].emojis.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleInsertEmoji(emoji)}
                      className="h-9 flex items-center justify-center text-xl rounded-lg hover:bg-[var(--bg-elevated)] transition-colors"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* File Attachment Trigger (accepts all file extensions) */}
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileInputChange}
            className="sr-only"
            tabIndex={-1}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || sending}
            aria-label="Dosya ekle"
            title={`Her tür dosya ekle (Maks. ${limitLabel})`}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40 transition-colors shrink-0"
          >
            <Paperclip className="w-5 h-5" />
          </button>

          {/* Textarea */}
          <div className="flex-1 min-w-0 glass-card focus-within:border-[var(--accent)] rounded-2xl px-3.5 py-2 transition-colors">
            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(e) => {
                const next = e.target.value;
                setText(next);
                adjustTextareaHeight();
                emitTyping(next);
              }}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onBeforeInput={handleBeforeInput}
              placeholder="Mesaj yazın, panodan görsel yapıştırın veya dosya bırakın..."
              aria-label="Mesaj metni"
              className="w-full bg-transparent text-[14.5px] leading-[1.45] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none focus:outline-none max-h-[140px] custom-scrollbar"
            />
          </div>

          {/* Send Button or Voice Mic Button */}
          {hasContent ? (
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!canSend}
              aria-label="Mesajı gönder"
              className={`min-h-[44px] min-w-[44px] px-3 sm:px-4 rounded-xl flex items-center justify-center gap-2 font-medium text-sm transition-colors shrink-0 ${
                canSend
                  ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] opacity-50 cursor-not-allowed'
              }`}
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline whitespace-nowrap">
                {uploadedAttachment && !uploading ? 'Dosyayı Gönder' : 'Gönder'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleStartRecording()}
              disabled={sending}
              aria-label="Sesli mesaj kaydet"
              title="Sesli mesaj kaydet"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] flex items-center justify-center transition-colors shrink-0"
            >
              <Mic className="w-5 h-5" />
            </button>
          )}
        </div>
      )}
    </footer>
  );
}

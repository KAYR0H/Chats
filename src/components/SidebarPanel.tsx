import {
  Camera,
  Check,
  Database,
  Download,
  ExternalLink,
  FileText,
  Film,
  FolderOpen,
  Globe,
  Hash,
  Image as ImageIcon,
  Link2,
  Loader2,
  Music,
  Palette,
  Pencil,
  Play,
  Plus,
  Settings2,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_ROOM_ID,
  MAX_NICKNAME_LENGTH,
  extractAllUrls,
  formatFileSize,
  isSafeHttpUrl,
} from '../types/chat';
import type {
  ActiveParticipant,
  ChatMessage,
  ChatRoom,
  FileAttachment,
  LinkPreview,
} from '../types/chat';
import type { UploadProgressCallbacks } from '../services/chatProvider';
import { downloadMediaViaProxy } from '../utils/download';
import { formatTimeTR, getSenderColor } from '../utils/identity';

interface SidebarPanelProps {
  isOpen: boolean;
  onClose: () => void;
  clientId: string;
  nickname: string;
  avatarUrl: string | null;
  onUpdateNickname: (nextName: string) => void;
  onUpdateAvatar: (nextUrl: string | null) => void;
  onUploadAvatarFile: (file: File, callbacks?: UploadProgressCallbacks) => Promise<FileAttachment>;
  rooms: ChatRoom[];
  activeRoomId: string;
  unreadByRoom: Record<string, number>;
  onSelectRoom: (roomId: string) => void;
  onOpenCreateRoom: () => void;
  onOpenEditRoom: (room: ChatRoom) => void;
  participants: ActiveParticipant[];
  messages: ChatMessage[];
  starredIds: Set<string>;
  onJumpToMessage: (messageId: string) => void;
  onPreviewImage: (message: ChatMessage) => void;
  onOpenThemeModal: () => void;
  onOpenInfraModal: () => void;
}

type SidebarTab = 'rooms' | 'people' | 'files' | 'starred';
type FileFilter = 'all' | 'media' | 'links' | 'docs';

async function resizeAvatarToSquare(file: File): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], 'avatar.jpg', { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.86
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export function SidebarPanel({
  isOpen,
  onClose,
  clientId,
  nickname,
  avatarUrl,
  onUpdateNickname,
  onUpdateAvatar,
  onUploadAvatarFile,
  rooms,
  activeRoomId,
  unreadByRoom,
  onSelectRoom,
  onOpenCreateRoom,
  onOpenEditRoom,
  participants,
  messages,
  starredIds,
  onJumpToMessage,
  onPreviewImage,
  onOpenThemeModal,
  onOpenInfraModal,
}: SidebarPanelProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(nickname);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SidebarTab>('rooms');
  const [fileFilter, setFileFilter] = useState<FileFilter>('all');

  // Direct link media fetcher state inside Files tab
  const [linkInput, setLinkInput] = useState('');
  const [fetchingLink, setFetchingLink] = useState(false);
  const [linkFetchError, setLinkFetchError] = useState<string | null>(null);
  const [inspectedPreview, setInspectedPreview] = useState<LinkPreview | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [resolvedPreviews, setResolvedPreviews] = useState<Record<string, LinkPreview | null>>({});

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const resolvingUrlsRef = useRef<Set<string>>(new Set());

  const sharedAttachments = useMemo(
    () =>
      messages
        .filter((m) => m.attachment !== null && m.attachment !== undefined)
        .slice()
        .reverse(),
    [messages]
  );

  const mediaGalleryItems = useMemo(
    () =>
      sharedAttachments.filter(
        (m) =>
          (m.attachment?.kind === 'image' || m.attachment?.kind === 'video') &&
          Boolean(m.attachment?.previewUrl)
      ),
    [sharedAttachments]
  );

  const sharedLinkItems = useMemo(() => {
    const items: { message: ChatMessage; url: string; preview: LinkPreview | null }[] = [];
    const seenUrls = new Set<string>();
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const msg = messages[i];
      const urlList = extractAllUrls(msg.text || '');
      if (urlList.length === 0 && msg.linkPreview?.url) {
        urlList.push(msg.linkPreview.url);
      }
      urlList.forEach((url, urlIdx) => {
        if (seenUrls.has(url)) return;
        seenUrls.add(url);
        const attachedPreview =
          msg.linkPreview && (msg.linkPreview.url === url || urlIdx === 0)
            ? msg.linkPreview
            : null;
        items.push({
          message: msg,
          url,
          preview: attachedPreview ?? resolvedPreviews[url] ?? null,
        });
      });
    }
    return items;
  }, [messages, resolvedPreviews]);

  // Automatically resolve previews for all links in multi-link messages when Files tab is viewed
  useEffect(() => {
    if (activeTab !== 'files') return;
    const missing = sharedLinkItems
      .filter(
        (item) =>
          !item.preview &&
          !(item.url in resolvedPreviews) &&
          !resolvingUrlsRef.current.has(item.url)
      )
      .slice(0, 18)
      .map((item) => item.url);

    if (missing.length === 0) return;
    let cancelled = false;

    const run = async () => {
      for (let idx = 0; idx < missing.length; idx += 3) {
        if (cancelled) break;
        const batch = missing.slice(idx, idx + 3);
        batch.forEach((u) => resolvingUrlsRef.current.add(u));
        await Promise.all(
          batch.map(async (targetUrl) => {
            try {
              const res = await fetch(`/api/link-preview?url=${encodeURIComponent(targetUrl)}`);
              if (!res.ok) {
                if (!cancelled) {
                  setResolvedPreviews((prev) => ({ ...prev, [targetUrl]: null }));
                }
                return;
              }
              const data = (await res.json()) as { preview?: LinkPreview | null };
              if (!cancelled) {
                setResolvedPreviews((prev) => ({ ...prev, [targetUrl]: data.preview ?? null }));
              }
            } catch {
              if (!cancelled) {
                setResolvedPreviews((prev) => ({ ...prev, [targetUrl]: null }));
              }
            } finally {
              resolvingUrlsRef.current.delete(targetUrl);
            }
          })
        );
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [activeTab, sharedLinkItems, resolvedPreviews]);

  const filteredFiles = useMemo(
    () =>
      sharedAttachments.filter((m) => {
        if (!m.attachment) return false;
        if (fileFilter === 'media') {
          return m.attachment.kind === 'image' || m.attachment.kind === 'video';
        }
        if (fileFilter === 'docs') {
          return m.attachment.kind === 'document' || m.attachment.kind === 'audio';
        }
        if (fileFilter === 'links') return false;
        return true;
      }),
    [sharedAttachments, fileFilter]
  );

  const starredMessages = useMemo(
    () => messages.filter((m) => starredIds.has(m.id)).slice().reverse(),
    [messages, starredIds]
  );

  const totalResourceCount = sharedAttachments.length + sharedLinkItems.length;

  const handleSaveNickname = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim();
    if (!cleaned) return;
    onUpdateNickname(cleaned);
    setEditingName(false);
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type.includes('svg')) {
      setAvatarError('Lütfen JPG, PNG veya WebP formatında bir görsel seçin.');
      return;
    }

    setAvatarError(null);
    setUploadingAvatar(true);
    try {
      const cropped = await resizeAvatarToSquare(file);
      const uploaded = await onUploadAvatarFile(cropped);
      onUpdateAvatar(uploaded.previewUrl || uploaded.downloadUrl);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Profil resmi yüklenemedi.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleInspectLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractAllUrls(linkInput);
    const cleaned = extracted[0] || linkInput.trim();
    if (!cleaned) return;
    if (!isSafeHttpUrl(cleaned)) {
      setLinkFetchError('Lütfen http:// veya https:// ile başlayan geçerli bir link girin.');
      return;
    }

    setLinkFetchError(null);
    setFetchingLink(true);
    try {
      const res = await fetch(`/api/link-preview?url=${encodeURIComponent(cleaned)}`);
      const data = (await res.json()) as { preview?: LinkPreview | null; error?: string };
      if (!res.ok) {
        setLinkFetchError(data.error || 'Bağlantı incelenemedi.');
        setInspectedPreview(null);
        return;
      }
      if (!data.preview) {
        setLinkFetchError('Bu bağlantıda indirilebilir dosya veya önizleme bulunamadı.');
        setInspectedPreview(null);
        return;
      }
      setInspectedPreview(data.preview);
    } catch {
      setLinkFetchError('Bağlantı çekilirken ağ hatası oluştu.');
      setInspectedPreview(null);
    } finally {
      setFetchingLink(false);
    }
  };

  const handleProxyDownload = async (targetUrl: string, title: string | undefined, key: string) => {
    if (!isSafeHttpUrl(targetUrl)) {
      setLinkFetchError('Lütfen geçerli bir http/https bağlantısı girin.');
      return;
    }
    setLinkFetchError(null);
    setDownloadingKey(key);
    try {
      await downloadMediaViaProxy(targetUrl, title);
    } catch (err) {
      setLinkFetchError(err instanceof Error ? err.message : 'Dosya veya medya indirilemedi.');
    } finally {
      setDownloadingKey((curr) => (curr === key ? null : curr));
    }
  };

  const content = (
    <div className="h-full flex flex-col glass-panel text-[var(--text-primary)]">
      {/* Brand Header */}
      <div className="h-14 sm:h-16 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
        <span className="font-[family-name:var(--font-display)] text-base font-semibold tracking-tight whitespace-nowrap shrink-0">
          Meydan Chat
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenThemeModal}
            aria-label="Tema ayarlarını aç"
            title="Tema ve Cam Görünümü"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <Palette className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Paneli kapat"
            className="lg:hidden min-h-[40px] min-w-[40px] -mr-1.5 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* User Profile Card (Avatar + Nickname) */}
      <section className="p-3.5 border-b border-[var(--border-subtle)] glass-card shrink-0">
        {editingName ? (
          <form onSubmit={handleSaveNickname} className="space-y-2">
            <input
              type="text"
              value={draftName}
              maxLength={MAX_NICKNAME_LENGTH}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Takma ad girin..."
              autoFocus
              className="w-full h-9 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--accent)]/60 text-sm text-[var(--text-primary)] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingName(false)}
                className="px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={!draftName.trim()}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-40 flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Kaydet
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleAvatarSelected}
                className="sr-only"
                tabIndex={-1}
              />
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  aria-label="Profil resmi yükle veya değiştir"
                  title="Profil resmi yükle / değiştir"
                  className="w-11 h-11 rounded-full overflow-hidden flex items-center justify-center text-sm font-bold text-[#0B141A] border-2 border-[var(--border-strong)] hover:border-[var(--accent)] transition-colors relative group"
                  style={{ backgroundColor: avatarUrl ? 'transparent' : getSenderColor(clientId) }}
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={nickname}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{nickname.slice(0, 2).toUpperCase()}</span>
                  )}
                  <span className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    {uploadingAvatar ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                  </span>
                </button>
                {avatarUrl && !uploadingAvatar && (
                  <button
                    type="button"
                    onClick={() => onUpdateAvatar(null)}
                    aria-label="Profil resmini kaldır"
                    title="Profil resmini kaldır"
                    className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[var(--bg-panel)] border border-[var(--border-strong)] text-[var(--text-muted)] hover:text-rose-500 flex items-center justify-center shadow-xs"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>

              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{nickname}</p>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="text-[11px] text-[var(--accent)] hover:underline block truncate"
                >
                  {uploadingAvatar
                    ? 'Fotoğraf yükleniyor...'
                    : avatarUrl
                      ? 'Profil resmini değiştir'
                      : 'Profil resmi ekle'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDraftName(nickname);
                setEditingName(true);
              }}
              aria-label="Takma adı düzenle"
              title="Takma adı düzenle"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>
        )}
        {avatarError && (
          <p className="mt-1.5 text-[11px] text-rose-500">{avatarError}</p>
        )}
      </section>

      {/* Navigation Tabs */}
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] grid grid-cols-4 gap-1 shrink-0">
        {(
          [
            ['rooms', 'Odalar', Hash, rooms.length],
            ['people', 'Kişiler', Users, participants.length],
            ['files', 'Dosya', FolderOpen, totalResourceCount],
            ['starred', 'Yıldız', Star, starredMessages.length],
          ] as const
        ).map(([key, label, Icon, count]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`py-1.5 px-1 rounded-xl text-[11px] font-medium flex flex-col items-center gap-0.5 transition-colors ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <div className="flex items-center gap-1">
                <Icon className="w-3.5 h-3.5" />
                {count > 0 && (
                  <span className="text-[10px] font-mono tabular-nums">{count}</span>
                )}
              </div>
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-3">
        {activeTab === 'rooms' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Sohbet Odaları
              </span>
              <button
                type="button"
                onClick={onOpenCreateRoom}
                className="text-xs font-semibold text-[var(--accent)] hover:underline flex items-center gap-1 py-1 px-2 -mr-1 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Yeni Oda
              </button>
            </div>

            {rooms.map((room) => {
              const isSelected = room.id === activeRoomId;
              const unread = unreadByRoom[room.id] || 0;
              const canManage = room.id !== DEFAULT_ROOM_ID && room.createdBy === clientId;

              return (
                <div
                  key={room.id}
                  className={`group rounded-2xl border transition-colors flex items-center gap-2 p-2.5 ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40'
                      : 'glass-card border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRoom(room.id);
                      onClose();
                    }}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
                      style={{ backgroundColor: room.accentColor || '#00A884' }}
                    >
                      <Hash className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {room.name}
                        </p>
                        {room.lastMessageAt && (
                          <span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                            {formatTimeTR(room.lastMessageAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          {room.lastMessageText || room.description}
                        </p>
                        {unread > 0 && !isSelected && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[10px] font-bold flex items-center justify-center shrink-0">
                            {unread > 99 ? '99+' : unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => onOpenEditRoom(room)}
                      aria-label={`${room.name} odasını yönet`}
                      title="Odayı düzenle / sil"
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'people' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Aktif Katılımcılar
              </span>
              <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                {participants.length}
              </span>
            </div>

            {participants.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                Katılımcı listesi güncelleniyor...
              </p>
            ) : (
              <ul className="space-y-1.5">
                {participants.map((p) => {
                  const isSelf = p.clientId === clientId;
                  const participantRoom = rooms.find((r) => r.id === p.roomId);
                  return (
                    <li
                      key={p.clientId}
                      className="p-2 rounded-xl glass-card border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {p.avatarUrl ? (
                          <img
                            src={p.avatarUrl}
                            alt={p.nickname}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover shrink-0 border border-[var(--border-subtle)]"
                          />
                        ) : (
                          <span
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-[#0B141A] shrink-0"
                            style={{ backgroundColor: getSenderColor(p.clientId) }}
                          >
                            {p.nickname.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{p.nickname}</p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                            #{participantRoom?.name || 'Ortak Genel Oda'}
                          </p>
                        </div>
                      </div>
                      {isSelf && (
                        <span className="text-[11px] text-[var(--accent)] font-semibold shrink-0">
                          Siz
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'files' && (
          <div className="space-y-3">
            {/* Link Media Extractor & Downloader */}
            <div className="p-2.5 rounded-2xl glass-card border border-[var(--border-subtle)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Linkten Medya İndir
                </span>
              </div>
              <form onSubmit={handleInspectLink} className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="url"
                    value={linkInput}
                    onChange={(e) => {
                      setLinkInput(e.target.value);
                      if (linkFetchError) setLinkFetchError(null);
                    }}
                    placeholder="Video, görsel, PDF, ZIP, APK veya sayfa linki..."
                    aria-label="İndirilecek medya bağlantısı"
                    className="flex-1 min-w-0 h-9 px-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={fetchingLink || !linkInput.trim()}
                    className="h-9 px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold disabled:opacity-45 shrink-0 flex items-center gap-1"
                  >
                    {fetchingLink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Çek'}
                  </button>
                </div>

                {linkInput.trim() && (
                  <button
                    type="button"
                    disabled={downloadingKey === 'direct-input'}
                    onClick={() => {
                      const target = extractAllUrls(linkInput)[0] || linkInput.trim();
                      void handleProxyDownload(target, undefined, 'direct-input');
                    }}
                    className="w-full h-8 px-2.5 rounded-xl bg-[var(--bg-elevated)]/85 hover:bg-[var(--bg-elevated-hover)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 disabled:opacity-55 transition-colors"
                  >
                    {downloadingKey === 'direct-input' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
                    )}
                    {downloadingKey === 'direct-input'
                      ? 'Dosya sunucudan indiriliyor...'
                      : 'Bu Linkteki Dosyayı Doğrudan İndir'}
                  </button>
                )}
              </form>

              {linkFetchError && (
                <div className="p-2 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-start justify-between gap-2 text-[11px] text-rose-400 leading-snug">
                  <span>{linkFetchError}</span>
                  <button
                    type="button"
                    onClick={() => setLinkFetchError(null)}
                    aria-label="Hatayı kapat"
                    className="p-0.5 rounded hover:bg-rose-500/15 shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {inspectedPreview && (
                <div className="p-2 rounded-xl bg-[var(--bg-elevated)]/80 border border-[var(--border-subtle)] space-y-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {inspectedPreview.imageUrl && isSafeHttpUrl(inspectedPreview.imageUrl) ? (
                      <div className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-black/20">
                        <img
                          src={inspectedPreview.imageUrl}
                          alt={inspectedPreview.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {inspectedPreview.mediaType === 'video' && (
                          <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <Play className="w-3.5 h-3.5 text-white fill-white" />
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-[var(--bg-card)] flex items-center justify-center text-[var(--accent)] shrink-0">
                        {inspectedPreview.mediaType === 'video' ? (
                          <Film className="w-4 h-4" />
                        ) : (
                          <Globe className="w-4 h-4" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{inspectedPreview.title}</p>
                      <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                        {inspectedPreview.domain}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedPreview(null)}
                      aria-label="Önizlemeyi kapat"
                      className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {!inspectedPreview.mediaUrl && inspectedPreview.mediaType === 'video' && (
                    <p className="text-[10.5px] text-[var(--text-muted)] leading-snug">
                      Bu site doğrudan video dosyası akışını kısıtlıyor; kapak görselini indirebilir veya bağlantıyı açabilirsiniz.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {inspectedPreview.mediaUrl && isSafeHttpUrl(inspectedPreview.mediaUrl) && (
                      <button
                        type="button"
                        disabled={downloadingKey === 'inspect-media'}
                        onClick={() =>
                          void handleProxyDownload(
                            inspectedPreview.mediaUrl!,
                            inspectedPreview.title,
                            'inspect-media'
                          )
                        }
                        className="flex-1 min-w-[110px] h-8 px-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-55"
                      >
                        {downloadingKey === 'inspect-media' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        {downloadingKey === 'inspect-media'
                          ? 'İndiriliyor...'
                          : inspectedPreview.mediaType === 'video'
                            ? 'Videoyu İndir'
                            : 'Dosyayı İndir'}
                      </button>
                    )}
                    {inspectedPreview.imageUrl &&
                      inspectedPreview.imageUrl !== inspectedPreview.mediaUrl &&
                      isSafeHttpUrl(inspectedPreview.imageUrl) && (
                        <button
                          type="button"
                          disabled={downloadingKey === 'inspect-image'}
                          onClick={() =>
                            void handleProxyDownload(
                              inspectedPreview.imageUrl!,
                              inspectedPreview.title,
                              'inspect-image'
                            )
                          }
                          className="flex-1 min-w-[100px] h-8 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-elevated-hover)] border border-[var(--border-subtle)] text-[11px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-55"
                        >
                          {downloadingKey === 'inspect-image' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                          ) : (
                            <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
                          )}
                          {downloadingKey === 'inspect-image' ? 'İndiriliyor...' : 'Görseli İndir'}
                        </button>
                      )}
                    {isSafeHttpUrl(inspectedPreview.url) && (
                      <a
                        href={inspectedPreview.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-elevated-hover)] border border-[var(--border-subtle)] text-[11px] font-medium flex items-center justify-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Aç
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 4-Filter Segmented Control */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--bg-elevated)]/80">
              {(
                [
                  ['all', 'Tümü'],
                  ['media', 'Medya'],
                  ['links', 'Linkler'],
                  ['docs', 'Belge'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFileFilter(key)}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    fileFilter === key
                      ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Shared Media Grid (Images & Videos) */}
            {(fileFilter === 'media' || fileFilter === 'all') && mediaGalleryItems.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Medya Galerisi
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {mediaGalleryItems.length}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {mediaGalleryItems.slice(0, fileFilter === 'media' ? 30 : 9).map((msg) => {
                    const file = msg.attachment!;
                    const isVideo = file.kind === 'video';
                    return (
                      <div
                        key={file.id}
                        className="group/thumb relative aspect-square rounded-xl overflow-hidden bg-black/25 border border-[var(--border-subtle)]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onPreviewImage(msg);
                            onClose();
                          }}
                          className="w-full h-full block"
                          aria-label={`${file.fileName} önizle`}
                        >
                          {isVideo ? (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-[var(--bg-card)] text-[var(--accent)] gap-1 p-1">
                              <Play className="w-5 h-5 fill-current" />
                              <span className="text-[9.5px] font-mono truncate max-w-full opacity-80">
                                {file.extension.toUpperCase()}
                              </span>
                            </div>
                          ) : (
                            <img
                              src={file.previewUrl}
                              alt={file.fileName}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-200"
                            />
                          )}
                        </button>
                        <a
                          href={file.downloadUrl}
                          download={file.fileName}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`${file.fileName} indir`}
                          title="İndir"
                          className="absolute bottom-1 right-1 w-6 h-6 rounded-lg bg-black/65 text-white flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover/thumb:opacity-100 transition-opacity"
                        >
                          <Download className="w-3 h-3" />
                        </a>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Shared Links & Link Media Section */}
            {(fileFilter === 'links' || fileFilter === 'all') && sharedLinkItems.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Paylaşılan Linkler & Medyalar
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {sharedLinkItems.length}
                  </span>
                </div>
                <ul className="space-y-2">
                  {sharedLinkItems.slice(0, 40).map(({ message: msg, url, preview }, index) => {
                    const mediaTarget =
                      preview?.mediaUrl && isSafeHttpUrl(preview.mediaUrl)
                        ? preview.mediaUrl
                        : null;
                    const imageTarget =
                      preview?.imageUrl &&
                      preview.imageUrl !== preview.mediaUrl &&
                      isSafeHttpUrl(preview.imageUrl)
                        ? preview.imageUrl
                        : null;
                    const fallbackDirectTarget =
                      !mediaTarget && !imageTarget && isSafeHttpUrl(url) ? url : null;
                    const displayTitle = preview?.title || url;
                    const domainLabel =
                      preview?.domain ||
                      (() => {
                        try {
                          return new URL(url).hostname.replace(/^www\./, '');
                        } catch {
                          return 'bağlantı';
                        }
                      })();

                    const mediaKey = `shared-media-${msg.id}-${index}`;
                    const imageKey = `shared-img-${msg.id}-${index}`;
                    const isVideoItem =
                      preview?.mediaType === 'video' ||
                      Boolean(preview?.mediaMimeType?.startsWith('video/'));

                    return (
                      <li
                        key={`${msg.id}-${url}`}
                        className="p-2 rounded-xl glass-card border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors space-y-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToMessage(msg.id);
                            onClose();
                          }}
                          className="w-full flex items-center gap-2.5 text-left min-w-0"
                        >
                          {preview?.imageUrl && isSafeHttpUrl(preview.imageUrl) ? (
                            <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-black/20 shrink-0">
                              <img
                                src={preview.imageUrl}
                                alt={displayTitle}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                              {preview.mediaType === 'video' && (
                                <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                  <Play className="w-3.5 h-3.5 text-white fill-white" />
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--accent)] shrink-0">
                              {preview?.mediaType === 'video' ? (
                                <Film className="w-4 h-4" />
                              ) : (
                                <Link2 className="w-4 h-4" />
                              )}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium truncate">{displayTitle}</p>
                            <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                              {domainLabel} · {msg.senderName}
                            </p>
                          </div>
                        </button>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {(mediaTarget || fallbackDirectTarget) && (
                            <button
                              type="button"
                              disabled={downloadingKey === mediaKey}
                              onClick={() =>
                                void handleProxyDownload(
                                  (mediaTarget || fallbackDirectTarget)!,
                                  displayTitle,
                                  mediaKey
                                )
                              }
                              className="flex-1 min-w-[96px] h-7 px-2 rounded-lg bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--accent)] hover:text-[var(--accent-contrast)] text-[11px] font-semibold flex items-center justify-center gap-1 disabled:opacity-55 transition-colors"
                            >
                              {downloadingKey === mediaKey ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              {downloadingKey === mediaKey
                                ? 'İndiriliyor...'
                                : isVideoItem
                                  ? 'Videoyu İndir'
                                  : 'Dosyayı İndir'}
                            </button>
                          )}

                          {imageTarget && (
                            <button
                              type="button"
                              disabled={downloadingKey === imageKey}
                              onClick={() =>
                                void handleProxyDownload(
                                  imageTarget,
                                  displayTitle,
                                  imageKey
                                )
                              }
                              className="flex-1 min-w-[90px] h-7 px-2 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated-hover)] text-[var(--text-primary)] text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-55 transition-colors"
                            >
                              {downloadingKey === imageKey ? (
                                <Loader2 className="w-3 h-3 animate-spin text-[var(--accent)]" />
                              ) : (
                                <Download className="w-3 h-3 text-[var(--accent)]" />
                              )}
                              {downloadingKey === imageKey ? 'İndiriliyor...' : 'Görseli İndir'}
                            </button>
                          )}

                          {isSafeHttpUrl(url) && (
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 h-7 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated-hover)] text-[var(--text-secondary)] text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Aç
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Uploaded Files List (Documents / Audio / All) */}
            {fileFilter !== 'links' && filteredFiles.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Yüklenen Dosyalar
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {filteredFiles.length}
                  </span>
                </div>
                <ul className="space-y-2">
                  {filteredFiles.slice(0, 40).map((msg) => {
                    const file = msg.attachment!;
                    const Icon =
                      file.kind === 'image'
                        ? ImageIcon
                        : file.kind === 'video'
                          ? Film
                          : file.kind === 'audio'
                            ? Music
                            : FileText;
                    return (
                      <li
                        key={file.id}
                        className="flex items-center justify-between gap-2.5 p-2 rounded-xl glass-card border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (file.kind === 'image' || file.kind === 'video') {
                              onPreviewImage(msg);
                              onClose();
                            } else {
                              const a = document.createElement('a');
                              a.href = file.downloadUrl;
                              a.download = file.fileName;
                              a.click();
                            }
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                        >
                          <div className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--accent)] shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">{file.fileName}</p>
                            <p className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums truncate">
                              {file.extension.toUpperCase()} · {formatFileSize(file.fileSize)}
                            </p>
                          </div>
                        </button>

                        <a
                          href={file.downloadUrl}
                          download={file.fileName}
                          aria-label={`${file.fileName} dosyasını indir`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-elevated)] transition-colors shrink-0"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {((fileFilter === 'links' && sharedLinkItems.length === 0) ||
              (fileFilter !== 'links' &&
                filteredFiles.length === 0 &&
                (fileFilter !== 'all' || sharedLinkItems.length === 0))) && (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                {fileFilter === 'links'
                  ? 'Bu odada henüz link paylaşılmadı. Yukarıdan link yapıştırarak medya çekebilirsiniz.'
                  : 'Bu odada henüz dosya veya medya paylaşılmadı.'}
              </p>
            )}
          </div>
        )}

        {activeTab === 'starred' && (
          <div className="space-y-2">
            {starredMessages.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                Bu odada henüz yıldızlanmış mesaj yok. Mesaja uzun basıp yıldız simgesiyle favorilerinizi buraya ekleyebilirsiniz.
              </p>
            ) : (
              starredMessages.map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => {
                    onJumpToMessage(msg.id);
                    onClose();
                  }}
                  className="w-full p-2.5 rounded-xl glass-card hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-left space-y-1 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[var(--accent)] truncate">
                      {msg.senderName}
                    </span>
                    <span className="font-mono text-[var(--text-muted)] shrink-0">
                      {formatTimeTR(msg.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-primary)] line-clamp-2">
                    {msg.text || (msg.attachment ? `📎 ${msg.attachment.fileName}` : '')}
                  </p>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Bottom Footer Actions: Infrastructure & Theme */}
      <div className="p-3 border-t border-[var(--border-subtle)] glass-card grid grid-cols-2 gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenInfraModal();
            onClose();
          }}
          className="min-h-[40px] px-2.5 rounded-xl bg-[var(--bg-elevated)]/85 hover:bg-[var(--bg-elevated-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition-colors"
        >
          <Database className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span className="truncate">Altyapı</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenThemeModal();
            onClose();
          }}
          className="min-h-[40px] px-2.5 rounded-xl bg-[var(--bg-elevated)]/85 hover:bg-[var(--bg-elevated-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition-colors"
        >
          <Palette className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span className="truncate">Tema</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-80 xl:w-[340px] shrink-0 border-r border-[var(--border-subtle)] h-full">
        {content}
      </aside>

      {isOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative w-80 max-w-[88vw] h-full z-10 border-r border-[var(--border-strong)] shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}

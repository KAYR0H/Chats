import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Forward,
  Hash,
  Info,
  Menu,
  MoreVertical,
  Pencil,
  Pin,
  Reply,
  Search,
  Settings2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, ChatRoom, ConnectionStatus, TypingUser } from '../types/chat';

interface ChatHeaderProps {
  activeRoom: ChatRoom;
  activeCount: number;
  connectionStatus: ConnectionStatus;
  typingUsers: TypingUser[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  matchCount: number;
  activeMatchIndex: number;
  onStepSearchMatch: (delta: -1 | 1) => void;
  onOpenSidebar: () => void;
  onOpenRoomSettings: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  // Selection mode props (WhatsApp long-press header)
  selectedMessage: ChatMessage | null;
  clientId: string;
  isSelectedStarred: boolean;
  isSelectedPinned: boolean;
  onClearSelection: () => void;
  onReplySelected: (msg: ChatMessage) => void;
  onToggleStarSelected: (msgId: string) => void;
  onOpenInfoSelected: (msg: ChatMessage) => void;
  onDeleteSelected: (msgId: string) => Promise<void>;
  onForwardSelected: (msg: ChatMessage) => void;
  onEditSelected: (msg: ChatMessage) => void;
  onTogglePinSelected: (msg: ChatMessage) => void;
}

export function ChatHeader({
  activeRoom,
  activeCount,
  connectionStatus,
  typingUsers,
  searchQuery,
  onSearchChange,
  matchCount,
  activeMatchIndex,
  onStepSearchMatch,
  onOpenSidebar,
  onOpenRoomSettings,
  searchInputRef,
  selectedMessage,
  clientId,
  isSelectedStarred,
  isSelectedPinned,
  onClearSelection,
  onReplySelected,
  onToggleStarSelected,
  onOpenInfoSelected,
  onDeleteSelected,
  onForwardSelected,
  onEditSelected,
  onTogglePinSelected,
}: ChatHeaderProps) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMoreOpen(false);
    setConfirmDelete(false);
    setDeleteError(null);
    setCopiedNotice(false);
  }, [selectedMessage?.id]);

  useEffect(() => {
    if (!moreOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [moreOpen]);

  const handleCopy = async () => {
    if (!selectedMessage?.text) return;
    try {
      await navigator.clipboard.writeText(selectedMessage.text);
      setCopiedNotice(true);
      setMoreOpen(false);
      window.setTimeout(() => {
        setCopiedNotice(false);
        onClearSelection();
      }, 650);
    } catch {
      setMoreOpen(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedMessage) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteSelected(selectedMessage.id);
      onClearSelection();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Mesaj silinemedi.');
      setDeleting(false);
    }
  };

  // WhatsApp Contextual Selection Bar when a message is selected
  if (selectedMessage) {
    const isOwn = selectedMessage.senderId === clientId;
    const canPin = selectedMessage.senderId !== 'system-guide';

    return (
      <header className="shrink-0 glass-panel border-b border-[var(--border-subtle)] px-2 sm:px-4 z-30 shadow-xs">
        <div className="h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Seçimi iptal et"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="font-[family-name:var(--font-display)] text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              1
            </span>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 relative">
            <button
              type="button"
              onClick={() => {
                onReplySelected(selectedMessage);
                onClearSelection();
              }}
              aria-label="Yanıtla"
              title="Yanıtla"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <Reply className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleStarSelected(selectedMessage.id);
                onClearSelection();
              }}
              aria-label={isSelectedStarred ? 'Yıldızı kaldır' : 'Yıldızla'}
              title={isSelectedStarred ? 'Yıldızı kaldır' : 'Yıldızla'}
              className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] transition-colors ${
                isSelectedStarred ? 'text-amber-400' : 'text-[var(--text-primary)]'
              }`}
            >
              <Star className={`w-5 h-5 ${isSelectedStarred ? 'fill-amber-400' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => onOpenInfoSelected(selectedMessage)}
              aria-label="Mesaj bilgisi"
              title="Mesaj Bilgisi"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <Info className="w-5 h-5" />
            </button>

            {isOwn && (
              <button
                type="button"
                onClick={() => setConfirmDelete((prev) => !prev)}
                aria-label="Mesajı sil"
                title="Sil"
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[var(--text-primary)] hover:text-rose-500 hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onForwardSelected(selectedMessage);
                onClearSelection();
              }}
              aria-label="İlet"
              title="İlet"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            >
              <Forward className="w-5 h-5" />
            </button>

            <div ref={moreRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-label="Diğer seçenekler"
                title="Diğer"
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {moreOpen && (
                <div className="absolute right-0 top-12 w-48 rounded-2xl bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-2xl py-1.5 z-50">
                  {selectedMessage.text && (
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] flex items-center gap-2.5"
                    >
                      {copiedNotice ? (
                        <Check className="w-4 h-4 text-[var(--accent)]" />
                      ) : (
                        <Copy className="w-4 h-4 text-[var(--text-muted)]" />
                      )}
                      {copiedNotice ? 'Kopyalandı' : 'Kopyala'}
                    </button>
                  )}

                  {isOwn && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        onEditSelected(selectedMessage);
                        onClearSelection();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] flex items-center gap-2.5"
                    >
                      <Pencil className="w-4 h-4 text-[var(--text-muted)]" />
                      Düzenle
                    </button>
                  )}

                  {canPin && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        onTogglePinSelected(selectedMessage);
                        onClearSelection();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] flex items-center gap-2.5"
                    >
                      <Pin className="w-4 h-4 text-[var(--text-muted)]" />
                      {isSelectedPinned ? 'Sabitlemeyi Kaldır' : 'Odaya Sabitle'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Inline Delete Confirmation Row */}
        {confirmDelete && (
          <div className="pb-2.5 pt-1 flex items-center justify-between gap-3 text-xs border-t border-[var(--border-subtle)]">
            <span className="text-[var(--text-primary)] font-medium">
              {deleteError ? (
                <span className="text-rose-500">{deleteError}</span>
              ) : (
                'Seçili mesaj herkesten silinsin mi?'
              )}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="px-3 py-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold disabled:opacity-50"
              >
                {deleting ? 'Siliniyor...' : 'Evet, Sil'}
              </button>
            </div>
          </div>
        )}
      </header>
    );
  }

  const typingText =
    typingUsers.length === 1
      ? `${typingUsers[0].nickname} yazıyor...`
      : typingUsers.length > 1
        ? `${typingUsers.length} kişi yazıyor...`
        : null;

  const statusText = typingText
    ? typingText
    : connectionStatus === 'connected'
      ? `Bağlı · ${activeCount} aktif katılımcı`
      : connectionStatus === 'connecting'
        ? 'Bağlanıyor...'
        : connectionStatus === 'reconnecting'
          ? 'Yeniden bağlanıyor...'
          : 'Bağlantı hatası';

  const statusTextColor = typingText
    ? 'text-[var(--accent)] font-medium'
    : connectionStatus === 'connected'
      ? 'text-[var(--accent)]'
      : connectionStatus === 'error'
        ? 'text-rose-500'
        : 'text-amber-500';

  return (
    <header className="shrink-0 glass-panel border-b border-[var(--border-subtle)] px-3 sm:px-5 z-20">
      <div className="h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-5">
        {/* Room identity */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Odalar, profil ve medya menüsünü aç"
            className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
            style={{ backgroundColor: activeRoom.accentColor || '#00A884' }}
          >
            <Hash className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>

          <div className="min-w-0">
            <h1 className="font-[family-name:var(--font-display)] text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate tracking-tight">
              {activeRoom.name}
            </h1>
            <p className="text-xs text-[var(--text-muted)] truncate tabular-nums">
              <span className={statusTextColor}>{statusText}</span>
            </p>
          </div>
        </div>

        {/* Search + Room Info/Manage */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden md:flex items-center relative w-64 lg:w-72">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Mesaj, link veya dosya ara... (Ctrl+K)"
              aria-label="Mesajlarda ara"
              className="w-full h-9 pl-9 pr-8 rounded-xl glass-card border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Aramayı temizle"
                className="absolute right-2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-md"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {searchQuery && matchCount > 0 && (
            <div className="hidden md:flex items-center gap-1 shrink-0">
              <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums px-1 whitespace-nowrap">
                {activeMatchIndex + 1}/{matchCount}
              </span>
              <button
                type="button"
                onClick={() => onStepSearchMatch(-1)}
                aria-label="Önceki eşleşme"
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onStepSearchMatch(1)}
                aria-label="Sonraki eşleşme"
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileSearchOpen((prev) => !prev)}
            aria-label="Mesaj ara"
            className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors shrink-0"
          >
            {mobileSearchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onOpenRoomSettings}
            aria-label="Oda bilgileri ve yönetimi"
            title="Oda Bilgileri / Yönetimi"
            className="min-h-[40px] min-w-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-elevated-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] transition-colors shrink-0"
          >
            <Settings2 className="w-4 h-4 text-[var(--accent)]" />
            <span className="hidden sm:inline whitespace-nowrap">Oda</span>
          </button>
        </div>
      </div>

      {/* Mobile expandable search row */}
      {mobileSearchOpen && (
        <div className="md:hidden pb-3 pt-1 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Mesaj, gönderen veya dosya ara..."
              autoFocus
              className="w-full h-10 pl-9 pr-8 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Aramayı temizle"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {searchQuery && matchCount > 0 && (
            <div className="flex items-center gap-0.5 shrink-0">
              <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums px-1">
                {activeMatchIndex + 1}/{matchCount}
              </span>
              <button
                type="button"
                onClick={() => onStepSearchMatch(-1)}
                aria-label="Önceki eşleşme"
                className="p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onStepSearchMatch(1)}
                aria-label="Sonraki eşleşme"
                className="p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

import { ArrowDown, MessageSquarePlus, Pin, SearchX, UploadCloud, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChatHeader } from './components/ChatHeader';
import { ComposerBar } from './components/ComposerBar';
import { ForwardModal } from './components/ForwardModal';
import { InfrastructureModal } from './components/InfrastructureModal';
import { MediaLightbox } from './components/MediaLightbox';
import { MessageBubble } from './components/MessageBubble';
import { MessageInfoModal } from './components/MessageInfoModal';
import { RoomModal } from './components/RoomModal';
import { SidebarPanel } from './components/SidebarPanel';
import { ThemeModal } from './components/ThemeModal';
import { createChatProvider } from './services/chatProvider';
import type { UploadProgressCallbacks } from './services/chatProvider';
import {
  DEFAULT_MAX_FILE_SIZE_MB,
  DEFAULT_RETENTION_DAYS,
  DEFAULT_ROOM_ID,
} from './types/chat';
import type {
  ActiveParticipant,
  ChatMessage,
  ChatRoom,
  ConnectionStatus,
  FileAttachment,
  LinkPreview,
  ThemePreferences,
  TypingUser,
} from './types/chat';
import {
  formatDayLabelTR,
  getDayKey,
  getOrCreateClientId,
  getOrCreateNickname,
  getStoredActiveRoomId,
  getStoredAvatarUrl,
  loadStarredIds,
  saveActiveRoomId,
  saveAvatarUrl,
  saveNickname,
  saveStarredIds,
} from './utils/identity';
import {
  applyThemeToDocument,
  loadThemePreferences,
  saveThemePreferences,
} from './utils/theme';

const FALLBACK_DEFAULT_ROOM: ChatRoom = {
  id: DEFAULT_ROOM_ID,
  name: 'Ortak Genel Oda',
  description: 'Herkese açık sohbet ve dosya paylaşım odası.',
  accentColor: '#00A884',
  createdBy: 'system-guide',
  createdAt: new Date().toISOString(),
  pinnedMessageId: null,
};

export default function App() {
  const provider = useMemo(() => createChatProvider(), []);
  const [clientId] = useState<string>(() => getOrCreateClientId());
  const [nickname, setNickname] = useState<string>(() => getOrCreateNickname());
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => getStoredAvatarUrl());
  const [themePrefs, setThemePrefs] = useState<ThemePreferences>(() => loadThemePreferences());

  const [rooms, setRooms] = useState<ChatRoom[]>([FALLBACK_DEFAULT_ROOM]);
  const [activeRoomId, setActiveRoomId] = useState<string>(() => getStoredActiveRoomId());
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [activeCount, setActiveCount] = useState(1);
  const [participants, setParticipants] = useState<ActiveParticipant[]>([]);
  const [typingUsers, setTypingUsers] = useState<(TypingUser & { updatedAt: number })[]>([]);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const [maxFileSizeBytes, setMaxFileSizeBytes] = useState(
    DEFAULT_MAX_FILE_SIZE_MB * 1024 * 1024
  );
  const [maxFileSizeMb, setMaxFileSizeMb] = useState(DEFAULT_MAX_FILE_SIZE_MB);
  const [retentionDays, setRetentionDays] = useState(DEFAULT_RETENTION_DAYS);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [infraModalOpen, setInfraModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [roomModalState, setRoomModalState] = useState<{ open: boolean; room: ChatRoom | null }>({
    open: false,
    room: null,
  });
  const [lightboxMessage, setLightboxMessage] = useState<ChatMessage | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [quickEmojiMessageId, setQuickEmojiMessageId] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<ChatMessage | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<ChatMessage | null>(null);
  const [starredIds, setStarredIds] = useState<Set<string>>(() => loadStarredIds());

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [unreadWhileScrolledUp, setUnreadWhileScrolledUp] = useState(0);
  const [showScrollButton, setShowScrollButton] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const isNearBottomRef = useRef(true);
  const initialScrollDoneRef = useRef(false);
  const dragDepthRef = useRef(0);
  const seenSentIdsRef = useRef<Set<string>>(new Set());
  const activeRoomIdRef = useRef(activeRoomId);
  activeRoomIdRef.current = activeRoomId;

  // Apply and persist theme preferences
  useEffect(() => {
    applyThemeToDocument(themePrefs);
    saveThemePreferences(themePrefs);

    if (themePrefs.mode !== 'system' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => applyThemeToDocument(themePrefs);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [themePrefs]);

  // Global keyboard shortcuts: Ctrl/Cmd+K focuses search, Escape clears selection/menu
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'Escape') {
        if (selectedMessageId) setSelectedMessageId(null);
        if (quickEmojiMessageId) setQuickEmojiMessageId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedMessageId, quickEmojiMessageId]);

  // Auto-expire stale typing indicators after 4 seconds
  useEffect(() => {
    if (typingUsers.length === 0) return;
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 4000;
      setTypingUsers((prev) => prev.filter((t) => t.updatedAt >= cutoff));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [typingUsers.length]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setUnreadWhileScrolledUp(0);
    setShowScrollButton(false);
    isNearBottomRef.current = true;
  }, []);

  const jumpToMessage = useCallback((messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('ring-2', 'ring-[var(--accent)]', 'rounded-2xl');
    window.setTimeout(() => {
      el.classList.remove('ring-2', 'ring-[var(--accent)]', 'rounded-2xl');
    }, 1600);
  }, []);

  useEffect(() => {
    let active = true;
    provider.getConfig().then((cfg) => {
      if (!active) return;
      setMaxFileSizeBytes(cfg.maxFileSizeBytes);
      setMaxFileSizeMb(cfg.maxFileSizeMb);
      setRetentionDays(cfg.retentionDays || DEFAULT_RETENTION_DAYS);
    });
    return () => {
      active = false;
    };
  }, [provider]);

  useEffect(() => {
    const disconnect = provider.connect(clientId, nickname, avatarUrl, activeRoomIdRef.current, {
      onRoomsSynced: (nextRooms) => {
        if (nextRooms.length > 0) {
          setRooms(nextRooms);
          if (!nextRooms.some((r) => r.id === activeRoomIdRef.current)) {
            const fallback = nextRooms[0]?.id || DEFAULT_ROOM_ID;
            setActiveRoomId(fallback);
            saveActiveRoomId(fallback);
            provider.joinRoom(fallback);
          }
        }
      },
      onRoomDeleted: (deletedRoomId) => {
        setRooms((prev) => prev.filter((r) => r.id !== deletedRoomId));
        if (activeRoomIdRef.current === deletedRoomId) {
          setActiveRoomId(DEFAULT_ROOM_ID);
          saveActiveRoomId(DEFAULT_ROOM_ID);
          setSelectedMessageId(null);
          setEditingMessageId(null);
          setReplyingTo(null);
          provider.joinRoom(DEFAULT_ROOM_ID);
        }
      },
      onMessagesSnapshot: (initialMessages, roomId) => {
        if (roomId !== activeRoomIdRef.current) return;
        setMessages(initialMessages);
        setLoading(false);
        setConnectionError(null);
        if (!initialScrollDoneRef.current) {
          initialScrollDoneRef.current = true;
          window.requestAnimationFrame(() => {
            scrollToBottom('auto');
          });
        }
      },
      onMessageAdded: (incoming) => {
        if (incoming.roomId !== activeRoomIdRef.current) {
          setUnreadByRoom((prev) => ({
            ...prev,
            [incoming.roomId]: (prev[incoming.roomId] || 0) + 1,
          }));
          return;
        }

        let added = false;
        setMessages((prev) => {
          if (prev.some((m) => m.id === incoming.id)) {
            return prev;
          }
          added = true;
          return [...prev, incoming];
        });

        window.requestAnimationFrame(() => {
          if (!added) return;
          if (incoming.senderId === clientId || isNearBottomRef.current) {
            scrollToBottom('smooth');
          } else {
            setUnreadWhileScrolledUp((c) => c + 1);
            setShowScrollButton(true);
          }
        });
      },
      onMessageUpdated: (updated) => {
        if (updated.roomId !== activeRoomIdRef.current) return;
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      },
      onMessageDeleted: (deletedId, roomId) => {
        if (roomId && roomId !== activeRoomIdRef.current) return;
        setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        setSelectedMessageId((prev) => (prev === deletedId ? null : prev));
      },
      onReceiptsUpdated: (updates) => {
        if (updates.length === 0) return;
        const map = new Map(updates.map((u) => [u.id, u]));
        setMessages((prev) =>
          prev.map((m) => {
            const u = map.get(m.id);
            return u ? { ...m, deliveredTo: u.deliveredTo, seenBy: u.seenBy } : m;
          })
        );
      },
      onPresenceChange: (count, list) => {
        setActiveCount(count);
        setParticipants(list);
      },
      onTypingUpdate: (payload) => {
        if (payload.clientId === clientId) return;
        setTypingUsers((prev) => {
          const filtered = prev.filter(
            (t) => !(t.clientId === payload.clientId && t.roomId === payload.roomId)
          );
          if (!payload.isTyping) return filtered;
          return [
            ...filtered,
            {
              clientId: payload.clientId,
              nickname: payload.nickname,
              roomId: payload.roomId,
              updatedAt: Date.now(),
            },
          ];
        });
      },
      onStatusChange: (status) => {
        setConnectionStatus(status);
      },
      onError: (errMsg) => {
        setConnectionError(errMsg);
        setLoading(false);
      },
    });

    return disconnect;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, clientId, scrollToBottom]);

  // Mark visible incoming messages as "seen" (Görüldü)
  const syncVisibleReceipts = useCallback(() => {
    if (document.visibilityState !== 'visible' || connectionStatus !== 'connected') {
      return;
    }
    const unseenIds: string[] = [];
    for (const msg of messages) {
      if (msg.roomId !== activeRoomId) continue;
      if (msg.senderId === 'system-guide' || msg.senderId === clientId) continue;
      if (msg.seenBy?.includes(clientId)) continue;
      if (seenSentIdsRef.current.has(msg.id)) continue;
      seenSentIdsRef.current.add(msg.id);
      unseenIds.push(msg.id);
    }
    if (unseenIds.length > 0) {
      provider.markMessagesSeen(clientId, unseenIds);
    }
  }, [messages, activeRoomId, clientId, connectionStatus, provider]);

  useEffect(() => {
    syncVisibleReceipts();
  }, [syncVisibleReceipts]);

  useEffect(() => {
    const onVisibility = () => syncVisibleReceipts();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onVisibility);
    };
  }, [syncVisibleReceipts]);

  const handleUpdateNickname = (nextName: string) => {
    const saved = saveNickname(nextName);
    setNickname(saved);
    provider.updateProfile(clientId, saved, avatarUrl);
  };

  const handleUpdateAvatar = (nextUrl: string | null) => {
    const saved = saveAvatarUrl(nextUrl);
    setAvatarUrl(saved);
    provider.updateProfile(clientId, nickname, saved);
  };

  const handleSelectRoom = (nextRoomId: string) => {
    if (nextRoomId === activeRoomId) return;
    setActiveRoomId(nextRoomId);
    saveActiveRoomId(nextRoomId);
    setUnreadByRoom((prev) => ({ ...prev, [nextRoomId]: 0 }));
    setMessages([]);
    setLoading(true);
    setSelectedMessageId(null);
    setQuickEmojiMessageId(null);
    setEditingMessageId(null);
    setReplyingTo(null);
    setSearchQuery('');
    initialScrollDoneRef.current = false;
    provider.joinRoom(nextRoomId);
  };

  const handleCreateRoom = async (payload: {
    name: string;
    description: string;
    accentColor: string;
  }) => {
    const created = await provider.createRoom({
      ...payload,
      createdBy: clientId,
    });
    setRooms((prev) => (prev.some((r) => r.id === created.id) ? prev : [...prev, created]));
    handleSelectRoom(created.id);
  };

  const handleUpdateRoom = async (payload: {
    roomId: string;
    name: string;
    description: string;
  }) => {
    const updated = await provider.updateRoom({
      roomId: payload.roomId,
      actorId: clientId,
      name: payload.name,
      description: payload.description,
    });
    setRooms((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
  };

  const handleDeleteRoom = async (roomId: string) => {
    await provider.deleteRoom({ roomId, actorId: clientId });
    setRooms((prev) => prev.filter((r) => r.id !== roomId));
    if (activeRoomId === roomId) {
      handleSelectRoom(DEFAULT_ROOM_ID);
    }
  };

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 120;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowScrollButton(false);
      setUnreadWhileScrolledUp(0);
    } else if (distanceFromBottom > 260) {
      setShowScrollButton(true);
    }
  };

  const handleUploadFile = (file: File, callbacks?: UploadProgressCallbacks) => {
    return provider.uploadFile(file, callbacks);
  };

  const handleSendMessage = async (
    text: string,
    attachment: FileAttachment | null,
    options?: { linkPreview?: LinkPreview | null; skipLinkPreview?: boolean }
  ) => {
    const replyRef = replyingTo
      ? {
          messageId: replyingTo.id,
          senderName: replyingTo.senderName,
          text: replyingTo.text.slice(0, 140),
          attachmentName: replyingTo.attachment?.fileName ?? null,
        }
      : null;

    const created = await provider.sendMessage({
      roomId: activeRoomId,
      senderId: clientId,
      senderName: nickname,
      senderAvatarUrl: avatarUrl,
      text,
      attachment,
      linkPreview: options?.linkPreview ?? null,
      skipLinkPreview: options?.skipLinkPreview === true,
      replyTo: replyRef,
    });
    setReplyingTo(null);
    setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
    window.requestAnimationFrame(() => {
      scrollToBottom('smooth');
    });
  };

  const handleForwardToRoom = async (targetRoomId: string, sourceMsg: ChatMessage) => {
    const sourceRoomName = rooms.find((r) => r.id === sourceMsg.roomId)?.name || 'Sohbet';
    const created = await provider.sendMessage({
      roomId: targetRoomId,
      senderId: clientId,
      senderName: nickname,
      senderAvatarUrl: avatarUrl,
      text: sourceMsg.text,
      attachment: sourceMsg.attachment ?? null,
      linkPreview: sourceMsg.linkPreview ?? null,
      forwardedFrom: `${sourceMsg.senderName} (${sourceRoomName})`,
    });
    if (targetRoomId === activeRoomId) {
      setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      window.requestAnimationFrame(() => scrollToBottom('smooth'));
    } else {
      handleSelectRoom(targetRoomId);
    }
  };

  const handleEditMessage = useCallback(
    async (messageId: string, nextText: string) => {
      const updated = await provider.editMessage({
        messageId,
        senderId: clientId,
        text: nextText,
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                text: updated.text,
                linkPreview: updated.linkPreview ?? null,
                editedAt: updated.editedAt || new Date().toISOString(),
              }
            : m
        )
      );
    },
    [provider, clientId]
  );

  const handleReactMessage = useCallback(
    async (messageId: string, emoji: string) => {
      setSelectedMessageId(null);
      setQuickEmojiMessageId(null);
      const updated = await provider.reactToMessage({
        messageId,
        userId: clientId,
        emoji,
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions: updated.reactions } : m))
      );
    },
    [provider, clientId]
  );

  const handleDeleteMessage = useCallback(
    async (messageId: string) => {
      await provider.deleteMessage({
        messageId,
        senderId: clientId,
      });
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    },
    [provider, clientId]
  );

  const handleToggleStar = useCallback((messageId: string) => {
    setStarredIds((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) next.delete(messageId);
      else next.add(messageId);
      saveStarredIds(next);
      return next;
    });
  }, []);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || rooms[0] || FALLBACK_DEFAULT_ROOM,
    [rooms, activeRoomId]
  );

  const selectedMessage = useMemo(
    () => (selectedMessageId ? messages.find((m) => m.id === selectedMessageId) || null : null),
    [messages, selectedMessageId]
  );

  const mediaMessages = useMemo(
    () =>
      messages.filter(
        (m) =>
          (m.attachment?.kind === 'image' || m.attachment?.kind === 'video') &&
          Boolean(m.attachment.previewUrl)
      ),
    [messages]
  );

  const handleTogglePin = useCallback(
    async (message: ChatMessage) => {
      const isCurrentlyPinned = activeRoom.pinnedMessageId === message.id;
      const updated = await provider.updateRoom({
        roomId: activeRoom.id,
        actorId: clientId,
        pinnedMessageId: isCurrentlyPinned ? null : message.id,
      });
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
    },
    [provider, activeRoom.id, activeRoom.pinnedMessageId, clientId]
  );

  const handleSelectBubble = useCallback((m: ChatMessage) => {
    setQuickEmojiMessageId(null);
    setSelectedMessageId(m.id);
  }, []);

  const handleClearBubbleSelection = useCallback(() => {
    setSelectedMessageId(null);
  }, []);

  const handleOpenTelegramMenu = useCallback((m: ChatMessage) => {
    setSelectedMessageId(null);
    setQuickEmojiMessageId(m.id);
  }, []);

  const handleToggleBubbleMenu = useCallback((m: ChatMessage) => {
    setQuickEmojiMessageId((prevId) => (prevId === m.id ? null : m.id));
  }, []);

  const handleCloseBubbleMenu = useCallback(() => {
    setQuickEmojiMessageId(null);
  }, []);

  const handleCancelExternalEdit = useCallback(() => {
    setEditingMessageId(null);
  }, []);

  const handleStartEditBubble = useCallback((m: ChatMessage) => {
    setEditingMessageId(m.id);
  }, []);

  const handlePinBubble = useCallback(
    (m: ChatMessage) => {
      void handleTogglePin(m);
    },
    [handleTogglePin]
  );

  const handleTypingChange = useCallback(
    (typing: boolean) => {
      provider.sendTyping(activeRoomId, typing);
    },
    [provider, activeRoomId]
  );

  const pinnedMessage = useMemo(() => {
    if (!activeRoom.pinnedMessageId) return null;
    return messages.find((m) => m.id === activeRoom.pinnedMessageId) || null;
  }, [activeRoom.pinnedMessageId, messages]);

  const activeTypingUsers = useMemo(
    () => typingUsers.filter((t) => t.roomId === activeRoomId),
    [typingUsers, activeRoomId]
  );

  const hasFiles = (dataTransfer: DataTransfer | null): boolean => {
    if (!dataTransfer) return false;
    return Array.from(dataTransfer.types || []).includes('Files');
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      setDroppedFile(file);
    }
  };

  const normalizedSearch = searchQuery.trim().toLocaleLowerCase('tr');
  const matchingMessageIds = useMemo(() => {
    if (!normalizedSearch) return [];
    return messages
      .filter((m) => {
        const inText = m.text.toLocaleLowerCase('tr').includes(normalizedSearch);
        const inSender = m.senderName.toLocaleLowerCase('tr').includes(normalizedSearch);
        const inFile = m.attachment?.fileName.toLocaleLowerCase('tr').includes(normalizedSearch) ?? false;
        const inPreview =
          (m.linkPreview?.title.toLocaleLowerCase('tr').includes(normalizedSearch) ?? false) ||
          (m.linkPreview?.domain.toLocaleLowerCase('tr').includes(normalizedSearch) ?? false);
        return inText || inSender || inFile || inPreview;
      })
      .map((m) => m.id);
  }, [messages, normalizedSearch]);

  useEffect(() => {
    if (matchingMessageIds.length === 0) {
      setActiveMatchIndex(0);
      return;
    }
    const newestIdx = matchingMessageIds.length - 1;
    setActiveMatchIndex(newestIdx);
    const targetId = matchingMessageIds[newestIdx];
    window.requestAnimationFrame(() => {
      document.getElementById(`msg-${targetId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
  }, [matchingMessageIds]);

  const handleStepSearchMatch = (delta: -1 | 1) => {
    if (matchingMessageIds.length === 0) return;
    const nextIdx =
      (activeMatchIndex + delta + matchingMessageIds.length) % matchingMessageIds.length;
    setActiveMatchIndex(nextIdx);
    const targetId = matchingMessageIds[nextIdx];
    document.getElementById(`msg-${targetId}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  };

  const activeHighlightedId =
    normalizedSearch && matchingMessageIds.length > 0
      ? matchingMessageIds[activeMatchIndex] ?? null
      : null;

  return (
    <div className="h-[100dvh] w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] relative overflow-hidden lg:p-3 xl:p-4 flex items-center justify-center">
      {/* Ambient Glassmorphism Glows (Desktop) */}
      <div
        aria-hidden="true"
        className="hidden lg:block pointer-events-none absolute -top-36 -left-24 w-[480px] h-[480px] rounded-full blur-3xl opacity-80"
        style={{ background: 'var(--ambient-glow)' }}
      />
      <div
        aria-hidden="true"
        className="hidden lg:block pointer-events-none absolute -bottom-36 -right-24 w-[440px] h-[440px] rounded-full blur-3xl opacity-65"
        style={{ background: 'var(--ambient-glow)' }}
      />

      <div className="relative z-10 w-full h-full max-w-[1540px] flex overflow-hidden lg:rounded-3xl lg:border lg:border-[var(--border-strong)] lg:shadow-[0_24px_70px_rgba(0,0,0,0.45)] bg-[var(--bg-canvas)]/75 lg:backdrop-blur-md">
        {/* Left Desktop Sidebar & Mobile 3-line Menu Drawer */}
        <SidebarPanel
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          clientId={clientId}
          nickname={nickname}
          avatarUrl={avatarUrl}
          onUpdateNickname={handleUpdateNickname}
          onUpdateAvatar={handleUpdateAvatar}
          onUploadAvatarFile={handleUploadFile}
          rooms={rooms}
          activeRoomId={activeRoomId}
          unreadByRoom={unreadByRoom}
          onSelectRoom={handleSelectRoom}
          onOpenCreateRoom={() => setRoomModalState({ open: true, room: null })}
          onOpenEditRoom={(room) => setRoomModalState({ open: true, room })}
          participants={participants}
          messages={messages}
          starredIds={starredIds}
          onJumpToMessage={jumpToMessage}
          onPreviewImage={setLightboxMessage}
          onOpenThemeModal={() => setThemeModalOpen(true)}
          onOpenInfraModal={() => setInfraModalOpen(true)}
        />

        {/* Main Chat Viewport */}
        <main
          className={`flex-1 min-w-0 h-full flex flex-col relative wallpaper-${themePrefs.wallpaper}`}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <ChatHeader
            activeRoom={activeRoom}
            activeCount={activeCount}
            connectionStatus={connectionStatus}
            typingUsers={activeTypingUsers}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            matchCount={matchingMessageIds.length}
            activeMatchIndex={activeMatchIndex}
            onStepSearchMatch={handleStepSearchMatch}
            onOpenSidebar={() => setSidebarOpen(true)}
            onOpenRoomSettings={() => setRoomModalState({ open: true, room: activeRoom })}
            searchInputRef={searchInputRef}
            selectedMessage={selectedMessage}
            clientId={clientId}
            isSelectedStarred={selectedMessage ? starredIds.has(selectedMessage.id) : false}
            isSelectedPinned={selectedMessage ? activeRoom.pinnedMessageId === selectedMessage.id : false}
            onClearSelection={handleClearBubbleSelection}
            onReplySelected={setReplyingTo}
            onToggleStarSelected={handleToggleStar}
            onOpenInfoSelected={(m) => {
              setInfoMessage(m);
              setSelectedMessageId(null);
            }}
            onDeleteSelected={handleDeleteMessage}
            onForwardSelected={setForwardingMessage}
            onEditSelected={handleStartEditBubble}
            onTogglePinSelected={handlePinBubble}
          />

          {/* Pinned Message Banner */}
          {pinnedMessage && (
            <div className="px-4 py-2 glass-panel border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs shrink-0 z-10">
            <button
              type="button"
              onClick={() => jumpToMessage(pinnedMessage.id)}
              className="flex items-center gap-2 min-w-0 flex-1 text-left hover:opacity-80"
            >
              <Pin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="font-semibold text-[var(--accent)] shrink-0">Sabitlenen:</span>
              <span className="text-[var(--text-primary)] truncate">
                {pinnedMessage.text ||
                  (pinnedMessage.attachment
                    ? `📎 ${pinnedMessage.attachment.fileName}`
                    : 'Mesaj')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void handleTogglePin(pinnedMessage)}
              aria-label="Sabitlemeyi kaldır"
              className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Drag & Drop Overlay */}
        {isDraggingFile && (
          <div className="absolute inset-0 z-30 bg-black/65 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
            <div className="w-full max-w-md rounded-3xl border-2 border-dashed border-[var(--accent)] glass-panel p-8 text-center shadow-2xl">
              <UploadCloud className="w-10 h-10 text-[var(--accent)] mx-auto mb-3" />
              <p className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--text-primary)]">
                Dosyayı Sohbete Bırakın
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Her tür dosya uzantısı desteklenir (.dwg, .psd, .pdf, .zip, .apk, görsel, video vb.)
              </p>
            </div>
          </div>
        )}

        {/* Search Active Notice */}
        {normalizedSearch && (
          <div className="px-4 py-2 glass-panel border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs text-[var(--text-secondary)] shrink-0">
            <span>
              <strong className="text-[var(--text-primary)]">"{searchQuery}"</strong> için{' '}
              <span className="font-mono tabular-nums text-[var(--accent)]">{matchingMessageIds.length}</span>{' '}
              eşleşme bulundu
            </span>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-[var(--accent)] font-medium whitespace-nowrap hover:underline"
            >
              Aramayı temizle
            </button>
          </div>
        )}

        {/* Messages Feed */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          onClick={() => {
            if (selectedMessageId) setSelectedMessageId(null);
            if (quickEmojiMessageId) setQuickEmojiMessageId(null);
          }}
          className="flex-1 overflow-y-auto custom-scrollbar px-3 sm:px-6 md:px-10 py-4 space-y-2 relative"
        >
          {connectionError && (
            <div className="max-w-lg mx-auto my-3 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-500 dark:text-rose-200 text-center">
              {connectionError}
            </div>
          )}

          {loading ? (
            <div className="max-w-2xl mx-auto space-y-3 py-6">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`flex ${i % 2 === 1 ? 'justify-end' : 'justify-start'}`}
                >
                  <div className="h-16 w-64 sm:w-80 rounded-2xl bg-[var(--bg-elevated)]/70 animate-pulse" />
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] mb-3">
                <MessageSquarePlus className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                "{activeRoom.name}" odasında henüz mesaj yok.
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1 max-w-sm">
                İlk mesajı, sesli notu veya dosyayı göndererek sohbeti başlatabilirsiniz.
              </p>
            </div>
          ) : normalizedSearch && matchingMessageIds.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] mb-3">
                <SearchX className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Aramanızla eşleşen mesaj veya dosya bulunamadı.
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1 max-w-sm">
                Farklı bir anahtar kelime deneyin veya arama filtresini temizleyin.
              </p>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto space-y-1.5 pb-2">
              {messages.map((msg, index) => {
                const prev = index > 0 ? messages[index - 1] : null;
                const currentDay = getDayKey(msg.createdAt);
                const prevDay = prev ? getDayKey(prev.createdAt) : null;
                const showDayDivider = currentDay !== prevDay;
                const showSenderHeader =
                  showDayDivider || !prev || prev.senderId !== msg.senderId;

                return (
                  <div key={msg.id} className={showSenderHeader && index > 0 ? 'pt-2' : ''}>
                    {showDayDivider && (
                      <div className="flex justify-center my-4">
                        <span className="px-3 py-1 rounded-full glass-card text-[11px] font-medium text-[var(--text-muted)] shadow-xs">
                          {formatDayLabelTR(msg.createdAt)}
                        </span>
                      </div>
                    )}
                    <MessageBubble
                      message={msg}
                      clientId={clientId}
                      isOwn={msg.senderId === clientId}
                      isSelected={selectedMessageId === msg.id}
                      isTelegramMenuOpen={quickEmojiMessageId === msg.id}
                      hasAnySelection={selectedMessageId !== null}
                      isEditingExternal={editingMessageId === msg.id}
                      showSenderHeader={showSenderHeader}
                      isPinned={activeRoom.pinnedMessageId === msg.id}
                      isStarred={starredIds.has(msg.id)}
                      isNearTop={index < 2}
                      searchQuery={searchQuery}
                      isSearchHighlighted={activeHighlightedId === msg.id}
                      onSelectMessage={handleSelectBubble}
                      onClearSelection={handleClearBubbleSelection}
                      onOpenTelegramMenu={handleOpenTelegramMenu}
                      onToggleTelegramMenu={handleToggleBubbleMenu}
                      onCloseTelegramMenu={handleCloseBubbleMenu}
                      onCancelExternalEdit={handleCancelExternalEdit}
                      onPreviewImage={setLightboxMessage}
                      onReply={setReplyingTo}
                      onForward={setForwardingMessage}
                      onToggleStar={handleToggleStar}
                      onTogglePin={handlePinBubble}
                      onOpenInfo={setInfoMessage}
                      onStartEdit={handleStartEditBubble}
                      onReact={handleReactMessage}
                      onJumpToMessage={jumpToMessage}
                      onEditMessage={handleEditMessage}
                      onDeleteMessage={handleDeleteMessage}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Floating "Yeni mesajlar" / Jump to Bottom Button */}
        {showScrollButton && (
          <div className="absolute bottom-20 right-4 sm:right-8 z-20">
            <button
              type="button"
              onClick={() => scrollToBottom('smooth')}
              className="min-h-[42px] px-3.5 py-2 rounded-full glass-panel border border-[var(--border-strong)] shadow-xl text-xs font-medium text-[var(--text-primary)] flex items-center gap-2 transition-transform active:scale-95"
            >
              <ArrowDown className="w-4 h-4 text-[var(--accent)]" />
              <span>
                {unreadWhileScrolledUp > 0
                  ? `Yeni mesajlar (${unreadWhileScrolledUp})`
                  : 'En alta git'}
              </span>
            </button>
          </div>
        )}

        <ComposerBar
          maxFileSizeBytes={maxFileSizeBytes}
          maxFileSizeMb={maxFileSizeMb}
          droppedFile={droppedFile}
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
          onConsumeDroppedFile={() => setDroppedFile(null)}
          onTypingChange={handleTypingChange}
          onUploadFile={handleUploadFile}
          onSendMessage={handleSendMessage}
        />
      </main>
      </div>

      <RoomModal
        isOpen={roomModalState.open}
        editingRoom={roomModalState.room}
        clientId={clientId}
        onClose={() => setRoomModalState({ open: false, room: null })}
        onCreateRoom={handleCreateRoom}
        onUpdateRoom={handleUpdateRoom}
        onDeleteRoom={handleDeleteRoom}
      />

      <ForwardModal
        message={forwardingMessage}
        rooms={rooms}
        currentRoomId={activeRoomId}
        onClose={() => setForwardingMessage(null)}
        onForwardToRoom={handleForwardToRoom}
      />

      <MessageInfoModal
        message={infoMessage}
        onClose={() => setInfoMessage(null)}
      />

      <ThemeModal
        isOpen={themeModalOpen}
        onClose={() => setThemeModalOpen(false)}
        preferences={themePrefs}
        onChange={setThemePrefs}
      />

      <InfrastructureModal
        isOpen={infraModalOpen}
        onClose={() => setInfraModalOpen(false)}
        provider={provider}
        maxFileSizeMb={maxFileSizeMb}
        retentionDays={retentionDays}
      />

      <MediaLightbox
        message={lightboxMessage}
        mediaMessages={mediaMessages}
        onSelectMessage={setLightboxMessage}
        onClose={() => setLightboxMessage(null)}
      />
    </div>
  );
}

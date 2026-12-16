import {
  ALLOWED_EXTENSIONS,
  BLOCKED_EXTENSIONS,
  DEFAULT_MAX_FILE_SIZE_MB,
  DEFAULT_ROOM_ID,
} from '../../types/chat';
import type {
  ActiveParticipant,
  ChatMessage,
  ChatRoom,
  FileAttachment,
  LinkPreview,
  MessageReceiptUpdate,
  ReplyReference,
  ServerConfig,
} from '../../types/chat';
import type {
  ChatProvider,
  ChatSubscriptionHandlers,
  TypingUpdatePayload,
  UploadProgressCallbacks,
} from '../chatProvider';

const DIRECT_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024; // 4 MB

function uploadChunkWithXhr(
  uploadId: string,
  index: number,
  chunk: Blob,
  onChunkProgress: (loadedBytes: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    const handleAbort = () => xhr.abort();
    if (signal) {
      if (signal.aborted) {
        reject(new Error('Yükleme kullanıcı tarafından iptal edildi.'));
        return;
      }
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onChunkProgress(event.loaded);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', handleAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        onChunkProgress(chunk.size);
        resolve();
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as { error?: string };
          reject(new Error(parsed.error || `Parça yüklenemedi (HTTP ${xhr.status}).`));
        } catch {
          reject(new Error(`Parça yüklenemedi (HTTP ${xhr.status}).`));
        }
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', handleAbort);
      reject(new Error('Ağ hatası nedeniyle dosya parçası yüklenemedi.'));
    };

    xhr.onabort = () => {
      signal?.removeEventListener('abort', handleAbort);
      reject(new Error('Yükleme iptal edildi.'));
    };

    xhr.open('POST', `/api/upload/chunk?uploadId=${encodeURIComponent(uploadId)}&index=${index}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.send(chunk);
  });
}

export function createServerProvider(): ChatProvider {
  let activeSocket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let intentionallyClosed = false;
  let currentClientId = '';
  let currentNickname = '';
  let currentAvatarUrl: string | null = null;
  let currentRoomId = DEFAULT_ROOM_ID;
  let activeHandlers: ChatSubscriptionHandlers | null = null;

  const getConfig = async (): Promise<ServerConfig> => {
    try {
      const res = await fetch('/api/config');
      if (!res.ok) throw new Error('Yapılandırma alınamadı');
      return (await res.json()) as ServerConfig;
    } catch {
      return {
        maxFileSizeMb: DEFAULT_MAX_FILE_SIZE_MB,
        maxFileSizeBytes: DEFAULT_MAX_FILE_SIZE_MB * 1024 * 1024,
        retentionDays: 30,
        blockedExtensions: BLOCKED_EXTENSIONS,
        allowedExtensions: ALLOWED_EXTENSIONS,
      };
    }
  };

  const fetchRoomMessages = async (roomId: string) => {
    const targetRoom = roomId || DEFAULT_ROOM_ID;
    const handlers = activeHandlers;
    if (!handlers) return;
    try {
      const res = await fetch(`/api/messages?roomId=${encodeURIComponent(targetRoom)}&limit=300`);
      if (!res.ok) {
        throw new Error('Mesaj geçmişi yüklenemedi.');
      }
      const data = (await res.json()) as {
        messages: ChatMessage[];
        rooms?: ChatRoom[];
        activeCount: number;
        participants: ActiveParticipant[];
      };
      if (Array.isArray(data.rooms)) {
        handlers.onRoomsSynced(data.rooms);
      }
      handlers.onMessagesSnapshot(data.messages || [], targetRoom);
      handlers.onPresenceChange(data.activeCount ?? 1, data.participants || []);
    } catch (err) {
      handlers.onError(err instanceof Error ? err.message : 'Sunucu bağlantısı kurulamadı.');
    }
  };

  const connect = (
    clientId: string,
    nickname: string,
    avatarUrl: string | null,
    roomId: string,
    handlers: ChatSubscriptionHandlers
  ): (() => void) => {
    intentionallyClosed = false;
    currentClientId = clientId;
    currentNickname = nickname;
    currentAvatarUrl = avatarUrl;
    currentRoomId = roomId || DEFAULT_ROOM_ID;
    activeHandlers = handlers;
    let attempt = 0;

    void fetchRoomMessages(currentRoomId);

    const openSocket = () => {
      if (intentionallyClosed) return;
      handlers.onStatusChange(attempt === 0 ? 'connecting' : 'reconnecting');

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      activeSocket = ws;

      ws.onopen = () => {
        attempt = 0;
        handlers.onStatusChange('connected');
        ws.send(
          JSON.stringify({
            type: 'client:hello',
            payload: {
              clientId: currentClientId,
              nickname: currentNickname,
              avatarUrl: currentAvatarUrl,
              roomId: currentRoomId,
            },
          })
        );
        void fetchRoomMessages(currentRoomId);
      };

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data)) as {
            type: string;
            payload: unknown;
          };
          if (parsed.type === 'rooms:synced' && Array.isArray(parsed.payload)) {
            handlers.onRoomsSynced(parsed.payload as ChatRoom[]);
          } else if (parsed.type === 'room:deleted' && parsed.payload) {
            const p = parsed.payload as { roomId?: string };
            if (p.roomId) handlers.onRoomDeleted(p.roomId);
          } else if (parsed.type === 'message:created' && parsed.payload) {
            handlers.onMessageAdded(parsed.payload as ChatMessage);
          } else if (parsed.type === 'message:updated' && parsed.payload) {
            handlers.onMessageUpdated(parsed.payload as ChatMessage);
          } else if (parsed.type === 'message:deleted' && parsed.payload) {
            const p = parsed.payload as { id?: string; roomId?: string };
            if (p.id) handlers.onMessageDeleted(p.id, p.roomId);
          } else if (parsed.type === 'message:receipts' && Array.isArray(parsed.payload)) {
            handlers.onReceiptsUpdated(parsed.payload as MessageReceiptUpdate[]);
          } else if (parsed.type === 'presence:update' && parsed.payload) {
            const p = parsed.payload as {
              activeCount: number;
              participants: ActiveParticipant[];
            };
            handlers.onPresenceChange(p.activeCount, p.participants);
          } else if (parsed.type === 'typing:update' && parsed.payload) {
            handlers.onTypingUpdate(parsed.payload as TypingUpdatePayload);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        handlers.onStatusChange('reconnecting');
      };

      ws.onclose = () => {
        activeSocket = null;
        if (intentionallyClosed) return;
        attempt += 1;
        handlers.onStatusChange('reconnecting');
        const delayMs = Math.min(1000 * Math.pow(1.6, attempt - 1), 10000);
        reconnectTimer = window.setTimeout(openSocket, delayMs);
      };
    };

    openSocket();

    return () => {
      intentionallyClosed = true;
      activeHandlers = null;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (activeSocket) {
        activeSocket.close();
        activeSocket = null;
      }
    };
  };

  const updateProfile = (clientId: string, nickname: string, avatarUrl: string | null) => {
    currentClientId = clientId;
    currentNickname = nickname;
    currentAvatarUrl = avatarUrl;
    if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
      activeSocket.send(
        JSON.stringify({
          type: 'client:profile',
          payload: { clientId, nickname, avatarUrl, roomId: currentRoomId },
        })
      );
    }
  };

  const joinRoom = (roomId: string) => {
    currentRoomId = roomId || DEFAULT_ROOM_ID;
    if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
      activeSocket.send(
        JSON.stringify({
          type: 'client:join_room',
          payload: {
            clientId: currentClientId,
            nickname: currentNickname,
            avatarUrl: currentAvatarUrl,
            roomId: currentRoomId,
          },
        })
      );
    }
    void fetchRoomMessages(currentRoomId);
  };

  const createRoom = async (payload: {
    name: string;
    description: string;
    accentColor: string;
    createdBy: string;
  }): Promise<ChatRoom> => {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { room?: ChatRoom; error?: string };
    if (!res.ok || !data.room) {
      throw new Error(data.error || 'Oda oluşturulamadı.');
    }
    return data.room;
  };

  const updateRoom = async (payload: {
    roomId: string;
    actorId: string;
    name?: string;
    description?: string;
    pinnedMessageId?: string | null;
  }): Promise<ChatRoom> => {
    const res = await fetch(`/api/rooms/${encodeURIComponent(payload.roomId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorId: payload.actorId,
        ...(payload.name !== undefined ? { name: payload.name } : {}),
        ...(payload.description !== undefined ? { description: payload.description } : {}),
        ...(payload.pinnedMessageId !== undefined
          ? { pinnedMessageId: payload.pinnedMessageId }
          : {}),
      }),
    });
    const data = (await res.json()) as { room?: ChatRoom; error?: string };
    if (!res.ok || !data.room) {
      throw new Error(data.error || 'Oda güncellenemedi.');
    }
    return data.room;
  };

  const deleteRoom = async (payload: { roomId: string; actorId: string }): Promise<void> => {
    const res = await fetch(
      `/api/rooms/${encodeURIComponent(payload.roomId)}?actorId=${encodeURIComponent(payload.actorId)}`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorId: payload.actorId }),
      }
    );
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Oda silinemedi.');
    }
  };

  const uploadSmallFileDirect = (
    file: File,
    callbacks?: UploadProgressCallbacks
  ): Promise<FileAttachment> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      formData.append('file', file);

      const handleAbort = () => xhr.abort();

      if (callbacks?.signal) {
        if (callbacks.signal.aborted) {
          reject(new Error('Yükleme kullanıcı tarafından iptal edildi.'));
          return;
        }
        callbacks.signal.addEventListener('abort', handleAbort, { once: true });
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && callbacks?.onProgress) {
          const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
          callbacks.onProgress(percent);
        }
      };

      xhr.onload = () => {
        callbacks?.signal?.removeEventListener('abort', handleAbort);
        try {
          const data = JSON.parse(xhr.responseText || '{}') as {
            attachment?: FileAttachment;
            error?: string;
          };
          if (xhr.status >= 200 && xhr.status < 300 && data.attachment) {
            callbacks?.onProgress?.(100);
            resolve(data.attachment);
          } else {
            reject(new Error(data.error || `Dosya yüklenemedi (HTTP ${xhr.status}).`));
          }
        } catch {
          reject(new Error(`Sunucu yanıtı işlenemedi (HTTP ${xhr.status}).`));
        }
      };

      xhr.onerror = () => {
        callbacks?.signal?.removeEventListener('abort', handleAbort);
        reject(new Error('Ağ hatası nedeniyle dosya yüklenemedi.'));
      };

      xhr.onabort = () => {
        callbacks?.signal?.removeEventListener('abort', handleAbort);
        reject(new Error('Yükleme iptal edildi.'));
      };

      xhr.open('POST', '/api/upload');
      xhr.send(formData);
    });
  };

  const uploadLargeFileChunked = async (
    file: File,
    callbacks?: UploadProgressCallbacks
  ): Promise<FileAttachment> => {
    const initRes = await fetch('/api/upload/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/octet-stream',
      }),
      signal: callbacks?.signal,
    });

    const initData = (await initRes.json()) as {
      uploadId?: string;
      chunkSize?: number;
      error?: string;
    };
    if (!initRes.ok || !initData.uploadId) {
      throw new Error(initData.error || 'Yükleme oturumu başlatılamadı.');
    }

    const uploadId = initData.uploadId;
    const chunkSize = initData.chunkSize || DIRECT_UPLOAD_THRESHOLD_BYTES;
    const totalChunks = Math.ceil(file.size / chunkSize);
    let completedBytes = 0;

    for (let index = 0; index < totalChunks; index += 1) {
      const start = index * chunkSize;
      const end = Math.min(start + chunkSize, file.size);
      const slice = file.slice(start, end);

      await uploadChunkWithXhr(
        uploadId,
        index,
        slice,
        (loadedInChunk) => {
          const totalLoaded = Math.min(file.size, completedBytes + loadedInChunk);
          const pct = Math.min(99, Math.round((totalLoaded / file.size) * 100));
          callbacks?.onProgress?.(pct);
        },
        callbacks?.signal
      );

      completedBytes += slice.size;
    }

    const completeRes = await fetch('/api/upload/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uploadId, totalChunks }),
      signal: callbacks?.signal,
    });

    const completeData = (await completeRes.json()) as {
      attachment?: FileAttachment;
      error?: string;
    };
    if (!completeRes.ok || !completeData.attachment) {
      throw new Error(completeData.error || 'Dosya birleştirme başarısız oldu.');
    }

    callbacks?.onProgress?.(100);
    return completeData.attachment;
  };

  const uploadFile = async (
    file: File,
    callbacks?: UploadProgressCallbacks
  ): Promise<FileAttachment> => {
    if (file.size <= DIRECT_UPLOAD_THRESHOLD_BYTES) {
      return uploadSmallFileDirect(file, callbacks);
    }
    return uploadLargeFileChunked(file, callbacks);
  };

  const sendMessage = async (payload: {
    roomId: string;
    senderId: string;
    senderName: string;
    senderAvatarUrl?: string | null;
    text: string;
    attachment?: FileAttachment | null;
    linkPreview?: LinkPreview | null;
    skipLinkPreview?: boolean;
    replyTo?: ReplyReference | null;
    forwardedFrom?: string | null;
  }): Promise<ChatMessage> => {
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId: payload.roomId || DEFAULT_ROOM_ID,
        senderId: payload.senderId,
        senderName: payload.senderName,
        senderAvatarUrl: payload.senderAvatarUrl ?? null,
        text: payload.text,
        attachmentId: payload.attachment?.id ?? null,
        linkPreview: payload.linkPreview ?? null,
        skipLinkPreview: payload.skipLinkPreview === true,
        replyTo: payload.replyTo ?? null,
        forwardedFrom: payload.forwardedFrom ?? null,
      }),
    });

    const data = (await res.json()) as { message?: ChatMessage; error?: string };
    if (!res.ok || !data.message) {
      throw new Error(data.error || 'Mesaj gönderilemedi.');
    }
    return data.message;
  };

  const editMessage = async (payload: {
    messageId: string;
    senderId: string;
    text: string;
  }): Promise<ChatMessage> => {
    const res = await fetch(`/api/messages/${encodeURIComponent(payload.messageId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        senderId: payload.senderId,
        text: payload.text,
      }),
    });

    const data = (await res.json()) as { message?: ChatMessage; error?: string };
    if (!res.ok || !data.message) {
      throw new Error(data.error || 'Mesaj düzenlenemedi.');
    }
    return data.message;
  };

  const reactToMessage = async (payload: {
    messageId: string;
    userId: string;
    emoji: string;
  }): Promise<ChatMessage> => {
    const res = await fetch(`/api/messages/${encodeURIComponent(payload.messageId)}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: payload.userId,
        emoji: payload.emoji,
      }),
    });

    const data = (await res.json()) as { message?: ChatMessage; error?: string };
    if (!res.ok || !data.message) {
      throw new Error(data.error || 'Tepki eklenemedi.');
    }
    return data.message;
  };

  const deleteMessage = async (payload: {
    messageId: string;
    senderId: string;
  }): Promise<void> => {
    const res = await fetch(
      `/api/messages/${encodeURIComponent(payload.messageId)}?senderId=${encodeURIComponent(payload.senderId)}`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId: payload.senderId }),
      }
    );

    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      throw new Error(data.error || 'Mesaj silinemedi.');
    }
  };

  const markMessagesSeen = (clientId: string, messageIds: string[]) => {
    if (messageIds.length === 0) return;
    if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
      activeSocket.send(
        JSON.stringify({
          type: 'message:seen',
          payload: { clientId, messageIds },
        })
      );
    }
  };

  const sendTyping = (roomId: string, isTyping: boolean) => {
    if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
      activeSocket.send(
        JSON.stringify({
          type: 'typing:state',
          payload: { roomId, isTyping },
        })
      );
    }
  };

  return {
    kind: 'server',
    label: 'Express + WebSocket + Kalıcı Disk Depolama',
    storageDescription:
      'Mesajlar sunucudaki kalıcı veritabanında (data/chat-db.json), dosyalar sunucu diskinde (data/uploads) saklanır ve WebSocket üzerinden gerçek zamanlı yayınlanır. Veriler en fazla 30 gün saklanır.',
    getConfig,
    connect,
    updateProfile,
    joinRoom,
    fetchRoomMessages,
    createRoom,
    updateRoom,
    deleteRoom,
    uploadFile,
    sendMessage,
    editMessage,
    reactToMessage,
    deleteMessage,
    markMessagesSeen,
    sendTyping,
  };
}

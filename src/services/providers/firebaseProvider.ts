import { initializeApp, getApps } from 'firebase/app';
import {
  Timestamp,
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  getDownloadURL,
  getStorage,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import {
  ALLOWED_EXTENSIONS,
  BLOCKED_EXTENSIONS,
  DEFAULT_MAX_FILE_SIZE_MB,
  DEFAULT_RETENTION_DAYS,
  DEFAULT_ROOM_ID,
  classifyAttachmentKind,
  getFileExtension,
} from '../../types/chat';
import type {
  ActiveParticipant,
  ChatMessage,
  ChatRoom,
  FileAttachment,
  LinkPreview,
  ReplyReference,
  ServerConfig,
} from '../../types/chat';
import type {
  ChatProvider,
  ChatSubscriptionHandlers,
  UploadProgressCallbacks,
} from '../chatProvider';

export interface FirebaseEnvStatus {
  configured: boolean;
  missingVars: string[];
}

export function getFirebaseEnvStatus(): FirebaseEnvStatus {
  const required = [
    ['VITE_FIREBASE_API_KEY', import.meta.env.VITE_FIREBASE_API_KEY],
    ['VITE_FIREBASE_AUTH_DOMAIN', import.meta.env.VITE_FIREBASE_AUTH_DOMAIN],
    ['VITE_FIREBASE_PROJECT_ID', import.meta.env.VITE_FIREBASE_PROJECT_ID],
    ['VITE_FIREBASE_STORAGE_BUCKET', import.meta.env.VITE_FIREBASE_STORAGE_BUCKET],
    ['VITE_FIREBASE_MESSAGING_SENDER_ID', import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID],
    ['VITE_FIREBASE_APP_ID', import.meta.env.VITE_FIREBASE_APP_ID],
  ] as const;

  const missingVars = required
    .filter(([, val]) => !val || String(val).trim() === '')
    .map(([key]) => key);

  return {
    configured:
      Boolean(import.meta.env.VITE_FIREBASE_API_KEY) &&
      Boolean(import.meta.env.VITE_FIREBASE_PROJECT_ID) &&
      Boolean(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
    missingVars,
  };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseEnvStatus().configured;
}

const DEFAULT_ROOM: ChatRoom = {
  id: DEFAULT_ROOM_ID,
  name: 'Ortak Genel Oda',
  description: 'Herkese açık sohbet ve dosya paylaşım odası.',
  accentColor: '#00A884',
  createdBy: 'system-guide',
  createdAt: new Date().toISOString(),
  pinnedMessageId: null,
};

export function createFirebaseProvider(): ChatProvider {
  const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };

  const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const storage = getStorage(app);

  let currentClientId = '';
  let currentNickname = '';
  let currentAvatarUrl: string | null = null;
  let currentRoomId = DEFAULT_ROOM_ID;
  let unsubscribeRoomMsgs: (() => void) | null = null;
  let currentHandlers: ChatSubscriptionHandlers | null = null;

  const getConfig = async (): Promise<ServerConfig> => ({
    maxFileSizeMb: DEFAULT_MAX_FILE_SIZE_MB,
    maxFileSizeBytes: DEFAULT_MAX_FILE_SIZE_MB * 1024 * 1024,
    retentionDays: DEFAULT_RETENTION_DAYS,
    blockedExtensions: BLOCKED_EXTENSIONS,
    allowedExtensions: ALLOWED_EXTENSIONS,
  });

  const subscribeRoomMessages = (roomId: string) => {
    if (unsubscribeRoomMsgs) {
      unsubscribeRoomMsgs();
      unsubscribeRoomMsgs = null;
    }
    if (!currentHandlers) return;
    const handlers = currentHandlers;
    const targetRoom = roomId || DEFAULT_ROOM_ID;

    const messagesQuery = query(
      collection(db, 'public_messages'),
      where('roomId', '==', targetRoom),
      orderBy('createdAt', 'asc'),
      limit(200)
    );

    unsubscribeRoomMsgs = onSnapshot(
      messagesQuery,
      (snapshot) => {
        handlers.onStatusChange('connected');
        const list: ChatMessage[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const ts = data.createdAt instanceof Timestamp
            ? data.createdAt.toDate().toISOString()
            : typeof data.createdAt === 'string'
              ? data.createdAt
              : new Date().toISOString();
          return {
            id: docSnap.id,
            roomId: String(data.roomId || targetRoom),
            senderId: String(data.senderId || ''),
            senderName: String(data.senderName || 'Misafir'),
            senderAvatarUrl: typeof data.senderAvatarUrl === 'string' ? data.senderAvatarUrl : null,
            text: String(data.text || ''),
            attachment: (data.attachment as FileAttachment | null) ?? null,
            linkPreview: (data.linkPreview as LinkPreview | null) ?? null,
            replyTo: (data.replyTo as ReplyReference | null) ?? null,
            reactions: (data.reactions as Record<string, string[]>) || {},
            forwardedFrom: typeof data.forwardedFrom === 'string' ? data.forwardedFrom : null,
            createdAt: ts,
            editedAt: typeof data.editedAt === 'string' ? data.editedAt : null,
            deliveredTo: Array.isArray(data.deliveredTo) ? (data.deliveredTo as string[]) : [],
            seenBy: Array.isArray(data.seenBy) ? (data.seenBy as string[]) : [],
          };
        });
        handlers.onMessagesSnapshot(list, targetRoom);
      },
      (err) => {
        handlers.onStatusChange('error');
        handlers.onError(`Firestore bağlantı hatası: ${err.message}`);
      }
    );
  };

  const connect = (
    clientId: string,
    nickname: string,
    avatarUrl: string | null,
    roomId: string,
    handlers: ChatSubscriptionHandlers
  ): (() => void) => {
    currentClientId = clientId;
    currentNickname = nickname;
    currentAvatarUrl = avatarUrl;
    currentRoomId = roomId || DEFAULT_ROOM_ID;
    currentHandlers = handlers;
    handlers.onStatusChange('connecting');

    subscribeRoomMessages(currentRoomId);

    const roomsQuery = query(collection(db, 'public_rooms'), limit(40));
    const unsubscribeRooms = onSnapshot(roomsQuery, (snapshot) => {
      const list: ChatRoom[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name || 'Oda'),
          description: String(d.description || ''),
          accentColor: String(d.accentColor || '#00A884'),
          createdBy: String(d.createdBy || 'system-guide'),
          createdAt: String(d.createdAt || new Date().toISOString()),
          pinnedMessageId: typeof d.pinnedMessageId === 'string' ? d.pinnedMessageId : null,
        };
      });
      if (!list.some((r) => r.id === DEFAULT_ROOM_ID)) {
        list.unshift(DEFAULT_ROOM);
      }
      handlers.onRoomsSynced(list);
    });

    const presenceDocRef = doc(db, 'public_presence', clientId);
    const heartbeat = () => {
      void setDoc(
        presenceDocRef,
        {
          clientId: currentClientId,
          nickname: currentNickname,
          avatarUrl: currentAvatarUrl,
          roomId: currentRoomId,
          joinedAt: new Date().toISOString(),
          lastSeenMs: Date.now(),
        },
        { merge: true }
      ).catch(() => undefined);
    };
    heartbeat();
    const timer = window.setInterval(heartbeat, 25_000);

    const presenceQuery = query(collection(db, 'public_presence'), limit(100));
    const unsubscribePresence = onSnapshot(presenceQuery, (snapshot) => {
      const cutoff = Date.now() - 60_000;
      const active: ActiveParticipant[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (typeof d.lastSeenMs === 'number' && d.lastSeenMs >= cutoff) {
          active.push({
            clientId: String(d.clientId || docSnap.id),
            nickname: String(d.nickname || 'Misafir'),
            avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : null,
            roomId: String(d.roomId || DEFAULT_ROOM_ID),
            joinedAt: String(d.joinedAt || new Date().toISOString()),
          });
        }
      });
      handlers.onPresenceChange(Math.max(active.length, 1), active);
    });

    return () => {
      window.clearInterval(timer);
      if (unsubscribeRoomMsgs) unsubscribeRoomMsgs();
      unsubscribeRooms();
      unsubscribePresence();
      currentHandlers = null;
      void deleteDoc(presenceDocRef).catch(() => undefined);
    };
  };

  const updateProfile = (clientId: string, nickname: string, avatarUrl: string | null) => {
    currentClientId = clientId;
    currentNickname = nickname;
    currentAvatarUrl = avatarUrl;
    void setDoc(
      doc(db, 'public_presence', clientId),
      { clientId, nickname, avatarUrl, roomId: currentRoomId, lastSeenMs: Date.now() },
      { merge: true }
    ).catch(() => undefined);
  };

  const joinRoom = (roomId: string) => {
    currentRoomId = roomId || DEFAULT_ROOM_ID;
    subscribeRoomMessages(currentRoomId);
    if (currentClientId) {
      updateProfile(currentClientId, currentNickname, currentAvatarUrl);
    }
  };

  const fetchRoomMessages = async (roomId: string) => {
    subscribeRoomMessages(roomId);
  };

  const createRoom = async (payload: {
    name: string;
    description: string;
    accentColor: string;
    createdBy: string;
  }): Promise<ChatRoom> => {
    const roomId = `room-${crypto.randomUUID().slice(0, 8)}`;
    const room: ChatRoom = {
      id: roomId,
      name: payload.name,
      description: payload.description || 'Herkese açık sohbet odası.',
      accentColor: payload.accentColor || '#00A884',
      createdBy: payload.createdBy,
      createdAt: new Date().toISOString(),
      pinnedMessageId: null,
    };
    await setDoc(doc(db, 'public_rooms', roomId), room);
    return room;
  };

  const updateRoom = async (payload: {
    roomId: string;
    actorId: string;
    name?: string;
    description?: string;
    pinnedMessageId?: string | null;
  }): Promise<ChatRoom> => {
    const refDoc = doc(db, 'public_rooms', payload.roomId);
    const patchData: Record<string, unknown> = {};
    if (payload.name !== undefined) patchData.name = payload.name;
    if (payload.description !== undefined) patchData.description = payload.description;
    if (payload.pinnedMessageId !== undefined) patchData.pinnedMessageId = payload.pinnedMessageId;
    await setDoc(refDoc, patchData, { merge: true });
    const snap = await getDoc(refDoc);
    const data = snap.data() || {};
    return {
      id: payload.roomId,
      name: String(data.name || payload.name || 'Oda'),
      description: String(data.description || payload.description || ''),
      accentColor: String(data.accentColor || '#00A884'),
      createdBy: String(data.createdBy || payload.actorId),
      createdAt: String(data.createdAt || new Date().toISOString()),
      pinnedMessageId: typeof data.pinnedMessageId === 'string' ? data.pinnedMessageId : null,
    };
  };

  const deleteRoom = async (payload: { roomId: string }): Promise<void> => {
    if (payload.roomId === DEFAULT_ROOM_ID) return;
    await deleteDoc(doc(db, 'public_rooms', payload.roomId));
  };

  const uploadFile = (
    file: File,
    callbacks?: UploadProgressCallbacks
  ): Promise<FileAttachment> => {
    return new Promise((resolve, reject) => {
      const ext = getFileExtension(file.name);
      const id = crypto.randomUUID();
      const storageRef = ref(storage, `public_uploads/${id}_${file.name}`);
      const task = uploadBytesResumable(storageRef, file, {
        contentType: file.type || 'application/octet-stream',
      });

      const handleAbort = () => {
        task.cancel();
      };
      callbacks?.signal?.addEventListener('abort', handleAbort, { once: true });

      task.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0 && callbacks?.onProgress) {
            const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
            callbacks.onProgress(pct);
          }
        },
        (error) => {
          callbacks?.signal?.removeEventListener('abort', handleAbort);
          reject(new Error(`Firebase Storage yükleme hatası: ${error.message}`));
        },
        async () => {
          callbacks?.signal?.removeEventListener('abort', handleAbort);
          try {
            const url = await getDownloadURL(task.snapshot.ref);
            const kind = classifyAttachmentKind(ext, file.type);
            resolve({
              id,
              fileName: file.name,
              fileSize: file.size,
              mimeType: file.type || 'application/octet-stream',
              extension: ext,
              kind,
              downloadUrl: url,
              previewUrl: kind === 'image' || kind === 'video' || kind === 'audio' ? url : undefined,
              uploadedAt: new Date().toISOString(),
            });
          } catch (err) {
            reject(err instanceof Error ? err : new Error('İndirme bağlantısı alınamadı.'));
          }
        }
      );
    });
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
    const expiresAt = Timestamp.fromMillis(
      Date.now() + DEFAULT_RETENTION_DAYS * 24 * 60 * 60 * 1000
    );
    const roomId = payload.roomId || DEFAULT_ROOM_ID;
    const finalPreview = payload.skipLinkPreview ? null : payload.linkPreview ?? null;
    const docRef = await addDoc(collection(db, 'public_messages'), {
      roomId,
      senderId: payload.senderId,
      senderName: payload.senderName,
      senderAvatarUrl: payload.senderAvatarUrl ?? null,
      text: payload.text,
      attachment: payload.attachment ?? null,
      linkPreview: finalPreview,
      replyTo: payload.replyTo ?? null,
      reactions: {},
      forwardedFrom: payload.forwardedFrom ?? null,
      createdAt: serverTimestamp(),
      editedAt: null,
      deliveredTo: [],
      seenBy: [],
      expiresAt,
    });
    return {
      id: docRef.id,
      roomId,
      senderId: payload.senderId,
      senderName: payload.senderName,
      senderAvatarUrl: payload.senderAvatarUrl ?? null,
      text: payload.text,
      attachment: payload.attachment ?? null,
      linkPreview: finalPreview,
      replyTo: payload.replyTo ?? null,
      reactions: {},
      forwardedFrom: payload.forwardedFrom ?? null,
      createdAt: new Date().toISOString(),
      editedAt: null,
      deliveredTo: [],
      seenBy: [],
    };
  };

  const editMessage = async (payload: {
    messageId: string;
    senderId: string;
    text: string;
  }): Promise<ChatMessage> => {
    const editedAt = new Date().toISOString();
    await updateDoc(doc(db, 'public_messages', payload.messageId), {
      text: payload.text,
      editedAt,
    });
    return {
      id: payload.messageId,
      roomId: currentRoomId,
      senderId: payload.senderId,
      senderName: currentNickname,
      text: payload.text,
      createdAt: editedAt,
      editedAt,
    };
  };

  const reactToMessage = async (payload: {
    messageId: string;
    userId: string;
    emoji: string;
  }): Promise<ChatMessage> => {
    const refDoc = doc(db, 'public_messages', payload.messageId);
    const snap = await getDoc(refDoc);
    const data = snap.data() || {};
    const reactions = { ...((data.reactions as Record<string, string[]>) || {}) };
    const users = reactions[payload.emoji] ? [...reactions[payload.emoji]] : [];
    const idx = users.indexOf(payload.userId);
    if (idx >= 0) users.splice(idx, 1);
    else users.push(payload.userId);
    if (users.length === 0) delete reactions[payload.emoji];
    else reactions[payload.emoji] = users;
    await updateDoc(refDoc, { reactions });
    return {
      id: payload.messageId,
      roomId: String(data.roomId || currentRoomId),
      senderId: String(data.senderId || ''),
      senderName: String(data.senderName || ''),
      text: String(data.text || ''),
      reactions,
      createdAt: new Date().toISOString(),
    };
  };

  const deleteMessage = async (payload: {
    messageId: string;
    senderId: string;
  }): Promise<void> => {
    await deleteDoc(doc(db, 'public_messages', payload.messageId));
  };

  const markMessagesSeen = (clientId: string, messageIds: string[]) => {
    for (const id of messageIds.slice(0, 20)) {
      void updateDoc(doc(db, 'public_messages', id), {
        deliveredTo: arrayUnion(clientId),
        seenBy: arrayUnion(clientId),
      }).catch(() => undefined);
    }
  };

  const sendTyping = () => {
    // Optional typing signal for Firebase adapter
  };

  return {
    kind: 'firebase',
    label: 'Firebase Firestore + Firebase Storage',
    storageDescription:
      'Mesajlar Firebase Firestore üzerinde gerçek zamanlı senkronize edilir, dosyalar Firebase Storage alanında kalıcı olarak barındırılır.',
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

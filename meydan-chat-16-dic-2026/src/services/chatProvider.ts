import type {
  ActiveParticipant,
  ChatMessage,
  ChatRoom,
  ConnectionStatus,
  FileAttachment,
  LinkPreview,
  MessageReceiptUpdate,
  ReplyReference,
  ServerConfig,
  StorageProviderKind,
} from '../types/chat';
import { createFirebaseProvider, isFirebaseConfigured } from './providers/firebaseProvider';
import { createServerProvider } from './providers/serverProvider';

export interface UploadProgressCallbacks {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface TypingUpdatePayload {
  clientId: string;
  nickname: string;
  roomId: string;
  isTyping: boolean;
}

export interface ChatSubscriptionHandlers {
  onRoomsSynced: (rooms: ChatRoom[]) => void;
  onRoomDeleted: (roomId: string) => void;
  onMessagesSnapshot: (messages: ChatMessage[], roomId: string) => void;
  onMessageAdded: (message: ChatMessage) => void;
  onMessageUpdated: (message: ChatMessage) => void;
  onMessageDeleted: (messageId: string, roomId?: string) => void;
  onReceiptsUpdated: (updates: MessageReceiptUpdate[]) => void;
  onPresenceChange: (activeCount: number, participants: ActiveParticipant[]) => void;
  onTypingUpdate: (payload: TypingUpdatePayload) => void;
  onStatusChange: (status: ConnectionStatus) => void;
  onError: (message: string) => void;
}

export interface ChatProvider {
  readonly kind: StorageProviderKind;
  readonly label: string;
  readonly storageDescription: string;
  getConfig: () => Promise<ServerConfig>;
  connect: (
    clientId: string,
    nickname: string,
    avatarUrl: string | null,
    roomId: string,
    handlers: ChatSubscriptionHandlers
  ) => () => void;
  updateProfile: (clientId: string, nickname: string, avatarUrl: string | null) => void;
  joinRoom: (roomId: string) => void;
  fetchRoomMessages: (roomId: string) => Promise<void>;
  createRoom: (payload: {
    name: string;
    description: string;
    accentColor: string;
    createdBy: string;
  }) => Promise<ChatRoom>;
  updateRoom: (payload: {
    roomId: string;
    actorId: string;
    name?: string;
    description?: string;
    pinnedMessageId?: string | null;
  }) => Promise<ChatRoom>;
  deleteRoom: (payload: { roomId: string; actorId: string }) => Promise<void>;
  uploadFile: (
    file: File,
    callbacks?: UploadProgressCallbacks
  ) => Promise<FileAttachment>;
  sendMessage: (payload: {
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
  }) => Promise<ChatMessage>;
  editMessage: (payload: {
    messageId: string;
    senderId: string;
    text: string;
  }) => Promise<ChatMessage>;
  reactToMessage: (payload: {
    messageId: string;
    userId: string;
    emoji: string;
  }) => Promise<ChatMessage>;
  deleteMessage: (payload: {
    messageId: string;
    senderId: string;
  }) => Promise<void>;
  markMessagesSeen: (clientId: string, messageIds: string[]) => void;
  sendTyping: (roomId: string, isTyping: boolean) => void;
}

export function createChatProvider(): ChatProvider {
  if (isFirebaseConfigured()) {
    return createFirebaseProvider();
  }
  return createServerProvider();
}

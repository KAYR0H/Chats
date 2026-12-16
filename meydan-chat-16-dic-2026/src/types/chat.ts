export type AttachmentKind = 'image' | 'video' | 'audio' | 'document';

export interface FileAttachment {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  extension: string;
  kind: AttachmentKind;
  downloadUrl: string;
  previewUrl?: string;
  uploadedAt: string;
}

export interface ReplyReference {
  messageId: string;
  senderName: string;
  text: string;
  attachmentName?: string | null;
}

export interface ChatRoom {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  createdBy: string;
  createdAt: string;
  pinnedMessageId?: string | null;
  lastMessageText?: string;
  lastMessageAt?: string;
}

export interface LinkPreview {
  url: string;
  title: string;
  description: string;
  siteName: string;
  domain: string;
  imageUrl?: string | null;
  faviconUrl?: string | null;
  mediaUrl?: string | null;
  mediaMimeType?: string | null;
  mediaType?: 'website' | 'video' | 'image' | 'article';
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl?: string | null;
  text: string;
  attachment?: FileAttachment | null;
  linkPreview?: LinkPreview | null;
  replyTo?: ReplyReference | null;
  reactions?: Record<string, string[]>;
  forwardedFrom?: string | null;
  createdAt: string;
  editedAt?: string | null;
  deliveredTo?: string[];
  seenBy?: string[];
}

export interface MessageReceiptUpdate {
  id: string;
  roomId: string;
  deliveredTo: string[];
  seenBy: string[];
}

export interface TypingUser {
  clientId: string;
  nickname: string;
  roomId: string;
}

export type ThemeMode = 'dark' | 'light' | 'system';
export type AccentTheme = 'emerald' | 'ocean' | 'violet' | 'amber';
export type WallpaperStyle = 'doodle' | 'aurora' | 'dots' | 'solid';

export interface ThemePreferences {
  mode: ThemeMode;
  accent: AccentTheme;
  wallpaper: WallpaperStyle;
}

export interface ActiveParticipant {
  clientId: string;
  nickname: string;
  avatarUrl?: string | null;
  roomId: string;
  joinedAt: string;
}

export type StorageProviderKind = 'server' | 'firebase';

export interface ServerConfig {
  maxFileSizeBytes: number;
  maxFileSizeMb: number;
  retentionDays: number;
  blockedExtensions: string[];
  allowedExtensions: string[];
}

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'error';

export const DEFAULT_ROOM_ID = 'general';
export const DEFAULT_MAX_FILE_SIZE_MB = 2048;
export const DEFAULT_RETENTION_DAYS = 30;
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_NICKNAME_LENGTH = 32;
export const MAX_ROOM_NAME_LENGTH = 48;
export const MAX_ROOM_DESC_LENGTH = 140;

export const BLOCKED_EXTENSIONS: string[] = [];

export const ALLOWED_EXTENSIONS: string[] = [];

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp', 'ico']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'mkv', 'avi']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac']);

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
};

export function getFileExtension(fileName: string, mimeType = ''): string {
  const cleanName = fileName.trim();
  const lastDot = cleanName.lastIndexOf('.');
  if (lastDot > 0 && lastDot < cleanName.length - 1) {
    const parsed = cleanName.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
    if (parsed) return parsed;
  }
  const cleanMime = mimeType.split(';')[0].trim().toLowerCase();
  if (cleanMime && MIME_TO_EXT[cleanMime]) {
    return MIME_TO_EXT[cleanMime];
  }
  return 'dosya';
}

export function classifyAttachmentKind(extension: string, mimeType = ''): AttachmentKind {
  const ext = extension.toLowerCase();
  if (IMAGE_EXTENSIONS.has(ext) || (mimeType.startsWith('image/') && !mimeType.includes('svg'))) {
    return 'image';
  }
  if (VIDEO_EXTENSIONS.has(ext) || mimeType.startsWith('video/')) {
    return 'video';
  }
  if (AUDIO_EXTENSIONS.has(ext) || mimeType.startsWith('audio/')) {
    return 'audio';
  }
  return 'document';
}

export type FileValidationResult =
  | { valid: true; extension: string; kind: AttachmentKind }
  | { valid: false; error: string };

export function validateFileSelection(
  file: { name: string; size: number; type?: string },
  maxBytes?: number
): FileValidationResult {
  if (!file || !file.name) {
    return { valid: false, error: 'Geçerli bir dosya seçilemedi.' };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Boş (0 bayt) dosyalar yüklenemez.' };
  }

  if (typeof maxBytes === 'number' && maxBytes > 0 && file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      valid: false,
      error: `Dosya boyutu çok büyük (${formatFileSize(file.size)}). İzin verilen maksimum boyut: ${maxMb} MB.`,
    };
  }

  const ext = getFileExtension(file.name, file.type || '');

  return {
    valid: true,
    extension: ext,
    kind: classifyAttachmentKind(ext, file.type || ''),
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function extractAllUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s<>"'`)\]]+/gi);
  if (!matches) return [];
  const results: string[] = [];
  const seen = new Set<string>();
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,!?;:]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        const normalized = parsed.toString();
        if (!seen.has(normalized)) {
          seen.add(normalized);
          results.push(normalized);
        }
      }
    } catch {
      // Ignore invalid URL token
    }
  }
  return results;
}

export function extractFirstUrl(text: string): string | null {
  return extractAllUrls(text)[0] ?? null;
}

export function isSafeHttpUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}


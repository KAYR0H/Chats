import { DEFAULT_ROOM_ID, MAX_NICKNAME_LENGTH } from '../types/chat';

const CLIENT_ID_KEY = 'meydan_chat_client_id_v1';
const NICKNAME_KEY = 'meydan_chat_nickname_v1';
const AVATAR_URL_KEY = 'meydan_chat_avatar_url_v1';
const ACTIVE_ROOM_KEY = 'meydan_chat_active_room_v1';
const STARRED_IDS_KEY = 'meydan_chat_starred_ids_v1';

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      return existing;
    }
    const generated = `u_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
    localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return `u_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function getOrCreateNickname(): string {
  try {
    const saved = localStorage.getItem(NICKNAME_KEY);
    if (saved && saved.trim().length > 0) {
      return saved.trim().slice(0, MAX_NICKNAME_LENGTH);
    }
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const guest = `Misafir_${randomNum}`;
    localStorage.setItem(NICKNAME_KEY, guest);
    return guest;
  } catch {
    return `Misafir_${Math.floor(1000 + Math.random() * 9000)}`;
  }
}

export function saveNickname(nickname: string): string {
  const cleaned = nickname.replace(/[\r\n\t]/g, ' ').trim().slice(0, MAX_NICKNAME_LENGTH);
  const finalName = cleaned || getOrCreateNickname();
  try {
    localStorage.setItem(NICKNAME_KEY, finalName);
  } catch {
    // Ignore storage quota errors
  }
  return finalName;
}

export function getStoredAvatarUrl(): string | null {
  try {
    const saved = localStorage.getItem(AVATAR_URL_KEY);
    if (saved && saved.trim().length > 0 && saved.length <= 512) {
      return saved.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAvatarUrl(url: string | null): string | null {
  try {
    if (!url || !url.trim()) {
      localStorage.removeItem(AVATAR_URL_KEY);
      return null;
    }
    const trimmed = url.trim().slice(0, 512);
    localStorage.setItem(AVATAR_URL_KEY, trimmed);
    return trimmed;
  } catch {
    return url;
  }
}

export function getStoredActiveRoomId(): string {
  try {
    const saved = localStorage.getItem(ACTIVE_ROOM_KEY);
    if (saved && /^[a-zA-Z0-9_-]{2,64}$/.test(saved)) {
      return saved;
    }
    return DEFAULT_ROOM_ID;
  } catch {
    return DEFAULT_ROOM_ID;
  }
}

export function saveActiveRoomId(roomId: string): void {
  try {
    localStorage.setItem(ACTIVE_ROOM_KEY, roomId || DEFAULT_ROOM_ID);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadStarredIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STARRED_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function saveStarredIds(ids: Set<string>): void {
  try {
    localStorage.setItem(STARRED_IDS_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // Ignore storage quota errors
  }
}

const SENDER_COLORS = [
  '#53BDEB',
  '#FFBC38',
  '#F582A7',
  '#64D2FF',
  '#A5E887',
  '#FFA97A',
  '#C49BFF',
  '#5CD6C0',
];

export function getSenderColor(senderId: string): string {
  if (senderId === 'system-guide') return '#00A884';
  let hash = 0;
  for (let i = 0; i < senderId.length; i += 1) {
    hash = (hash * 31 + senderId.charCodeAt(i)) | 0;
  }
  return SENDER_COLORS[Math.abs(hash) % SENDER_COLORS.length];
}

export function formatTimeTR(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDayLabelTR(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Bugün';
  if (diffDays === 1) return 'Dün';
  return date.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

export function getDayKey(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'unknown';
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export interface TextSegment {
  type: 'text' | 'link';
  value: string;
}

export function splitTextWithLinks(text: string): TextSegment[] {
  const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = urlRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    segments.push({ type: 'link', value: match[0] });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments;
}

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { WebSocket, WebSocketServer } from 'ws';
import {
  ALLOWED_EXTENSIONS,
  BLOCKED_EXTENSIONS,
  DEFAULT_MAX_FILE_SIZE_MB,
  DEFAULT_RETENTION_DAYS,
  DEFAULT_ROOM_ID,
  MAX_MESSAGE_LENGTH,
  MAX_NICKNAME_LENGTH,
  MAX_ROOM_DESC_LENGTH,
  MAX_ROOM_NAME_LENGTH,
  classifyAttachmentKind,
  extractFirstUrl,
  getFileExtension,
  validateFileSelection,
} from './src/types/chat.ts';
import type {
  ActiveParticipant,
  ChatMessage,
  ChatRoom,
  FileAttachment,
  LinkPreview,
  MessageReceiptUpdate,
  ReplyReference,
} from './src/types/chat.ts';
import {
  fetchLinkPreview,
  proxySafeMediaDownload,
  sanitizeLinkPreview,
} from './serverLinkPreview.ts';

interface StoredFileRecord extends FileAttachment {
  storedFileName: string;
}

interface PersistedDatabase {
  rooms: ChatRoom[];
  messages: ChatMessage[];
  files: Record<string, StoredFileRecord>;
}

interface ChunkUploadSession {
  uploadId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  extension: string;
  receivedBytes: number;
  chunkCount: number;
  createdAt: number;
}

const PORT = Number(process.env.PORT || 3000);
const parsedLimitMb = Number(process.env.MAX_FILE_SIZE_MB || DEFAULT_MAX_FILE_SIZE_MB);
const MAX_FILE_SIZE_MB = Number.isFinite(parsedLimitMb) && parsedLimitMb > 0 ? parsedLimitMb : DEFAULT_MAX_FILE_SIZE_MB;
const MAX_FILE_SIZE_BYTES = Math.floor(MAX_FILE_SIZE_MB * 1024 * 1024);
const parsedRetentionDays = Number(process.env.DATA_RETENTION_DAYS || DEFAULT_RETENTION_DAYS);
const RETENTION_DAYS = Number.isFinite(parsedRetentionDays) && parsedRetentionDays > 0 ? Math.floor(parsedRetentionDays) : DEFAULT_RETENTION_DAYS;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const CHUNK_SIZE_BYTES = 4 * 1024 * 1024;

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const CHUNKS_DIR = path.resolve(DATA_DIR, 'chunks');
const DB_FILE = path.resolve(DATA_DIR, 'chat-db.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(CHUNKS_DIR, { recursive: true });

function createDefaultRoom(nowIso: string): ChatRoom {
  return {
    id: DEFAULT_ROOM_ID,
    name: 'Ortak Genel Oda',
    description: 'Herkese açık genel sohbet ve dosya paylaşım akışı.',
    accentColor: '#00A884',
    createdBy: 'system-guide',
    createdAt: nowIso,
    pinnedMessageId: null,
  };
}

function createInitialDb(): PersistedDatabase {
  const now = new Date().toISOString();
  const generalRoom = createDefaultRoom(now);
  return {
    rooms: [generalRoom],
    messages: [
      {
        id: 'welcome-1',
        roomId: DEFAULT_ROOM_ID,
        senderId: 'system-guide',
        senderName: 'Oda Rehberi',
        senderAvatarUrl: null,
        text: 'Ortak Genel Oda\'ya hoş geldiniz! Buraya bağlanan herkes mesajları ve paylaşılan dosyaları anlık olarak görebilir, yeni odalar açabilir, sesli mesaj ve dosya gönderebilir.',
        attachment: null,
        reactions: {},
        createdAt: now,
      },
      {
        id: 'welcome-2',
        roomId: DEFAULT_ROOM_ID,
        senderId: 'system-guide',
        senderName: 'Oda Rehberi',
        senderAvatarUrl: null,
        text: `Sol panelden profil resminizi ve takma adınızı ayarlayabilir, yeni sohbet odaları oluşturabilir veya ${MAX_FILE_SIZE_MB} MB'a kadar görsel, video, PDF, ZIP ve APK dosyaları paylaşabilirsiniz. Paylaşımlar en fazla ${RETENTION_DAYS} gün saklanır.`,
        attachment: null,
        reactions: {},
        createdAt: now,
      },
    ],
    files: {},
  };
}

function loadDatabase(): PersistedDatabase {
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
    const now = new Date().toISOString();
    const rooms = Array.isArray(parsed.rooms) && parsed.rooms.length > 0
      ? parsed.rooms
      : [createDefaultRoom(now)];

    if (!rooms.some((r) => r.id === DEFAULT_ROOM_ID)) {
      rooms.unshift(createDefaultRoom(now));
    }

    const messages = Array.isArray(parsed.messages)
      ? parsed.messages.map((m) => ({
          ...m,
          roomId: m.roomId || DEFAULT_ROOM_ID,
          reactions: m.reactions || {},
        }))
      : [];

    return {
      rooms,
      messages,
      files: parsed.files && typeof parsed.files === 'object' ? parsed.files : {},
    };
  } catch (err) {
    console.error('Veritabanı dosyası okunamadı, yeni veri dosyası oluşturuluyor:', err);
    const fresh = createInitialDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2), 'utf8');
    return fresh;
  }
}

const db: PersistedDatabase = loadDatabase();
let persistQueue: Promise<void> = Promise.resolve();

function persistDatabase(): Promise<void> {
  const snapshot = JSON.stringify(db, null, 2);
  persistQueue = persistQueue.then(async () => {
    const tmpPath = `${DB_FILE}.tmp`;
    await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
    await fs.promises.rename(tmpPath, DB_FILE);
  }).catch((err) => {
    console.error('Veritabanı yazma hatası:', err);
  });
  return persistQueue;
}

function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return 'Misafir';
  const cleaned = raw.replace(/[\r\n\t]/g, ' ').trim().slice(0, MAX_NICKNAME_LENGTH);
  return cleaned || 'Misafir';
}

function sanitizeRoomName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]/g, ' ').trim().slice(0, MAX_ROOM_NAME_LENGTH);
}

function sanitizeRoomDesc(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]/g, ' ').trim().slice(0, MAX_ROOM_DESC_LENGTH);
}

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/api/files/') && trimmed.endsWith('/view')) {
    return trimmed.slice(0, 160);
  }
  return null;
}

function decodeOriginalFilename(rawName: string): string {
  if (/[^\x00-\xff]/.test(rawName)) {
    return rawName;
  }
  const decoded = Buffer.from(rawName, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? rawName : decoded;
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(raw).replace(/[\r\n\0<>:"/\\|?*]/g, '_').trim();
  return base.slice(0, 180) || 'dosya';
}

function isValidId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,64}$/.test(id);
}

const rateLimitMap = new Map<string, number[]>();
function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = (rateLimitMap.get(key) || []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    rateLimitMap.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitMap.set(key, timestamps);
  return true;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = getFileExtension(decodeOriginalFilename(file.originalname), file.mimetype);
    const uniqueName = `${crypto.randomUUID()}${ext ? `.${ext}` : ''}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, _file, cb) => {
    cb(null, true);
  },
});

const chunkSessions = new Map<string, ChunkUploadSession>();

setInterval(() => {
  const cutoff = Date.now() - 30 * 60_000;
  for (const [id, session] of chunkSessions.entries()) {
    if (session.createdAt < cutoff) {
      chunkSessions.delete(id);
      const sessionDir = path.resolve(CHUNKS_DIR, id);
      if (sessionDir.startsWith(CHUNKS_DIR + path.sep)) {
        void fs.promises.rm(sessionDir, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  }
}, 5 * 60_000);

interface ClientPresence extends ActiveParticipant {
  isAlive: boolean;
}

const clients = new Map<WebSocket, ClientPresence>();

function getPresenceSnapshot(): { activeCount: number; participants: ActiveParticipant[] } {
  const deduped = new Map<string, ActiveParticipant>();
  for (const client of clients.values()) {
    deduped.set(client.clientId, {
      clientId: client.clientId,
      nickname: client.nickname,
      avatarUrl: client.avatarUrl ?? null,
      roomId: client.roomId || DEFAULT_ROOM_ID,
      joinedAt: client.joinedAt,
    });
  }
  const participants = Array.from(deduped.values());
  return {
    activeCount: participants.length,
    participants,
  };
}

function getEnrichedRooms(): ChatRoom[] {
  return db.rooms.map((room) => {
    const roomMsgs = db.messages.filter((m) => m.roomId === room.id);
    const last = roomMsgs[roomMsgs.length - 1];
    let lastPreview = '';
    if (last) {
      lastPreview = last.text
        ? `${last.senderName}: ${last.text}`
        : last.attachment
          ? `${last.senderName}: 📎 ${last.attachment.fileName}`
          : '';
    }
    return {
      ...room,
      lastMessageText: lastPreview.slice(0, 80),
      lastMessageAt: last?.createdAt || room.createdAt,
    };
  });
}

function broadcastEvent(type: string, payload: unknown): void {
  const serialized = JSON.stringify({ type, payload });
  for (const ws of clients.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

async function registerUploadedFile(params: {
  storedFileName: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  extension: string;
}): Promise<FileAttachment> {
  const fileId = crypto.randomUUID();
  const kind = classifyAttachmentKind(params.extension, params.mimeType);
  const downloadUrl = `/api/files/${fileId}/download`;
  const previewUrl =
    kind === 'image' || kind === 'video' || kind === 'audio'
      ? `/api/files/${fileId}/view`
      : undefined;

  const record: StoredFileRecord = {
    id: fileId,
    fileName: params.fileName,
    fileSize: params.fileSize,
    mimeType: params.mimeType || 'application/octet-stream',
    extension: params.extension,
    kind,
    downloadUrl,
    previewUrl,
    uploadedAt: new Date().toISOString(),
    storedFileName: params.storedFileName,
  };

  db.files[fileId] = record;
  await persistDatabase();

  return {
    id: record.id,
    fileName: record.fileName,
    fileSize: record.fileSize,
    mimeType: record.mimeType,
    extension: record.extension,
    kind: record.kind,
    downloadUrl: record.downloadUrl,
    previewUrl: record.previewUrl,
    uploadedAt: record.uploadedAt,
  };
}

async function cleanupExpiredData(broadcastChanges: boolean): Promise<void> {
  const now = Date.now();
  const expiryCutoff = now - RETENTION_MS;
  const orphanGraceCutoff = now - 60 * 60 * 1000;

  const originalMessageCount = db.messages.length;
  db.messages = db.messages.filter((msg) => {
    if (msg.senderId === 'system-guide') return true;
    const ts = Date.parse(msg.createdAt);
    return Number.isFinite(ts) && ts >= expiryCutoff;
  });
  const messagesChanged = db.messages.length !== originalMessageCount;

  const referencedFileIds = new Set<string>();
  for (const msg of db.messages) {
    if (msg.attachment?.id) {
      referencedFileIds.add(msg.attachment.id);
    }
  }
  for (const client of clients.values()) {
    if (client.avatarUrl) {
      const match = client.avatarUrl.match(/^\/api\/files\/([a-zA-Z0-9_-]+)\/view$/);
      if (match) referencedFileIds.add(match[1]);
    }
  }

  let filesChanged = false;
  const activeStoredNames = new Set<string>();

  for (const [fileId, record] of Object.entries(db.files)) {
    const uploadedMs = Date.parse(record.uploadedAt);
    const isExpired = !Number.isFinite(uploadedMs) || uploadedMs < expiryCutoff;
    const isStaleOrphan = !referencedFileIds.has(fileId) && uploadedMs < orphanGraceCutoff;

    if (isExpired || isStaleOrphan) {
      const targetPath = path.resolve(UPLOADS_DIR, record.storedFileName);
      if (targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        await fs.promises.unlink(targetPath).catch(() => undefined);
      }
      delete db.files[fileId];
      filesChanged = true;
    } else {
      activeStoredNames.add(record.storedFileName);
    }
  }

  try {
    const entries = await fs.promises.readdir(UPLOADS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!activeStoredNames.has(entry.name)) {
        const candidatePath = path.resolve(UPLOADS_DIR, entry.name);
        if (!candidatePath.startsWith(UPLOADS_DIR + path.sep)) continue;
        const stat = await fs.promises.stat(candidatePath).catch(() => null);
        if (stat && stat.mtimeMs < orphanGraceCutoff) {
          await fs.promises.unlink(candidatePath).catch(() => undefined);
        }
      }
    }
  } catch {
    // Ignore directory read errors
  }

  if (messagesChanged || filesChanged) {
    await persistDatabase();
    if (broadcastChanges && messagesChanged) {
      broadcastEvent('rooms:synced', getEnrichedRooms());
    }
  }
}

async function startServer() {
  await cleanupExpiredData(false);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/config', (_req: Request, res: Response) => {
    res.json({
      maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
      maxFileSizeMb: MAX_FILE_SIZE_MB,
      retentionDays: RETENTION_DAYS,
      blockedExtensions: BLOCKED_EXTENSIONS,
      allowedExtensions: ALLOWED_EXTENSIONS,
    });
  });

  app.get('/api/link-preview', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`preview:${clientIp}`, 35, 60_000)) {
      res.status(429).json({ error: 'Çok fazla önizleme isteği gönderildi.' });
      return;
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2000) {
      res.status(400).json({ error: 'Geçersiz bağlantı.' });
      return;
    }

    const preview = await fetchLinkPreview(rawUrl);
    res.json({ preview });
  });

  app.get('/api/media-download', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`media-dl:${clientIp}`, 20, 60_000)) {
      res.status(429).json({ error: 'Çok fazla medya indirme isteği gönderildi. Lütfen bekleyin.' });
      return;
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const preferredName = typeof req.query.name === 'string' ? req.query.name.trim() : undefined;
    if (!rawUrl || rawUrl.length > 2000) {
      res.status(400).json({ error: 'Geçersiz medya bağlantısı.' });
      return;
    }

    await proxySafeMediaDownload(rawUrl, preferredName, res);
  });

  // Rooms CRUD
  app.get('/api/rooms', (_req: Request, res: Response) => {
    res.json({ rooms: getEnrichedRooms() });
  });

  app.post('/api/rooms', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const name = sanitizeRoomName(body.name);
    const description = sanitizeRoomDesc(body.description);
    const createdBy = typeof body.createdBy === 'string' && isValidId(body.createdBy)
      ? body.createdBy
      : 'guest';
    const accentColor =
      typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor)
        ? body.accentColor
        : '#00A884';

    if (!name) {
      res.status(400).json({ error: 'Oda adı boş olamaz.' });
      return;
    }

    if (db.rooms.length >= 40) {
      res.status(400).json({ error: 'Maksimum oda sayısına (40) ulaşıldı.' });
      return;
    }

    const now = new Date().toISOString();
    const room: ChatRoom = {
      id: `room-${crypto.randomUUID().slice(0, 8)}`,
      name,
      description: description || 'Herkese açık sohbet ve dosya paylaşım odası.',
      accentColor,
      createdBy,
      createdAt: now,
      pinnedMessageId: null,
    };

    const introMsg: ChatMessage = {
      id: crypto.randomUUID(),
      roomId: room.id,
      senderId: 'system-guide',
      senderName: 'Oda Rehberi',
      senderAvatarUrl: null,
      text: `"${room.name}" odası oluşturuldu. Buradaki mesajları ve dosyaları odadaki herkes görebilir.`,
      attachment: null,
      reactions: {},
      createdAt: now,
    };

    db.rooms.push(room);
    db.messages.push(introMsg);
    await persistDatabase();

    broadcastEvent('rooms:synced', getEnrichedRooms());
    res.status(201).json({ room });
  });

  app.patch('/api/rooms/:id', async (req: Request, res: Response) => {
    const roomId = String(req.params.id || '');
    const room = db.rooms.find((r) => r.id === roomId);
    if (!room) {
      res.status(404).json({ error: 'Oda bulunamadı.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const actorId = typeof body.actorId === 'string' ? body.actorId : '';

    if ('pinnedMessageId' in body) {
      const nextPin = typeof body.pinnedMessageId === 'string' ? body.pinnedMessageId : null;
      if (nextPin && !db.messages.some((m) => m.id === nextPin && m.roomId === roomId)) {
        res.status(400).json({ error: 'Sabitlenecek mesaj bu odada bulunamadı.' });
        return;
      }
      room.pinnedMessageId = nextPin;
    }

    if (typeof body.name === 'string' || typeof body.description === 'string') {
      if (room.id === DEFAULT_ROOM_ID) {
        res.status(403).json({ error: 'Varsayılan genel oda yeniden adlandırılamaz.' });
        return;
      }
      if (room.createdBy !== 'system-guide' && room.createdBy !== actorId) {
        res.status(403).json({ error: 'Bu odayı yalnızca oluşturan kişi düzenleyebilir.' });
        return;
      }
      if (typeof body.name === 'string') {
        const cleaned = sanitizeRoomName(body.name);
        if (!cleaned) {
          res.status(400).json({ error: 'Oda adı boş olamaz.' });
          return;
        }
        room.name = cleaned;
      }
      if (typeof body.description === 'string') {
        room.description = sanitizeRoomDesc(body.description);
      }
    }

    await persistDatabase();
    broadcastEvent('rooms:synced', getEnrichedRooms());
    res.json({ room });
  });

  app.delete('/api/rooms/:id', async (req: Request, res: Response) => {
    const roomId = String(req.params.id || '');
    if (roomId === DEFAULT_ROOM_ID) {
      res.status(403).json({ error: 'Varsayılan Genel Oda silinemez.' });
      return;
    }

    const roomIndex = db.rooms.findIndex((r) => r.id === roomId);
    if (roomIndex === -1) {
      res.status(404).json({ error: 'Oda bulunamadı.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const actorId =
      typeof body.actorId === 'string'
        ? body.actorId
        : typeof req.query.actorId === 'string'
          ? req.query.actorId
          : '';

    const room = db.rooms[roomIndex];
    if (room.createdBy !== actorId) {
      res.status(403).json({ error: 'Bu odayı yalnızca oluşturan kişi silebilir.' });
      return;
    }

    db.rooms.splice(roomIndex, 1);

    // Delete messages & attached files belonging solely to this room
    const removedMessages = db.messages.filter((m) => m.roomId === roomId);
    db.messages = db.messages.filter((m) => m.roomId !== roomId);

    for (const msg of removedMessages) {
      if (msg.attachment?.id) {
        const fileId = msg.attachment.id;
        const stillReferenced = db.messages.some((m) => m.attachment?.id === fileId);
        const rec = db.files[fileId];
        if (!stillReferenced && rec) {
          const targetPath = path.resolve(UPLOADS_DIR, rec.storedFileName);
          if (targetPath.startsWith(UPLOADS_DIR + path.sep)) {
            await fs.promises.unlink(targetPath).catch(() => undefined);
          }
          delete db.files[fileId];
        }
      }
    }

    await persistDatabase();
    broadcastEvent('room:deleted', { roomId });
    broadcastEvent('rooms:synced', getEnrichedRooms());
    res.json({ ok: true, roomId });
  });

  // Messages per room
  app.get('/api/messages', (req: Request, res: Response) => {
    const roomId = typeof req.query.roomId === 'string' && isValidId(req.query.roomId)
      ? req.query.roomId
      : DEFAULT_ROOM_ID;
    const queryText = typeof req.query.q === 'string' ? req.query.q.trim().toLocaleLowerCase('tr') : '';
    const rawLimit = Number(req.query.limit || 300);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 300;

    let messages = db.messages.filter((m) => m.roomId === roomId);
    if (queryText) {
      messages = messages.filter((m) => {
        const inText = m.text.toLocaleLowerCase('tr').includes(queryText);
        const inSender = m.senderName.toLocaleLowerCase('tr').includes(queryText);
        const inFile = m.attachment?.fileName.toLocaleLowerCase('tr').includes(queryText) ?? false;
        return inText || inSender || inFile;
      });
    }

    const sliced = messages.slice(-limit);
    const presence = getPresenceSnapshot();
    res.json({
      messages: sliced,
      rooms: getEnrichedRooms(),
      activeCount: presence.activeCount,
      participants: presence.participants,
    });
  });

  app.post('/api/messages', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`msg:${clientIp}`, 40, 60_000)) {
      res.status(429).json({ error: 'Çok hızlı mesaj gönderiyorsunuz. Lütfen birkaç saniye bekleyin.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const roomId = typeof body.roomId === 'string' && isValidId(body.roomId)
      ? body.roomId
      : DEFAULT_ROOM_ID;

    if (!db.rooms.some((r) => r.id === roomId)) {
      res.status(404).json({ error: 'Hedef sohbet odası bulunamadı.' });
      return;
    }

    const senderId = typeof body.senderId === 'string' && isValidId(body.senderId)
      ? body.senderId
      : `guest-${crypto.randomUUID().slice(0, 8)}`;
    const senderName = sanitizeNickname(body.senderName);
    const senderAvatarUrl = sanitizeAvatarUrl(body.senderAvatarUrl);
    const rawText = typeof body.text === 'string' ? body.text : '';
    const text = rawText.replace(/\r\n/g, '\n').trim().slice(0, MAX_MESSAGE_LENGTH);
    const attachmentId = typeof body.attachmentId === 'string' ? body.attachmentId : null;
    const forwardedFrom = typeof body.forwardedFrom === 'string'
      ? body.forwardedFrom.trim().slice(0, 48)
      : null;

    let replyTo: ReplyReference | null = null;
    if (body.replyTo && typeof body.replyTo === 'object') {
      const r = body.replyTo as Record<string, unknown>;
      if (typeof r.messageId === 'string' && isValidId(r.messageId)) {
        replyTo = {
          messageId: r.messageId,
          senderName: sanitizeNickname(r.senderName),
          text: typeof r.text === 'string' ? r.text.slice(0, 140) : '',
          attachmentName: typeof r.attachmentName === 'string' ? r.attachmentName.slice(0, 80) : null,
        };
      }
    }

    let attachment: FileAttachment | null = null;
    if (attachmentId) {
      if (!isValidId(attachmentId) || !db.files[attachmentId]) {
        res.status(400).json({ error: 'Ekli dosya sunucuda bulunamadı veya geçersiz.' });
        return;
      }
      const record = db.files[attachmentId];
      attachment = {
        id: record.id,
        fileName: record.fileName,
        fileSize: record.fileSize,
        mimeType: record.mimeType,
        extension: record.extension,
        kind: record.kind,
        downloadUrl: record.downloadUrl,
        previewUrl: record.previewUrl,
        uploadedAt: record.uploadedAt,
      };
    }

    if (!text && !attachment) {
      res.status(400).json({ error: 'Boş mesaj gönderilemez. Metin yazın veya bir dosya ekleyin.' });
      return;
    }

    const skipLinkPreview = body.skipLinkPreview === true;
    const suppliedLinkPreview: LinkPreview | null = skipLinkPreview
      ? null
      : sanitizeLinkPreview(body.linkPreview);

    const connectedRecipients = Array.from(
      new Set(
        Array.from(clients.values())
          .map((c) => c.clientId)
          .filter((id) => id && id !== senderId)
      )
    ).slice(0, 50);

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      roomId,
      senderId,
      senderName,
      senderAvatarUrl,
      text,
      attachment,
      linkPreview: suppliedLinkPreview,
      replyTo,
      reactions: {},
      forwardedFrom,
      createdAt: new Date().toISOString(),
      editedAt: null,
      deliveredTo: connectedRecipients,
      seenBy: [],
    };

    db.messages.push(message);
    if (db.messages.length > 2000) {
      db.messages = db.messages.slice(-2000);
    }
    await persistDatabase();

    broadcastEvent('message:created', message);
    broadcastEvent('rooms:synced', getEnrichedRooms());
    res.status(201).json({ message });

    if (!skipLinkPreview && !suppliedLinkPreview && text) {
      const detectedUrl = extractFirstUrl(text);
      if (detectedUrl) {
        void fetchLinkPreview(detectedUrl).then(async (resolvedPreview) => {
          if (!resolvedPreview) return;
          const idx = db.messages.findIndex((m) => m.id === message.id);
          if (idx === -1) return;
          db.messages[idx] = { ...db.messages[idx], linkPreview: resolvedPreview };
          await persistDatabase();
          broadcastEvent('message:updated', db.messages[idx]);
        }).catch(() => undefined);
      }
    }
  });

  app.patch('/api/messages/:id', async (req: Request, res: Response) => {
    const messageId = String(req.params.id || '');
    if (!isValidId(messageId)) {
      res.status(400).json({ error: 'Geçersiz mesaj kimliği.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const senderId = typeof body.senderId === 'string' ? body.senderId : '';
    const rawText = typeof body.text === 'string' ? body.text : '';
    const text = rawText.replace(/\r\n/g, '\n').trim().slice(0, MAX_MESSAGE_LENGTH);

    const targetIndex = db.messages.findIndex((m) => m.id === messageId);
    if (targetIndex === -1) {
      res.status(404).json({ error: 'Mesaj bulunamadı.' });
      return;
    }

    const existing = db.messages[targetIndex];
    if (existing.senderId === 'system-guide' || existing.senderId !== senderId) {
      res.status(403).json({ error: 'Yalnızca kendi mesajlarınızı düzenleyebilirsiniz.' });
      return;
    }

    if (!text && !existing.attachment) {
      res.status(400).json({ error: 'Mesaj metni boş bırakılamaz.' });
      return;
    }

    const prevUrl = extractFirstUrl(existing.text);
    const nextUrl = extractFirstUrl(text);
    const urlChanged = prevUrl !== nextUrl;

    const updated: ChatMessage = {
      ...existing,
      text,
      linkPreview: urlChanged ? null : existing.linkPreview ?? null,
      editedAt: new Date().toISOString(),
    };

    db.messages[targetIndex] = updated;
    await persistDatabase();

    broadcastEvent('message:updated', updated);
    broadcastEvent('rooms:synced', getEnrichedRooms());
    res.json({ message: updated });

    if (urlChanged && nextUrl) {
      void fetchLinkPreview(nextUrl).then(async (resolvedPreview) => {
        if (!resolvedPreview) return;
        const idx = db.messages.findIndex((m) => m.id === messageId);
        if (idx === -1) return;
        db.messages[idx] = { ...db.messages[idx], linkPreview: resolvedPreview };
        await persistDatabase();
        broadcastEvent('message:updated', db.messages[idx]);
      }).catch(() => undefined);
    }
  });

  app.post('/api/messages/:id/react', async (req: Request, res: Response) => {
    const messageId = String(req.params.id || '');
    if (!isValidId(messageId)) {
      res.status(400).json({ error: 'Geçersiz mesaj kimliği.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const userId = typeof body.userId === 'string' && isValidId(body.userId) ? body.userId : '';
    const emoji = typeof body.emoji === 'string' ? body.emoji.trim().slice(0, 12) : '';

    if (!userId || !emoji) {
      res.status(400).json({ error: 'Geçersiz tepki isteği.' });
      return;
    }

    const target = db.messages.find((m) => m.id === messageId);
    if (!target) {
      res.status(404).json({ error: 'Mesaj bulunamadı.' });
      return;
    }

    const reactions = { ...(target.reactions || {}) };
    const currentUsers = reactions[emoji] ? [...reactions[emoji]] : [];
    const existingIdx = currentUsers.indexOf(userId);
    if (existingIdx >= 0) {
      currentUsers.splice(existingIdx, 1);
    } else if (currentUsers.length < 100) {
      currentUsers.push(userId);
    }

    if (currentUsers.length === 0) {
      delete reactions[emoji];
    } else {
      reactions[emoji] = currentUsers;
    }

    target.reactions = reactions;
    await persistDatabase();

    broadcastEvent('message:updated', target);
    res.json({ message: target });
  });

  app.delete('/api/messages/:id', async (req: Request, res: Response) => {
    const messageId = String(req.params.id || '');
    if (!isValidId(messageId)) {
      res.status(400).json({ error: 'Geçersiz mesaj kimliği.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const senderId =
      typeof body.senderId === 'string'
        ? body.senderId
        : typeof req.query.senderId === 'string'
          ? req.query.senderId
          : '';

    const targetIndex = db.messages.findIndex((m) => m.id === messageId);
    if (targetIndex === -1) {
      res.status(404).json({ error: 'Mesaj bulunamadı.' });
      return;
    }

    const existing = db.messages[targetIndex];
    if (existing.senderId === 'system-guide' || existing.senderId !== senderId) {
      res.status(403).json({ error: 'Yalnızca kendi mesajlarınızı silebilirsiniz.' });
      return;
    }

    db.messages.splice(targetIndex, 1);

    // Clear pin if deleted message was pinned
    for (const room of db.rooms) {
      if (room.pinnedMessageId === messageId) {
        room.pinnedMessageId = null;
      }
    }

    if (existing.attachment?.id) {
      const attachmentId = existing.attachment.id;
      const stillUsed = db.messages.some((m) => m.attachment?.id === attachmentId);
      const fileRecord = db.files[attachmentId];
      if (!stillUsed && fileRecord) {
        const targetPath = path.resolve(UPLOADS_DIR, fileRecord.storedFileName);
        if (targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          await fs.promises.unlink(targetPath).catch(() => undefined);
        }
        delete db.files[attachmentId];
      }
    }

    await persistDatabase();
    broadcastEvent('message:deleted', { id: messageId, roomId: existing.roomId });
    broadcastEvent('rooms:synced', getEnrichedRooms());
    res.json({ ok: true, id: messageId });
  });

  app.post('/api/upload', (req: Request, res: Response, _next: NextFunction) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`upload:${clientIp}`, 25, 60_000)) {
      res.status(429).json({ error: 'Çok fazla dosya yükleme isteği gönderildi. Lütfen biraz bekleyin.' });
      return;
    }

    upload.single('file')(req, res, async (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            res.status(413).json({
              error: `Dosya boyutu izin verilen maksimum sınırı (${MAX_FILE_SIZE_MB} MB) aşıyor.`,
            });
            return;
          }
          res.status(400).json({ error: `Dosya yükleme hatası: ${err.message}` });
          return;
        }
        const message = err instanceof Error ? err.message : 'Dosya yüklenemedi.';
        res.status(400).json({ error: message });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Yüklenecek dosya bulunamadı.' });
        return;
      }

      const resolvedTempPath = path.resolve(req.file.path);
      if (!resolvedTempPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Geçersiz dosya yolu.' });
        return;
      }

      const safeOriginalName = sanitizeFileName(decodeOriginalFilename(req.file.originalname));
      const validation = validateFileSelection(
        { name: safeOriginalName, size: req.file.size, type: req.file.mimetype },
        MAX_FILE_SIZE_BYTES
      );

      if (!validation.valid) {
        await fs.promises.unlink(resolvedTempPath).catch(() => undefined);
        res.status(400).json({ error: validation.error });
        return;
      }

      const attachment = await registerUploadedFile({
        storedFileName: path.basename(resolvedTempPath),
        fileName: safeOriginalName,
        fileSize: req.file.size,
        mimeType: req.file.mimetype || 'application/octet-stream',
        extension: validation.extension,
      });

      res.status(201).json({ attachment });
    });
  });

  app.post('/api/upload/init', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`upload:${clientIp}`, 30, 60_000)) {
      res.status(429).json({ error: 'Çok fazla dosya yükleme isteği gönderildi. Lütfen biraz bekleyin.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const rawFileName = typeof body.fileName === 'string' ? body.fileName : '';
    const fileSize = Number(body.fileSize || 0);
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'application/octet-stream';

    const safeName = sanitizeFileName(rawFileName);
    const validation = validateFileSelection(
      { name: safeName, size: fileSize, type: mimeType },
      MAX_FILE_SIZE_BYTES
    );

    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const uploadId = crypto.randomUUID();
    const sessionDir = path.resolve(CHUNKS_DIR, uploadId);
    if (!sessionDir.startsWith(CHUNKS_DIR + path.sep)) {
      res.status(400).json({ error: 'Geçersiz oturum dizini.' });
      return;
    }

    await fs.promises.mkdir(sessionDir, { recursive: true });
    chunkSessions.set(uploadId, {
      uploadId,
      fileName: safeName,
      fileSize,
      mimeType,
      extension: validation.extension,
      receivedBytes: 0,
      chunkCount: 0,
      createdAt: Date.now(),
    });

    res.status(201).json({ uploadId, chunkSize: CHUNK_SIZE_BYTES });
  });

  app.post(
    '/api/upload/chunk',
    express.raw({ type: 'application/octet-stream', limit: '8mb' }),
    async (req: Request, res: Response) => {
      const uploadId = String(req.query.uploadId || '');
      const index = Number(req.query.index);

      if (!isValidId(uploadId) || !Number.isInteger(index) || index < 0 || index > 10000) {
        res.status(400).json({ error: 'Geçersiz parça bilgisi.' });
        return;
      }

      const session = chunkSessions.get(uploadId);
      if (!session) {
        res.status(404).json({ error: 'Yükleme oturumu bulunamadı veya süresi doldu.' });
        return;
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Boş dosya parçası.' });
        return;
      }

      if (session.receivedBytes + req.body.length > MAX_FILE_SIZE_BYTES) {
        res.status(413).json({
          error: `Dosya boyutu izin verilen maksimum sınırı (${MAX_FILE_SIZE_MB} MB) aşıyor.`,
        });
        return;
      }

      const sessionDir = path.resolve(CHUNKS_DIR, uploadId);
      const chunkPath = path.resolve(sessionDir, `${String(index).padStart(5, '0')}.part`);
      if (!chunkPath.startsWith(sessionDir + path.sep)) {
        res.status(400).json({ error: 'Geçersiz parça yolu.' });
        return;
      }

      await fs.promises.writeFile(chunkPath, req.body);
      session.receivedBytes += req.body.length;
      session.chunkCount = Math.max(session.chunkCount, index + 1);

      res.json({ ok: true, receivedBytes: session.receivedBytes });
    }
  );

  app.post('/api/upload/complete', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const uploadId = typeof body.uploadId === 'string' ? body.uploadId : '';
    const totalChunks = Number(body.totalChunks || 0);

    if (!isValidId(uploadId) || !Number.isInteger(totalChunks) || totalChunks <= 0) {
      res.status(400).json({ error: 'Geçersiz tamamlama isteği.' });
      return;
    }

    const session = chunkSessions.get(uploadId);
    if (!session) {
      res.status(404).json({ error: 'Yükleme oturumu bulunamadı veya süresi doldu.' });
      return;
    }

    const sessionDir = path.resolve(CHUNKS_DIR, uploadId);
    const storedFileName = `${crypto.randomUUID()}.${session.extension}`;
    const finalPath = path.resolve(UPLOADS_DIR, storedFileName);

    if (
      !sessionDir.startsWith(CHUNKS_DIR + path.sep) ||
      !finalPath.startsWith(UPLOADS_DIR + path.sep)
    ) {
      res.status(400).json({ error: 'Geçersiz dosya yolu.' });
      return;
    }

    try {
      const writeStream = fs.createWriteStream(finalPath);
      let totalWritten = 0;

      for (let i = 0; i < totalChunks; i += 1) {
        const partPath = path.resolve(sessionDir, `${String(i).padStart(5, '0')}.part`);
        if (!partPath.startsWith(sessionDir + path.sep) || !fs.existsSync(partPath)) {
          writeStream.destroy();
          await fs.promises.unlink(finalPath).catch(() => undefined);
          res.status(400).json({ error: `Dosya parçası eksik (${i + 1}/${totalChunks}).` });
          return;
        }
        const chunkBuffer = await fs.promises.readFile(partPath);
        totalWritten += chunkBuffer.length;
        if (totalWritten > MAX_FILE_SIZE_BYTES) {
          writeStream.destroy();
          await fs.promises.unlink(finalPath).catch(() => undefined);
          res.status(413).json({
            error: `Dosya boyutu izin verilen maksimum sınırı (${MAX_FILE_SIZE_MB} MB) aşıyor.`,
          });
          return;
        }
        await new Promise<void>((resolve, reject) => {
          writeStream.write(chunkBuffer, (err) => (err ? reject(err) : resolve()));
        });
      }

      await new Promise<void>((resolve, reject) => {
        writeStream.end((err?: Error | null) => (err ? reject(err) : resolve()));
      });

      chunkSessions.delete(uploadId);
      await fs.promises.rm(sessionDir, { recursive: true, force: true }).catch(() => undefined);

      const attachment = await registerUploadedFile({
        storedFileName,
        fileName: session.fileName,
        fileSize: totalWritten,
        mimeType: session.mimeType,
        extension: session.extension,
      });

      res.status(201).json({ attachment });
    } catch (err) {
      await fs.promises.unlink(finalPath).catch(() => undefined);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Dosya birleştirilirken hata oluştu.',
      });
    }
  });

  app.get('/api/files/:id/download', (req: Request, res: Response) => {
    const fileId = String(req.params.id || '');
    if (!isValidId(fileId)) {
      res.status(400).json({ error: 'Geçersiz dosya kimliği.' });
      return;
    }

    const record = db.files[fileId];
    if (!record) {
      res.status(404).json({ error: 'Dosya bulunamadı.' });
      return;
    }

    const resolvedPath = path.resolve(UPLOADS_DIR, record.storedFileName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Dosya depolama alanında bulunamadı.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(record.fileName)}`
    );
    res.sendFile(resolvedPath);
  });

  app.get('/api/files/:id/view', (req: Request, res: Response) => {
    const fileId = String(req.params.id || '');
    if (!isValidId(fileId)) {
      res.status(400).json({ error: 'Geçersiz dosya kimliği.' });
      return;
    }

    const record = db.files[fileId];
    if (!record) {
      res.status(404).json({ error: 'Dosya bulunamadı.' });
      return;
    }

    const resolvedPath = path.resolve(UPLOADS_DIR, record.storedFileName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Dosya depolama alanında bulunamadı.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (record.kind !== 'image' && record.kind !== 'video' && record.kind !== 'audio') {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(record.fileName)}`
      );
    } else {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
    res.sendFile(resolvedPath);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    if (reqUrl === '/ws' || reqUrl.startsWith('/ws?')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    const defaultClientId = `guest-${crypto.randomUUID().slice(0, 8)}`;
    clients.set(ws, {
      clientId: defaultClientId,
      nickname: 'Misafir',
      avatarUrl: null,
      roomId: DEFAULT_ROOM_ID,
      joinedAt: new Date().toISOString(),
      isAlive: true,
    });

    broadcastEvent('presence:update', getPresenceSnapshot());

    ws.on('pong', () => {
      const current = clients.get(ws);
      if (current) current.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString('utf8')) as {
          type?: string;
          payload?: {
            clientId?: string;
            nickname?: string;
            avatarUrl?: string | null;
            roomId?: string;
            isTyping?: boolean;
            messageIds?: string[];
          };
        };
        const current = clients.get(ws);
        if (!current) return;

        if (
          parsed.type === 'client:hello' ||
          parsed.type === 'client:rename' ||
          parsed.type === 'client:profile' ||
          parsed.type === 'client:join_room'
        ) {
          if (parsed.payload?.clientId && isValidId(parsed.payload.clientId)) {
            current.clientId = parsed.payload.clientId;
          }
          if (typeof parsed.payload?.nickname === 'string') {
            current.nickname = sanitizeNickname(parsed.payload.nickname);
          }
          if ('avatarUrl' in (parsed.payload || {})) {
            current.avatarUrl = sanitizeAvatarUrl(parsed.payload?.avatarUrl);
          }
          if (typeof parsed.payload?.roomId === 'string' && isValidId(parsed.payload.roomId)) {
            current.roomId = parsed.payload.roomId;
          }
          clients.set(ws, current);
          broadcastEvent('presence:update', getPresenceSnapshot());

          if (parsed.type === 'client:hello' || parsed.type === 'client:join_room') {
            const updates: MessageReceiptUpdate[] = [];
            for (const msg of db.messages) {
              if (msg.senderId === 'system-guide' || msg.senderId === current.clientId) continue;
              const delivered = msg.deliveredTo ?? [];
              if (!delivered.includes(current.clientId) && delivered.length < 50) {
                msg.deliveredTo = [...delivered, current.clientId];
                updates.push({
                  id: msg.id,
                  roomId: msg.roomId,
                  deliveredTo: msg.deliveredTo,
                  seenBy: msg.seenBy ?? [],
                });
              }
            }
            if (updates.length > 0) {
              void persistDatabase();
              broadcastEvent('message:receipts', updates);
            }
          }
        } else if (parsed.type === 'typing:state') {
          const roomId = typeof parsed.payload?.roomId === 'string' && isValidId(parsed.payload.roomId)
            ? parsed.payload.roomId
            : current.roomId;
          broadcastEvent('typing:update', {
            clientId: current.clientId,
            nickname: current.nickname,
            roomId,
            isTyping: Boolean(parsed.payload?.isTyping),
          });
        } else if (parsed.type === 'message:seen' && Array.isArray(parsed.payload?.messageIds)) {
          const viewerId = current.clientId;
          const idSet = new Set(
            parsed.payload.messageIds.filter((id): id is string => typeof id === 'string' && isValidId(id))
          );
          if (idSet.size === 0) return;

          const updates: MessageReceiptUpdate[] = [];
          for (const msg of db.messages) {
            if (!idSet.has(msg.id)) continue;
            if (msg.senderId === 'system-guide' || msg.senderId === viewerId) continue;

            const delivered = msg.deliveredTo ?? [];
            const seen = msg.seenBy ?? [];
            let changed = false;

            if (!delivered.includes(viewerId) && delivered.length < 50) {
              msg.deliveredTo = [...delivered, viewerId];
              changed = true;
            }
            if (!seen.includes(viewerId) && seen.length < 50) {
              msg.seenBy = [...seen, viewerId];
              changed = true;
            }

            if (changed) {
              updates.push({
                id: msg.id,
                roomId: msg.roomId,
                deliveredTo: msg.deliveredTo ?? delivered,
                seenBy: msg.seenBy ?? seen,
              });
            }
          }

          if (updates.length > 0) {
            void persistDatabase();
            broadcastEvent('message:receipts', updates);
          }
        }
      } catch {
        // Ignore malformed websocket messages
      }
    });

    ws.on('close', () => {
      const leaving = clients.get(ws);
      clients.delete(ws);
      if (leaving) {
        broadcastEvent('typing:update', {
          clientId: leaving.clientId,
          nickname: leaving.nickname,
          roomId: leaving.roomId,
          isTyping: false,
        });
      }
      broadcastEvent('presence:update', getPresenceSnapshot());
    });
  });

  const heartbeatInterval = setInterval(() => {
    for (const [ws, info] of clients.entries()) {
      if (!info.isAlive) {
        clients.delete(ws);
        ws.terminate();
        broadcastEvent('presence:update', getPresenceSnapshot());
        continue;
      }
      info.isAlive = false;
      ws.ping();
    }
  }, 30_000);

  const retentionInterval = setInterval(() => {
    void cleanupExpiredData(true);
  }, 60 * 60 * 1000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
    clearInterval(retentionInterval);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Meydan Chat sunucusu http://0.0.0.0:${PORT} adresinde çalışıyor`);
  });
}

startServer().catch((err) => {
  console.error('Sunucu başlatılamadı:', err);
  process.exit(1);
});

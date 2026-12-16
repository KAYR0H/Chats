import { GeneratedPdfResult, SplitResult } from '../types';

const DB_NAME = 'baskimatik_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'saved_outputs';
const MAX_SAVED_ITEMS = 8;

interface StoredPdfPart {
  blob: Blob;
  filename: string;
  pageCount: number;
  sizeBytes: number;
  pageSequence: number[];
  thumbnailUrl?: string;
}

export interface StoredOutputRecord {
  id: string;
  title: string;
  createdAt: number;
  totalOriginalPages: number;
  isOddTotal: boolean;
  addedBlankPage: boolean;
  oddPdf: StoredPdfPart;
  evenPdf: StoredPdfPart;
  fullPdf: StoredPdfPart;
  zipBlob?: Blob;
  zipFilename?: string;
}

function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB bu cihazda desteklenmiyor.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Veritabanı açılamadı'));
  });
}

function serializePdfPart(part: GeneratedPdfResult): StoredPdfPart {
  return {
    blob: part.blob,
    filename: part.filename,
    pageCount: part.pageCount,
    sizeBytes: part.sizeBytes,
    pageSequence: part.pageSequence,
    thumbnailUrl: part.thumbnailUrl,
  };
}

function hydratePdfPart(part: StoredPdfPart): GeneratedPdfResult {
  return {
    blob: part.blob,
    url: URL.createObjectURL(part.blob),
    filename: part.filename,
    pageCount: part.pageCount,
    sizeBytes: part.sizeBytes,
    pageSequence: part.pageSequence,
    thumbnailUrl: part.thumbnailUrl,
  };
}

export async function saveSplitResultOffline(
  result: SplitResult,
  title: string
): Promise<void> {
  const db = await openOfflineDB();

  const record: StoredOutputRecord = {
    id: `job-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
    title: title || 'Baskı Çıktısı',
    createdAt: Date.now(),
    totalOriginalPages: result.totalOriginalPages,
    isOddTotal: result.isOddTotal,
    addedBlankPage: result.addedBlankPage,
    oddPdf: serializePdfPart(result.oddPdf),
    evenPdf: serializePdfPart(result.evenPdf),
    fullPdf: serializePdfPart(result.fullPdf),
    zipBlob: result.zipBlob,
    zipFilename: result.zipFilename,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  // Prune older entries beyond MAX_SAVED_ITEMS to keep storage healthy
  const all = await getSavedOfflineOutputs();
  if (all.length > MAX_SAVED_ITEMS) {
    const toRemove = all.slice(MAX_SAVED_ITEMS);
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      toRemove.forEach((item) => store.delete(item.id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  db.close();
}

export async function getSavedOfflineOutputs(): Promise<StoredOutputRecord[]> {
  try {
    const db = await openOfflineDB();
    const records = await new Promise<StoredOutputRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredOutputRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return records.sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    console.warn('Çevrimdışı çıktılar okunamadı:', err);
    return [];
  }
}

export function hydrateStoredOutputToSplitResult(record: StoredOutputRecord): SplitResult {
  return {
    oddPdf: hydratePdfPart(record.oddPdf),
    evenPdf: hydratePdfPart(record.evenPdf),
    fullPdf: hydratePdfPart(record.fullPdf),
    zipBlob: record.zipBlob,
    zipUrl: record.zipBlob ? URL.createObjectURL(record.zipBlob) : undefined,
    zipFilename: record.zipFilename,
    totalOriginalPages: record.totalOriginalPages,
    isOddTotal: record.isOddTotal,
    addedBlankPage: record.addedBlankPage,
  };
}

export async function deleteSavedOfflineOutput(id: string): Promise<void> {
  const db = await openOfflineDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function clearAllSavedOfflineOutputs(): Promise<void> {
  const db = await openOfflineDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

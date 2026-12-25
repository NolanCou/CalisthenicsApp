export type LocalFormVerdict = 'clean' | 'no_rep' | 'borderline' | 'self_clean' | 'self_review';

export interface FormVideoRecord {
  id: string;
  exerciseId: string;
  exerciseName: string;
  capturedAt: string;
  fileName: string;
  durationSec: number;
  loadKg?: number;
  repsOrSec?: number;
  notes?: string;
  verdict: LocalFormVerdict;
  formScore: number;
  checklistPassed?: number;
  checklistTotal?: number;
  technicalPoints?: string[];
  aiHistoryId?: string;
  previewDataUrls: string[];
  hasVideoBlob: boolean;
}

interface StoredVideoBlob {
  id: string;
  blob: Blob;
}

const DB_NAME = 'apex_form_video_vault_v1';
const DB_VERSION = 1;
const STORE_META = 'records';
const STORE_BLOBS = 'blobs';
const MAX_STORED_CLIPS = 15;

function canUseIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (!canUseIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_META)) {
          const metaStore = db.createObjectStore(STORE_META, { keyPath: 'id' });
          metaStore.createIndex('capturedAt', 'capturedAt', { unique: false });
          metaStore.createIndex('exerciseId', 'exerciseId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listFormVideoRecords(exerciseId?: string): Promise<FormVideoRecord[]> {
  const db = await openVaultDb();
  if (!db) return [];
  try {
    const tx = db.transaction(STORE_META, 'readonly');
    const store = tx.objectStore(STORE_META);
    const all = await idbRequest(store.getAll() as IDBRequest<FormVideoRecord[]>);
    const filtered = exerciseId ? all.filter((r) => r.exerciseId === exerciseId) : all;
    return filtered.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export async function saveFormVideoClip(
  record: FormVideoRecord,
  videoBlob?: Blob | null,
): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  try {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    const metaStore = tx.objectStore(STORE_META);
    const blobStore = tx.objectStore(STORE_BLOBS);

    const recordToSave: FormVideoRecord = {
      ...record,
      hasVideoBlob: Boolean(videoBlob),
      previewDataUrls: record.previewDataUrls.slice(0, 8),
    };

    await idbRequest(metaStore.put(recordToSave));
    if (videoBlob) {
      const blobRow: StoredVideoBlob = { id: record.id, blob: videoBlob };
      await idbRequest(blobStore.put(blobRow));
    }

    // Prune oldest video blobs beyond MAX_STORED_CLIPS while retaining metadata/thumbnails.
    const all = await idbRequest(metaStore.getAll() as IDBRequest<FormVideoRecord[]>);
    const sorted = all
      .filter((r) => r.hasVideoBlob)
      .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));

    if (sorted.length > MAX_STORED_CLIPS) {
      const stale = sorted.slice(MAX_STORED_CLIPS);
      for (const old of stale) {
        await idbRequest(blobStore.delete(old.id));
        await idbRequest(metaStore.put({ ...old, hasVideoBlob: false }));
      }
    }

    return true;
  } catch {
    return false;
  } finally {
    db.close();
  }
}

export async function updateFormVideoAnalysis(
  id: string,
  patch: Partial<
    Pick<
      FormVideoRecord,
      'verdict' | 'formScore' | 'checklistPassed' | 'checklistTotal' | 'technicalPoints' | 'aiHistoryId' | 'notes'
    >
  >,
): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  try {
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    const existing = await idbRequest(store.get(id) as IDBRequest<FormVideoRecord | undefined>);
    if (!existing) return;
    await idbRequest(store.put({ ...existing, ...patch }));
  } catch {
    // Graceful no-op on restricted browsers
  } finally {
    db.close();
  }
}

export async function getFormVideoBlobUrl(id: string): Promise<string | null> {
  const db = await openVaultDb();
  if (!db) return null;
  try {
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const store = tx.objectStore(STORE_BLOBS);
    const row = await idbRequest(store.get(id) as IDBRequest<StoredVideoBlob | undefined>);
    if (!row?.blob) return null;
    return URL.createObjectURL(row.blob);
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function deleteFormVideoClip(id: string): Promise<void> {
  const db = await openVaultDb();
  if (!db) return;
  try {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    await idbRequest(tx.objectStore(STORE_META).delete(id));
    await idbRequest(tx.objectStore(STORE_BLOBS).delete(id));
  } catch {
    // Ignore deletion error
  } finally {
    db.close();
  }
}

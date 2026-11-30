/** Lokale Ablage in IndexedDB: automatische Sicherung (Wiederherstellung) und zuletzt verwendete Dokumente. */

export interface Draft { name: string; blob: Blob; savedAt: number; clean: boolean; }
export interface RecentDoc { name: string; blob: Blob; openedAt: number; size: number; handle?: FileSystemFileHandle | null; }

const DB_NAME = 'word-dark';
const MAX_RECENT = 12;
let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('drafts')) d.createObjectStore('drafts');
      if (!d.objectStoreNames.contains('recent')) d.createObjectStore('recent', { keyPath: 'name' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

async function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req ? req.result : (undefined as T));
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

/** Bittet den Browser, die Daten nicht automatisch zu löschen. */
export async function requestPersistence() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* optional */ }
}

export const saveDraft = (d: Draft) => tx('drafts', 'readwrite', (s) => s.put(d, 'current'));
export const getDraft = () => tx<Draft | undefined>('drafts', 'readonly', (s) => s.get('current'));
export const clearDraft = () => tx('drafts', 'readwrite', (s) => s.delete('current'));
export async function markDraftClean() {
  const d = await getDraft();
  if (d && !d.clean) await saveDraft({ ...d, clean: true });
}

export async function listRecent(): Promise<RecentDoc[]> {
  const all = await tx<RecentDoc[]>('recent', 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.openedAt - a.openedAt);
}

export async function addRecent(name: string, blob: Blob, handle: FileSystemFileHandle | null = null) {
  await tx('recent', 'readwrite', (s) => s.put({ name, blob, openedAt: Date.now(), size: blob.size, handle } satisfies RecentDoc));
  const all = await listRecent();
  for (const old of all.slice(MAX_RECENT)) await removeRecent(old.name);
}

export const removeRecent = (name: string) => tx('recent', 'readwrite', (s) => s.delete(name));

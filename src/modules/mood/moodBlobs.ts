// Uploaded mood images are too big for localStorage, so the blobs live in IndexedDB
// and only their metadata goes through storage.ts.
const DB_NAME = 'sync-helper';
const STORE = 'moodBlobs';

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        dbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export const putBlob = (key: string, blob: Blob): Promise<unknown> => run('readwrite', (s) => s.put(blob, key));
export const deleteBlob = (key: string): Promise<unknown> => run('readwrite', (s) => s.delete(key));

/** Reads all [id, Blob] pairs in a single readonly cursor transaction. */
export function allBlobEntries(): Promise<[string, Blob][]> {
  return open().then(
    (db) =>
      new Promise<[string, Blob][]>((resolve, reject) => {
        const entries: [string, Blob][] = [];
        const req = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            entries.push([String(cursor.key), cursor.value as Blob]);
            cursor.continue();
          } else {
            resolve(entries);
          }
        };
        req.onerror = () => reject(req.error);
      })
  );
}

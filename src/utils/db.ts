export interface Bookmark {
  id: string;
  title: string;
  url: string;
  createdAt: number;
}

const DB_NAME = "sady";
const DB_VERSION = 1;
const STORE_NAME = "bookmarks";

let dbPromise: Promise<IDBDatabase> | undefined;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = undefined;
      reject(request.error);
    };
  });

  return dbPromise;
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed."));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted."));
  });
}

export async function getBookmarks(): Promise<Bookmark[]> {
  const db = await openDB();
  const transaction = db.transaction(STORE_NAME, "readonly");
  const done = transactionDone(transaction);

  const request = transaction.objectStore(STORE_NAME).getAll();

  const bookmarks = await new Promise<Bookmark[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as Bookmark[]);
    request.onerror = () => reject(request.error);
  });

  await done;

  return bookmarks.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addBookmark(bookmark: Bookmark): Promise<void> {
  const db = await openDB();
  const transaction = db.transaction(STORE_NAME, "readwrite");
  const done = transactionDone(transaction);

  transaction.objectStore(STORE_NAME).add(bookmark);

  await done;
}

export async function updateBookmark(bookmark: Bookmark): Promise<void> {
  const db = await openDB();
  const transaction = db.transaction(STORE_NAME, "readwrite");
  const done = transactionDone(transaction);

  transaction.objectStore(STORE_NAME).put(bookmark);

  await done;
}


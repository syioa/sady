export interface Space {
  id: string;
  name: string;
  createdAt: number;
}

export interface Bookmark {
  id: string;
  spaceId: string;
  title: string;
  notes: string;
  tags: string[];
  url: string;
  createdAt: number;
}

const DB_NAME = "sady";
const DB_VERSION = 1;

const BOOKMARKS_STORE = "bookmarks";
const SPACES_STORE = "spaces";

let dbPromise: Promise<IDBDatabase> | undefined;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(BOOKMARKS_STORE)) {
        db.createObjectStore(BOOKMARKS_STORE, { keyPath: "id" });
      }

      if (!db.objectStoreNames.contains(SPACES_STORE)) {
        db.createObjectStore(SPACES_STORE, { keyPath: "id" });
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

// Spaces

export async function getSpaces(): Promise<Space[]> {
  const db = await openDB();
  const transaction = db.transaction(SPACES_STORE, "readwrite");
  const done = transactionDone(transaction);

  const store = transaction.objectStore(SPACES_STORE);

  const spaces = await new Promise<Space[]>((resolve, reject) => {
    const request = store.getAll();

    request.onsuccess = () => {
      const result = request.result as Space[];

      if (result.length > 0) {
        resolve(result);
        return;
      }

      const defaultSpace: Space = {
        id: crypto.randomUUID(),
        name: "Personal",
        createdAt: Date.now(),
      };

      store.add(defaultSpace);
      resolve([defaultSpace]);
    };

    request.onerror = () => reject(request.error);
  });

  await done;

  return spaces.sort((a, b) => a.createdAt - b.createdAt);
}

export async function addSpace(name: string): Promise<Space> {
  const trimmedName = name.trim();

  if (!trimmedName) {
    throw new Error("Space name cannot be empty.");
  }

  const space: Space = {
    id: crypto.randomUUID(),
    name: trimmedName,
    createdAt: Date.now(),
  };

  const db = await openDB();
  const transaction = db.transaction(SPACES_STORE, "readwrite");
  const done = transactionDone(transaction);

  transaction.objectStore(SPACES_STORE).add(space);

  await done;

  return space;
}

export async function renameSpace(
  id: Space["id"],
  name: string,
): Promise<void> {
  const trimmedName = name.trim();

  if (!trimmedName) {
    throw new Error("Space name cannot be empty.");
  }

  const db = await openDB();
  const transaction = db.transaction(SPACES_STORE, "readwrite");
  const done = transactionDone(transaction);

  const store = transaction.objectStore(SPACES_STORE);

  const request = store.get(id);

  request.onsuccess = () => {
    const space = request.result as Space | undefined;

    if (space) {
      store.put({ ...space, name: trimmedName });
    }
  };

  await done;
}

export async function deleteSpace(id: Space["id"]): Promise<void> {
  const db = await openDB();

  const transaction = db.transaction(
    [SPACES_STORE, BOOKMARKS_STORE],
    "readwrite",
  );

  const done = transactionDone(transaction);

  const spacesStore = transaction.objectStore(SPACES_STORE);
  const bookmarksStore = transaction.objectStore(BOOKMARKS_STORE);

  let lastSpace = false;

  const spacesRequest = spacesStore.getAll();

  spacesRequest.onsuccess = () => {
    const spaces = spacesRequest.result as Space[];

    if (spaces.length <= 1) {
      lastSpace = true;
      return;
    }

    if (!spaces.some((space) => space.id === id)) {
      return;
    }

    spacesStore.delete(id);

    const bookmarksRequest = bookmarksStore.getAll();

    bookmarksRequest.onsuccess = () => {
      const bookmarks = bookmarksRequest.result as Bookmark[];

      for (const bookmark of bookmarks) {
        if (bookmark.spaceId === id) {
          bookmarksStore.delete(bookmark.id);
        }
      }
    };
  };

  await done;

  if (lastSpace) {
    throw new Error("You must keep at least one space.");
  }
}

// Bookmarks

export async function getBookmarks(spaceId: Space["id"]): Promise<Bookmark[]> {
  const db = await openDB();
  const transaction = db.transaction(BOOKMARKS_STORE, "readonly");
  const done = transactionDone(transaction);

  const request = transaction.objectStore(BOOKMARKS_STORE).getAll();

  const bookmarks = await new Promise<Bookmark[]>((resolve, reject) => {
    request.onsuccess = () => {
      const result = request.result as Bookmark[];

      resolve(
        result
          .filter((bookmark) => bookmark.spaceId === spaceId)
          .map((bookmark) => ({
            ...bookmark,
            notes: bookmark.notes ?? "",
            tags: bookmark.tags ?? [],
          })),
      );
    };

    request.onerror = () => reject(request.error);
  });

  await done;

  return bookmarks.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addBookmark(bookmark: Bookmark): Promise<void> {
  const db = await openDB();
  const transaction = db.transaction(BOOKMARKS_STORE, "readwrite");
  const done = transactionDone(transaction);

  transaction.objectStore(BOOKMARKS_STORE).add(bookmark);

  await done;
}

export async function updateBookmark(bookmark: Bookmark): Promise<void> {
  const db = await openDB();
  const transaction = db.transaction(BOOKMARKS_STORE, "readwrite");
  const done = transactionDone(transaction);

  transaction.objectStore(BOOKMARKS_STORE).put(bookmark);

  await done;
}

export async function deleteBookmark(id: Bookmark["id"]): Promise<void> {
  const db = await openDB();
  const transaction = db.transaction(BOOKMARKS_STORE, "readwrite");
  const done = transactionDone(transaction);

  transaction.objectStore(BOOKMARKS_STORE).delete(id);

  await done;
}

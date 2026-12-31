import type { Bookmark } from "./db";

export function searchBookmarks(
  bookmarks: Bookmark[],
  query: string,
): Bookmark[] {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) return bookmarks;

  return bookmarks.filter((bookmark) => {
    const searchableContent = [
      bookmark.title,
      bookmark.notes,
      bookmark.url,
      ...bookmark.tags,
    ]
      .join(" ")
      .toLowerCase();

    return searchableContent.includes(normalizedQuery);
  });
}

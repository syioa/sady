import type { Bookmark } from "./db";

interface SearchField {
  value: string;
  weight: number;
}

interface SearchResult {
  bookmark: Bookmark;
  score: number;
  index: number;
}

function levenshteinDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;

  let previous = Array.from(
    { length: b.length + 1 },
    (_, index) => index,
  );

  for (let i = 1; i <= a.length; i++) {
    const current = [i];

    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }

    previous = current;
  }

  return previous[b.length];
}

function getTermScore(term: string, field: SearchField): number {
  const value = field.value;

  if (value.includes(term)) {
    const position = value.indexOf(term);

    return (
      field.weight +
      (position === 0 ? 20 : 0) +
      (position > 0 && !/[\p{L}\p{N}]/u.test(value[position - 1])
        ? 10
        : 0)
    );
  }

  if (term.length < 4) return 0;

  const words = value.match(/[\p{L}\p{N}]+/gu) ?? [];
  const maxDistance = term.length <= 5 ? 1 : 2;

  let bestScore = 0;

  for (const word of words) {
    if (Math.abs(word.length - term.length) > maxDistance) {
      continue;
    }

    const distance = levenshteinDistance(term, word);

    if (distance > 0 && distance <= maxDistance) {
      bestScore = Math.max(
        bestScore,
        field.weight * 0.6 - distance * 8,
      );
    }
  }

  return bestScore;
}

function getBookmarkScore(
  bookmark: Bookmark,
  query: string,
): number | null {
  const fields: SearchField[] = [
    { value: bookmark.title.toLowerCase(), weight: 100 },
    { value: bookmark.tags.join(" ").toLowerCase(), weight: 85 },
    { value: bookmark.notes.toLowerCase(), weight: 65 },
    { value: bookmark.url.toLowerCase(), weight: 40 },
  ];

  const terms = query.split(/\s+/);
  let score = 0;

  for (const term of terms) {
    const termScore = Math.max(
      ...fields.map((field) => getTermScore(term, field)),
    );

    // Every query term must match somewhere.
    if (termScore === 0) return null;

    score += termScore;
  }

  // Give exact phrase matches an additional boost.
  if (fields.some((field) => field.value.includes(query))) {
    score += 50;
  }

  return score;
}

export function searchBookmarks(
  bookmarks: Bookmark[],
  query: string,
): Bookmark[] {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) return bookmarks;

  const results: SearchResult[] = [];

  bookmarks.forEach((bookmark, index) => {
    const score = getBookmarkScore(bookmark, normalizedQuery);

    if (score !== null) {
      results.push({ bookmark, score, index });
    }
  });

  return results
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((result) => result.bookmark);
}

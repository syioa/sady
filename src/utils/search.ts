import type { Bookmark } from "./db";
import {
  parseSearchQuery,
  type SearchExpression,
} from "./search_query";

interface SearchField {
  value: string;
  weight: number;
}

interface ScoredResult {
  bookmark: Bookmark;
  score: number;
  index: number;
}

export interface SearchResult {
  bookmarks: Bookmark[];
  error: string | null;
}

type DateBoundaryResult =
  | { success: true; start: number; end: number }
  | { success: false; error: string };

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

  const normalizedQuery = query.toLowerCase();
  const terms = normalizedQuery.split(/\s+/);
  let score = 0;

  for (const term of terms) {
    const termScore = Math.max(
      ...fields.map((field) => getTermScore(term, field)),
    );

    if (termScore === 0) return null;

    score += termScore;
  }

  if (fields.some((field) => field.value.includes(normalizedQuery))) {
    score += 50;
  }

  return score;
}

function getDateBoundary(value: string): DateBoundaryResult {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);

  if (!match) {
    return {
      success: false,
      error: `Invalid date "${value}". Expected YYYY-MM-DD.`,
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return {
      success: false,
      error: `Invalid date "${value}".`,
    };
  }

  const nextDay = new Date(year, month - 1, day + 1);

  return {
    success: true,
    start: date.getTime(),
    end: nextDay.getTime(),
  };
}

function validateExpression(expression: SearchExpression): string | null {
  switch (expression.type) {
    case "filter": {
      const boundary = getDateBoundary(expression.value);
      return boundary.success ? null : boundary.error;
    }

    case "and":
    case "or":
      return (
        validateExpression(expression.left) ??
        validateExpression(expression.right)
      );

    default:
      return null;
  }
}

function matchesFilter(
  bookmark: Bookmark,
  expression: Extract<SearchExpression, { type: "filter" }>,
): boolean {
  const boundary = getDateBoundary(expression.value);

  // Dates are validated before evaluating bookmarks.
  if (!boundary.success) return false;

  const { start, end } = boundary;

  switch (expression.operator) {
    case "created":
      return bookmark.createdAt >= start && bookmark.createdAt < end;

    case "after":
      return bookmark.createdAt >= start;

    case "before":
      return bookmark.createdAt < start;
  }
}

function evaluateExpression(
  bookmark: Bookmark,
  expression: SearchExpression,
): number | null {
  switch (expression.type) {
    case "text":
      return getBookmarkScore(bookmark, expression.value);

    case "tags": {
      const matches = expression.values.some((value) =>
        bookmark.tags.some((tag) => tag.toLowerCase() === value),
      );

      return matches ? 85 : null;
    }

    case "filter":
      return matchesFilter(bookmark, expression) ? 0 : null;

    case "and": {
      const left = evaluateExpression(bookmark, expression.left);
      if (left === null) return null;

      const right = evaluateExpression(bookmark, expression.right);
      if (right === null) return null;

      return left + right;
    }

    case "or": {
      const left = evaluateExpression(bookmark, expression.left);
      const right = evaluateExpression(bookmark, expression.right);

      if (left === null) return right;
      if (right === null) return left;

      return Math.max(left, right);
    }
  }
}

export function searchBookmarks(
  bookmarks: Bookmark[],
  query: string,
): SearchResult {
  const parsed = parseSearchQuery(query);

  if (!parsed.success) {
    return { bookmarks: [], error: parsed.error };
  }

  const expression = parsed.expression;

  if (!expression) {
    return { bookmarks, error: null };
  }

  const validationError = validateExpression(expression);

  if (validationError) {
    return { bookmarks: [], error: validationError };
  }

  const results: ScoredResult[] = [];

  bookmarks.forEach((bookmark, index) => {
    const score = evaluateExpression(bookmark, expression);

    if (score !== null) {
      results.push({ bookmark, score, index });
    }
  });

  return {
    bookmarks: results
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map((result) => result.bookmark),
    error: null,
  };
}

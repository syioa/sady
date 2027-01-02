import type { Bookmark } from "./db";
import { parseSearchQuery, type SearchExpression } from "./search_query";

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

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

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
      (position > 0 && !/[\p{L}\p{N}]/u.test(value[position - 1]) ? 10 : 0)
    );
  }

  if (term.length < 4) return 0;

  const words = value.match(/[\p{L}\p{N}]+/gu) ?? [];
  const maxDistance = term.length <= 5 ? 1 : 2;

  let bestScore = 0;

  for (const word of words) {
    if (Math.abs(word.length - term.length) > maxDistance) continue;

    const distance = levenshteinDistance(term, word);

    if (distance > 0 && distance <= maxDistance) {
      bestScore = Math.max(bestScore, field.weight * 0.6 - distance * 8);
    }
  }

  return bestScore;
}

function getBookmarkScore(bookmark: Bookmark, query: string): number | null {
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

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function startOfWeek(date: Date): Date {
  const result = startOfDay(date);
  const day = (result.getDay() + 6) % 7;
  result.setDate(result.getDate() - day);
  return result;
}

function parseCalendarDate(value: string): DateBoundaryResult {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/u.exec(value);

  if (!match) {
    return {
      success: false,
      error: `Invalid date "${value}". Expected YYYY, YYYY-MM, or YYYY-MM-DD.`,
    };
  }

  const year = Number(match[1]);
  const month = match[2] ? Number(match[2]) : 1;
  const day = match[3] ? Number(match[3]) : 1;

  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return { success: false, error: `Invalid date "${value}".` };
  }

  let end: Date;

  if (!match[2]) {
    end = new Date(year + 1, 0, 1);
  } else if (!match[3]) {
    end = new Date(year, month, 1);
  } else {
    end = addDays(date, 1);
  }

  return {
    success: true,
    start: date.getTime(),
    end: end.getTime(),
  };
}

function getWeekdayBoundary(
  value: string,
  now: Date,
): DateBoundaryResult | null {
  const match =
    /^(?:(this|last)-)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/u.exec(
      value,
    );

  if (!match) return null;

  const modifier = match[1];
  const weekday = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ].indexOf(match[2]);

  const today = startOfDay(now);
  const currentWeek = startOfWeek(today);

  let target: Date;

  if (modifier === "this") {
    target = addDays(currentWeek, (weekday + 6) % 7);
  } else if (modifier === "last") {
    target = addDays(currentWeek, ((weekday + 6) % 7) - 7);
  } else {
    const difference = (today.getDay() - weekday + 7) % 7;
    target = addDays(today, -difference);
  }

  return {
    success: true,
    start: target.getTime(),
    end: addDays(target, 1).getTime(),
  };
}

function getRelativeBoundary(
  value: string,
  now: Date,
): DateBoundaryResult | null {
  const today = startOfDay(now);

  const fixedDurations: Record<string, number> = {
    "last-24h": 24 * 60 * 60 * 1000,
    "last-48h": 48 * 60 * 60 * 1000,
    "last-7d": 7 * 24 * 60 * 60 * 1000,
    "last-30d": 30 * 24 * 60 * 60 * 1000,
    "last-90d": 90 * 24 * 60 * 60 * 1000,
  };

  if (value in fixedDurations) {
    return {
      success: true,
      start: now.getTime() - fixedDurations[value],
      end: now.getTime() + 1,
    };
  }

  if (value === "last-6m" || value === "last-12m") {
    const start = new Date(now);
    start.setMonth(start.getMonth() - (value === "last-6m" ? 6 : 12));

    return {
      success: true,
      start: start.getTime(),
      end: now.getTime() + 1,
    };
  }

  const yesterday = addDays(today, -1);

  if (value === "today") {
    return {
      success: true,
      start: today.getTime(),
      end: addDays(today, 1).getTime(),
    };
  }

  if (value === "yesterday") {
    return {
      success: true,
      start: yesterday.getTime(),
      end: today.getTime(),
    };
  }

  if (value === "this-week" || value === "last-week") {
    const start = startOfWeek(today);
    const week = value === "this-week" ? start : addDays(start, -7);

    return {
      success: true,
      start: week.getTime(),
      end: addDays(week, 7).getTime(),
    };
  }

  if (value === "this-month" || value === "last-month") {
    const offset = value === "this-month" ? 0 : -1;
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 1);

    return {
      success: true,
      start: start.getTime(),
      end: end.getTime(),
    };
  }

  if (value === "this-year" || value === "last-year") {
    const year = now.getFullYear() + (value === "last-year" ? -1 : 0);

    return {
      success: true,
      start: new Date(year, 0, 1).getTime(),
      end: new Date(year + 1, 0, 1).getTime(),
    };
  }

  return getWeekdayBoundary(value, now);
}

function getDateBoundary(value: string, now = new Date()): DateBoundaryResult {
  const relative = getRelativeBoundary(value, now);

  if (relative) return relative;

  if (value.includes("..")) {
    const parts = value.split("..");

    if (parts.length !== 2) {
      return {
        success: false,
        error: `Invalid date range "${value}". Expected YYYY-MM-DD..YYYY-MM-DD.`,
      };
    }

    const start = parseCalendarDate(parts[0]);
    const end = parseCalendarDate(parts[1]);

    if (!start.success) return start;
    if (!end.success) return end;

    if (start.start > end.start) {
      return {
        success: false,
        error: `Invalid date range "${value}". The start date must not be after the end date.`,
      };
    }

    return {
      success: true,
      start: start.start,
      end: end.end,
    };
  }

  return parseCalendarDate(value);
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

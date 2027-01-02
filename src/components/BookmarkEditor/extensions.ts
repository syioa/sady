import {
  autocompletion,
  type CompletionContext,
} from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";

const codePattern = /`([^`\n]+)`/g;

const formattingPatterns = [
  {
    pattern: /\*\*([^*\n]+)\*\*/g,
    className: "cm-sady-bold",
  },
  {
    pattern: /(?<!\*)\*([^*\n]+)\*(?!\*)/g,
    className: "cm-sady-italic",
  },
  {
    pattern: /__([^_\n]+)__/g,
    className: "cm-sady-underline",
  },
];

const tagPattern = /#[\p{L}\p{N}_-]+/gu;
const urlPattern = /(?:https?:\/\/|www\.)[^\s]+/gi;

interface Range {
  from: number;
  to: number;
}

function overlaps(from: number, to: number, ranges: Range[]): boolean {
  return ranges.some((range) => from < range.to && to > range.from);
}

function findRanges(text: string, pattern: RegExp): Range[] {
  const ranges: Range[] = [];

  for (const match of text.matchAll(pattern)) {
    if (match.index === undefined) continue;

    ranges.push({
      from: match.index,
      to: match.index + match[0].length,
    });
  }

  return ranges;
}

function createDecorations(view: EditorView): DecorationSet {
  const decorations = [];

  for (const { from, to } of view.visibleRanges) {
    const text = view.state.doc.sliceString(from, to);

    // Inline code takes precedence over all other formatting.
    const codeRanges = findRanges(text, codePattern);

    for (const range of codeRanges) {
      decorations.push(
        Decoration.mark({ class: "cm-sady-code" }).range(
          from + range.from,
          from + range.to,
        ),
      );
    }

    // Format text outside inline code.
    for (const { pattern, className } of formattingPatterns) {
      for (const range of findRanges(text, pattern)) {
        if (overlaps(range.from, range.to, codeRanges)) continue;

        decorations.push(
          Decoration.mark({ class: className }).range(
            from + range.from,
            from + range.to,
          ),
        );
      }
    }

    // Ignore URL fragments when highlighting tags.
    const urlRanges = findRanges(text, urlPattern);
    const ignoredRanges = [...codeRanges, ...urlRanges];

    for (const range of findRanges(text, tagPattern)) {
      if (overlaps(range.from, range.to, ignoredRanges)) continue;

      decorations.push(
        Decoration.mark({ class: "cm-sady-tag" }).range(
          from + range.from,
          from + range.to,
        ),
      );
    }
  }

  // Give the first line a distinct title appearance.
  const firstLine = view.state.doc.line(1);

  if (firstLine.length > 0) {
    decorations.push(
      Decoration.mark({ class: "cm-sady-title" }).range(
        firstLine.from,
        firstLine.to,
      ),
    );
  }

  return Decoration.set(decorations, true);
}

const formattingExtension = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = createDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = createDecorations(update.view);
      }
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  },
);

// Check whether the cursor is currently inside an inline code span.
function isInsideCode(text: string): boolean {
  let inside = false;

  for (let i = 0; i < text.length; i++) {
    if (text[i] !== "`") continue;

    // Ignore escaped backticks.
    let backslashes = 0;

    for (let j = i - 1; j >= 0 && text[j] === "\\"; j--) {
      backslashes++;
    }

    if (backslashes % 2 === 0) {
      inside = !inside;
    }
  }

  return inside;
}

function isInsideUrl(line: string, cursor: number): boolean {
  for (const match of line.matchAll(urlPattern)) {
    if (match.index === undefined) continue;

    const from = match.index;
    const to = from + match[0].length;

    if (cursor >= from && cursor <= to) {
      return true;
    }
  }

  return false;
}

function tagAutocomplete(getTags: () => readonly string[]) {
  return autocompletion({
    activateOnTyping: true,
    override: [
      (context: CompletionContext) => {
        const match = context.matchBefore(/#[\p{L}\p{N}_-]*/u);

        if (!match || match.from === match.to) {
          return null;
        }

        const line = context.state.doc.lineAt(context.pos);
        const cursorInLine = context.pos - line.from;
        const textBeforeCursor = line.text.slice(0, cursorInLine);

        if (
          isInsideCode(textBeforeCursor) ||
          isInsideUrl(line.text, cursorInLine)
        ) {
          return null;
        }

        const tags = [
          ...new Set(
            getTags().map((tag) => tag.replace(/^#/, "").toLowerCase()),
          ),
        ].filter(Boolean);

        if (tags.length === 0) return null;

        return {
          from: match.from,
          options: tags.map((tag) => ({
            label: `#${tag}`,
            apply: `#${tag}`,
            type: "keyword",
          })),
        };
      },
    ],
  });
}

export function bookmarkEditorExtensions(
  getTags: () => readonly string[] = () => [],
): Extension {
  return [formattingExtension, tagAutocomplete(getTags)];
}

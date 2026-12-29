import { For, Show } from "solid-js";

import type { Bookmark } from "../../utils/db";

import "./bookmark_item.css";

type SelectionMode = "delete" | "copy";

interface BookmarkItemProps {
  bookmark: Bookmark;
  hostname: string;
  selectionHint?: string;
  selectionInput: string;
  selectionMode: SelectionMode | null;
}

interface NoteToken {
  type: "text" | "bold" | "italic" | "underline" | "code" | "tag";
  value: string;
}

function parseNotes(notes: string): NoteToken[] {
  const pattern =
    /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\n]+\*|(?<![\p{L}\p{N}_])#[\p{L}\p{N}_-]+)/gu;

  const tokens: NoteToken[] = [];
  let lastIndex = 0;

  for (const match of notes.matchAll(pattern)) {
    const index = match.index!;

    if (index > lastIndex) {
      tokens.push({
        type: "text",
        value: notes.slice(lastIndex, index),
      });
    }

    const value = match[0];

    if (value.startsWith("**")) {
      tokens.push({ type: "bold", value: value.slice(2, -2) });
    } else if (value.startsWith("__")) {
      tokens.push({ type: "underline", value: value.slice(2, -2) });
    } else if (value.startsWith("`")) {
      tokens.push({ type: "code", value: value.slice(1, -1) });
    } else if (value.startsWith("*")) {
      tokens.push({ type: "italic", value: value.slice(1, -1) });
    } else {
      tokens.push({ type: "tag", value });
    }

    lastIndex = index + value.length;
  }

  if (lastIndex < notes.length) {
    tokens.push({
      type: "text",
      value: notes.slice(lastIndex),
    });
  }

  return tokens;
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(timestamp);
}

export default function BookmarkItem(props: BookmarkItemProps) {
  const notes = () => props.bookmark.notes ?? "";

  return (
    <article class="bookmark-card" data-bookmark-id={props.bookmark.id}>
      <div class="bookmark-info">
        <a
          class="bookmark-title"
          href={props.bookmark.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {props.bookmark.title}
        </a>

        <Show when={notes().length > 0}>
          <div class="bookmark-notes">
            <For each={parseNotes(notes())}>
              {(token) => (
                <>
                  {token.type === "bold" ? (
                    <strong>{token.value}</strong>
                  ) : token.type === "italic" ? (
                    <em>{token.value}</em>
                  ) : token.type === "underline" ? (
                    <u>{token.value}</u>
                  ) : token.type === "code" ? (
                    <code>{token.value}</code>
                  ) : token.type === "tag" ? (
                    <span class="bookmark-tag">{token.value}</span>
                  ) : (
                    token.value
                  )}
                </>
              )}
            </For>
          </div>
        </Show>

        <div class="bookmark-meta">
          <span class="bookmark-url">{props.hostname}</span>

          <time
            class="bookmark-date"
            datetime={new Date(props.bookmark.createdAt).toISOString()}
          >
            {formatDate(props.bookmark.createdAt)}
          </time>
        </div>
      </div>

      <Show when={props.selectionHint}>
        <span
          class={`bookmark-action-hint bookmark-action-hint--${props.selectionMode}`}
          aria-hidden="true"
        >
          <span
            class={{
              "hint-matched":
                props.selectionInput.length > 0 &&
                props.selectionInput[0] === props.selectionHint![0],
            }}
          >
            {props.selectionHint?.slice(0, 1)}
          </span>

          <span>{props.selectionHint?.slice(1, 2)}</span>
        </span>
      </Show>
    </article>
  );
}

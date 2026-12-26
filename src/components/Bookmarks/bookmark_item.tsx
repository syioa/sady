import { Show } from "solid-js";

import type { Bookmark } from "../../utils/db";

interface BookmarkItemProps {
  bookmark: Bookmark;
  hostname: string;
  deleteHint?: string;
  deleteInput: string;
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(timestamp);
}

export default function BookmarkItem(props: BookmarkItemProps) {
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

      <Show when={props.deleteHint}>
        <span class="bookmark-delete-hint" aria-hidden="true">
          <span
            class={{
              "hint-matched":
                props.deleteInput.length > 0 &&
                props.deleteInput[0] == props.deleteHint![0],
            }}
          >
            {props.deleteHint?.slice(0, 1)}
          </span>

          <span>{props.deleteHint?.slice(1, 2)}</span>
        </span>
      </Show>
    </article>
  );
}

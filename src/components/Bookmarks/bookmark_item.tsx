import type { Bookmark } from "../../utils/db";

interface BookmarkItemInterface {
  bookmark: Bookmark;
  hostname: string;
  handleDelete: (id: Bookmark["id"]) => void;
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(timestamp);
}

export default function BookmarkItem({
  bookmark,
  hostname,
  handleDelete,
}: BookmarkItemInterface) {
  return (
    <>
      <article class="bookmark-card">
        <div class="bookmark-info">
          <a
            class="bookmark-title"
            href={bookmark.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {bookmark.title}
          </a>

          <div class="bookmark-meta">
            <span class="bookmark-url">{hostname}</span>

            <time
              class="bookmark-date"
              datetime={new Date(bookmark.createdAt).toISOString()}
            >
              {formatDate(bookmark.createdAt)}
            </time>
          </div>
        </div>

        <button
          type="button"
          class="bookmark-delete"
          aria-label={`Delete ${bookmark.title}`}
          title="Delete bookmark"
          onClick={() => void handleDelete(bookmark.id)}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="1em"
            height="1em"
            viewBox="0 0 24 24"
          >
            {/* Icon downloaded from https://icon-sets.iconify.design/tabler/trash-x-filled/ */}
            <path
              fill="currentColor"
              d="M20 6a1 1 0 0 1 .117 1.993L20 8h-.081L19 19a3 3 0 0 1-2.824 2.995L16 22H8c-1.598 0-2.904-1.249-2.992-2.75l-.005-.167L4.08 8H4a1 1 0 0 1-.117-1.993L4 6zm-9.489 5.14a1 1 0 0 0-1.218 1.567L10.585 14l-1.292 1.293l-.083.094a1 1 0 0 0 1.497 1.32L12 15.415l1.293 1.292l.094.083a1 1 0 0 0 1.32-1.497L13.415 14l1.292-1.293l.083-.094a1 1 0 0 0-1.497-1.32L12 12.585l-1.293-1.292l-.094-.083zM14 2a2 2 0 0 1 2 2a1 1 0 0 1-1.993.117L14 4h-4l-.007.117A1 1 0 0 1 8 4a2 2 0 0 1 1.85-1.995L10 2z"
            />
          </svg>
        </button>
      </article>
    </>
  );
}

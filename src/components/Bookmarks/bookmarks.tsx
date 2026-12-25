import { For, Show } from "solid-js";

import type { Bookmark } from "../../utils/db";
import BookmarkItem from "./bookmark_item";

interface BookmarksProps {
  loading: () => boolean;
  loadError: () => string;
  bookmarks: () => Bookmark[];
  handleDelete: (id: Bookmark["id"]) => void;
}

export default function Bookmarks({
  loading,
  loadError,
  bookmarks,
  handleDelete,
}: BookmarksProps) {
  return (
    <>
      <Show
        when={!loading()}
        fallback={<p class="muted">Loading bookmarks...</p>}
      >
        <Show
          when={!loadError()}
          fallback={<p class="form-error">{loadError()}</p>}
        >
          <Show
            when={bookmarks().length > 0}
            fallback={
              <div class="empty-state">
                <p>No bookmarks yet.</p>
                <span>Things you save will show up here.</span>
              </div>
            }
          >
            <div class="bookmark-grid">
              <For each={bookmarks()}>
                {(bookmark) => {
                  const hostname = new URL(bookmark.url).hostname;

                  return (
                    <BookmarkItem
                      hostname={hostname}
                      bookmark={bookmark}
                      handleDelete={handleDelete}
                    />
                  );
                }}
              </For>
            </div>
          </Show>
        </Show>
      </Show>
    </>
  );
}

import { For, Show } from "solid-js";

import type { Bookmark } from "../../utils/db";
import BookmarkItem from "./bookmark_item";

interface BookmarksProps {
  loading: boolean;
  loadError: string;
  bookmarks: Bookmark[];
  deleteHints: Map<string, string> | null;
  deleteInput: string;
}

export default function Bookmarks(props: BookmarksProps) {
  return (
    <Show
      when={!props.loading}
      fallback={<p class="muted">Loading bookmarks...</p>}
    >
      <Show
        when={!props.loadError}
        fallback={<p class="form-error">{props.loadError}</p>}
      >
        <Show
          when={props.bookmarks.length > 0}
          fallback={
            <div class="empty-state">
              <p>No bookmarks yet.</p>
              <span>Things you save will show up here.</span>
            </div>
          }
        >
          <div class="bookmark-masonry">
            <For each={props.bookmarks}>
              {(bookmark) => (
                <BookmarkItem
                  bookmark={bookmark}
                  hostname={new URL(bookmark.url).hostname}
                  deleteHint={props.deleteHints?.get(bookmark.id)}
                  deleteInput={props.deleteInput}
                />
              )}
            </For>
          </div>
        </Show>
      </Show>
    </Show>
  );
}

import { For, Show } from "solid-js";

import type { Bookmark } from "../../utils/db";
import BookmarkItem from "./bookmark_item";

type SelectionMode = "delete" | "copy";

interface BookmarksProps {
  loading: boolean;
  loadError: string;
  bookmarksLen: number;
  filteredBookmarks: Bookmark[];
  selectionHints: Map<string, string> | null;
  selectionInput: string;
  selectionMode: SelectionMode | null;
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
          when={props.filteredBookmarks.length > 0}
          fallback={
            <div class="empty-state">
              <Show
                when={props.bookmarksLen === 0}
                fallback={
                  <>
                    <p>No matching bookmarks.</p>
                    <span>Try a different search query.</span>
                  </>
                }
              >
                <p>No bookmarks yet.</p>
                <span>Things you save will show up here.</span>
              </Show>
            </div>
          }
        >
          <div class="bookmark-masonry">
            <For each={props.filteredBookmarks}>
              {(bookmark) => (
                <BookmarkItem
                  bookmark={bookmark}
                  hostname={new URL(bookmark.url).hostname}
                  selectionHint={props.selectionHints?.get(bookmark.id)}
                  selectionInput={props.selectionInput}
                  selectionMode={props.selectionMode}
                />
              )}
            </For>
          </div>
        </Show>
      </Show>
    </Show>
  );
}

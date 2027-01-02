import { EditorView } from "@codemirror/view";
import { createEffect, createSignal, onSettled, Show } from "solid-js";

import AppearanceSettings from "./components/AppearanceSettings/appearance_settings";
import BookmarkForm from "./components/BookmarkForm/bookmark_form";
import Bookmarks from "./components/Bookmarks/bookmarks";
import Search from "./components/Search/search";
import Spaces, { SpaceSwitcher, useSpaces } from "./components/Spaces/spaces";
import ThemeToggle from "./components/ThemeToggle/theme_toggle";
import Toast from "./components/Toast/toast";
import type { Bookmark } from "./utils/db";
import { addBookmark, deleteBookmark, getBookmarks } from "./utils/db";
import { searchBookmarks } from "./utils/search";

import "./App.css";
import "./styles/bookmark.css";

type Theme = "latte" | "macchiato";
type SelectionMode = "delete" | "copy";

type Accent =
  | "rosewater"
  | "flamingo"
  | "pink"
  | "mauve"
  | "red"
  | "maroon"
  | "peach"
  | "yellow"
  | "green"
  | "teal"
  | "sky"
  | "sapphire"
  | "blue"
  | "lavender";

const ACTION_KEYS = ["a", "s", "d", "f", "j", "k", "l", ";"];

function getActionCode(index: number): string {
  return ACTION_KEYS[Math.floor(index / 8)] + ACTION_KEYS[index % 8];
}

function getInitialTheme(): Theme {
  const saved = localStorage.getItem("sady-theme");

  if (saved === "latte" || saved === "macchiato") {
    return saved;
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "macchiato"
    : "latte";
}

function AppContent() {
  const { activeSpaceId, loading: spacesLoading } = useSpaces();

  const [bookmarks, setBookmarks] = createSignal<Bookmark[]>([]);
  const [theme, setTheme] = createSignal<Theme>(getInitialTheme());
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal("");

  const [addFormFocusRequest, setAddFormFocusRequest] = createSignal(0);

  const [searchQuery, setSearchQuery] = createSignal("");

  const [searchError, setSearchError] = createSignal<string | null>(null);

  let searchEditor: EditorView | undefined;

  const searchResult = () => searchBookmarks(bookmarks(), searchQuery());
  var filteredBookmarks = () => searchResult().bookmarks;

  createEffect(
    () => searchResult(),
    (result) => {
      setSearchError(result.error);
    },
  );

  //#region bookmark selection modes

  const [selectionMode, setSelectionMode] = createSignal<SelectionMode | null>(
    null,
  );
  const [selectionHints, setSelectionHints] = createSignal<Map<
    string,
    string
  > | null>(null);
  const [selectionInput, setSelectionInput] = createSignal("");
  const [selectionError, setSelectionError] = createSignal("");

  function exitSelectionMode() {
    setSelectionMode(null);
    setSelectionHints(null);
    setSelectionInput("");
  }

  function enterSelectionMode(mode: SelectionMode) {
    const cards = document.querySelectorAll<HTMLElement>(
      ".bookmark-card[data-bookmark-id]",
    );

    const visibleCards = Array.from(cards).filter((card) => {
      const rect = card.getBoundingClientRect();

      return (
        rect.bottom > 0 &&
        rect.top < window.innerHeight &&
        rect.right > 0 &&
        rect.left < window.innerWidth
      );
    });

    const hints = new Map<string, string>();

    for (const card of visibleCards) {
      const id = card.dataset.bookmarkId;

      if (!id || hints.size >= 64) continue;

      hints.set(id, getActionCode(hints.size));
    }

    if (hints.size === 0) return;

    setSelectionError("");
    setSelectionInput("");
    setSelectionHints(hints);
    setSelectionMode(mode);
  }

  async function handleSelection(code: string) {
    const mode = selectionMode();
    const hints = selectionHints();

    if (!mode || !hints) return;

    const match = Array.from(hints.entries()).find(([, hint]) => hint === code);

    if (mode === "delete") {
      exitSelectionMode();

      if (!match) return;

      try {
        await handleDelete(match[0]);
      } catch (error: unknown) {
        setSelectionError(
          error instanceof Error ? error.message : "Unable to delete bookmark.",
        );
      }

      return;
    }

    if (!match) {
      setSelectionInput("");
      return;
    }

    const bookmark = bookmarks().find((item) => item.id === match[0]);

    if (!bookmark) {
      exitSelectionMode();
      return;
    }

    try {
      await navigator.clipboard.writeText(bookmark.url);
      exitSelectionMode();
      setSelectionError("");
    } catch (error: unknown) {
      setSelectionInput("");
      setSelectionError(
        error instanceof Error ? error.message : "Unable to copy bookmark URL.",
      );
    }
  }

  onSettled(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.isComposing ||
        event.repeat
      ) {
        return;
      }

      const target = event.target;

      const isEditable =
        target instanceof HTMLElement &&
        (target.matches("input, textarea, select") || target.isContentEditable);

      // Escape should blur search or exit selection mode.
      if (event.key === "Escape") {
        if (searchEditor && target === searchEditor.contentDOM) {
          event.preventDefault();
          searchEditor.contentDOM.blur();
          return;
        }

        if (selectionMode()) {
          event.preventDefault();
          exitSelectionMode();
        }

        return;
      }

      // Don't trigger shortcuts while editing other fields.
      if (isEditable) return;

      if (event.key === "/" && !selectionMode()) {
        event.preventDefault();
        searchEditor?.focus();
        return;
      }

      if (!selectionMode()) {
        const key = event.key.toLowerCase();

        if (key === "a") {
          event.preventDefault();
          setAddFormFocusRequest((current) => current + 1);
          return;
        }

        if (key === "d") {
          event.preventDefault();
          enterSelectionMode("delete");
          return;
        }

        if (key === "c") {
          event.preventDefault();
          enterSelectionMode("copy");
        }

        return;
      }

      if (event.key === "Backspace") {
        event.preventDefault();
        setSelectionInput((current) => current.slice(0, -1));
        return;
      }

      const key = event.key.toLowerCase();

      if (!ACTION_KEYS.includes(key)) return;

      event.preventDefault();

      const next = selectionInput() + key;

      if (next.length === 2) {
        void handleSelection(next);
      } else {
        setSelectionInput(next);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  //#endregion

  // Theme and system theme handling
  onSettled(() => {
    document.documentElement.dataset.theme = theme();

    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const handleSystemThemeChange = (event: MediaQueryListEvent) => {
      if (localStorage.getItem("sady-theme")) return;

      const nextTheme: Theme = event.matches ? "macchiato" : "latte";

      setTheme(nextTheme);
      document.documentElement.dataset.theme = nextTheme;
    };

    media.addEventListener("change", handleSystemThemeChange);

    return () => {
      media.removeEventListener("change", handleSystemThemeChange);
    };
  });

  // Load bookmarks whenever the active space changes.
  createEffect(
    () => activeSpaceId(),
    (spaceId) => {
      if (!spaceId) {
        setBookmarks([]);
        setLoading(spacesLoading());
        return;
      }

      let active = true;

      setLoading(true);
      setLoadError("");
      exitSelectionMode();

      getBookmarks(spaceId)
        .then((items) => {
          if (active) setBookmarks(items);
        })
        .catch((error: unknown) => {
          if (active) {
            setLoadError(
              error instanceof Error
                ? error.message
                : "Unable to load bookmarks.",
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    },
  );

  async function handleAdd(
    title: string,
    notes: string,
    url: string,
    tags: string[],
  ) {
    const spaceId = activeSpaceId();

    if (!spaceId) {
      throw new Error("No active space selected.");
    }

    const bookmark: Bookmark = {
      id: crypto.randomUUID(),
      spaceId,
      title,
      notes,
      tags,
      url,
      createdAt: Date.now(),
    };

    await addBookmark(bookmark);

    if (activeSpaceId() === spaceId) {
      setBookmarks((current) =>
        [bookmark, ...current].sort((a, b) => b.createdAt - a.createdAt),
      );
    }
  }

  async function handleDelete(id: Bookmark["id"]) {
    await deleteBookmark(id);

    setBookmarks((previous) =>
      previous.filter((bookmark) => bookmark.id !== id),
    );
  }

  function toggleTheme() {
    const nextTheme: Theme = theme() === "latte" ? "macchiato" : "latte";

    setTheme(nextTheme);
    localStorage.setItem("sady-theme", nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  }

  // Appearance settings
  const storedRadius = localStorage.getItem("sady-radius");

  const [radius, setRadius] = createSignal(
    storedRadius === null ? 8 : Number(storedRadius),
  );

  const [accent, setAccent] = createSignal<Accent>(
    (localStorage.getItem("sady-accent") as Accent) || "blue",
  );

  createEffect(
    () => ({ radius: radius(), accent: accent() }),
    ({ radius: r, accent: a }) => {
      document.documentElement.style.setProperty("--radius", `${r}px`);
      document.documentElement.dataset.accent = a;

      localStorage.setItem("sady-radius", String(r));
      localStorage.setItem("sady-accent", a);
    },
  );

  return (
    <main class="app">
      <header class="header">
        <a class="brand" href="/">
          sady<span>.</span>
        </a>

        <Search
          value={searchQuery()}
          existingTags={[
            ...new Set(bookmarks().flatMap((bookmark) => bookmark.tags)),
          ]}
          onChange={(value) => {
            if (selectionMode()) {
              exitSelectionMode();
            }

            setSearchQuery(value);
          }}
          onReady={(view) => {
            searchEditor = view;
          }}
        />

        <div class="header-actions">
          <SpaceSwitcher />
          <ThemeToggle theme={theme} toggleTheme={toggleTheme} />

          <AppearanceSettings
            radius={radius}
            setRadius={setRadius}
            accent={accent}
            setAccent={setAccent}
          />
        </div>
      </header>

      <section class="bookmarks-section">
        <div class="section-heading">
          <h2>Bookmarks</h2>
          <span class="bookmark-count">{filteredBookmarks().length}</span>

          <div class="section-actions">
            <BookmarkForm
              existingTags={[
                ...new Set(bookmarks().flatMap((bookmark) => bookmark.tags)),
              ]}
              onAdd={handleAdd}
              focusRequest={addFormFocusRequest()}
            />
          </div>
        </div>

        <Show
          when={!spacesLoading()}
          fallback={<p class="space-loading">Loading spaces...</p>}
        >
          <Bookmarks
            loading={loading()}
            loadError={loadError()}
            bookmarksLen={bookmarks().length}
            filteredBookmarks={filteredBookmarks()}
            selectionHints={selectionHints()}
            selectionInput={selectionInput()}
            selectionMode={selectionMode()}
          />
        </Show>

        <Show when={selectionError()}>
          <p class="form-error">{selectionError()}</p>
        </Show>

        <Show when={searchError()}>
          <Toast
            message={searchError()!}
            onDismiss={() => setSearchError(null)}
          />
        </Show>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <Spaces>
      <AppContent />
    </Spaces>
  );
}

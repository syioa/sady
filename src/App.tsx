import { createEffect, createSignal, onSettled, Show } from "solid-js";

import AppearanceSettings from "./components/AppearanceSettings/appearance_settings";
import BookmarkForm from "./components/BookmarkForm/bookmark_form";
import Bookmarks from "./components/Bookmarks/bookmarks";
import Spaces, { SpaceSwitcher, useSpaces } from "./components/Spaces/spaces";
import ThemeToggle from "./components/ThemeToggle/theme_toggle";
import type { Bookmark } from "./utils/db";
import { addBookmark, deleteBookmark, getBookmarks } from "./utils/db";

import "./App.css";
import "./styles/bookmark.css";

type Theme = "latte" | "macchiato";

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

const DELETE_KEYS = ["a", "s", "d", "f", "j", "k", "l", ";"];

function getDeleteCode(index: number): string {
  return DELETE_KEYS[Math.floor(index / 8)] + DELETE_KEYS[index % 8];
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

  //#region delete mode

  const [deleteHints, setDeleteHints] = createSignal<Map<
    string,
    string
  > | null>(null);
  const [deleteInput, setDeleteInput] = createSignal("");
  const [deleteError, setDeleteError] = createSignal("");

  function exitDeleteMode() {
    setDeleteHints(null);
    setDeleteInput("");
  }

  function enterDeleteMode() {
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

      hints.set(id, getDeleteCode(hints.size));
    }

    if (hints.size === 0) return;

    setDeleteError("");
    setDeleteInput("");
    setDeleteHints(hints);
  }

  async function deleteByCode(code: string) {
    const hints = deleteHints();

    if (!hints) return;

    const match = Array.from(hints.entries()).find(([, hint]) => hint === code);

    exitDeleteMode();

    if (!match) return;

    try {
      await handleDelete(match[0]);
    } catch (error: unknown) {
      setDeleteError(
        error instanceof Error ? error.message : "Unable to delete bookmark.",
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

      if (
        target instanceof HTMLElement &&
        (target.matches("input, textarea, select") || target.isContentEditable)
      ) {
        return;
      }

      if (!deleteHints()) {
        const key = event.key.toLowerCase();

        if (key === "a") {
          event.preventDefault();
          setAddFormFocusRequest((current) => current + 1);
          return;
        }

        if (key === "d") {
          event.preventDefault();
          enterDeleteMode();
        }

        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        exitDeleteMode();
        return;
      }

      if (event.key === "Backspace") {
        event.preventDefault();
        setDeleteInput((current) => current.slice(0, -1));
        return;
      }

      const key = event.key.toLowerCase();

      if (!DELETE_KEYS.includes(key)) return;

      event.preventDefault();

      const next = deleteInput() + key;

      if (next.length === 2) {
        void deleteByCode(next);
      } else {
        setDeleteInput(next);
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
      exitDeleteMode();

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

  async function handleAdd(title: string, notes: string, url: string, tags: string[]) {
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
          <span class="bookmark-count">{bookmarks().length}</span>

          <div class="section-actions">
            <BookmarkForm
              existingTags={[...new Set(bookmarks().flatMap((bookmark) => bookmark.tags))]}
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
            bookmarks={bookmarks()}
            deleteHints={deleteHints()}
            deleteInput={deleteInput()}
          />
        </Show>

        <Show when={deleteError()}>
          <p class="form-error">{deleteError()}</p>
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

import { createEffect, createSignal, For, onSettled, Show } from "solid-js";

import AppearanceSettings from "./components/AppearanceSettings/appearance_settings";
import BookmarkForm from "./components/BookmarkForm/bookmark_form";
import ThemeToggle from "./components/ThemeToggle/theme_toggle";
import type { Bookmark } from "./utils/db";
import { addBookmark, deleteBookmark, getBookmarks } from "./utils/db";

import "./App.css";
import "./styles/bookmark.css";

type Theme = "latte" | "macchiato";

function getInitialTheme(): Theme {
  const saved = localStorage.getItem("sady-theme");

  if (saved === "latte" || saved === "macchiato") {
    return saved;
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "macchiato"
    : "latte";
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(timestamp);
}

export default function App() {
  const [bookmarks, setBookmarks] = createSignal<Bookmark[]>([]);
  const [theme, setTheme] = createSignal<Theme>(getInitialTheme());
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal("");

  onSettled(() => {
    document.documentElement.dataset.theme = theme();

    let active = true;
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const handleSystemThemeChange = (event: MediaQueryListEvent) => {
      if (localStorage.getItem("sady-theme")) return;

      const nextTheme: Theme = event.matches ? "macchiato" : "latte";
      setTheme(nextTheme);
      document.documentElement.dataset.theme = nextTheme;
    };

    media.addEventListener("change", handleSystemThemeChange);

    getBookmarks()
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
      media.removeEventListener("change", handleSystemThemeChange);
    };
  });

  async function handleAdd(title: string, url: string) {
    const bookmark: Bookmark = {
      id: crypto.randomUUID(),
      title,
      url,
      createdAt: Date.now(),
    };

    await addBookmark(bookmark);

    setBookmarks((current) =>
      [bookmark, ...current].sort((a, b) => b.createdAt - a.createdAt),
    );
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

  /// AppearanceSettings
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
            <BookmarkForm onAdd={handleAdd} />
          </div>
        </div>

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
                              datetime={new Date(
                                bookmark.createdAt,
                              ).toISOString()}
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
                    );
                  }}
                </For>
              </div>
            </Show>
          </Show>
        </Show>
      </section>
    </main>
  );
}

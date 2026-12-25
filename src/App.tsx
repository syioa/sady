import { createEffect, createSignal, For, onSettled, Show } from "solid-js";

import AppearanceSettings from "./components/AppearanceSettings/appearance_settings";
import BookmarkForm from "./components/BookmarkForm/bookmark_form";
import ThemeToggle from "./components/ThemeToggle/theme_toggle";
import type { Bookmark } from "./utils/db";
import { addBookmark, getBookmarks } from "./utils/db";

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

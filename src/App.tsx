import { createSignal, For, onSettled, Show } from "solid-js";
import type { Bookmark } from "./db";
import { addBookmark, getBookmarks } from "./db";
import BookmarkForm from "./components/BookmarkForm";
import "./App.css";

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
    const nextTheme: Theme =
      theme() === "latte" ? "macchiato" : "latte";

    setTheme(nextTheme);
    localStorage.setItem("sady-theme", nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  }

  return (
    <main class="app">
      <header class="header">
        <a class="brand" href="/">
          sady<span>.</span>
        </a>

        <button
          class="theme-toggle"
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme() === "latte" ? "dark" : "light"} theme`}
        >
          {theme() === "latte" ? "Dark mode" : "Light mode"}
        </button>
      </header>

      <section class="add-section">
        <h2>Add a bookmark</h2>
        <BookmarkForm onAdd={handleAdd} />
      </section>

      <section class="bookmarks-section">
        <div class="section-heading">
          <h2>Your bookmarks</h2>
          <span class="bookmark-count">{bookmarks().length}</span>
        </div>

        <Show when={!loading()} fallback={<p class="muted">Loading bookmarks...</p>}>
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
              <div class="bookmark-list">
                <For each={bookmarks()}>
                  {(bookmark) => {
                    const hostname = new URL(bookmark.url).hostname;

                    return (
                      <article class="bookmark">
                        <div class="bookmark-info">
                          <a
                            class="bookmark-title"
                            href={bookmark.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {bookmark.title}
                          </a>

                          <p class="bookmark-url">{hostname}</p>
                        </div>

                        <time class="bookmark-date" datetime={new Date(bookmark.createdAt).toISOString()}>
                          {formatDate(bookmark.createdAt)}
                        </time>
                      </article>
                    );
                  }}
                </For>
              </div>
            </Show>
          </Show>
        </Show>
      </section>

      <footer class="footer">
        <span>Made to remember.</span>
        <span>Stored locally on your device.</span>
      </footer>
    </main>
  );
}
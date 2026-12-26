import { createEffect, createSignal, createUniqueId } from "solid-js";

import "./bookmark_form.css";

interface BookmarkFormProps {
  onAdd: (title: string, url: string) => Promise<void>;
  focusRequest: number;
}

export default function BookmarkForm(props: BookmarkFormProps) {
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal("");

  const popoverId = createUniqueId();

  let popover!: HTMLDivElement;
  let titleInput!: HTMLInputElement;

  createEffect(
    () => props.focusRequest,
    (request) => {
      if (request === 0) return;

      if (!popover.matches(":popover-open")) {
        popover.showPopover();
      }

      titleInput.focus();
    },
  );

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    setError("");

    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);

    const title = String(data.get("title") ?? "").trim();
    const url = String(data.get("url") ?? "").trim();

    if (!title || !url) {
      setError("Please fill in both fields.");
      return;
    }

    try {
      const parsedURL = new URL(url);

      if (parsedURL.protocol !== "http:" && parsedURL.protocol !== "https:") {
        setError("Please enter an HTTP or HTTPS URL.");
        return;
      }
    } catch {
      setError("Please enter a valid URL.");
      return;
    }

    setSaving(true);

    try {
      await props.onAdd(title, url);
      form.reset();
      popover.hidePopover();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        type="button"
        class="add-bookmark-button"
        popovertarget={popoverId}
        aria-label="Add bookmark"
        title="Add bookmark"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      <div ref={popover} id={popoverId} popover="auto" class="bookmark-popover">
        <div class="popover-header">
          <span>Add bookmark</span>

          <button
            type="button"
            class="close-popover"
            popovertarget={popoverId}
            popovertargetaction="hide"
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <form class="bookmark-form" onSubmit={handleSubmit}>
          <input
            ref={titleInput}
            type="text"
            name="title"
            placeholder="Bookmark title"
            aria-label="Bookmark title"
            // autofocus
            required
          />

          <input
            type="url"
            name="url"
            placeholder="https://example.com"
            aria-label="Bookmark URL"
            required
          />

          {error() && <p class="form-error">{error()}</p>}

          <button type="submit" disabled={saving()}>
            {saving() ? "Saving..." : "Save bookmark"}
          </button>
        </form>
      </div>
    </>
  );
}

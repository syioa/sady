import { createEffect, createSignal, createUniqueId } from "solid-js";

import BookmarkEditor from "../BookmarkEditor/bookmark_editor";
import { extractTags } from "../../utils/tags";

import "./bookmark_form.css";

interface BookmarkFormProps {
  onAdd: (
    title: string,
    notes: string,
    url: string,
    tags: string[],
  ) => Promise<void>;
  focusRequest: number;
  existingTags?: string[];
}

export default function BookmarkForm(props: BookmarkFormProps) {
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal("");
  const [editorValue, setEditorValue] = createSignal("");

  const popoverId = createUniqueId();

  let popover!: HTMLDivElement;
  let resetEditor: () => void = () => {};
  let focusEditor: () => void = () => {};

  createEffect(
    () => props.focusRequest,
    (request) => {
      if (request === 0) return;

      if (!popover.matches(":popover-open")) {
        popover.showPopover();
      }

      focusEditor();
    },
  );

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    setError("");

    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);

    const lines = editorValue().split(/\r?\n/);
    const title = (lines.shift() ?? "").trim();
    const notes = lines.join("\n").trim();
    const url = String(data.get("url") ?? "").trim();
    const tags = extractTags(editorValue());

    if (!title || !url) {
      setError("Please enter a title and URL.");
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
      await props.onAdd(title, notes, url, tags);

      form.reset();
      setEditorValue("");
      resetEditor();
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
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      <div
        ref={(el) => (popover = el)}
        id={popoverId}
        popover="auto"
        class="bookmark-popover"
      >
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
          <BookmarkEditor
            existingTags={props.existingTags}
            onChange={setEditorValue}
            onReady={(controls) => {
              resetEditor = controls.reset;
              focusEditor = controls.focus;
            }}
          />

          <input
            type="url"
            name="url"
            placeholder="https://example.com"
            aria-label="Bookmark URL"
            required
            onKeyDown={(event) => {
              if (event.key === "Tab" && !event.shiftKey) {
                event.preventDefault();
                focusEditor();
              }
            }}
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

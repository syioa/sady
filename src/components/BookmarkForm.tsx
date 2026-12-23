import { createSignal } from "solid-js";

interface BookmarkFormProps {
  onAdd: (title: string, url: string) => Promise<void>;
}

export default function BookmarkForm(props: BookmarkFormProps) {
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal("");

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
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form class="bookmark-form" onSubmit={handleSubmit}>
      <div class="form-fields">
        <input
          type="text"
          name="title"
          placeholder="Bookmark title"
          aria-label="Bookmark title"
          required
        />

        <input
          type="url"
          name="url"
          placeholder="https://example.com"
          aria-label="Bookmark URL"
          required
        />

        <button type="submit" disabled={saving()}>
          {saving() ? "Saving..." : "Save bookmark"}
        </button>
      </div>

      {error() && <p class="form-error">{error()}</p>}
    </form>
  );
}

import {
  createContext,
  createMemo,
  createSignal,
  For,
  onSettled,
  type ParentComponent,
  Show,
  useContext,
} from "solid-js";

import {
  addSpace,
  deleteSpace as deleteSpaceFromDB,
  getSpaces,
  renameSpace as renameSpaceInDB,
  type Space,
} from "../../utils/db";

import "./spaces.css";
import { SVG_PencilFilled, SVG_TrashXFilled } from "../svg";

interface SpacesContextValue {
  spaces: () => Space[];
  activeSpace: () => Space | undefined;
  activeSpaceId: () => string | null;
  loading: () => boolean;
  selectSpace: (id: string) => void;
  createSpace: (name: string) => Promise<void>;
  renameSpace: (id: string, name: string) => Promise<void>;
  deleteSpace: (id: string) => Promise<void>;
}

const SpacesContext = createContext<SpacesContextValue | null>(null);

export function useSpaces(): SpacesContextValue {
  const context = useContext(SpacesContext);

  if (!context) {
    throw new Error("useSpaces must be used inside the Spaces component.");
  }

  return context;
}

const Spaces: ParentComponent = (props) => {
  const [spaces, setSpaces] = createSignal<Space[]>([]);
  const [activeSpaceId, setActiveSpaceId] = createSignal<string | null>(null);
  const [loading, setLoading] = createSignal(true);

  const activeSpace = createMemo(() =>
    spaces().find((space) => space.id === activeSpaceId()),
  );

  onSettled(() => {
    let active = true;

    getSpaces()
      .then((items) => {
        if (!active) return;

        setSpaces(items);

        const savedId = localStorage.getItem("sady-active-space");
        const savedSpace = items.find((space) => space.id === savedId);

        setActiveSpaceId(savedSpace?.id ?? items[0]?.id ?? null);
      })
      .catch((error: unknown) => {
        console.error("Unable to load spaces:", error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  });

  function selectSpace(id: string) {
    if (!spaces().some((space) => space.id === id)) return;

    setActiveSpaceId(id);
    localStorage.setItem("sady-active-space", id);
  }

  async function createSpace(name: string) {
    const space = await addSpace(name);

    setSpaces((current) => [...current, space]);
    setActiveSpaceId(space.id);
    localStorage.setItem("sady-active-space", space.id);
  }

  async function renameSpace(id: string, name: string) {
    await renameSpaceInDB(id, name);

    setSpaces((current) =>
      current.map((space) =>
        space.id === id ? { ...space, name: name.trim() } : space,
      ),
    );
  }

  async function deleteSpace(id: string) {
    await deleteSpaceFromDB(id);

    const remaining = spaces().filter((space) => space.id !== id);
    setSpaces(remaining);

    if (activeSpaceId() === id) {
      const nextSpace = remaining[0];

      setActiveSpaceId(nextSpace?.id ?? null);

      if (nextSpace) {
        localStorage.setItem("sady-active-space", nextSpace.id);
      } else {
        localStorage.removeItem("sady-active-space");
      }
    }
  }

  const context: SpacesContextValue = {
    spaces,
    activeSpace,
    activeSpaceId,
    loading,
    selectSpace,
    createSpace,
    renameSpace,
    deleteSpace,
  };

  return <SpacesContext value={context}>{props.children}</SpacesContext>;
};

export function SpaceSwitcher() {
  const {
    spaces,
    activeSpace,
    activeSpaceId,
    loading,
    selectSpace,
    createSpace,
    renameSpace,
    deleteSpace,
  } = useSpaces();

  const [switcherOpen, setSwitcherOpen] = createSignal(false);
  const [search, setSearch] = createSignal("");
  const [newSpaceName, setNewSpaceName] = createSignal("");

  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [editName, setEditName] = createSignal("");

  const [error, setError] = createSignal("");

  let searchInput!: HTMLInputElement;
  let newSpaceInput!: HTMLInputElement;

  const filteredSpaces = createMemo(() => {
    const query = search().trim().toLowerCase();

    if (!query) return spaces();

    return spaces().filter((space) => space.name.toLowerCase().includes(query));
  });

  onSettled(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSwitcherOpen(true);
        return;
      }

      if (event.key === "Escape" && switcherOpen()) {
        event.preventDefault();
        setSwitcherOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  function closeSwitcher() {
    setSwitcherOpen(false);
    setSearch("");
    setError("");
    setEditingId(null);
  }

  function handleSelectSpace(id: string) {
    selectSpace(id);
    closeSwitcher();
  }

  function handleSearchKeyDown(event: KeyboardEvent) {
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      newSpaceInput.focus();
      return;
    }

    if (event.key === "Enter") {
      const results = filteredSpaces();

      if (results.length === 1) {
        event.preventDefault();
        handleSelectSpace(results[0].id);
      }
    }
  }

  async function handleCreate(event: SubmitEvent) {
    event.preventDefault();

    const name = newSpaceName().trim();
    if (!name) return;

    try {
      await createSpace(name);
      setNewSpaceName("");
      closeSwitcher();
    } catch (error: unknown) {
      setError(
        error instanceof Error ? error.message : "Unable to create space.",
      );
    }
  }

  async function handleRename(id: string) {
    const name = editName().trim();

    if (!name) {
      setEditingId(null);
      return;
    }

    try {
      await renameSpace(id, name);
      setEditingId(null);
      setEditName("");
      setError("");
    } catch (error: unknown) {
      setError(
        error instanceof Error ? error.message : "Unable to rename space.",
      );
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteSpace(id);
      setError("");
    } catch (error: unknown) {
      setError(
        error instanceof Error ? error.message : "Unable to delete space.",
      );
    }
  }

  return (
    <div class="spaces-control">
      <Show when={!loading()}>
        <button
          class="space-trigger"
          type="button"
          onClick={() => setSwitcherOpen((open) => !open)}
          aria-expanded={`${switcherOpen()}`}
          aria-haspopup="dialog"
        >
          <span class="space-trigger-name">
            {activeSpace()?.name ?? "Spaces"}
          </span>
        </button>
      </Show>

      <Show when={switcherOpen()}>
        <div class="space-switcher-backdrop" onClick={closeSwitcher}>
          <section
            class="space-switcher"
            role="dialog"
            aria-label="Switch space"
            onClick={(event) => event.stopPropagation()}
          >
            <div class="space-switcher-heading">
              <span>Switch space</span>
              <kbd>ESC</kbd>
            </div>

            <input
              ref={(el) => {
                searchInput = el;
                queueMicrotask(() => el.focus());
              }}
              class="space-search"
              type="search"
              placeholder="Search spaces..."
              value={search()}
              onInput={(event) => setSearch(event.currentTarget.value)}
              onKeyDown={handleSearchKeyDown}
              autofocus
            />

            <div class="space-list">
              <For each={filteredSpaces()}>
                {(space) => (
                  <div
                    class={[
                      "space-item",
                      { active: activeSpaceId() === space.id },
                    ]}
                  >
                    <Show
                      when={editingId() === space.id}
                      fallback={
                        <>
                          <button
                            class="space-select"
                            type="button"
                            onClick={() => handleSelectSpace(space.id)}
                          >
                            <span class="space-item-name">{space.name}</span>

                            <Show when={activeSpaceId() === space.id}>
                              <span class="space-current">Current</span>
                            </Show>
                          </button>

                          <div class="space-item-actions">
                            <button
                              type="button"
                              title="Rename space"
                              aria-label={`Rename ${space.name}`}
                              onClick={() => {
                                setEditingId(space.id);
                                setEditName(space.name);
                              }}
                            >
                              <SVG_PencilFilled
                                width="1.25em"
                                height="1.25em"
                              />
                            </button>

                            <button
                              type="button"
                              title="Delete space"
                              aria-label={`Delete ${space.name}`}
                              onClick={() => void handleDelete(space.id)}
                            >
                              <SVG_TrashXFilled
                                width="1.25em"
                                height="1.25em"
                              />
                            </button>
                          </div>
                        </>
                      }
                    >
                      <form
                        class="space-rename-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void handleRename(space.id);
                        }}
                      >
                        <input
                          type="text"
                          value={editName()}
                          onInput={(event) =>
                            setEditName(event.currentTarget.value)
                          }
                          aria-label="New space name"
                          autofocus
                        />

                        <button type="submit">Save</button>

                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                      </form>
                    </Show>
                  </div>
                )}
              </For>

              <Show when={filteredSpaces().length === 0}>
                <p class="space-empty">No spaces found.</p>
              </Show>
            </div>

            <form class="space-create-form" onSubmit={handleCreate}>
              <input
                ref={newSpaceInput}
                type="text"
                placeholder="New space name..."
                value={newSpaceName()}
                onInput={(event) => setNewSpaceName(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === "Tab" && !event.shiftKey) {
                    event.preventDefault();
                    searchInput.focus();
                  }
                }}
                aria-label="New space name"
              />

              <button type="submit" disabled={!newSpaceName().trim()}>
                Create
              </button>
            </form>

            <Show when={error()}>
              <p class="space-error">{error()}</p>
            </Show>

            <p class="space-switcher-hint">
              <kbd>Ctrl</kbd> + <kbd>K</kbd> to switch spaces
            </p>
          </section>
        </div>
      </Show>
    </div>
  );
}

export default Spaces;

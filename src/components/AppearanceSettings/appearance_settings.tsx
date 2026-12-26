import { createSignal, For, onSettled } from "solid-js";
import "./appearance_settings.css";
import { SVG_AdjustmentsHorizontal } from "../svg";

const accents = [
  "rosewater",
  "flamingo",
  "pink",
  "mauve",
  "red",
  "maroon",
  "peach",
  "yellow",
  "green",
  "teal",
  "sky",
  "sapphire",
  "blue",
  "lavender",
] as const;

type Accent = (typeof accents)[number];

interface AppearanceSettingsProps {
  radius: () => number;
  setRadius: (value: number) => void;
  accent: () => Accent;
  setAccent: (value: Accent) => void;
}

export default function AppearanceSettings(props: AppearanceSettingsProps) {
  const [open, setOpen] = createSignal(false);
  let root!: HTMLDivElement;

  const closeOnOutsideClick = (event: PointerEvent) => {
    if (!root?.contains(event.target as Node)) {
      setOpen(false);
    }
  };

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === "Escape") setOpen(false);
  };

  onSettled(() => {
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  });

  return (
    <div class="appearance-settings" ref={root}>
      <button
        class="appearance-trigger"
        aria-label="Appearance settings"
        aria-expanded={`${open()}`}
        title="Appearance settings"
        onClick={() => setOpen(!open())}
      >
        <SVG_AdjustmentsHorizontal />
      </button>

      {open() && (
        <div class="appearance-popover">
          <div class="appearance-header">
            <span>Appearance</span>
            <button
              class="appearance-close"
              aria-label="Close appearance settings"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>

          <section class="appearance-section">
            <div class="appearance-label">
              <span>Corner radius</span>
              <span class="appearance-value">{props.radius()}px</span>
            </div>

            <input
              class="radius-slider"
              type="range"
              min="0"
              max="20"
              step="2"
              value={props.radius()}
              style={{ "--range-progress": `${(props.radius() / 20) * 100}%` }}
              onInput={(event) =>
                props.setRadius(Number(event.currentTarget.value))
              }
            />

            <div class="radius-labels">
              <span>Sharp</span>
              <span>Rounded</span>
            </div>
          </section>

          <section class="appearance-section">
            <div class="appearance-label">
              <span>Accent color</span>
              <span class="appearance-value capitalize">{props.accent()}</span>
            </div>

            <div class="accent-grid">
              <For each={accents}>
                {(color) => (
                  <button
                    class={`accent-option ${props.accent() === color ? "selected" : ""}`}
                    style={{ "--swatch": `var(--${color})` }}
                    aria-label={`${color} accent`}
                    aria-pressed={`${props.accent() === color}`}
                    title={color}
                    onClick={() => props.setAccent(color)}
                  >
                    {props.accent() === color && (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m5 12 4 4L19 6" />
                      </svg>
                    )}
                  </button>
                )}
              </For>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

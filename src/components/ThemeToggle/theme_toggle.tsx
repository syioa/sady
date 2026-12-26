import { SVG_Moon, SVG_SunHigh } from "../svg";
import "./theme_toggle.css";

interface ThemeToggleProps {
  theme: () => string;
  toggleTheme: () => void;
}

export default function ThemeToggle({ theme, toggleTheme }: ThemeToggleProps) {
  const isDark = () => theme() === "macchiato";

  return (
    <button
      class="theme-toggle"
      onClick={toggleTheme}
      aria-label={isDark() ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark() ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark() ? <SVG_SunHigh /> : <SVG_Moon />}
    </button>
  );
}

import {THEME_LABEL, type Theme} from "./theme";

export function ThemeToggle({theme, toggle, className = ""}: {theme: Theme; toggle: () => void; className?: string}) {
  const next: Theme = theme === "sang" ? "toi" : "sang";
  return (
    <button
      type="button"
      className={`theme-toggle ${className}`}
      onClick={toggle}
      aria-label={`Chuyển sang kiểu ${next === "toi" ? "tối" : "sáng"}, ${THEME_LABEL[next]}`}
      title={`Chuyển sang ${THEME_LABEL[next]}`}
    >
      <span className="theme-icon" aria-hidden="true">
        {theme === "sang" ? "☾" : "☀"}
      </span>
      <span>{theme === "sang" ? "Kiểu tối" : "Kiểu sáng"}</span>
    </button>
  );
}

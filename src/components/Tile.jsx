import { Icon } from "./Icon.jsx";

/** A selectable square: pale yellow with a brown outline and a check mark when chosen. */
export function Tile({ emoji, label, hint, selected, onClick, badge, pressable = true }) {
  return (
    <button type="button" className={`tile ${selected ? "selected" : ""}`} aria-pressed={pressable ? selected : undefined} onClick={onClick}>
      {selected && (
        <span className="tile-check">
          <Icon name="check" size={14} />
        </span>
      )}
      {badge && <span className="tile-badge">{badge}</span>}
      <span className="tile-emoji" aria-hidden="true">
        {emoji}
      </span>
      <span className="tile-label">{label}</span>
      {hint && <span className="tile-hint">{hint}</span>}
    </button>
  );
}

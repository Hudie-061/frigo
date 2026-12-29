import { Icon } from "./Icon.jsx";

/** A wide card with a checkbox, used for "Which meals?". */
export function OptionRow({ emoji, title, hint, selected, onClick }) {
  return (
    <button type="button" role="checkbox" aria-checked={selected} className={`option-row ${selected ? "selected" : ""}`} onClick={onClick}>
      <span className="option-emoji" aria-hidden="true">
        {emoji}
      </span>
      <span className="option-text">
        <span className="option-title">{title}</span>
        <span className="option-hint">{hint}</span>
      </span>
      <span className="option-box" aria-hidden="true">
        {selected && <Icon name="check" size={16} />}
      </span>
    </button>
  );
}

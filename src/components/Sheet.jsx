import { useEffect, useRef } from "react";
import { useI18n } from "../i18n/index.jsx";
import { Icon } from "./Icon.jsx";

/** A modal built on <dialog>: the browser traps focus and handles Escape. */
export function Sheet({ title, onClose, children, full = false, className = "" }) {
  const ref = useRef(null);
  const { t } = useI18n();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`${full ? "fullscreen" : "sheet"} ${className}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 className="sheet-title">{title}</h2>
          <button type="button" className="round-btn" onClick={onClose} aria-label={t("common.close")}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

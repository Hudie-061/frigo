import { useState } from "react";

/** A photo when there is one, otherwise (or when it fails to load) an emoji on a soft gradient. */
export function Picture({ src, emoji, tone = "cream", alt = "", className = "", onError }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return <img className={`picture ${className}`} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => { setFailed(true); onError?.(); }} />;
  }
  return (
    <span className={`picture tone-${tone} ${className}`} role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
      <span className="picture-plate">
        <span className="picture-emoji">{emoji}</span>
      </span>
    </span>
  );
}

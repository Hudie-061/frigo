// Frigo's own mark: a little fridge with a pale yellow freezer door.
export function Logo({ size = 30 }) {
  return (
    <span className="logo" style={{ fontSize: size * 0.86 }}>
      <svg width={size * 0.8} height={size} viewBox="0 0 32 40" aria-hidden="true">
        <rect x="2" y="2" width="28" height="35" rx="8" fill="#4a2416" />
        <path d="M5 15V10a5 5 0 015-5h12a5 5 0 015 5v5z" fill="#f3e79a" />
        <rect x="8" y="8" width="3" height="5" rx="1.5" fill="#4a2416" />
        <rect x="8" y="20" width="3" height="9" rx="1.5" fill="#f3e79a" />
        <path d="M17 30c0-6 3.500-9 8-9 0 5.500-3 9-8 9z" fill="#7cc36a" />
        <path d="M7 37v2M25 37v2" stroke="#4a2416" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span className="logo-word">Frigo</span>
    </span>
  );
}

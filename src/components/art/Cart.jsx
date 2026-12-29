// An own shopping cart that fills up while the week is built.
const FOOD = [
  ["🥖", 92, 100, -25],
  ["🥕", 126, 92, 20],
  ["🍅", 152, 112, 0],
  ["🥦", 184, 96, -8],
  ["🧀", 214, 112, 8],
  ["🍋", 118, 116, -12],
  ["🥛", 236, 96, 10],
  ["🫑", 250, 118, -6],
  ["🧅", 158, 78, 6],
  ["🌿", 200, 70, 25],
];

export function Cart() {
  return (
    <svg className="art cart" viewBox="0 0 340 270" aria-hidden="true">
      <ellipse cx="174" cy="254" rx="108" ry="8" fill="#000" opacity="0.08" />
      {FOOD.map(([emoji, x, y, tilt], i) => (
        <g key={emoji} className="drop" style={{ animationDelay: `${0.25 + i * 0.22}s` }}>
          <text x={x} y={y + 14} fontSize="34" textAnchor="middle" transform={`rotate(${tilt} ${x} ${y})`}>
            {emoji}
          </text>
        </g>
      ))}
      <path d="M36 82l34 6 16 40" fill="none" stroke="#6b3418" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M68 128h212l-18 70c-2 9-9 14-18 14H104c-9 0-16-5-18-14z" fill="#8a4a24" />
      <rect x="62" y="121" width="224" height="17" rx="8" fill="#6b3418" />
      <path d="M86 158h176M91 184h166" stroke="#a66233" strokeWidth="4" strokeLinecap="round" />
      <path d="M118 212v22h112v-22" fill="none" stroke="#6b3418" strokeWidth="8" />
      {[118, 230].map((x) => (
        <g key={x}>
          <circle cx={x} cy="238" r="16" fill="#2b2826" />
          <circle cx={x} cy="238" r="6" fill="#e8e4da" />
        </g>
      ))}
      <g transform="translate(150 144)">
        <rect width="48" height="48" rx="13" fill="#fffdf2" />
        <rect x="13" y="8" width="22" height="31" rx="6" fill="#4a2416" />
        <path d="M16 19v-4a4 4 0 014-4h8a4 4 0 014 4v4z" fill="#f3e79a" />
        <path d="M24 34c0-5 3-8 7-8 0 5-2 8-7 8z" fill="#7cc36a" />
      </g>
    </svg>
  );
}

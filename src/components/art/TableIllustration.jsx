// A round table seen from above: one chair and one set plate per person, kids' ones smaller.
const CX = 160;
const CY = 140;

function Seat({ angle, kid, scale }) {
  const w = (kid ? 34 : 46) * scale;
  return (
    <g transform={`rotate(${angle} ${CX} ${CY})`}>
      <rect x={CX - w / 2} y={CY + 78} width={w} height={36 * scale} rx={9 * scale} fill="#e2ab1f" stroke="#5a2a14" strokeWidth="5" />
    </g>
  );
}

function Setting({ angle, kid, scale }) {
  const plate = (kid ? 12.5 : 17) * scale;
  const y = CY + 56;
  return (
    <g transform={`rotate(${angle} ${CX} ${CY})`}>
      <g className="pop">
        <circle cx={CX} cy={y} r={plate} fill="#fff" />
        <circle cx={CX} cy={y} r={plate * 0.62} fill="none" stroke="#e8e4da" strokeWidth="2" />
        <path d={`M${CX - plate - 7} ${y - plate * 0.8}v${plate * 1.6}`} stroke="#fdf1dc" strokeWidth={3 * scale} strokeLinecap="round" />
        <path d={`M${CX + plate + 7} ${y - plate * 0.8}v${plate * 1.6}`} stroke="#fdf1dc" strokeWidth={4 * scale} strokeLinecap="round" />
      </g>
    </g>
  );
}

export function TableIllustration({ adults, kids, label }) {
  const people = [...Array(adults).fill(false), ...Array(kids).fill(true)];
  const size = Math.max(0.5, Math.min(1, 6.5 / Math.max(people.length, 1)));
  const seats = people.map((kid, i) => ({ kid, angle: (360 / people.length) * i, key: `${kid}-${i}` }));
  return (
    <svg className="art table-art" viewBox="0 0 320 280" role="img" aria-label={label}>
      <ellipse cx={CX} cy={CY + 12} rx="98" ry="96" fill="#000" opacity="0.07" />
      {seats.map((s) => (
        <Seat key={s.key} angle={s.angle} kid={s.kid} scale={size} />
      ))}
      <circle cx={CX} cy={CY} r="88" fill="#b4662c" stroke="#8a4a1d" strokeWidth="6" />
      <circle cx={CX} cy={CY} r="78" fill="none" stroke="#c97c3d" strokeWidth="2" />
      {seats.map((s) => (
        <Setting key={s.key} angle={s.angle} kid={s.kid} scale={size} />
      ))}
    </svg>
  );
}

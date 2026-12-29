// An own drawing of a kitchen corner. Each appliance has a real button laid over it.
import { useI18n } from "../../i18n/index.jsx";
import { Icon } from "../Icon.jsx";

const W = 360;
const H = 340;

export const APPLIANCES = ["hob", "oven", "microwave", "airfryer", "blender", "processor", "slowcooker"];

/** Button areas in drawing units: [x, y, width, height]. */
const AREAS = {
  microwave: [14, 72, 108, 72],
  blender: [222, 48, 60, 100],
  processor: [286, 46, 70, 110],
  hob: [116, 148, 128, 62],
  oven: [118, 214, 124, 98],
  airfryer: [12, 154, 82, 100],
  slowcooker: [260, 164, 94, 90],
};

const DARK = "#2b2826";

const DRAWINGS = {
  microwave: (
    <>
      <rect x="22" y="94" width="92" height="50" rx="6" fill={DARK} />
      <rect x="30" y="101" width="58" height="36" rx="4" fill="#56524f" />
      <path d="M97 103v0M97 114v0M97 125v0" stroke="#d9d4cc" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  blender: (
    <>
      <path d="M236 78h30l-5 44h-20z" fill="#dcebee" stroke="#8aa3a8" strokeWidth="2" />
      <path d="M266 86h8v22h-10" fill="none" stroke={DARK} strokeWidth="4" />
      <rect x="236" y="71" width="30" height="8" rx="3" fill={DARK} />
      <path d="M239 122h24l6 26h-36z" fill={DARK} />
      <circle cx="251" cy="137" r="4" fill="#d9d4cc" />
    </>
  ),
  processor: (
    <>
      <rect x="302" y="82" width="38" height="12" rx="4" fill={DARK} />
      <rect x="298" y="94" width="46" height="30" rx="6" fill="#c9cdcf" />
      <path d="M294 124h54l-4 30h-46z" fill={DARK} />
      <circle cx="321" cy="139" r="6" fill="#d9d4cc" />
    </>
  ),
  hob: (
    <>
      <path d="M132 166h96l14 42H118z" fill={DARK} />
      {[
        [154, 176],
        [206, 176],
        [148, 196],
        [212, 196],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <ellipse cx={x} cy={y} rx="17" ry="8" fill="none" stroke="#7d7872" strokeWidth="3" />
          <ellipse cx={x} cy={y} rx="6" ry="3" fill="#7d7872" />
        </g>
      ))}
    </>
  ),
  oven: (
    <>
      <rect x="118" y="210" width="124" height="102" rx="4" fill={DARK} />
      <path d="M134 231h92" stroke="#e8e4da" strokeWidth="5" strokeLinecap="round" />
      <rect x="134" y="244" width="92" height="52" rx="6" fill="#4c4845" />
      <path d="M140 220h0M156 220h0M204 220h0M220 220h0" stroke="#d9d4cc" strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  airfryer: (
    <>
      <rect x="28" y="182" width="56" height="68" rx="20" fill={DARK} />
      <rect x="28" y="208" width="56" height="3" fill="#57534f" />
      <rect x="50" y="214" width="12" height="28" rx="5" fill="#8c8781" />
      <ellipse cx="56" cy="191" rx="14" ry="4" fill="#57534f" />
    </>
  ),
  slowcooker: (
    <>
      <rect x="272" y="206" width="72" height="42" rx="15" fill={DARK} />
      <ellipse cx="308" cy="207" rx="38" ry="9" fill="#cfdadd" stroke={DARK} strokeWidth="3" />
      <rect x="300" y="190" width="16" height="10" rx="4" fill={DARK} />
      <path d="M268 218h-6M348 218h6" stroke={DARK} strokeWidth="7" strokeLinecap="round" />
      <circle cx="308" cy="233" r="5" fill="#d9d4cc" />
    </>
  ),
};

export function Kitchen({ selected, onToggle }) {
  const { t } = useI18n();
  return (
    <div className="kitchen" role="group" aria-label={t("onb.kitchen.title")}>
      <svg className="art" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <defs>
          <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="1" floodColor="#ffd51f" />
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#ffd51f" />
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#ffd51f" />
          </filter>
        </defs>
        <rect width={W} height={H} fill="#f2efe4" />
        <path d="M180 0v132" stroke="#e4e0d2" strokeWidth="2" />
        {/* counter and cabinets */}
        <path d="M0 196L92 134h176l92 62v52l-108-40H108L0 248z" fill="#f5e27f" />
        <path d="M0 248l108-40v104L0 340z" fill="#c07a3d" />
        <path d="M360 248l-108-40v104l108 28z" fill="#b16d33" />
        <path d="M54 228v98M306 228v98" stroke="#8f5525" strokeWidth="2" />
        <path d="M0 340l108-28h144l108 28z" fill="#6e3f1f" />
        {APPLIANCES.map((id) => (
          <g key={id} filter={selected.includes(id) ? "url(#glow)" : undefined}>
            {DRAWINGS[id]}
          </g>
        ))}
      </svg>
      {APPLIANCES.map((id) => {
        const [x, y, w, h] = AREAS[id];
        const on = selected.includes(id);
        return (
          <button
            key={id}
            type="button"
            className={`appliance appliance-${id} ${on ? "selected" : ""}`}
            style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` }}
            aria-pressed={on}
            onClick={() => onToggle(id)}
          >
            <span className="appliance-label">
              {on && <Icon name="check" size={12} />}
              {t(`appliance.${id}`)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

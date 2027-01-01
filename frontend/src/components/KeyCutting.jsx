const NOTCHES = [[214, 20], [240, 13], [266, 24], [292, 15], [316, 21]];

/** A car key being cut: `cuts` (0 to 5) is how many notches are done, `go` slides it into the lock. Decorative. */
export function KeyCutting({ cuts, go, className = '' }) {
  return (
    <svg viewBox="0 0 460 200" className={`block w-full overflow-hidden ${className}`} fill="none" aria-hidden="true">
      <g className="transition-transform duration-700 ease-in-out" style={{ transform: `translateX(${go ? 62 : 0}px)` }}>
        <path d="M58 92C30 104 24 124 36 142" stroke="#a9b8ca" strokeWidth="5" strokeLinecap="round" />
        <g transform="rotate(8 38 142)"><rect x="14" y="138" width="50" height="54" rx="10" fill="#1c4fa3" /><path d="M32 181v-31h8a8 8 0 0 1 0 16h-8" stroke="#fff" strokeWidth="6" /></g>
        <path d="M176 72H338L352 86L338 104H176Z" fill="#0b1626" />
        <path d="M186 82H334" stroke="#a9b8ca" strokeWidth="4" strokeLinecap="round" opacity=".6" />
        {NOTCHES.map(([x, depth], i) => (
          <path key={x} d={`M${x - 12} 105L${x} ${105 - depth}L${x + 12} 105Z`} fill="var(--color-paper)" className="transition-transform duration-500 ease-out" style={{ transform: `scaleY(${i < cuts ? 1 : 0})`, transformOrigin: `${x}px 105px` }} />
        ))}
        <rect x="46" y="34" width="136" height="108" rx="34" fill="#ffd21f" />
        <circle cx="72" cy="88" r="11" fill="var(--color-paper)" />
        <path d="M112 90V78a13 13 0 0 1 26 0v12" stroke="#0b1626" strokeWidth="7" /><rect x="103" y="88" width="44" height="32" rx="7" fill="#0b1626" /><circle cx="125" cy="104" r="5" fill="#ffd21f" />
      </g>
      <rect x="388" y="30" width="72" height="116" rx="14" fill="#1c4fa3" /><rect x="376" y="58" width="22" height="60" rx="6" fill="#14243a" />
    </svg>
  );
}

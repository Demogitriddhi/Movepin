const Wheel = ({ x }) => <g transform={`translate(${x} 178)`}><circle r="22" fill="#0b1626" /><circle r="10" fill="#a9b8ca" /></g>;

/** A car waiting at a car park barrier. `steps` (0 to 2) lifts the arm, `go` drives the car through. Decorative. */
export function BarrierGate({ steps, go, className = '' }) {
  const open = steps === 2;
  return (
    <svg viewBox="0 -40 460 243" className={`block w-full overflow-hidden ${className}`} fill="none" aria-hidden="true">
      <path d="M0 201H460" stroke="#0b1626" strokeWidth="3" />
      <g className="transition-transform duration-1000 ease-in" style={{ transform: `translateX(${go ? 480 : 0}px)` }}>
        <path d="M60 118L88 74q5-8 15-8h50q9 0 15 7l30 41z" fill="#0b1626" />
        <path d="M14 176v-34q0-22 22-25l24-3h138l28 7q18 5 18 24v23q0 8-8 8H22q-8 0-8-8z" fill="#c6ff2e" />
        <path d="M60 118L88 74q5-8 15-8h50q9 0 15 7l30 41" stroke="#c6ff2e" strokeWidth="9" strokeLinejoin="round" /><path d="M126 68v48" stroke="#c6ff2e" strokeWidth="8" />
        <path d="M126 118v54M70 134h16M138 134h16" stroke="#0b1626" strokeWidth="3" strokeLinecap="round" opacity=".45" />
        <rect x="232" y="136" width="12" height="15" rx="4" fill="#ffc24a" /><rect x="14" y="136" width="8" height="15" rx="3" fill="#d0261c" />
        <Wheel x={62} /><Wheel x={198} />
      </g>
      <g className="transition-transform duration-700 ease-out" style={{ transform: `rotate(${[0, 24, 74][steps]}deg)`, transformOrigin: '418px 122px' }}>
        <rect x="262" y="114" width="160" height="16" rx="8" fill="#fff" stroke="#0b1626" strokeWidth="3" />
        <path d="M284 115.5h22l-10 13h-22zM328 115.5h22l-10 13h-22zM372 115.5h22l-10 13h-22z" fill="#0b1626" />
      </g>
      <rect x="400" y="96" width="38" height="105" rx="7" fill="#1c4fa3" />
      <circle cx="419" cy="122" r="10" fill="#fff" />
      <circle cx="419" cy="82" r="10" stroke="#0b1626" strokeWidth="3" className="transition-colors duration-300" fill={open ? '#2fb36f' : '#d0261c'} />
    </svg>
  );
}

/** Decorative car park seen from above. The yellow car blocks a bay, gets a message, then parks properly. Loops. */
const CENTRE = 1100;
const BAY = 110;
const BAYS = Array.from({ length: 21 }, (_, i) => i - 10);
const PAINT = ['#2b4362', '#8296ad', '#3d5878', '#d5dde7', '#1f3450', '#5f7793'];
const EMPTY = [1, -4, 6, -9];

/** Drawn nose-right around its own centre, so it can be turned and moved with one transform. */
export function Car({ fill, children }) {
  return (
    <g>
      <rect x="-66" y="-31" width="132" height="62" rx="19" fill={fill} />
      <path d="M22-25q15 25 0 50l-17-5q7-20 0-40z" fill="#0b1626" opacity=".82" />
      <path d="M-45-21q-8 21 0 42l13-4q-4-17 0-34z" fill="#0b1626" opacity=".82" />
      <path d="M-28-25h29l-4 5h-21zM-28 25h29l-4-5h-21z" fill="#0b1626" opacity=".6" />
      <rect x="59" y="-25" width="6" height="12" rx="3" fill="#fff" opacity=".9" />
      <rect x="59" y="13" width="6" height="12" rx="3" fill="#fff" opacity=".9" />
      {children}
    </g>
  );
}

const Bike = () => (
  <g>
    <rect x="-46" y="-5" width="92" height="10" rx="5" fill="#0b1626" />
    <rect x="-30" y="-10" width="56" height="20" rx="10" fill="#a9b8ca" />
    <rect x="-26" y="-7" width="28" height="14" rx="7" fill="#22364f" />
    <rect x="22" y="-23" width="6" height="46" rx="3" fill="#d5dde7" />
  </g>
);

export function ParkingScene() {
  return (
    <svg viewBox="0 0 2200 340" preserveAspectRatio="xMidYMid slice" className="block h-64 w-full sm:h-80" role="img" aria-label="A car park from above. A car blocking a bay gets the message “Please move it”, replies “On my way”, and parks in a free bay.">
      <rect width="2200" height="340" fill="#14243a" />
      {BAYS.map((k) => <rect key={k} x={CENTRE + BAY * (k - 0.5) - 2.5} width="5" height="166" fill="#fff" opacity=".5" />)}
      {BAYS.filter((k) => !EMPTY.includes(k)).map((k) => (
        <g key={k} transform={`translate(${CENTRE + BAY * k} ${k % 3 === 0 ? 84 : 90}) rotate(${k % 2 ? 90 : -90})`}>
          {k === 3 || k === -6 ? <Bike /> : <Car fill={k === -1 ? '#ffffff' : PAINT[(k + 12) % PAINT.length]} />}
        </g>
      ))}
      <g className="scene-car">
        <Car fill="#ffd21f"><g fill="#fff"><rect x="9" y="4" width="11" height="11" rx="1.5" /><path d="M11 6h3v3h-3zM15 6h3v3h-3zM11 10h3v3h-3zM16 11h2v2h-2z" fill="#0b1626" /></g></Car>
      </g>
      <g fontFamily="Barlow, sans-serif" fontSize="21" fontWeight="600" fill="#0b1626">
        <g className="scene-ask"><path d="M922 268h166a12 12 0 0 1 12 12v24a12 12 0 0 1-12 12H922a12 12 0 0 1-12-12v-24a12 12 0 0 1 12-12z" fill="#fff" /><path d="M966 269l13-14 13 14z" fill="#fff" /><text x="1005" y="299" textAnchor="middle">Please move it</text></g>
        <g className="scene-reply"><rect x="1114" y="268" width="146" height="48" rx="12" fill="#ffd21f" /><text x="1187" y="299" textAnchor="middle">On my way</text></g>
      </g>
    </svg>
  );
}

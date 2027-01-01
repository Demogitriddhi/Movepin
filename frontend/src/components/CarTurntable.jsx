import { useEffect, useRef, useState } from 'react';
import { SAMPLE_QR } from './sampleQr.js';

/**
 * A small 3D car drawn with SVG. It turns to face each part in `stops`, pausing there with a line to that part's card.
 * Car space: x forward, y to the car's left, z up, in roughly metres. Decorative, so hidden from screen readers.
 */
const W = 1104;
const H = 460;
const SCALE = 103;
const CAMERA = 11;
const PITCH = 0.38;
const HOLD = 2300;
const TURN_PER_DEGREE = 13;

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const centre = (pts) => pts.reduce((s, p) => s.map((v, i) => v + p[i] / pts.length), [0, 0, 0]);
/** A point on a four-cornered panel; corners run from bottom start, bottom end, top end, top start. */
const on = ([a, b, c, d], s, t) => mix(mix(a, b, s), mix(d, c, s), t);
const pane = (panel, s0, s1, t0, t1) => [on(panel, s0, t0), on(panel, s1, t0), on(panel, s1, t1), on(panel, s0, t1)];

/** Orders the corners so the outside of the face is always the visible side. */
function face(points, fill, inside = [0, 0, 0.7]) {
  let normal = cross(minus(points[1], points[0]), minus(points[2], points[0]));
  let pts = points;
  if (dot(normal, minus(centre(points), inside)) < 0) { pts = [...points].reverse(); normal = normal.map((v) => -v); }
  const size = Math.hypot(...normal);
  return { pts, fill, normal: normal.map((v) => v / size) };
}

// Cross-sections from nose to tail: x, half width, bottom, shoulder, top, half width at the top.
const RINGS = [[2.16, 0.78, 0.34, 0.64, 0.72, 0.68], [2, 0.88, 0.27, 0.73, 0.84, 0.76], [1, 0.92, 0.24, 0.82, 1, 0.81], [-1.4, 0.92, 0.24, 0.86, 1, 0.81], [-2.02, 0.89, 0.27, 0.84, 0.99, 0.78], [-2.16, 0.8, 0.36, 0.78, 0.9, 0.7]]
  .map(([x, w, bottom, shoulder, top, tw]) => [[x, w, bottom], [x, w, shoulder], [x, tw, top], [x, -tw, top], [x, -w, shoulder], [x, -w, bottom]]);
const FRONT = [[1.08, -0.8, 0.98], [1.08, 0.8, 0.98], [0.35, 0.64, 1.56], [0.35, -0.64, 1.56]];
const REAR = [[-1.95, 0.8, 0.98], [-1.95, -0.8, 0.98], [-1.5, -0.64, 1.56], [-1.5, 0.64, 1.56]];
const side = (y) => [[1.08, 0.8 * y, 0.98], [-1.95, 0.8 * y, 0.98], [-1.5, 0.64 * y, 1.56], [0.35, 0.64 * y, 1.56]];
const LEFT = side(1);
const RIGHT = side(-1);
const box = (x, y0, y1, z0, z1) => [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]];
const wheel = (x, y, r) => Array.from({ length: 20 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 10), y, 0.37 + r * Math.sin((i * Math.PI) / 10)]);
const GLASS = '#26374d';
const CABIN = [-0.4, 0, 1.2];

// Drawn in this order. A face without a fill is bodywork, shaded by the light.
const FACES = [
  ...[1.32, -1.36].flatMap((x) => [1, -1].map((y) => ({ pts: wheel(x, 0.72 * y, 0.36), fill: '#0b1626', always: true }))),
  ...RINGS.slice(1).flatMap((ring, i) => ring.map((p, k) => face([RINGS[i][k], RINGS[i][(k + 1) % 6], ring[(k + 1) % 6], p]))),
  face(RINGS[0]), face(RINGS[5]),
  face(box(2.165, -0.34, 0.34, 0.4, 0.55), '#0b1626'), face(box(2.17, 0.4, 0.72, 0.5, 0.64), '#ffe58a'), face(box(2.17, -0.72, -0.4, 0.5, 0.64), '#ffe58a'),
  face(box(-2.165, -0.3, 0.3, 0.5, 0.66), '#0b1626'), face(box(-2.17, 0.42, 0.74, 0.62, 0.78), '#d0261c'), face(box(-2.17, -0.74, -0.42, 0.62, 0.78), '#d0261c'),
  ...[1, -1].flatMap((y) => [0.16, -0.88].map((x) => face([[x, 0.925 * y, 0.32], [x - 0.025, 0.925 * y, 0.32], [x - 0.025, 0.925 * y, 0.84], [x, 0.925 * y, 0.84]], '#7f90a5'))),
  ...[1.32, -1.36].flatMap((x) => [1, -1].flatMap((y) => [face(wheel(x, 0.935 * y, 0.37), '#0b1626'), face(wheel(x, 0.94 * y, 0.21), '#a9b8ca'), face(wheel(x, 0.945 * y, 0.07), '#0b1626')])),
  ...[FRONT, REAR, LEFT, RIGHT, [FRONT[3], FRONT[2], REAR[3], REAR[2]]].map((p) => face(p, undefined, CABIN)),
  face(pane(FRONT, 0.05, 0.95, 0.06, 0.93), GLASS, CABIN), face(pane(REAR, 0.06, 0.94, 0.08, 0.92), GLASS, CABIN),
  face(pane(LEFT, 0.12, 0.48, 0.1, 0.87), '#0b1626', CABIN), face(pane(LEFT, 0.12, 0.48, 0.1, 0.4), '#6f86a1', CABIN), face(pane(LEFT, 0.53, 0.9, 0.1, 0.87), GLASS, CABIN),
  face(pane(RIGHT, 0.12, 0.48, 0.1, 0.87), GLASS, CABIN), face(pane(RIGHT, 0.53, 0.9, 0.1, 0.87), GLASS, CABIN),
];

/** The card lying on a pane of glass: a white tile and the dark cells, joined into runs along each row. */
function card(panel, size, right) {
  const bottom = mix(panel[0], panel[1], 0.5);
  const top = mix(panel[3], panel[2], 0.5);
  const slope = minus(top, bottom);
  const up = slope.map((v) => v / Math.hypot(...slope));
  const middle = mix(bottom, top, 0.5);
  const at = (u, v) => middle.map((m, i) => m + right[i] * u * size + up[i] * v * size);
  const rect = (u0, v0, u1, v1) => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
  const dark = new Set([...SAMPLE_QR.path.matchAll(/M(\d+) (\d+)/g)].map((m) => `${m[1]},${m[2]}`));
  const n = SAMPLE_QR.size;
  const cell = 0.84 / n;
  const runs = [];
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) {
    if (!dark.has(`${x},${y}`)) continue;
    const start = x;
    while (dark.has(`${x + 1},${y}`)) x += 1;
    runs.push(rect(-0.42 + start * cell, 0.42 - (y + 1.04) * cell, -0.42 + (x + 1) * cell, 0.42 - y * cell));
  }
  return { tile: face(rect(-0.5, -0.5, 0.5, 0.5), '#fff', CABIN), runs };
}
const CARDS = [card(FRONT, 0.74, [0, 1, 0]), card(REAR, 0.64, [0, -1, 0])];

const BAY = [[2.5, 1.35, 0], [-2.5, 1.35, 0], [-2.5, -1.35, 0], [2.5, -1.35, 0]];
const SHADOW = Array.from({ length: 28 }, (_, i) => { const a = (i * Math.PI) / 14; return [2.35 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.5, 1.08 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.5, 0]; });
const BEAMS = [0.56, -0.56].map((y) => [[2.2, y + 0.16, 0], [3.6, y + 0.44, 0], [3.6, y - 0.44, 0], [2.2, y - 0.16, 0]]);

function camera(degrees) {
  const a = (degrees * Math.PI) / 180;
  const [c, s, cp, sp] = [Math.cos(a), Math.sin(a), Math.cos(PITCH), Math.sin(PITCH)];
  const turn = ([x, y, z]) => [x * c - y * s, -(x * s + y * c), z];
  const project = (p) => {
    const [x, near, z] = turn(p);
    const k = (SCALE * CAMERA) / (CAMERA - near * cp - z * sp);
    return [W / 2 + x * k, 262 - (z * cp - near * sp) * k];
  };
  return { turn, project };
}
const path = (points) => `M${points.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`;
/** Signed area decides which side we see; `least` also drops faces seen almost edge-on. */
const facing = (q, least = 0) => q.reduce((sum, p, i) => { const n = q[(i + 1) % q.length]; return sum + p[0] * n[1] - n[0] * p[1]; }, 0) < -least;
const paint = (normal, turn) => {
  const [x, near, up] = turn(normal);
  const light = Math.max(0, Math.min(1, 0.42 + up * 0.5 + near * 0.26 - x * 0.16));
  return `rgb(${mix([112, 130, 152], [255, 255, 255], light).map(Math.round).join()})`;
};

export function CarTurntable({ stops, active, onStop, className }) {
  const svg = useRef(null);
  const [live, setLive] = useState(true);

  useEffect(() => {
    const root = svg.current;
    const get = (name) => [...root.querySelectorAll(`[data-part="${name}"]`)];
    const [faces, tiles, codes, beams] = ['face', 'tile', 'code', 'beam'].map(get);
    const [[bay], [shadow], [pin], lines] = ['bay', 'shadow', 'pin', 'line'].map(get);

    const draw = (degrees, index) => {
      const { turn, project } = camera(degrees);
      const show = (el, points, visible = true) => el.setAttribute('d', visible ? path(points) : '');
      show(bay, BAY.map(project));
      show(shadow, SHADOW.map(project));
      BEAMS.forEach((b, i) => show(beams[i], b.map(project)));
      FACES.forEach((f, i) => {
        const q = f.pts.map(project);
        show(faces[i], q, f.always || facing(q));
        if (!f.fill) faces[i].setAttribute('fill', paint(f.normal, turn));
      });
      CARDS.forEach(({ tile, runs }, i) => {
        const q = tile.pts.map(project);
        const visible = facing(q, 500);
        show(tiles[i], q, visible);
        codes[i].setAttribute('d', visible ? runs.map((r) => path(r.map(project))).join('') : '');
      });
      const [x, y] = project(stops[index].at);
      const [cx, cy] = stops[index].card;
      pin.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      lines.forEach((line) => line.setAttribute('d', `M${x} ${y}L${cx + (cx < W / 2 ? 45 : -45)} ${cy}H${cx}`));
    };

    draw(stops[0].angle, 0);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    let frame = 0;
    let last = 0;
    let index = 0;
    let clock = 0;
    let holding = true;
    const tick = (now) => {
      clock += Math.min(now - (last || now), 60);
      last = now;
      const next = (index + 1) % stops.length;
      const from = stops[index].angle;
      const to = stops[next].angle - (next ? 0 : 360);
      const turning = (from - to) * TURN_PER_DEGREE;
      if (holding && clock >= HOLD) { holding = false; clock = 0; setLive(false); }
      else if (!holding && clock >= turning) { holding = true; clock = 0; index = next; setLive(true); onStop(next); draw(stops[next].angle, next); }
      else if (!holding) { const t = clock / turning; draw(from + (to - from) * (t * t * (3 - 2 * t)), index); }
      frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([e]) => { cancelAnimationFrame(frame); last = 0; if (e.isIntersecting) frame = requestAnimationFrame(tick); });
    observer.observe(root);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [stops, onStop]);

  const { Icon, lights } = stops[active];
  const fade = `transition-opacity duration-300 ${live ? 'opacity-100' : 'opacity-0'}`;
  return (
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <path data-part="bay" fill="#f5bd00" stroke="#fff" strokeWidth="7" strokeLinejoin="round" />
      <g className={lights ? fade : 'opacity-0'} fill="#fff" fillOpacity=".7">{BEAMS.map((_, i) => <path key={i} data-part="beam" />)}</g>
      <path data-part="shadow" fill="#0b1626" opacity=".28" />
      {FACES.map((f, i) => <path key={i} data-part="face" fill={f.fill} />)}
      {CARDS.map((c, i) => <g key={i}><path data-part="tile" fill="#fff" stroke="#ffd21f" strokeWidth="3" strokeLinejoin="round" /><path data-part="code" fill="#0b1626" /></g>)}
      <g className={fade}>
        <g className="hidden lg:block" fill="none" strokeLinejoin="round"><path data-part="line" stroke="#ffd21f" strokeWidth="11" /><path data-part="line" stroke="#0b1626" strokeWidth="4" /></g>
        <g data-part="pin"><circle r="25" fill="#0b1626" stroke="#ffd21f" strokeWidth="5" /><Icon x={-13} y={-13} size={26} color="#ffd21f" /></g>
      </g>
    </svg>
  );
}

// Tiny procedural "hand-drawn" SVG kit. No image assets: every line is generated here.
// Ideas follow unfold's lib/sketch.ts (wobbly ink, watercolour fill, hatching), re-implemented for plain SVG.
// Seeded, so a given drawing looks the same on every load.
export const NS = 'http://www.w3.org/2000/svg';
let uid = 0;

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function seedOf(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export function el(name, attrs = {}, parent) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, String(v));
  if (parent) parent.appendChild(e);
  return e;
}
const f = n => Math.round(n * 10) / 10;

// Resample a polyline every `step` units, push each point sideways by up to `amp`, then smooth with midpoint quadratics.
export function wobble(pts, r, { amp = 1.4, step = 14, closed = false } = {}) {
  const src = closed ? [...pts, pts[0]] : pts;
  const out = [];
  for (let i = 0; i < src.length - 1; i++) {
    const [x1, y1] = src[i], [x2, y2] = src[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.round(len / step));
    const nx = -(y2 - y1) / (len || 1), ny = (x2 - x1) / (len || 1);
    for (let k = 0; k < n; k++) {
      const t = k / n, o = (r() - 0.5) * 2 * amp;
      out.push([x1 + (x2 - x1) * t + nx * o, y1 + (y2 - y1) * t + ny * o]);
    }
  }
  if (!closed) { const [lx, ly] = src[src.length - 1]; out.push([lx + (r() - 0.5) * amp, ly + (r() - 0.5) * amp]); }
  if (out.length < 3) return `M${f(out[0][0])} ${f(out[0][1])}L${f(out[out.length - 1][0])} ${f(out[out.length - 1][1])}`;
  let d = `M${f(out[0][0])} ${f(out[0][1])}`;
  for (let i = 1; i < out.length - 1; i++) {
    const [x, y] = out[i], [nx2, ny2] = out[i + 1];
    d += `Q${f(x)} ${f(y)} ${f((x + nx2) / 2)} ${f((y + ny2) / 2)}`;
  }
  const last = out[out.length - 1];
  d += closed ? 'Z' : `L${f(last[0])} ${f(last[1])}`;
  return d;
}

// Shape point generators
export const P = {
  rect: (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]],
  ellipse: (cx, cy, rx, ry, n = 22, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; }),
  rotate: (pts, cx, cy, deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); },
  bezier: (p0, p1, p2, p3, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]); }),
};

// Ink: two slightly different passes, like a pen going over a line twice. `order` drives the draw-on stagger.
export function ink(g, pts, r, { closed = false, amp = 1.3, w, cls = '', order = 0, double = true } = {}) {
  const a = el('path', { d: wobble(pts, r, { amp, closed }), class: `ink ${cls}`, pathLength: 1 }, g);
  a.style.setProperty('--o', order);
  if (w) a.style.setProperty('--w', w);
  if (double) { const b = el('path', { d: wobble(pts, r, { amp: amp * 1.3, closed }), class: `ink ink2 ${cls}`, pathLength: 1 }, g); b.style.setProperty('--o', order); if (w) b.style.setProperty('--w', w); }
  return a;
}
// Watercolour: an offset, edge-roughened fill under the ink, two thin layers so the colour pools unevenly.
export function wash(g, pts, r, color, { opacity = 0.55, dx = 2.5, dy = 2, order = 0 } = {}) {
  for (let i = 0; i < 2; i++) {
    const p = el('path', { d: wobble(pts.map(([x, y]) => [x + dx * (i ? -0.4 : 1), y + dy * (i ? -0.5 : 1)]), r, { amp: 2.6, step: 18, closed: true }), class: 'wash', fill: color, filter: 'url(#sk-rough)' }, g);
    p.style.setProperty('--wo', i ? opacity * 0.6 : opacity); p.style.setProperty('--o', order);
  }
}
// Hatching: wobbly parallel strokes clipped to a shape.
export function hatch(svg, g, pts, r, { gap = 6, angle = -35, order = 0 } = {}) {
  const id = `sk-clip-${++uid}`;
  const defs = svg.querySelector('defs') || el('defs', {}, svg);
  const cp = el('clipPath', { id }, defs); el('path', { d: wobble(pts, r, { amp: 0.5, closed: true }) }, cp);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const hg = el('g', { 'clip-path': `url(#${id})`, class: 'hatch' }, g);
  const span = (x1 - x0) + (y1 - y0), t = Math.tan(angle * Math.PI / 180);
  for (let s = -span; s < span; s += gap) {
    const a = [x0 + s, y1], b = [x0 + s - (y1 - y0) * t, y0];
    ink(hg, [a, b], r, { amp: 0.6, double: false, cls: 'thin', order });
  }
}
// Draw-on helper: restart the CSS animation on a container.
export function replay(node) { node.classList.remove('draw'); void node.getBoundingClientRect(); node.classList.add('draw'); }

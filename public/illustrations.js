import { NS, el, rng, seedOf, ink, wash, hatch, P, wobble } from './sketch.js';
// Art files are optional: a missing or empty one just means those repositories get the generated sketch.
const optionalArt = path => import(path).then(module => module.default || {}, () => ({}));
const [activeArt, archivedArt, generatedArt] = await Promise.all([optionalArt('./active-art.js'), optionalArt('./archived-art.js'), optionalArt('./generated-art.js')]);

const WASH = {
  q1: ['#6f93e8', '#c9d3e6'], q2: ['#8c6fe0', '#6fd6a8', '#f2c14e'], q3: ['#e8a93a', '#c9b98f'], q4: ['#6f93e8', '#b9c8e6'],
  q5: ['#5aa0e6', '#2f4a74'], q6: ['#7b7be0', '#c6cbe6'], q7: ['#9b2d30', '#c98f2b', '#4b6b55'], q8: ['#c98f2b', '#9a9a9a'],
};
const capsule = (cx, top, bottom, rx) => [...P.ellipse(cx, top, rx, rx, 12, Math.PI, Math.PI * 2), ...P.ellipse(cx, bottom, rx, rx, 12, 0, Math.PI)];
const card = (cx, cy, deg) => P.rotate(P.rect(cx - 26, cy - 40, 52, 80), cx, cy, deg);
const paper = (g, pts, r) => el('path', { d: wobble(pts, r, { amp: 0.8, closed: true }), class: 'paperfill' }, g);


function railway(I, y, x1, x2) {
  I([[x1, y - 3], [x2, y - 3]], { double: false, w: 2 }); I([[x1, y + 3], [x2, y + 3]], { double: false, w: 2 });
  for (let x = x1 + 8; x < x2 - 4; x += 14) I([[x, y - 6], [x, y + 6]], { double: false, cls: 'thin2' });
}
function hubmark(I, x, y) { I(P.ellipse(x, y, 10, 10, 10), { w: 2.6 }); I(P.ellipse(x, y, 4, 4, 6), { double: false, cls: 'accent' }); }
function spiritTrain(T, r, x, y, { plug = false, cargo = false } = {}) {
  const i = (pts, o = {}) => ink(T, pts, r, { order: 30, double: false, ...o });
  i(P.rect(x - 14, y - 16, 30, 14), { closed: true, w: 2.4 }); i(P.rect(x + 8, y - 24, 10, 8), { closed: true, w: 2.2 });
  i(P.rect(x - 46, y - 12, 28, 10), { closed: true, w: 2.4 });
  [x - 36, x - 26, x - 6, x + 8].forEach(cx => i(P.ellipse(cx, y - 1, 3.4, 3.4, 6), { w: 2 }));
  if (plug) { i(P.rect(x + 16, y - 12, 6, 8), { closed: true, w: 2.2, cls: 'accent' }); i([[x + 22, y - 10], [x + 28, y - 10]], { w: 2.2, cls: 'accent' }); i([[x + 22, y - 6], [x + 28, y - 6]], { w: 2.2, cls: 'accent' }); }
  if (cargo) { i(P.rect(x - 44, y - 26, 24, 14), { closed: true, w: 2.2 }); i([[x - 40, y - 22], [x - 36, y - 19], [x - 40, y - 16]], { w: 2, cls: 'accent' }); i([[x - 33, y - 16], [x - 27, y - 16]], { w: 2, cls: 'accent' }); }
  i([[x - 52, y - 20], [x - 56, y - 26]], { cls: 'thin2' });
}

const ART = {
  // Q1 Mouthpiece
  q1(g, svg, r, I, W) {
    const cap = capsule(62, 34, 68, 17);
    W(cap, WASH.q1[0]); I(cap, { closed: true, w: 2.6 }); hatch(svg, g, cap, r, { gap: 7, angle: -40, order: 3 });
    I(P.ellipse(62, 68, 30, 28, 14, 0, Math.PI)); I([[62, 96], [62, 112]]); I([[42, 114], [82, 114]], { w: 3 });
    I(P.ellipse(62, 50, 46, 34, 8, -Math.PI * 0.2, Math.PI * 0.2), { double: false, cls: 'thin2' });
    I(P.bezier([112, 56], [120, 40], [124, 72], [134, 56]), { cls: 'accent', w: 3, double: false });
    const win = P.rect(136, 22, 88, 104); paper(g, win, r); W(win, WASH.q1[1], { opacity: 0.45 }); I(win, { closed: true, w: 2.6 });
    I([[136, 38], [224, 38]]); [146, 156].forEach(x => I(P.ellipse(x, 30, 3, 3, 6), { double: false }));
    const body = P.rect(144, 94, 72, 24); W(body, '#c98f2b', { opacity: 0.35 }); I([[146, 54], [214, 54]]); I([[146, 68], [204, 68]]); I([[146, 82], [190, 82]]); I([[146, 106], [196, 106]], { cls: 'accent', w: 3, double: false }); I([[200, 99], [200, 113]], { cls: 'accent', w: 2.6, double: false });
  },
  // Q2 Cabo
  q2(g, svg, r, I, W) {
    const isle = P.ellipse(120, 140, 92, 12, 20);
    W(isle, WASH.q2[1], { opacity: 0.7 }); I(P.ellipse(120, 140, 92, 12, 14, 0, Math.PI), { w: 2 });
    const spots = [[84, 52, -4], [136, 50, 5], [84, 106, 3], [136, 108, -5]];
    spots.forEach(([cx, cy, deg], i) => {
      const c = P.rotate(P.rect(cx - 24, cy - 32, 48, 64), cx, cy, deg); paper(g, c, r); W(c, i === 1 ? WASH.q2[2] : WASH.q2[0], { opacity: i === 1 ? 0.5 : 0.3 }); I(c, { closed: true, w: 2.4 });
      if (i === 1) { const d = P.rotate(P.rect(cx - 9, cy - 9, 18, 18), cx, cy, 45); W(d, '#e0728c', { opacity: 0.75 }); I(d, { closed: true }); I([[cx - 17, cy - 24], [cx - 11, cy - 24]], { double: false, cls: 'thin2' }); }
      else { const inner = P.rotate(P.rect(cx - 17, cy - 25, 34, 50), cx, cy, deg); I(inner, { closed: true, double: false, cls: 'thin2' }); I(P.ellipse(cx, cy, 6, 6, 8), { double: false, cls: 'thin2' }); }
    });
    I([[186, 76], [196, 66]], { cls: 'accent', w: 2.6, double: false }); I([[190, 90], [204, 90]], { cls: 'accent', w: 2.6, double: false });
  },
  // Q3 Patchbay
  q3(g, svg, r, I, W) {
    const panel = P.rect(22, 10, 196, 54);
    W(panel, WASH.q3[1], { opacity: 0.55 }); I(panel, { closed: true, w: 2.6 });
    for (const x of [52, 92, 132, 172]) { W(P.ellipse(x, 32, 8, 8, 10), WASH.q3[0], { opacity: 0.5 }); I(P.ellipse(x, 32, 8, 8, 10), { double: false }); I(P.ellipse(x, 32, 2.6, 2.6, 6), { double: false }); }
    I(P.bezier([52, 32], [52, 58], [92, 58], [92, 32]), { w: 3, cls: 'accent', double: false });
    I(P.bezier([132, 32], [132, 8], [172, 8], [172, 32]), { w: 3, cls: 'accent', double: false });
    railway(I, 112, 14, 206); hubmark(I, 220, 112);
    I([[18, 106], [54, 106]], { double: false }); I([[24, 106], [24, 96]], { double: false }); I([[48, 106], [48, 96]], { double: false }); I([[18, 96], [36, 88], [54, 96]], { double: false });
    I(P.bezier([36, 84], [28, 77], [29, 68], [36, 68]), { cls: 'accent', double: false, w: 2.2 }); I(P.bezier([36, 68], [43, 68], [44, 77], [36, 84]), { cls: 'accent', double: false, w: 2.2 });
    I([[142, 118], [142, 92]], { double: false }); I([[170, 118], [170, 92]], { double: false }); I([[142, 92], [156, 84], [170, 92]], { double: false }); I(P.ellipse(156, 94, 3.4, 3.4, 6), { double: false });
    const T = el('g', { class: 'trainart' }, g);
    spiritTrain(T, r, 104, 112, { plug: true });
  },
  // Q4 TRACE
  q4(g, svg, r, I, W) {
    const win = P.rect(22, 20, 196, 120);
    paper(g, win, r); W(P.rect(156, 40, 62, 100), WASH.q4[1], { opacity: 0.6 }); I(win, { closed: true, w: 2.6 });
    I([[22, 40], [218, 40]]); [34, 45, 56].forEach(x => I(P.ellipse(x, 30, 3, 3, 6), { double: false }));
    I(P.rect(70, 25, 96, 10), { closed: true, double: false }); I([[156, 40], [156, 140]]);
    I([[38, 56], [130, 56]]); I([[38, 70], [118, 70]]);
    const dots = [[44, 108], [76, 94], [108, 112]]; I(dots, { cls: 'thin2', double: false });
    dots.forEach(([x, y], i) => { W(P.ellipse(x, y, 7, 7, 8), i === 2 ? '#c98f2b' : WASH.q4[0], { opacity: 0.7 }); I(P.ellipse(x, y, 7, 7, 8), { double: false }); });
    [58, 80, 102].forEach(y => { I([[166, y], [171, y + 7], [181, y - 8]], { cls: 'accent', w: 2.6, double: false }); I([[188, y], [208, y]], { double: false }); });
  },
  // Q5 Terminal Boss
  q5(g, svg, r, I, W) {
    const t = P.rect(22, 10, 196, 66);
    W(t, WASH.q5[0], { opacity: 0.4 }); I(t, { closed: true, w: 2.6 }); I([[22, 28], [218, 28]]);
    I([[38, 44], [50, 52], [38, 60]], { cls: 'accent', w: 3, double: false }); I([[58, 62], [74, 62]], { cls: 'accent', w: 3.4, double: false });
    I([[88, 46], [170, 46]]); I([[88, 60], [140, 60]], { cls: 'thin2' });
    I([[170, 20], [176, 12], [182, 19], [188, 12], [194, 20]], { double: false, cls: 'accent', w: 2.2 });
    railway(I, 112, 14, 206); hubmark(I, 220, 112);
    const T = el('g', { class: 'trainart' }, g);
    spiritTrain(T, r, 70, 112, { cargo: true });
  },
  // Q6 Glassbox
  q6(g, svg, r, I, W) {
    const front = P.rect(46, 52, 112, 82), top = [[46, 52], [72, 30], [184, 30], [158, 52]], side = [[158, 52], [184, 30], [184, 112], [158, 134]];
    W(front, WASH.q6[0], { opacity: 0.12 }); W(top, WASH.q6[1], { opacity: 0.35 }); W(side, WASH.q6[0], { opacity: 0.22 });
    const m1 = P.rect(56, 62, 50, 24), m2 = P.rect(100, 96, 50, 26);
    paper(g, m1, r); I(m1, { closed: true, double: false }); I([[62, 70], [98, 70]], { double: false, cls: 'thin2' }); I([[62, 78], [88, 78]], { double: false, cls: 'thin2' });
    W(m2, '#c98f2b', { opacity: 0.4 }); I(m2, { closed: true, double: false });
    I([[106, 109], [112, 103], [118, 115], [124, 103], [130, 115], [136, 103], [142, 109]], { double: false, cls: 'accent', w: 2.2 });
    I(front, { closed: true, w: 2.6 }); I(top, { closed: true }); I(side, { closed: true });
    I([[58, 128], [96, 74]], { cls: 'thin2', double: false }); I([[72, 128], [96, 94]], { cls: 'thin2', double: false });
    I([[46, 134], [72, 112], [184, 112]], { cls: 'thin2', double: false }); I([[72, 30], [72, 112]], { cls: 'thin2', double: false });
    I(P.ellipse(171, 80, 5, 7, 8, Math.PI, Math.PI * 2), { double: false, w: 2.2 }); I(P.rect(166, 80, 10, 9), { closed: true, double: false });
  },
  q7(g, svg, r, I, W) {
    I([[16, 134], [224, 134]], { w: 2.8 });
    const fac = P.rect(66, 62, 108, 72); paper(g, fac, r); W(fac, WASH.q7[1], { opacity: 0.4 }); I(fac, { closed: true, w: 2.6 });
    for (const x of [66, 138]) { const sp = [[x, 62], [x + 18, 20], [x + 36, 62]]; W(sp, WASH.q7[0], { opacity: 0.45 }); I(sp, { closed: true }); }
    const door = [[108, 134], [108, 104], ...P.bezier([108, 104], [108, 90], [116, 84], [120, 78]), ...P.bezier([120, 78], [124, 84], [132, 90], [132, 104]), [132, 134]];
    W(door, WASH.q7[2], { opacity: 0.55 }); I(door, { w: 2.6 });
    const rose = P.ellipse(120, 70, 9, 9, 12); W(rose, WASH.q7[0], { opacity: 0.7 }); I(rose, { closed: true, double: false });
    I([[84, 100], [84, 116]], { cls: 'thin2', double: false }); I([[156, 100], [156, 116]], { cls: 'thin2', double: false });
  },
  q8(g, svg, r, I, W) {
    const body = P.rect(44, 70, 152, 64), bar = P.rotate(P.rect(44, 46, 152, 24), 44, 70, -8);
    paper(g, body, r); W(body, WASH.q8[1], { opacity: 0.3 }); I(body, { closed: true, w: 2.6 });
    paper(g, bar, r); W(bar, WASH.q8[0], { opacity: 0.45 }); I(bar, { closed: true, w: 2.6 }); hatch(svg, g, bar, r, { gap: 14, angle: 40, order: 4 });
    const play = [[108, 86], [108, 120], [138, 103]]; W(play, '#9b2d30', { opacity: 0.75 }); I(play, { closed: true, w: 2.6 });
    I(P.ellipse(44, 70, 4, 4, 8), { double: false });
  },
};

export function illustrate(id, { label = '', commands = null } = {}) {
  const r = rng(seedOf(id)); let order = 0;
  const svg = el('svg', { viewBox: '0 0 240 160', class: 'sketch', role: 'img', 'aria-label': label || `Hand-drawn picture for ${id}`, preserveAspectRatio: 'xMidYMid meet' });
  const g = el('g', {}, svg);
  const I = (pts, o = {}) => ink(g, pts, r, { order: order++, ...o });
  const W = (pts, color, o = {}) => wash(g, pts, r, color, { order: order, ...o });
  const tailored = activeArt[id] || archivedArt[id] || generatedArt[id];
  const referenceArt = { cabo: 'q2', glassbox: 'q6', 'architecture-relive': 'q7' }[id];
  if (commands) commands.forEach(([kind, ...args]) => (kind === 'ink' ? I : W)(...args));
  else if (tailored) tailored(I, W);
  else if (referenceArt) ART[referenceArt](g, svg, r, I, W);
  else {
    const pick = list => list[Math.floor(r() * list.length)];
    const [main, soft] = pick([['#6f93e8', '#c9d3e6'], ['#8c6fe0', '#6fd6a8'], ['#e8a93a', '#c9b98f'], ['#9b2d30', '#c98f2b'], ['#6a9177', '#c6cbe6'], ['#5aa0e6', '#2f4a74']]);
    W(P.ellipse(120, 140, 80 + r() * 20, 10, 20), soft, { opacity: 0.6 }); I(P.ellipse(120, 140, 90, 10, 14, 0, Math.PI), { w: 2, double: false });
    for (let i = 0, count = 3 + Math.floor(r() * 2); i < count; i++) {
      const cx = 45 + (150 / count) * (i + 0.5) + (r() - 0.5) * 16, w = 34 + r() * 26, h = 40 + r() * 60, base = 132;
      const shape = pick(['block', 'tower', 'disc']);
      const pts = shape === 'disc' ? P.ellipse(cx, base - w / 2, w / 2, w / 2, 14) : shape === 'tower' ? [[cx - w / 2, base], [cx - w / 2, base - h], [cx, base - h - 18], [cx + w / 2, base - h], [cx + w / 2, base]] : P.rect(cx - w / 2, base - h, w, h);
      W(pts, i % 2 ? soft : main, { opacity: 0.4 }); I(pts, { closed: true, w: 2.6 });
      I([[cx - w / 4, base - h / 2], [cx + w / 4, base - h / 2]], { cls: 'thin2', double: false });
    }
    I([[24 + r() * 20, 30 + r() * 20], [60 + r() * 30, 22 + r() * 20]], { cls: 'accent', w: 3, double: false });
  }
  return svg;
}

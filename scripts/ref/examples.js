// Few-shot examples shown to the model by scripts/sync-art.mjs. Generic scenes in the same I/W/P grammar the model must write.
import { P } from '../../public/sketch.js';
const red = '#9b2d30', gold = '#c98f2b', blue = '#6f93e8', green = '#6a9177';
const line = (I, points, options = {}) => I(points, { double: false, ...options });
const box = (I, x, y, w, h) => I(P.rect(x, y, w, h), { closed: true });
const circle = (I, x, y, r) => I(P.ellipse(x, y, r, r, 14), { closed: true, double: false });

export default {
  // A web app: a browser window with a profile card and an assistant bubble.
  'example-web-app': (I, W) => {
    W(P.rect(25, 20, 145, 105), blue, { opacity: .28 }); box(I, 25, 20, 145, 105);
    line(I, [[25, 38], [170, 38]]); [36, 45, 54].forEach(x => circle(I, x, 29, 2));
    box(I, 39, 53, 61, 51); circle(I, 69, 68, 9); line(I, [[53, 92], [59, 84], [78, 84], [85, 92]]);
    line(I, [[112, 56], [153, 56]]); line(I, [[112, 69], [148, 69]]); line(I, [[112, 82], [143, 82]]);
    W(P.ellipse(185, 98, 28, 23), gold, { opacity: .4 }); I(P.ellipse(185, 98, 28, 23), { closed: true });
    circle(I, 177, 96, 2); circle(I, 193, 96, 2); line(I, [[179, 106], [190, 106]]);
  },
  // A notes tool: a page of text flowing into a structured card.
  'example-notes-tool': (I, W) => {
    W(P.rect(29, 26, 70, 93), gold, { opacity: .3 }); box(I, 29, 26, 70, 93);
    line(I, [[39, 48], [88, 48]]); line(I, [[39, 61], [85, 61]]); line(I, [[39, 74], [79, 74]]); line(I, [[39, 87], [84, 87]]);
    line(I, [[108, 72], [133, 72]], { cls: 'accent', w: 3 }); line(I, [[126, 65], [133, 72], [126, 79]], { cls: 'accent' });
    W(P.rect(145, 35, 64, 81), blue, { opacity: .25 }); box(I, 145, 35, 64, 81);
    line(I, [[155, 56], [197, 56]]); line(I, [[155, 72], [192, 72]]); circle(I, 177, 96, 9);
  },
  // A fitness app: a figure with joint markers and an alignment guide.
  'example-fitness-app': (I, W) => {
    W(P.ellipse(120, 83, 60, 55), green, { opacity: .22 }); circle(I, 112, 35, 11);
    line(I, [[112, 47], [112, 87], [94, 118]], { w: 3 }); line(I, [[112, 87], [138, 118]], { w: 3 });
    line(I, [[112, 58], [87, 76], [72, 63]], { w: 3 }); line(I, [[112, 58], [139, 72], [157, 57]], { w: 3 });
    [[112, 58], [112, 87], [94, 118], [138, 118]].forEach(([x, y]) => circle(I, x, y, 4));
    line(I, [[170, 44], [170, 116]], { cls: 'accent' }); line(I, [[163, 52], [170, 44], [177, 52]], { cls: 'accent' });
  },
  // A browser extension: a saved bookmark returning to a scrolling feed.
  'example-browser-extension': (I, W) => {
    W(P.rect(45, 20, 104, 116), blue, { opacity: .2 }); box(I, 45, 20, 104, 116);
    line(I, [[45, 39], [149, 39]]); [53, 74, 95, 116].forEach(y => line(I, [[58, y], [124, y]]));
    const mark = [[166, 34], [198, 34], [198, 93], [182, 80], [166, 93]]; W(mark, gold, { opacity: .42 }); I(mark, { closed: true });
    I(P.bezier([196, 104], [206, 131], [151, 143], [136, 117]), { cls: 'accent', double: false });
    line(I, [[133, 127], [136, 117], [145, 121]], { cls: 'accent' });
  },
};

// SVG drawing of a region, its boundary curves, and a sweeping strip.
import { bbox, curvePolylines, nearestCurve, stripThrough } from './region.js';

const SVGNS = 'http://www.w3.org/2000/svg';
export const COLORS = ['#2563eb', '#ea580c', '#16a34a', '#9333ea', '#db2777'];

function el(name, attrs = {}, parent) {
  const e = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

function niceStep(range) {
  for (const s of [0.5, 1, 2, 5, 10, 20]) if (range / s <= 12) return s;
  return 50;
}

export class RegionPlot {
  constructor(svg, problem, poly) {
    this.svg = svg;
    this.problem = problem;
    this.poly = poly;
    this.computeView();
    this.curvePolys = problem.curves.map((c) => curvePolylines(c, this.view));
    this.draw();
  }

  computeView() {
    const bb = bbox(this.poly);
    let xmin = Math.min(bb.xmin, 0);
    let xmax = Math.max(bb.xmax, 0);
    let ymin = Math.min(bb.ymin, 0);
    let ymax = Math.max(bb.ymax, 0);
    const pad = 0.12 * Math.max(xmax - xmin, ymax - ymin) + 0.35;
    xmin -= pad;
    xmax += pad;
    ymin -= pad;
    ymax += pad;
    const W = 560;
    let H = (W * (ymax - ymin)) / (xmax - xmin);
    H = Math.max(320, Math.min(560, H));
    // equal scale on both axes; expand the short direction to fill the box
    const scale = Math.min(W / (xmax - xmin), H / (ymax - ymin));
    const cx = (xmin + xmax) / 2;
    const cy = (ymin + ymax) / 2;
    const hw = W / scale / 2;
    const hh = H / scale / 2;
    this.view = { xmin: cx - hw, xmax: cx + hw, ymin: cy - hh, ymax: cy + hh };
    this.W = W;
    this.H = H;
    this.scale = scale;
    this.regionBox = bb;
  }

  X(x) { return (x - this.view.xmin) * this.scale; }
  Y(y) { return this.H - (y - this.view.ymin) * this.scale; }
  path(pts) {
    return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${this.X(x).toFixed(2)},${this.Y(y).toFixed(2)}`).join('');
  }

  draw() {
    const { svg, view, W, H } = this;
    svg.innerHTML = '';
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const defs = el('defs', {}, svg);
    const clip = el('clipPath', { id: 'plot-clip' }, defs);
    el('rect', { x: 0, y: 0, width: W, height: H }, clip);
    const marker = el('marker', {
      id: 'arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse',
    }, defs);
    el('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#475569' }, marker);

    // grid + ticks
    const step = niceStep(Math.max(view.xmax - view.xmin, view.ymax - view.ymin));
    const grid = el('g', { class: 'grid' }, svg);
    const ticks = el('g', { class: 'ticks' }, svg);
    for (let x = Math.ceil(view.xmin / step) * step; x <= view.xmax; x += step) {
      el('line', { x1: this.X(x), x2: this.X(x), y1: 0, y2: H }, grid);
      if (Math.abs(x) > 1e-9 && this.X(x) > 12 && this.X(x) < W - 12) {
        const t = el('text', { x: this.X(x), y: this.Y(0) + 15, 'text-anchor': 'middle' }, ticks);
        t.textContent = String(+x.toFixed(2)).replace('-', '−');
      }
    }
    for (let y = Math.ceil(view.ymin / step) * step; y <= view.ymax; y += step) {
      el('line', { x1: 0, x2: W, y1: this.Y(y), y2: this.Y(y) }, grid);
      if (Math.abs(y) > 1e-9 && this.Y(y) > 10 && this.Y(y) < H - 10) {
        const t = el('text', { x: this.X(0) - 6, y: this.Y(y) + 4, 'text-anchor': 'end' }, ticks);
        t.textContent = String(+y.toFixed(2)).replace('-', '−');
      }
    }
    // axes
    const axes = el('g', { class: 'axes' }, svg);
    el('line', { x1: 0, x2: W - 2, y1: this.Y(0), y2: this.Y(0), 'marker-end': 'url(#arrow)' }, axes);
    el('line', { x1: this.X(0), x2: this.X(0), y1: H, y2: 2, 'marker-end': 'url(#arrow)' }, axes);
    const xl = el('text', { x: W - 8, y: this.Y(0) - 8, class: 'axis-label', 'text-anchor': 'end' }, axes);
    xl.textContent = 'x';
    const yl = el('text', { x: this.X(0) + 8, y: 14, class: 'axis-label' }, axes);
    yl.textContent = 'y';

    const plot = el('g', { 'clip-path': 'url(#plot-clip)' }, svg);
    // region
    el('path', { d: this.path(this.poly) + 'Z', class: 'region' }, plot);
    // curves
    this.problem.curves.forEach((c, i) => {
      for (const run of this.curvePolys[i]) {
        el('path', { d: this.path(run), class: 'curve', stroke: COLORS[i % COLORS.length] }, plot);
      }
    });
    // strip layer
    this.stripLayer = el('g', { class: 'strip' }, plot);
    // points
    this.pointLayer = el('g', { class: 'points' }, svg);
    this.labelLayer = el('g', { class: 'point-labels' }, svg);
    const cx = this.poly.reduce((s, p) => s + p[0], 0) / this.poly.length;
    const cy = this.poly.reduce((s, p) => s + p[1], 0) / this.poly.length;
    for (const p of this.problem.points) {
      el('circle', { cx: this.X(p.x), cy: this.Y(p.y), r: 4 }, this.pointLayer);
      let dx = this.X(p.x) - this.X(cx);
      let dy = this.Y(p.y) - this.Y(cy);
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const t = el('text', {
        x: this.X(p.x) + dx * 14,
        y: this.Y(p.y) + dy * 14 + 4,
        'text-anchor': dx > 0.35 ? 'start' : dx < -0.35 ? 'end' : 'middle',
      }, this.labelLayer);
      t.textContent = p.label;
    }
    this.showPointLabels(this.problem.pointsGiven);
  }

  showPointLabels(on) {
    this.labelLayer.style.display = on ? '' : 'none';
  }

  // Range of the strip parameter for orientation 'v' (x = t) or 'h' (y = t).
  stripRange(orient) {
    const bb = this.regionBox;
    const [lo, hi] = orient === 'v' ? [bb.xmin, bb.xmax] : [bb.ymin, bb.ymax];
    const eps = (hi - lo) * 0.004;
    return [lo + eps, hi - eps];
  }

  // Draw a strip; returns {ends, curves:[enterIdx, leaveIdx]} or null.
  setStrip(orient, t) {
    const g = this.stripLayer;
    g.innerHTML = '';
    const ends = stripThrough(this.poly, orient, t);
    if (!ends) return null;
    const [p, r] = ends;
    if (orient === 'v') {
      el('line', { x1: this.X(t), x2: this.X(t), y1: 0, y2: this.H, class: 'sweep' }, g);
    } else {
      el('line', { x1: 0, x2: this.W, y1: this.Y(t), y2: this.Y(t), class: 'sweep' }, g);
    }
    const w = 7;
    if (orient === 'v') {
      el('rect', { x: this.X(t) - w / 2, y: this.Y(r[1]), width: w, height: Math.max(1, this.Y(p[1]) - this.Y(r[1])), class: 'strip-rect' }, g);
    } else {
      el('rect', { x: this.X(p[0]), y: this.Y(t) - w / 2, width: Math.max(1, this.X(r[0]) - this.X(p[0])), height: w, class: 'strip-rect' }, g);
    }
    const enter = nearestCurve(p, this.curvePolys);
    const leave = nearestCurve(r, this.curvePolys);
    el('circle', { cx: this.X(p[0]), cy: this.Y(p[1]), r: 6.5, fill: COLORS[enter % COLORS.length], class: 'strip-end' }, g);
    el('circle', { cx: this.X(r[0]), cy: this.Y(r[1]), r: 6.5, fill: COLORS[leave % COLORS.length], class: 'strip-end' }, g);
    return { ends, curves: [enter, leave] };
  }

  clearStrip() {
    this.stripLayer.innerHTML = '';
  }
}

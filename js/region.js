// Geometry: the region's outline polygon, strips through it, and which
// boundary curve a point lies on.
import { fn1, evalConst } from './mathenv.js';

// Outline polygon of the region, sampled from whichever order is available.
export function regionPolygon(problem, n = 240) {
  const { dydx, dxdy } = problem.orders;
  const desc = dydx || dxdy;
  const outer = dydx ? 'x' : 'y';
  const a = evalConst(desc.a.s);
  const b = evalConst(desc.b.s);
  const lo = fn1(desc.lo.s, outer);
  const hi = fn1(desc.hi.s, outer);
  const ts = [];
  // cosine spacing puts more samples near the ends (steep curves like sqrt, circles)
  for (let i = 0; i <= n; i++) ts.push(a + ((b - a) * (1 - Math.cos((Math.PI * i) / n))) / 2);
  const lower = ts.map((t) => [t, lo(t)]);
  const upper = ts.map((t) => [t, hi(t)]).reverse();
  let pts = lower.concat(upper).filter(([u, w]) => Number.isFinite(w));
  if (!dydx) pts = pts.map(([u, w]) => [w, u]);
  return pts;
}

export function bbox(pts) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { xmin: Math.min(...xs), xmax: Math.max(...xs), ymin: Math.min(...ys), ymax: Math.max(...ys) };
}

// Where the line x = t (orient 'v') or y = t (orient 'h') crosses the polygon.
// Returns [lowEnd, highEnd] points, or null.
export function stripThrough(poly, orient, t) {
  const k = orient === 'v' ? 0 : 1;
  const j = 1 - k;
  const hits = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const r = poly[(i + 1) % poly.length];
    if ((p[k] - t) * (r[k] - t) <= 0 && p[k] !== r[k]) {
      const s = (t - p[k]) / (r[k] - p[k]);
      hits.push(p[j] + s * (r[j] - p[j]));
    }
  }
  if (hits.length < 2) return null;
  const lo = Math.min(...hits);
  const hi = Math.max(...hits);
  return orient === 'v'
    ? [[t, lo], [t, hi]]
    : [[lo, t], [hi, t]];
}

// Sample each curve as polylines (lists of [x,y]) over a viewing window.
export function curvePolylines(curve, view, n = 600) {
  const { xmin, xmax, ymin, ymax } = view;
  const margin = Math.max(xmax - xmin, ymax - ymin);
  const runs = [];
  let cur = [];
  const flush = () => {
    if (cur.length > 1) runs.push(cur);
    cur = [];
  };
  if (curve.kind === 'seg') return [[curve.p, curve.q]];
  if (curve.kind === 'circle') {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const th = (2 * Math.PI * i) / n;
      pts.push([curve.r * Math.cos(th), curve.r * Math.sin(th)]);
    }
    return [pts];
  }
  const v = curve.kind === 'y' ? 'x' : 'y';
  const f = fn1(curve.s, v);
  const [lo, hi] = curve.kind === 'y' ? [xmin, xmax] : [ymin, ymax];
  const [olo, ohi] = curve.kind === 'y' ? [ymin - margin, ymax + margin] : [xmin - margin, xmax + margin];
  for (let i = 0; i <= n; i++) {
    const t = lo + ((hi - lo) * i) / n;
    const w = f(t);
    if (!Number.isFinite(w) || w < olo || w > ohi) {
      flush();
      continue;
    }
    cur.push(curve.kind === 'y' ? [t, w] : [w, t]);
  }
  flush();
  return runs;
}

function distToSeg(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  let s = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
  s = Math.max(0, Math.min(1, s));
  return Math.hypot(p[0] - a[0] - s * dx, p[1] - a[1] - s * dy);
}

// Index of the curve (in polylines-per-curve list) closest to point p.
export function nearestCurve(p, curvePolys) {
  let best = -1;
  let bestD = Infinity;
  curvePolys.forEach((runs, idx) => {
    for (const run of runs) {
      for (let i = 0; i + 1 < run.length; i++) {
        const d = distToSeg(p, run[i], run[i + 1]);
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      }
    }
  });
  return best;
}
